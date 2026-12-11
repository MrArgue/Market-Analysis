import {currentFinancialStatements} from './current-financial-reader.js';
import {
  storedResearchCompanies,
  isCurrentFinancialCandidate,
  matchesCurrentFinancialIssuer,
  prepareStatements,
} from "./fundamental-data.js";
import { validDate } from "./technical.js";
import { normalizedCompanyId } from "./company-identity-audit.js";
import { factorSnapshot, validateFactorConfig } from "./factor-research.js";
import { readFundamentalQuarantine } from "./fundamental-quarantine.js";
import { metricLibrary, factorLibraryVersion } from "./financial-metrics.js";
export const publicMetricDefinitions = () =>
  Object.values(metricLibrary).map(({ calculate, ...m }) => m);
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
export async function handleFinancialFactor(request, env, clock = Date.now) {
  const reply = (body, status = 200) =>
    Response.json(body, { status, headers });
  if (request.method !== "GET") return reply({ error: "GET required" }, 405);
  const q = new URL(request.url).searchParams;
  if (
    [...q.keys()].some(
      (k) => !["symbol", "metric", "operations", "asOf", "format"].includes(k),
    )
  )
    return reply({ error: "Unknown setting" }, 400);
  if (!q.has("symbol"))
    return reply({
      version: factorLibraryVersion,
      metrics: publicMetricDefinitions(),
      companies: storedResearchCompanies,
    });
  const today = new Date(clock()).toISOString().slice(0, 10);
  const symbol = q.get("symbol").trim().toUpperCase();
  const cutoff = q.get("asOf") ?? today;
  const established = Object.hasOwn(storedResearchCompanies, symbol);
  if (!established && (cutoff !== today || !isCurrentFinancialCandidate(symbol)))
    return reply({ error: "Use a stored research company" }, 404);
  let definition;
  try {
    if (
      !validDate(cutoff) ||
      cutoff > new Date(clock()).toISOString().slice(0, 10)
    )
      throw Error();
    if ((q.get("operations") ?? "").length > 1000) throw Error();
    definition = {
      id: "preview",
      metric: q.get("metric") ?? "roic_pretax",
      operations: JSON.parse(q.get("operations") ?? "[]"),
    };
    validateFactorConfig({ factors: [definition] });
    if (![null, "csv"].includes(q.get("format"))) throw Error();
  } catch {
    return reply(
      { error: "Invalid metric, prior-only transformation or date" },
      400,
    );
  }
  if (!env.DB?.prepare)
    return reply({ error: "Stored financial statements unavailable" }, 503);
  try {
    const quarantine = await readFundamentalQuarantine(env.DB, symbol);
    if (quarantine && !established) return reply({ error: "Use a stored research company" }, 404);
    if (quarantine)
      return reply(
        {
          symbol,
          state: "quarantined",
          error:
            "Fundamental dataset quarantined: unverified parent/subsidiary reporting scope.",
        },
        409,
      );
    const company=await env.DB.prepare('SELECT cik FROM fundamental_companies WHERE symbol=?').bind(symbol).first();
    if (!established && !matchesCurrentFinancialIssuer(symbol, company)) return reply({ error: 'Ticker has no matching validated issuer' }, 404);
    const stored = await env.DB.prepare(
      "SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at, revision",
    )
      .bind(symbol)
      .all();
    if (!established) {
      const issuer = normalizedCompanyId(company.cik);
      const core = stored.results.filter(row => ['income','balance','cash'].includes(row.kind));
      const dated = core.filter(row => validDate(row.available_date) && row.available_date <= cutoff &&
        validDate(row.period_end) && row.period_end <= row.available_date);
      const reportedId = row => normalizedCompanyId(JSON.parse(row.payload)?.cik);
      if (core.some(row => {
        const reported = reportedId(row);
        return reported && reported !== issuer;
      })) return reply({ error: 'Stored statement issuer mismatch' }, 409);
      if (!dated.some(row => reportedId(row) === issuer)) {
        return reply({ error: 'Ticker has no eligible dated financial statements' }, 404);
      }
    }
    const current=await currentFinancialStatements({env,symbol,company,baseline:stored.results,cutoff,mode:cutoff===today?'current':'historical',methodology:factorLibraryVersion+JSON.stringify(definition)});
    const result = factorSnapshot(
      prepareStatements(current.rows),
      definition,
      cutoff,
    );
    if (q.get("format") === "csv") {
      const columns = [
        "symbol",
        "version",
        "cutoff",
        "dataVintage",
        "definition",
        "fiscalQuarter",
        "periodEnd",
        "available",
        "metric",
        "unit",
        "value",
        "baseValue",
        "flags",
        "trace",
      ];
      const quote = (v) =>
        '"' +
        String(
          typeof v === "object" ? JSON.stringify(v) : (v ?? ""),
        ).replaceAll('"', '""') +
        '"';
      return new Response(
        [
          columns.map(quote).join(","),
          ...result.history.map((row) =>
            columns
              .map((k) =>
                quote(
                  {
                    symbol,
                    version: result.version,
                    cutoff,
                    dataVintage: current.source,
                    definition,
                    ...row,
                  }[k],
                ),
              )
              .join(","),
          ),
        ].join("\r\n"),
        {
          headers: {
            ...headers,
            "X-Data-Vintage": current.source,
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition":
              'attachment; filename="' + symbol + '-financial-factor.csv"',
          },
        },
      );
    }
    return reply({
      ...result,
      freshness:{...current,rows:undefined},
      symbol,
      metric: publicMetricDefinitions().find((m) => m.id === definition.metric),
      snapshotNotice:
        "History recalculated using statements available by this single cutoff. Historical monthly research independently re-evaluates each formation date. No original-vintage guarantee.",
      sourceInputs: result.current?.inputs ?? [],
      providerRequests: 0,
    });
  } catch {
    return reply({ error: "Stored factor calculation unavailable" }, 503);
  }
}
