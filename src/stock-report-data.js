import { readOwnerCurrentSnapshot } from "./stock-report-owner.js";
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
import { resolveSectorEtf } from "./sectors.js";
import { validateKnownListingHistory } from "./price-quarantine.js";
import {
  retainedShareEvidence,
  retainedTrailingGaapClose,
  retainedMarketCap,
  retainedProfile,
} from "./stock-report-retained.js";
import {
  addForecastGrowth,
  buildStockFinancials,
  estimateStatements,
  historicalValuations,
  reportValuation,
  reviewedEarnings,
} from "./stock-report-math.js";
import {
  currentStockReport,
  stockReportPublicationKey,
} from "./stock-report-current.js";
import { issuerReportYears, stockReportIssuer } from "./stock-report-issuer.js";
import { calculate, normalize, validDate } from "./technical.js";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const json = (data, status = 200) => Response.json(data, { status, headers });

async function storedHistory(store, symbol, cutoff, issuer = null) {
  try {
    const cache = (await store.read("monitor-v1:history:" + symbol))?.data;
    if (
      !validDate(cache?.until) ||
      (issuer
        ? normalizedCompanyId(cache.identity) !== issuer
        : cache.identity != null)
    )
      return [];
    const rows = normalize(unpackHistory(cache.rows));
    validateKnownListingHistory(symbol, rows);
    if (rows.at(-1).date > cache.until) return [];
    return rows.filter((row) => row.date <= cutoff);
  } catch {
    return [];
  }
}

const sample = (rows) =>
  rows.filter((_, i) => i === 0 || (rows.length - 1 - i) % 5 === 0);
function priceReport(rows) {
  const latest = rows.at(-1);
  if (!latest) return null;
  return {
    close: latest.close,
    date: latest.date,
    currency: "USD",
    change: rows.length > 1 ? latest.close / rows.at(-2).close - 1 : null,
    source: "Warehouse EOD · retained close",
    history: sample(rows).map(({ date, close }) => ({ date, value: close })),
  };
}

async function technicalReport(store, company, stock, cutoff) {
  if (!stock.length) return null;
  let proxy;
  try {
    proxy = resolveSectorEtf(company.sector).symbol;
  } catch {
    return null;
  }
  const [sector, market] = await Promise.all([
    storedHistory(store, proxy, cutoff),
    storedHistory(store, "^GSPC", cutoff),
  ]);
  const sectorCloses = new Map(sector.map(({ date, close }) => [date, close]));
  const marketCloses = new Map(market.map(({ date, close }) => [date, close]));
  const performance = stock
    .filter(({ date }) => sectorCloses.has(date))
    .map(({ date, close }) => ({
      date,
      stock: close,
      sector: sectorCloses.get(date),
    }));
  const latest = stock.at(-1);
  const comparable =
    market.length &&
    sector.length &&
    stock.every((row) => Number.isFinite(row.volume));
  const technical = comparable
    ? calculate(stock, sector, market).rows.at(-1)
    : null;
  return {
    date: latest.date,
    proxy,
    performance: sample(performance),
    sectorRatio: sectorCloses.has(latest.date)
      ? latest.close / sectorCloses.get(latest.date)
      : null,
    marketRatio: marketCloses.has(latest.date)
      ? latest.close / marketCloses.get(latest.date)
      : null,
    sectorComponents: technical?.components.slice(0, 2) ?? null,
    marketComponents: technical?.components.slice(2, 4) ?? null,
    score: technical?.score ?? null,
    regime: technical?.regime ?? null,
    obos:
      technical?.percentile == null ? null : (technical.signal ?? "neutral"),
  };
}

function reviewedCompany(summary, cutoff, price) {
  if (!validDate(summary?.asOf) || summary.asOf > cutoff) return {};
  const numeric = (name) =>
    Number.isFinite(summary[name]) ? summary[name] : null;
  const description =
    typeof summary.description === "string"
      ? summary.description.trim().slice(0, 1600)
      : null;
  const target =
    price && summary.currency === price.currency && numeric("target") > 0
      ? summary.target
      : null;
  return {
    asOf: summary.asOf,
    description,
    target,
    currency: summary.currency,
    marketCap:
      summary.currency === "USD" && numeric("marketCap") > 0
        ? summary.marketCap
        : null,
    dividendYield:
      Number.isFinite(summary.dividendYield) && summary.dividendYield >= 0
        ? summary.dividendYield
        : null,
    beta: numeric("beta"),
    recommendations:
      typeof summary.recommendations === "string"
        ? summary.recommendations.slice(0, 160)
        : null,
    earningsDate:
      validDate(summary.earningsDate) && summary.earningsDate >= cutoff
        ? summary.earningsDate
        : null,
    fiscalYearEnd: validDate(summary.fiscalYearEnd)
      ? summary.fiscalYearEnd
      : null,
  };
}

function momentumHistory(momentum, cutoff) {
  return momentum?.methodology === "original-excel" &&
    Array.isArray(momentum.rows)
    ? momentum.rows
        .filter(
          (row) =>
            validDate(row?.date) &&
            validDate(row.availableOn) &&
            row.date <= row.availableOn &&
            row.availableOn <= cutoff &&
            Number.isFinite(row.value),
        )
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ date, value }) => ({ date, value }))
    : [];
}

export async function handleOwnerStockReport(request, env, clock = Date.now) {
  return handleStockReport(request, env, clock, readOwnerCurrentSnapshot);
}

export async function handleStockReport(
  request,
  env,
  clock = Date.now,
  readOwnerSnapshot,
) {
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const data = await readReport(request, env, clock, readOwnerSnapshot);
  return request.method === "HEAD"
    ? new Response(null, { status: data.status, headers: data.headers })
    : data;
}

async function readReport(request, env, clock, readOwnerSnapshot) {
  const symbol =
    new URL(request.url).searchParams.get("symbol")?.trim().toUpperCase() ||
    "APH";
  if (!/^[A-Z][A-Z0-9.-]{0,19}$/.test(symbol))
    return json({ error: "Enter a valid stock ticker." }, 400);
  const db = env.DB;
  if (!db?.prepare)
    return json({ error: "The Warehouse is unavailable." }, 503);
  const now = clock();
  const cutoff = new Date(now).toISOString().slice(0, 10);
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

    const [stockHistory, quarantine, review, publication] = await Promise.all([
      storedHistory(store, symbol, cutoff, issuer),
      readFundamentalQuarantine(db, symbol),
      // Only reviewed evidence enters the report. This route never acquires or publishes observations.
      store
        .read("stock-report:reviewed-earnings:v1:" + symbol)
        .catch(() => null),
      store.read(stockReportPublicationKey + symbol).catch(() => null),
    ]);
    const price = priceReport(stockHistory);
    const technical = await technicalReport(
      store,
      company,
      stockHistory,
      cutoff,
    );
    const issuerEvidence = stockReportIssuer(symbol, issuer);
    const bank =
      issuer === "19617" || /(?:^|\b)banks?\b/i.test(company.industry ?? "");
    const reviewed = {
      issuerEvidence,
      bank,
      ...reviewedEarnings(review?.data, symbol, issuer, cutoff),
      shareEvidence: retainedShareEvidence(symbol, issuer, cutoff),
    };
    let source = null;
    let state = quarantine ? "quarantined" : "unavailable";
    let financials = buildStockFinancials([], cutoff);
    let validatedStatements = [];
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
        validatedStatements = statements;
        financials = buildStockFinancials(statements, cutoff, reviewed);
        if (financials.quarters.length)
          financials.years = issuerReportYears(
            financials.years,
            issuerEvidence,
            cutoff,
            bank,
          );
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
    const gaapTrailing = trailing && {
      ...trailing,
      epsBasis: "GAAP",
      eps: trailing.values.gaapEps,
      epsAvailable: trailing.gaapEpsAvailable,
    };
    const forecast =
      state === "available" &&
      reviewed.currency === financials.latestIncome?.currency
        ? reviewed.forecast
        : null;
    const priceForEarnings =
      reviewed.pricePerShareBasisVerified &&
      price?.currency === financials.latestIncome?.currency
        ? price
        : null;
    const latestKnownAtClose =
      financials.latestIncome?.incomeAvailable &&
      financials.latestIncome?.incomeObserved &&
      financials.latestIncome.incomeAvailable < priceForEarnings?.date &&
      financials.latestIncome.incomeObserved < priceForEarnings?.date;
    const broadlyReviewedTrailing =
      (trailing?.epsBasis === "Adjusted" ||
        reviewed.gaapPerShareBasisVerified) &&
      trailing?.epsAvailable &&
      trailing.epsAvailable < priceForEarnings?.date;
    const reconciledClose =
      state === "available" && !broadlyReviewedTrailing
        ? retainedTrailingGaapClose(
            stockHistory,
            price?.currency,
            gaapTrailing,
            reviewed.shareEvidence,
            cutoff,
          )
        : undefined;
    const valuation = reportValuation({
      price: priceForEarnings?.close,
      trailingPrice: reconciledClose?.close ?? priceForEarnings?.close,
      trailing: broadlyReviewedTrailing
        ? trailing
        : reconciledClose
          ? gaapTrailing
          : null,
      forecast:
        latestKnownAtClose && forecast?.asOf < priceForEarnings?.date
          ? forecast
          : null,
      currentYear: year,
      latestQuarter: financials.latestIncome?.id,
    });

    if (reconciledClose && valuation[0].multiple != null)
      valuation[0].priceAsOf = reconciledClose.date;

    const context = {
      symbol,
      issuer,
      now,
      latestIncome: financials.latestIncome,
    };
    const ownerSnapshot =
      state === "available" && readOwnerSnapshot
        ? await readOwnerSnapshot(db, store, context)
        : null;
    const current =
      state === "available"
        ? ((ownerSnapshot &&
            currentStockReport(ownerSnapshot, {
              ...context,
              scope: "owner",
            })) ??
          currentStockReport(publication?.data, context))
        : null;
    const summary = reviewedCompany(reviewed.fundamentals, cutoff, price);
    if (state === "available") {
      const profile = await retainedProfile(store, symbol, issuer, cutoff);
      if (!summary.description && profile.description) {
        summary.description = profile.description;
        summary.descriptionAsOf = profile.descriptionAsOf;
      }
      if (
        !summary.description &&
        issuerEvidence?.description &&
        issuerEvidence.descriptionAsOf <= cutoff
      ) {
        summary.description = issuerEvidence.description;
        summary.descriptionAsOf = issuerEvidence.descriptionAsOf;
        summary.descriptionSource = "Issuer filing";
      }
      if (summary.beta == null && profile.beta != null) {
        summary.beta = profile.beta;
        summary.betaAsOf = profile.betaAsOf;
      }
      if (summary.marketCap == null) {
        Object.assign(
          summary,
          retainedMarketCap(validatedStatements, symbol, issuer, cutoff),
        );
      } else {
        summary.marketCapAsOf = summary.asOf;
      }
    }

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
      ...(current?.quote && { quote: current.quote }),
      ...(state === "available" && bank && { bank: true }),
      technical,
      summary: { ...summary, ...current?.summary },
      momentum:
        state === "available"
          ? momentumHistory(reviewed.excelMomentum, cutoff)
          : [],
      valuationHistory:
        state === "available" &&
        reviewed.pricePerShareBasisVerified &&
        price &&
        price.currency === reviewed.currency
          ? historicalValuations(
              price.history,
              validatedStatements,
              reviewed,
              price.currency,
            )
          : [],
      estimates: addForecastGrowth(
        current?.estimates ??
        estimateStatements(
          forecast,
          financials.latestIncome?.currency,
          financials.latestIncome,
        ), financials,
      ),
      financials,
      fiscalYearEnd: financials.years[0]?.date ?? null,
      source,
      state,
      valuation: current ? [valuation[0], ...current.valuation] : valuation,
      ...(current?.indicativeValuation.length && {
        indicativeValuation: current.indicativeValuation,
      }),
      ...(current?.forwardConsensusValuation.length && {
        forwardConsensusValuation: current.forwardConsensusValuation,
      }),
    });
  } catch {
    return json({ error: "The Warehouse could not load this report." }, 503);
  }
}
