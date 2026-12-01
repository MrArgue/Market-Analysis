import { normalizedCompanyId } from "./company-identity-audit.js";

// An explicit DENY/quarantine case, never an identity alias or data acceptance.
// All other identity conflicts continue through the existing global stop.
export function reviewedFundamentalIssue(symbol, endpoint, expectedId, rows) {
  if (
    symbol !== "PEG" ||
    endpoint !== "income-statement" ||
    expectedId !== "788784"
  )
    return null;
  const conflicts = rows.filter(
    (r) => normalizedCompanyId(r.cik) !== expectedId,
  );
  if (
    !conflicts.length ||
    rows.some((r) => r.symbol !== symbol) ||
    conflicts.some(
      (r) => normalizedCompanyId(r.cik) !== "81033" || r.date !== "2026-09-30",
    )
  )
    return null;
  return {
    rule: "unverified_parent_subsidiary_reporting_scope",
    dates: ["2026-09-30"],
    expectedCompanyId: "788784",
    reportedCompanyId: "81033",
    invalidObservations: conflicts.length,
    reference:
      "https://www.sec.gov/Archives/edgar/data/81033/000119312526443789/0001193125-26-443789-index.htm",
    resolution:
      "Unresolved parent/subsidiary source scope; all financial metrics and dependent studies excluded. Original receipts retained; no issuer alias accepted.",
  };
}
export const fundamentalQuarantineKey = (symbol) =>
  "fundamental-milestone-250-queue-v1:quarantine:fundamentals:" + symbol;
export async function readFundamentalQuarantine(db, symbol) {
  if (symbol !== "PEG") return null;
  const row = await db
    .prepare("SELECT payload FROM market_history_cache WHERE cache_key=?")
    .bind(fundamentalQuarantineKey(symbol))
    .first();
  if (!row) return null;
  const q = JSON.parse(row.payload);
  if (
    q.symbol !== symbol ||
    q.dataset !== "fundamental-statements" ||
    q.status !== "quarantined"
  )
    throw Error("Invalid fundamental quarantine checkpoint");
  return q;
}
export function eligibleFundamentalCompanies(input) {
  const quarantines = input.fundamentalQuarantines ?? [];
  if (!Array.isArray(quarantines))
    throw Error("Invalid fundamental quarantine metadata");
  for (const q of quarantines)
    if (
      q.status !== "quarantined" ||
      q.dataset !== "fundamental-statements" ||
      !input.companies.some((c) => c.symbol === q.symbol)
    )
      throw Error("Invalid fundamental quarantine identity");
  return input.companies.map((c) =>
    quarantines.some((q) => q.symbol === c.symbol)
      ? { ...c, statements: [] }
      : c,
  );
}
