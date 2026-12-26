import { normalizedCompanyId } from "./company-identity-audit.js";
import { currentFinancialStatements } from "./current-financial-reader.js";
import {
  hasCurrentFinancialBaseline,
  prepareStatements,
  storedResearchCompanies,
} from "./fundamental-data.js";
import { readFundamentalQuarantine } from "./fundamental-quarantine.js";
import { cacheStore } from "./fundamental-study-data.js";
import { unpackHistory } from "./monitor-data.js";
import { validateKnownListingHistory } from "./price-quarantine.js";
import {
  buildStockFinancials,
  reportValuation,
  reviewedEarnings,
} from "./stock-report-math.js";
import { normalize, validDate } from "./technical.js";

const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const json = (data, status = 200) => Response.json(data, { status, headers });

async function storedPrices(store, symbol, issuer, cutoff) {
  try {
    const cache = (await store.read("monitor-v1:history:" + symbol))?.data;
    if (
      !issuer ||
      normalizedCompanyId(cache?.identity) !== issuer ||
      !validDate(cache?.until)
    )
      return null;
    const rows = normalize(unpackHistory(cache.rows));
    validateKnownListingHistory(symbol, rows);
    if (rows.at(-1).date > cache.until) return null;
    const completed = rows.filter((row) => row.date <= cutoff);
    const latest = completed.at(-1);
    if (!latest) return null;
    return {
      close: latest.close,
      date: latest.date,
      currency: "USD",
      change:
        completed.length > 1 ? latest.close / completed.at(-2).close - 1 : null,
      source: "Warehouse EOD · split-adjusted price series",
      history: completed
        .slice(-1260)
        .filter((_, i, window) => (window.length - 1 - i) % 5 === 0)
        .map(({ date, close }) => ({ date, value: close })),
    };
  } catch {
    return null;
  }
}

export async function handleStockReport(request, env, clock = Date.now) {
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const data = await readReport(request, env, clock);
  return request.method === "HEAD"
    ? new Response(null, { status: data.status, headers: data.headers })
    : data;
}

async function readReport(request, env, clock) {
  const symbol =
    new URL(request.url).searchParams.get("symbol")?.trim().toUpperCase() ||
    "APH";
  if (!/^[A-Z][A-Z0-9.-]{0,19}$/.test(symbol))
    return json({ error: "Enter a valid stock ticker." }, 400);
  const db = env.DB;
  if (!db?.prepare)
    return json({ error: "The Warehouse is unavailable." }, 503);
  const cutoff = new Date(clock()).toISOString().slice(0, 10);
  try {
    const store = cacheStore(db);
    const company = await db
      .prepare(
        "SELECT name, sector, industry, cik, observed_at FROM fundamental_companies WHERE symbol=?",
      )
      .bind(symbol)
      .first();
    const issuer = normalizedCompanyId(company?.cik);
    if (
      !issuer ||
      !(
        Object.hasOwn(storedResearchCompanies, symbol) ||
        (await hasCurrentFinancialBaseline(db, symbol, company))
      )
    )
      return json(
        {
          error: "No validated Warehouse profile is available for this ticker.",
        },
        404,
      );

    const [price, quarantine, review] = await Promise.all([
      storedPrices(store, symbol, issuer, cutoff),
      readFundamentalQuarantine(db, symbol),
      // Only reviewed evidence enters the report. This route never acquires or publishes observations.
      store
        .read("stock-report:reviewed-earnings:v1:" + symbol)
        .catch(() => null),
    ]);
    const reviewed = reviewedEarnings(review?.data, symbol, issuer, cutoff);
    let source = null;
    let state = quarantine ? "quarantined" : "unavailable";
    let financials = buildStockFinancials([], cutoff);
    if (!quarantine) {
      const { results: baseline } = await db
        .prepare(
          "SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at, revision",
        )
        .bind(symbol)
        .all();
      const current = await currentFinancialStatements({
        env,
        symbol,
        company,
        baseline,
        cutoff,
        methodology: "stock-report-v1",
      });
      const statements = prepareStatements(current.rows);
      const conflict = statements.some((row) => {
        const reported = normalizedCompanyId(row.payload.cik);
        return (
          (row.payload.symbol && row.payload.symbol !== symbol) ||
          (reported && reported !== issuer)
        );
      });
      if (conflict) state = "issuer-mismatch";
      else {
        financials = buildStockFinancials(statements, cutoff, reviewed);
        source = current.source;
        if (financials.quarters.length) state = "available";
      }
    }

    const year = reviewed.forecast?.fiscalPeriods?.find?.(
      (row) =>
        Number.isInteger(row.year) &&
        validDate(row.start) &&
        validDate(row.end) &&
        row.start <= cutoff &&
        cutoff <= row.end,
    )?.year;
    const trailing = financials.trailing;
    const forecast =
      state === "available" &&
      reviewed.currency === financials.latestIncome?.currency
        ? reviewed.forecast
        : null;
    const priceForEarnings =
      price?.currency === financials.latestIncome?.currency ? price : null;
    const valuation = reportValuation({
      price: priceForEarnings?.close,
      trailing:
        trailing?.incomeAvailable &&
        trailing.incomeAvailable <= priceForEarnings?.date
          ? trailing
          : null,
      forecast: forecast?.asOf <= priceForEarnings?.date ? forecast : null,
      currentYear: year,
      latestQuarter: financials.latestIncome?.id,
    });

    return json({
      symbol,
      cutoff,
      company: {
        name: company.name,
        sector: company.sector,
        industry: company.industry,
        observedAt: company.observed_at,
      },
      price,
      financials,
      source,
      state,
      valuation,
    });
  } catch {
    return json({ error: "The Warehouse could not load this report." }, 503);
  }
}
