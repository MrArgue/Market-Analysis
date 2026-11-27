// Comparison settings are read-only: published v1 rows are never overwritten.
export const comparisonMethodology = "fumo-research-v2";
export function normalizationOptions(input = {}) {
  const years = Number(input.years ?? 20);
  const cap = Number(input.cap ?? 2);
  const mode = input.mode ?? "rolling";
  const anchor = input.anchor ?? "2011-09-01";
  if (
    ![5, 10, 15, 20].includes(years) ||
    !["rolling", "expanding"].includes(mode) ||
    !Number.isFinite(cap) ||
    cap <= 0 ||
    cap > 10 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(anchor) ||
    !Number.isFinite(Date.parse(anchor)) ||
    new Date(anchor).toISOString().slice(0, 10) !== anchor ||
    anchor < "1900-01-01" ||
    anchor > "2200-12-31" ||
    !["provider-quarterly", "ttm-net-income-proxy-v1", "ttm-nopat-v1"].includes(
      input.roic ?? "provider-quarterly",
    ) ||
    (input.includeCurrent !== undefined &&
      typeof input.includeCurrent !== "boolean")
  )
    throw new Error("Invalid methodology settings.");
  return {
    mode,
    years,
    anchor,
    includeCurrent: input.includeCurrent ?? false,
    cap,
    roic: input.roic ?? "provider-quarterly",
  };
}
const finite = Number.isFinite;
export function candidateRoic(q, statement) {
  const flags = [];
  const incomes = Array.from({ length: 4 }, (_, i) =>
    statement(q - i, "income"),
  );
  const balances = Array.from({ length: 5 }, (_, i) =>
    statement(q - 4 + i, "balance"),
  );
  const currency = incomes[0]?.payload.reportedCurrency;
  if (
    !currency ||
    [...incomes, ...balances].some(
      (r) => r?.payload.reportedCurrency !== currency,
    )
  )
    flags.push("missing_or_mixed_currency");
  function sum(field) {
    const values = incomes.map((r) => r?.payload[field]);
    return values.every(finite) ? values.reduce((a, b) => a + b, 0) : null;
  }
  const operatingIncome = sum("operatingIncome"),
    tax = sum("incomeTaxExpense"),
    pretax = sum("incomeBeforeTax"),
    netIncome = sum("netIncome");
  const rate = finite(tax) && pretax > 0 ? tax / pretax : null;
  if (rate === null || rate < 0 || rate > 1)
    flags.push("invalid_ttm_effective_tax_rate");
  const capitals = balances.map((r) => {
    const p = r?.payload;
    const fields = [
      "totalStockholdersEquity",
      "totalDebt",
      "cashAndCashEquivalents",
    ];
    return p && fields.every((k) => finite(p[k]))
      ? p.totalStockholdersEquity + p.totalDebt - p.cashAndCashEquivalents
      : null;
  });
  const averageCapital = capitals.every(finite)
    ? capitals.reduce((a, b) => a + b, 0) / 5
    : null;
  if (!(averageCapital > 0))
    flags.push("missing_or_nonpositive_average_invested_capital");
  if (!finite(operatingIncome)) flags.push("incomplete_ttm_operating_income");
  const nopat =
    finite(operatingIncome) && finite(rate)
      ? operatingIncome * (1 - rate)
      : null;
  const currentIncome = incomes[0]?.payload;
  const currentBalance = balances.at(-1)?.payload;
  const providerFields = [
    "totalEquity",
    "totalNonCurrentLiabilities",
    "shortTermDebt",
    "capitalLeaseObligationsCurrent",
  ];
  const providerCapital =
    currentBalance && providerFields.every((k) => finite(currentBalance[k]))
      ? providerFields.reduce((sum, k) => sum + currentBalance[k], 0)
      : null;
  const quarterlyTaxRate =
    currentIncome?.incomeBeforeTax > 0 &&
    finite(currentIncome?.incomeTaxExpense)
      ? currentIncome.incomeTaxExpense / currentIncome.incomeBeforeTax
      : null;
  const providerQuarterlyReconstructed =
    providerCapital > 0 &&
    finite(currentIncome?.operatingIncome) &&
    finite(quarterlyTaxRate)
      ? (currentIncome.operatingIncome * (1 - quarterlyTaxRate)) /
        providerCapital
      : null;
  return {
    providerQuarterly: finite(
      statement(q, "metrics")?.payload.returnOnInvestedCapital,
    )
      ? statement(q, "metrics").payload.returnOnInvestedCapital
      : null,
    providerCapital,
    providerQuarterlyReconstructed,
    netIncome,
    netIncomeProxy:
      finite(netIncome) &&
      averageCapital > 0 &&
      !flags.includes("missing_or_mixed_currency")
        ? netIncome / averageCapital
        : null,
    investedCapitalQuarters: capitals,
    method: "ttm-nopat-v1",
    value: flags.length ? null : nopat / averageCapital,
    operatingIncome,
    tax,
    pretax,
    taxRate: rate,
    nopat,
    beginningCapital: capitals[0],
    endingCapital: capitals.at(-1),
    averageCapital,
    flags,
  };
}
export function interestFlags(q, statement) {
  const flags = new Set(
    Array.from({ length: 4 }, (_, i) =>
      statementIssues(statement(q - i, "income")),
    ).flat(),
  );
  const rows = Array.from(
    { length: 4 },
    (_, i) => statement(q - i, "income")?.payload,
  );
  for (const p of rows) {
    if (!p) {
      flags.add("missing_interest_quarter");
      continue;
    }
    if (!finite(p.interestExpense) && !finite(p.verifiedInterestExpense))
      flags.add("missing_interest_expense");
    if (p.interestExpense === 0 && p.verifiedInterestExpense !== 0)
      flags.add("provider_reported_zero_interest_unverified");
    if (p.interestExpense < 0) flags.add("provider_negative_interest_expense");
    if (!finite(p.ebit)) flags.add("missing_ebit");
  }
  if (
    rows.every((p) => finite(p?.ebit)) &&
    rows.reduce((sum, p) => sum + p.ebit, 0) <= 0
  )
    flags.add("nonpositive_ttm_ebit");
  return [...flags];
}

// Each stored revision is exported with its original field name and metadata.
// No provider response bodies, credentials, or arbitrary text fields are exposed.
export function auditRows(statements) {
  const fields = {
    income: [
      "revenue",
      "operatingIncome",
      "ebit",
      "incomeBeforeTax",
      "incomeTaxExpense",
      "netIncome",
      "netIncomeFromContinuingOperations",
      "netIncomeToCommon",
      "interestExpense",
      "verifiedInterestExpense",
    ],
    cash: ["operatingCashFlow", "netCashProvidedByOperatingActivities"],
    balance: [
      "totalStockholdersEquity",
      "totalEquity",
      "totalDebt",
      "shortTermDebt",
      "longTermDebt",
      "cashAndCashEquivalents",
      "cashAndShortTermInvestments",
      "shortTermInvestments",
      "goodwill",
      "intangibleAssets",
      "goodwillAndIntangibleAssets",
      "minorityInterest",
      "totalNonCurrentLiabilities",
      "capitalLeaseObligationsCurrent",
    ],
    metrics: ["returnOnInvestedCapital", "investedCapital", "taxBurden"],
  };
  return statements.flatMap((row) =>
    (fields[row.kind] ?? []).map((field) => ({
      symbol: row.symbol,
      kind: row.kind,
      fiscalQuarter: row.fiscal_quarter,
      periodEnd: row.period_end,
      availability: row.available_date,
      filingDate: row.filing_date,
      acceptedAt: row.accepted_at,
      observedAt: row.observed_at,
      revision: row.revision,
      source: row.source,
      providerAvailability: row.provider_available_date,
      availabilityBasis:
        row.kind === "metrics"
          ? "inferred_from_statements"
          : row.available_date !== row.provider_available_date
            ? "effective_revision_or_filing_date"
            : "provider_filing_date",
      filingReference: statementIssues(row).length
        ? row.symbol === "APH"
          ? row.period_end === "2010-03-31"
            ? "https://www.sec.gov/Archives/edgar/data/820313/000110465910026341/a10-5737_110q.htm"
            : "https://s21.q4cdn.com/564806605/files/doc_financials/2010/q2/10Q-2010-Q2.pdf"
          : "https://corporate.exxonmobil.com/news/news-releases/2026/0130-exxonmobil-announces-2025-results"
        : null,
      field,
      value: finite(row.payload[field]) ? row.payload[field] : null,
      units:
        row.kind === "metrics" && field !== "investedCapital"
          ? "fraction"
          : (row.payload.reportedCurrency ?? "unknown_currency"),
      fieldOrigin:
        field === "verifiedInterestExpense"
          ? "derived_positive_interest_guard"
          : field === "ebit"
            ? "provider_or_pretax_plus_verified_interest_fallback"
            : "provider",
      periodBasis:
        row.kind === "balance"
          ? "instant"
          : row.kind === "metrics"
            ? "provider_quarterly"
            : "provider_standardized_quarter",
      flags: [
        ...statementIssues(row),
        ...(!finite(row.payload[field]) ? ["missing_field"] : []),
        ...(row.payload[field] === 0 ? ["provider_reported_zero"] : []),
        ...(!row.available_date ? ["availability_unverified"] : []),
        "potential_restatement_bias",
        "original_vintage_unverified",
      ].join("|"),
    })),
  );
}

export function statementIssues(row) {
  if (
    row?.symbol === "APH" &&
    row.kind === "cash" &&
    ((row.period_end === "2010-03-31" &&
      row.payload?.operatingCashFlow === 113843000) ||
      (row.period_end === "2010-06-30" &&
        row.payload?.operatingCashFlow === 22028000))
  )
    return ["filing_cfo_quarter_allocation_discrepancy_82m"];
  if (
    row?.symbol === "XOM" &&
    row.kind === "income" &&
    row.period_end === "2025-12-31" &&
    row.payload?.interestExpense === -80000000
  )
    return ["filing_interest_discrepancy_reported_163m"];
  return [];
}
