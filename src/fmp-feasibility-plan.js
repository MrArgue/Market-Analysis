import { validDate } from "./technical.js";

const fields = Object.freeze({
  profile: [
    "symbol",
    "cik",
    "exchange",
    "exchangeShortName",
    "isin",
    "cusip",
    "marketCap",
    "beta",
    "lastDividend",
  ],
  earnings: [
    "symbol",
    "date",
    "epsActual",
    "epsEstimated",
    "revenueActual",
    "revenueEstimated",
    "lastUpdated",
  ],
  "income-statement": [
    "symbol",
    "date",
    "period",
    "cik",
    "reportedCurrency",
    "revenue",
    "netIncome",
    "epsDiluted",
    "epsdiluted",
    "weightedAverageShsOutDil",
    "filingDate",
    "acceptedDate",
  ],
  "cash-flow-statement": [
    "symbol",
    "date",
    "period",
    "cik",
    "reportedCurrency",
    "netCashUsedForInvestingActivities",
    "netCashUsedForInvestingActivites",
    "dividendsPaid",
    "netDividendsPaid",
    "commonStockRepurchased",
  ],
  "analyst-estimates": [
    "symbol",
    "date",
    "epsAvg",
    "epsLow",
    "epsHigh",
    "numAnalystsEps",
    "revenueAvg",
    "numAnalystsRevenue",
  ],
  "enterprise-values": [
    "symbol",
    "date",
    "stockPrice",
    "numberOfShares",
    "marketCapitalization",
    "enterpriseValue",
  ],
  "historical-market-capitalization": ["symbol", "date", "marketCap"],
  "historical-price-eod/non-split-adjusted": [
    "symbol",
    "date",
    "open",
    "high",
    "low",
    "close",
    "volume",
    "adjClose",
  ],
});
const dated = [
  "historical-market-capitalization",
  "historical-price-eod/non-split-adjusted",
];
const fiscal = [
  "income-statement",
  "cash-flow-statement",
  "analyst-estimates",
  "enterprise-values",
];
const stockReport = "stock-report-assessment-v1";
const stockUniverse = new Set(["APH", "AAPL", "JPM", "XOM", "AMZN"]);
const encoder = new TextEncoder();

function exactKeys(value, keys) {
  return (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => keys.includes(key))
  );
}

export async function feasibilityPlan(env) {
  const raw = env.FMP_FEASIBILITY_MANIFEST;
  const approval = env.FMP_FEASIBILITY_APPROVAL_SHA256;
  if (
    typeof raw !== "string" ||
    raw.length > 65536 ||
    !/^[a-f0-9]{64}$/.test(approval ?? "")
  )
    return null;
  const bytes = encoder.encode(raw);
  if (bytes.length > 65536) return null;
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const digest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== approval) return null;
  let plan;
  try {
    plan = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !exactKeys(plan, [
      "id",
      "expiresAt",
      "initialCeiling",
      "retryCeiling",
      "slots",
    ]) ||
    typeof plan.id !== "string" ||
    !/^[a-z][a-z0-9-]{0,63}$/.test(plan.id) ||
    !Number.isSafeInteger(plan.expiresAt) ||
    !Number.isSafeInteger(plan.initialCeiling) ||
    !Number.isSafeInteger(plan.retryCeiling) ||
    plan.initialCeiling < 1 ||
    plan.initialCeiling > 250 ||
    plan.retryCeiling < 0 ||
    plan.retryCeiling > plan.initialCeiling ||
    !Array.isArray(plan.slots) ||
    plan.slots.length < 1 ||
    plan.slots.length > plan.initialCeiling
  )
    return null;
  if (
    plan.id.startsWith("stock-report") &&
    (plan.id !== stockReport ||
      plan.initialCeiling !== 100 ||
      plan.retryCeiling !== 0)
  )
    return null;
  const seen = new Set();
  for (const slot of plan.slots) {
    if (
      !exactKeys(slot, [
        "symbol",
        "endpoint",
        "period",
        "from",
        "to",
        "limit",
        "fields",
        "retry",
      ]) ||
      typeof slot.endpoint !== "string" ||
      !Object.hasOwn(fields, slot.endpoint) ||
      typeof slot.symbol !== "string" ||
      !/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(slot.symbol) ||
      (plan.id === stockReport && !stockUniverse.has(slot.symbol)) ||
      !Number.isSafeInteger(slot.limit) ||
      slot.limit < 1 ||
      slot.limit > 100 ||
      typeof slot.retry !== "boolean" ||
      (slot.retry && !plan.retryCeiling) ||
      !Array.isArray(slot.fields) ||
      !slot.fields.length ||
      slot.fields.length !== new Set(slot.fields).size ||
      !slot.fields.every((field) => fields[slot.endpoint].includes(field))
    )
      return null;
    if (
      fiscal.includes(slot.endpoint)
        ? !["annual", "quarter"].includes(slot.period)
        : slot.period !== undefined
    )
      return null;
    if (dated.includes(slot.endpoint)) {
      if (
        !validDate(slot.from) ||
        !validDate(slot.to) ||
        slot.from > slot.to ||
        Date.parse(slot.to) - Date.parse(slot.from) > 366 * 86400000
      )
        return null;
    } else if (slot.from !== undefined || slot.to !== undefined) return null;
    // Account for one initial transmission per distinct endpoint and parameter set.
    const key = JSON.stringify([
      slot.endpoint,
      slot.symbol,
      slot.period,
      slot.from,
      slot.to,
      slot.limit,
    ]);
    if (seen.has(key)) return null;
    seen.add(key);
  }
  return { ...plan, raw, digest };
}
