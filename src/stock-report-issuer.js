import evidence from "./stock-report-issuer-evidence.json" with { type: "json" };
import { normalizedCompanyId } from "./company-identity-audit.js";

const bankFields = [
  "costOfRevenue",
  "grossProfit",
  "grossMargin",
  "operatingMargin",
  "interestExpense",
  "ebitda",
  "roic",
  "freeCashFlow",
  "fcfMargin",
  "netDebt",
];
const positive = (n) => Number.isFinite(n) && n > 0;
const change = (a, b) =>
  Number.isFinite(a) && positive(b) ? (a - b) / b : null;

export function stockReportIssuer(symbol, issuer) {
  const entry = Object.hasOwn(evidence, symbol) ? evidence[symbol] : null;
  return entry?.issuer === issuer ? entry : null;
}

export function issuerQuarter(entry, income, cutoff) {
  const match = entry?.quarters?.[income?.period_end];
  if (
    !match ||
    income.kind !== "income" ||
    income.fiscal_quarter !== match.id ||
    normalizedCompanyId(income.payload.cik) !== entry.issuer ||
    income.payload.reportedCurrency !== "USD" ||
    match.available > cutoff ||
    (entry.split && entry.split.date > cutoff) ||
    (income.payload.epsDiluted ?? income.payload.epsdiluted) !== match.gaap
  )
    return null;
  return match;
}

export function applyBankStatementFields(values) {
  for (const field of bankFields) values[field] = null;
}

export function issuerReportYears(derived, entry, cutoff, bank) {
  const annuals =
    entry?.annuals?.filter((year) => year.available <= cutoff) ?? [];
  const years = new Map(
    derived.map((row) => [row.fiscalYear, { ...row, annualBasis: "Derived" }]),
  );
  for (const filed of annuals) {
    const values = { ...filed.values };
    const split = entry.split?.date <= cutoff ? entry.split.factor : 1;
    for (const field of ["gaapEps", "adjustedEps"])
      if (Number.isFinite(values[field])) values[field] /= split;
    if (Number.isFinite(values.weightedAverageShsOutDil))
      values.weightedAverageShsOutDil *= split;
    if (bank) applyBankStatementFields(values);
    years.set(filed.year, {
      fiscalYear: filed.year,
      id: filed.year * 4 + 3,
      quarter: 4,
      date: filed.date,
      currency: "USD",
      values,
      annualBasis: "Reported",
      annualAvailable: filed.available,
      annualSource: entry.annualSource,
      ...(split !== 1
        ? {
            annualShareBasis: "Split-adjusted",
            reportedGaapEps: filed.values.gaapEps,
          }
        : {}),
    });
  }
  for (const row of years.values()) {
    if (row.annualBasis !== "Reported") continue;
    const prior = years.get(row.fiscalYear - 1);
    if (prior?.annualBasis !== "Reported") continue;
    row.values.revenueGrowth = change(row.values.revenue, prior.values.revenue);
    row.values.gaapEpsGrowth = change(row.values.gaapEps, prior.values.gaapEps);
    row.values.adjustedEpsGrowth = change(
      row.values.adjustedEps,
      prior.values.adjustedEps,
    );
  }
  return [...years.values()].sort((a, b) => b.fiscalYear - a.fiscalYear);
}
