import { metricValue, statementIndex } from "./financial-metrics.js";
import { fiscalQuarter } from "./fundamental-math.js";
import { reviewedGaapObservation } from "./stock-report-retained.js";
import {
  applyBankStatementFields,
  issuerQuarter,
} from "./stock-report-issuer.js";
import { validDate } from "./technical.js";

export const statementGroups = {
  "Income statement": [
    ["revenue", "Revenue"],
    ["revenueGrowth", "Revenue growth (YoY)", "percent"],
    ["costOfRevenue", "Cost of revenue"],
    ["grossProfit", "Gross profit"],
    ["operatingExpenses", "Operating expenses"],
    ["operatingIncome", "Operating income"],
    ["interestExpense", "Verified interest expense"],
    ["ebitda", "Reported EBITDA"],
    ["incomeBeforeTax", "Pretax income"],
    ["netIncome", "Net income"],
    ["adjustedEps", "Adjusted diluted EPS", "eps"],
    ["gaapEps", "GAAP diluted EPS", "eps"],
    ["adjustedEpsGrowth", "Adjusted EPS growth (YoY)", "percent"],
    ["gaapEpsGrowth", "GAAP EPS growth (YoY)", "percent"],
    ["weightedAverageShsOutDil", "Diluted weighted-average shares", "shares"],
    ["grossMargin", "Gross margin", "percent"],
    ["operatingMargin", "Operating margin", "percent"],
  ],
  "Balance sheet": [
    ["cashAndCashEquivalents", "Cash and equivalents"],
    ["inventory", "Inventory"],
    ["netReceivables", "Net receivables"],
    ["totalCurrentAssets", "Current assets"],
    ["goodwillAndIntangibleAssets", "Goodwill and intangible assets"],
    ["totalAssets", "Total assets"],
    ["totalCurrentLiabilities", "Current liabilities"],
    ["longTermDebt", "Long-term debt"],
    ["totalLiabilities", "Total liabilities"],
    ["totalDebt", "Total debt"],
    ["netDebt", "Net debt"],
    ["roic", "ROIC (TTM NOPAT)", "percent"],
    ["totalStockholdersEquity", "Stockholders’ equity"],
  ],
  "Cash flow statement": [
    ["operatingCashFlow", "Operating cash flow"],
    ["capitalExpenditure", "Capital expenditure"],
    ["freeCashFlow", "Free cash flow"],
    ["fcfMargin", "Free cash flow margin", "percent"],
    ["depreciationAndAmortization", "Depreciation and amortization"],
    ["investingCash", "Net investing cash flow"],
    ["financingCash", "Net financing cash flow"],
    ["acquisitionsNet", "Net acquisitions cash flow"],
    ["commonStockRepurchased", "Common stock repurchases"],
    ["dividendsPaid", "Dividends paid"],
  ],
};

export const trendDefinitions = [
  [
    "TTM revenue and quarterly growth",
    [
      ["revenueTtm", "Revenue (TTM)", "currency", "left", "bar"],
      ["revenueGrowth", "Revenue growth (YoY)", "percent"],
    ],
  ],
  [
    "Margin history",
    [
      ["grossMargin", "Gross margin", "percent"],
      ["operatingMargin", "Operating margin", "percent"],
    ],
  ],
  [
    "Diluted earnings per share",
    [
      ["adjustedEpsTtm", "Adjusted EPS (TTM)", "eps"],
      ["adjustedEps", "Adjusted EPS (quarter)", "eps"],
      ["gaapEpsTtm", "GAAP EPS (TTM)", "eps", "left", "dash"],
      ["gaapEps", "GAAP EPS (quarter)", "eps", "left", "dash"],
    ],
  ],
  [
    "Cash flow trends (TTM)",
    [
      ["ocf_ttm", "Operating", "currency"],
      ["investingTtm", "Investing", "currency"],
      ["financingTtm", "Financing", "currency"],
    ],
  ],
  [
    "Free cash flow and capital expenditure (TTM)",
    [
      ["fcf_ttm", "Free cash flow", "currency"],
      ["capexTtm", "Capital expenditure (outlay)", "currency", "left", "bar"],
    ],
  ],
  [
    "Debt burden and interest coverage",
    [
      ["debtEquity", "Debt / equity", "multiple"],
      ["interestCoverage", "EBIT / interest", "multiple", "right"],
    ],
  ],
  [
    "Receivables as a share of revenue",
    [["receivablesRevenue", "Net receivables / quarterly revenue", "percent"]],
  ],
  [
    "Goodwill and intangibles growth",
    [["goodwillGrowth", "Quarterly growth (YoY)", "percent"]],
  ],
  [
    "Net divestitures and acquisitions",
    [
      [
        "deals",
        "Net acquisition/divestiture cash flow (quarter)",
        "currency",
        "left",
        "bar",
      ],
      ["dealsTtm", "Net acquisition/divestiture cash flow (TTM)", "currency"],
    ],
  ],
];

const finite = Number.isFinite;
const sameCurrency = (rows) => {
  const currency = rows[0]?.currency;
  return currency && rows.every((row) => row.currency === currency)
    ? currency
    : null;
};
const pick = (row, fields) =>
  Object.fromEntries(
    fields.map(([field]) => [field, finite(row?.[field]) ? row[field] : null]),
  );
const sum = (values) =>
  values.length && values.every(finite)
    ? values.reduce((total, value) => total + value, 0)
    : null;
const per = (price, eps) =>
  finite(price) && price > 0 && finite(eps) && eps > 0 ? price / eps : null;
const divide = (n, d) => (finite(n) && finite(d) && d > 0 ? n / d : null);
const subtract = (a, b) => (finite(a) && finite(b) ? a - b : null);
const mappedCashFlow = (...values) => {
  const observed = values.filter(finite);
  return observed.length && observed.every((value) => value === observed[0])
    ? observed[0]
    : null;
};
const grow = (n, d) => divide(finite(n) && finite(d) ? n - d : null, d);

export function addForecastGrowth(estimates, financials) {
  const compare = (forecasts, actuals, key, offset) => {
    const actualByPeriod = new Map(actuals.map((row) => [row[key], row]));
    const estimateByPeriod = new Map(forecasts.map((row) => [row[key], row]));
    return forecasts.map((row) => {
      const priorPeriod = row[key] - offset;
      const actual = actualByPeriod.get(priorPeriod);
      const prior = actual ?? estimateByPeriod.get(priorPeriod);
      const revenueGrowth = prior && row.currency === prior.currency
        ? grow(row.values.revenue, prior.values.revenue) : null;
      const adjustedEpsGrowth =
        actual &&
        row.currency === actual.currency &&
        row.adjustmentDefinition &&
        row.adjustmentDefinition === actual.adjustmentDefinition &&
        row.adjustedShareBasis &&
        row.adjustedShareBasis === actual.adjustedShareBasis
          ? grow(row.values.adjustedEps, actual.values.adjustedEps)
          : null;
      return {
        ...row,
        revenueGrowthPrior: revenueGrowth === null ? null : prior.date,
        revenueGrowthPriorEstimated: revenueGrowth !== null && prior.estimate === true,
        adjustedEpsGrowthPrior: adjustedEpsGrowth === null ? null : actual.date,
        values: { ...row.values, revenueGrowth, adjustedEpsGrowth },
      };
    });
  };
  return {
    quarters: compare(estimates.quarters, financials.quarters, "id", 4),
    years: compare(estimates.years, financials.years, "fiscalYear", 1),
  };
}

// The vetted input contract uses exact fiscal-quarter IDs and explicitly
// reviewed, compatible per-share bases. Generic FMP earnings actuals are excluded.
export function reportValuation({
  price,
  trailingPrice = price,
  trailing,
  forecast,
  currentYear,
  latestQuarter,
}) {
  const quarterEps = Array.from(
    { length: 4 },
    (_, i) => forecast?.quarters?.[latestQuarter + i + 1],
  );
  const denominators = [
    ["Trailing", trailing?.epsBasis, trailing?.eps],
    ["Forward 4Q", forecast?.basis, sum(quarterEps)],
    ["Current fiscal year", forecast?.basis, forecast?.years?.[currentYear]],
    ["Next fiscal year", forecast?.basis, forecast?.years?.[currentYear + 1]],
  ];
  return denominators.map(([label, basis, eps], i) => ({
    label,
    basis: finite(eps) ? (basis ?? null) : null,
    eps: finite(eps) ? eps : null,
    multiple: per(i === 0 ? trailingPrice : price, eps),
    fiscalYear: i >= 2 && currentYear ? currentYear + i - 2 : null,
  }));
}

export function buildStockFinancials(statements, cutoff, reviewed = {}) {
  const eligible = statements.filter(
    (row) =>
      Number.isInteger(row.fiscal_quarter) &&
      validDate(row.period_end) &&
      validDate(row.available_date) &&
      row.payload?.period !== "FY" &&
      row.period_end <= row.available_date &&
      row.available_date <= cutoff,
  );
  const index = statementIndex(eligible);
  const quarterIds = eligible
    .filter((row) => ["income", "balance", "cash"].includes(row.kind))
    .map((row) => row.fiscal_quarter);
  if (!quarterIds.length)
    return {
      quarters: [],
      years: [],
      trailing: null,
      latestIncome: null,
      growth: [],
    };
  const latestId = Math.max(...quarterIds);
  const quarters = Array.from(
    { length: Math.min(52, latestId - Math.min(...quarterIds) + 1) },
    (_, i) => {
      const id = latestId - i;
      const income = index.lookup(id, "income", cutoff);
      const anchor =
        income ??
        index.lookup(id, "balance", cutoff) ??
        index.lookup(id, "cash", cutoff);
      const currency = /^[A-Z]{3}$/.test(anchor?.payload.reportedCurrency ?? "")
        ? anchor.payload.reportedCurrency
        : null;
      const payload = (kind) => {
        const row = index.lookup(id, kind, cutoff);
        return currency &&
          row?.period_end === anchor.period_end &&
          row.payload.reportedCurrency === currency
          ? row.payload
          : null;
      };
      const earnings = payload("income");
      const fiscalYear = Math.floor(id / 4);
      const gaapEps = earnings?.epsDiluted ?? earnings?.epsdiluted;
      const issuerEvidence = issuerQuarter(
        reviewed.issuerEvidence,
        income,
        cutoff,
      );
      const adjustedEps = reviewed.adjusted?.[id];
      const qualifiedAdjusted =
        earnings && reviewed.currency === currency && finite(adjustedEps);
      const incomeValues = pick(earnings, statementGroups["Income statement"]);
      incomeValues.gaapEps = finite(gaapEps) ? gaapEps : null;
      incomeValues.adjustedEps = qualifiedAdjusted
        ? adjustedEps
        : (issuerEvidence?.adjusted ?? null);
      const metrics = Object.fromEntries(
        ["interest_verified", "roic_nopat"].map((key) => [
          key,
          currency ? metricValue(index, key, id, cutoff).value : null,
        ]),
      );
      incomeValues.interestExpense =
        finite(earnings?.verifiedInterestExpense) &&
        earnings.verifiedInterestExpense >= 0
          ? earnings.verifiedInterestExpense
          : null;
      incomeValues.grossMargin = divide(
        earnings?.grossProfit,
        earnings?.revenue,
      );
      incomeValues.operatingMargin = divide(
        earnings?.operatingIncome,
        earnings?.revenue,
      );
      const balance = payload("balance");
      const balanceValues = pick(balance, statementGroups["Balance sheet"]);
      balanceValues.netDebt = subtract(
        balance?.totalDebt,
        balance?.cashAndCashEquivalents,
      );
      balanceValues.roic = metrics.roic_nopat;
      const cash = payload("cash");
      const cashValues = pick(cash, statementGroups["Cash flow statement"]);
      cashValues.investingCash = mappedCashFlow(
        cash?.netCashProvidedByInvestingActivities,
        cash?.netCashUsedForInvestingActivities,
        cash?.netCashUsedForInvestingActivites,
        cash?.netInvestingCashFlow,
      );
      cashValues.financingCash = mappedCashFlow(
        cash?.netCashProvidedByFinancingActivities,
        cash?.netCashUsedProvidedByFinancingActivities,
        cash?.netFinancingCashFlow,
      );
      cashValues.dividendsPaid = mappedCashFlow(
        cash?.netDividendsPaid,
        cash?.dividendsPaid,
      );
      cashValues.fcfMargin = divide(cashValues.freeCashFlow, earnings?.revenue);
      const scopedGaapBasisVerified =
        !!earnings && reviewedGaapObservation(income, reviewed.shareEvidence);
      const values = { ...incomeValues, ...balanceValues, ...cashValues };
      if (reviewed.bank) applyBankStatementFields(values);
      return {
        id,
        fiscalYear,
        quarter: (id % 4) + 1,
        date: anchor?.period_end ?? null,
        currency,
        incomeAvailable: earnings ? income.available_date : null,
        gaapBasisVerified:
          !!earnings &&
          (reviewed.gaapPerShareBasisVerified ||
            scopedGaapBasisVerified ||
            (!!issuerEvidence && !issuerEvidence.adjustedOnly)),
        scopedGaapBasisVerified,
        incomeObserved:
          earnings && validDate(income.observed_at?.slice(0, 10))
            ? income.observed_at.slice(0, 10)
            : null,
        adjustedAvailable:
          incomeValues.adjustedEps !== null
            ? qualifiedAdjusted
              ? reviewed.adjustedAvailability?.[id]
              : issuerEvidence?.available
            : null,
        ...(qualifiedAdjusted ? reviewed.adjustedComparability?.[id] : null),
        adjustedSource: !qualifiedAdjusted && finite(issuerEvidence?.adjusted)
          ? issuerEvidence.source : null,
        values,
        metrics,
      };
    },
  );

  function aggregate(rows) {
    const currency = sameCurrency(rows);
    if (rows.length !== 4 || !currency) return null;
    const { adjustmentDefinition, adjustedShareBasis } = rows[0];
    const comparableAdjusted = adjustmentDefinition && adjustedShareBasis &&
      rows.every((row) => row.adjustmentDefinition === adjustmentDefinition &&
        row.adjustedShareBasis === adjustedShareBasis);
    const values = {};
    for (const [group, fields] of Object.entries(statementGroups)) {
      for (const [key, , unit] of fields) {
        const total = sum(rows.map((row) => row.values[key]));
        values[key] =
          group === "Balance sheet"
            ? rows[0].values[key]
            : unit === "shares" && total !== null
              ? total / 4
              : unit === "percent"
                ? null
                : total;
      }
    }
    values.grossMargin = divide(values.grossProfit, values.revenue);
    values.operatingMargin = divide(values.operatingIncome, values.revenue);
    values.fcfMargin = divide(values.freeCashFlow, values.revenue);
    if (reviewed.bank) applyBankStatementFields(values);
    const gaapBasisVerified = rows.every((row) => row.gaapBasisVerified);
    if (!gaapBasisVerified) values.gaapEps = null;
    const eps = values.adjustedEps ?? values.gaapEps;
    const incomeAvailable = rows.every((row) => row.incomeAvailable)
      ? rows
          .map((row) => row.incomeAvailable)
          .sort()
          .at(-1)
      : null;
    const earningsDates = rows.flatMap((row) => [
      row.incomeAvailable,
      row.incomeObserved,
      ...(values.adjustedEps !== null ? [row.adjustedAvailable] : []),
    ]);
    return {
      ...rows[0],
      adjustmentDefinition: comparableAdjusted ? adjustmentDefinition : null,
      adjustedShareBasis: comparableAdjusted ? adjustedShareBasis : null,
      adjustedSource: null,
      gaapBasisVerified,
      scopedGaapBasisVerified: rows.every((row) => row.scopedGaapBasisVerified),
      values,
      eps,
      gaapEpsAvailable: [
        incomeAvailable,
        ...rows.map((r) => r.incomeObserved),
      ].every(Boolean)
        ? [incomeAvailable, ...rows.map((r) => r.incomeObserved)].sort().at(-1)
        : null,
      epsAvailable: earningsDates.every(Boolean)
        ? earningsDates.sort().at(-1)
        : null,
      epsBasis:
        values.adjustedEps !== null
          ? "Adjusted"
          : values.gaapEps !== null
            ? "GAAP"
            : null,
      incomeAvailable,
    };
  }

  const dated = quarters.filter((row) => row.date);
  function addGrowth(row, prior) {
    if (!sameCurrency([row, prior ?? {}])) return;
    row.values.revenueGrowth = grow(row.values.revenue, prior.values.revenue);
    row.values.adjustedEpsGrowth = grow(
      row.values.adjustedEps,
      prior.values.adjustedEps,
    );
    row.values.gaapEpsGrowth =
      row.gaapBasisVerified && prior.gaapBasisVerified
        ? grow(row.values.gaapEps, prior.values.gaapEps)
        : null;
  }
  quarters.forEach((row, i) => {
    const prior = quarters[i + 4];
    addGrowth(row, prior);
    const ttm = aggregate(quarters.slice(i, i + 4))?.values;
    const v = row.values;
    Object.assign(row.metrics, {
      revenueTtm: ttm?.revenue,
      revenueGrowth: v.revenueGrowth,
      grossMargin: ttm?.grossMargin,
      operatingMargin: ttm?.operatingMargin,
      ocf_ttm: ttm?.operatingCashFlow,
      fcf_ttm: ttm?.freeCashFlow,
      adjustedEpsTtm: ttm?.adjustedEps,
      adjustedEps: v.adjustedEps,
      gaapEpsTtm: ttm?.gaapEps,
      gaapEps: v.gaapEps,
      investingTtm: ttm?.investingCash,
      financingTtm: ttm?.financingCash,
      capexTtm: finite(ttm?.capitalExpenditure)
        ? -ttm.capitalExpenditure
        : null,
      debtEquity: reviewed.bank
        ? null
        : divide(v.totalDebt, v.totalStockholdersEquity),
      interestCoverage: reviewed.bank
        ? null
        : divide(1, row.metrics.interest_verified),
      receivablesRevenue: reviewed.bank
        ? null
        : divide(v.netReceivables, v.revenue),
      goodwillGrowth: sameCurrency([row, prior ?? {}])
        ? grow(
            v.goodwillAndIntangibleAssets,
            prior.values.goodwillAndIntangibleAssets,
          )
        : null,
      deals: v.acquisitionsNet,
      dealsTtm: ttm?.acquisitionsNet,
    });
  });
  const latestIncome = dated.find((row) => row.incomeAvailable) ?? null;
  const trailing = latestIncome
    ? aggregate(
        quarters.slice(
          latestId - latestIncome.id,
          latestId - latestIncome.id + 4,
        ),
      )
    : null;
  // FY columns follow the issuer's reported fiscal quarter, including off-calendar issuers.
  const years = quarters.flatMap((row, i) => {
    if (row.quarter !== 4) return [];
    const annual = aggregate(quarters.slice(i, i + 4));
    if (!annual) return [];
    addGrowth(annual, aggregate(quarters.slice(i + 4, i + 8)));
    return [annual];
  });
  const growthFields = [
    "revenue",
    "adjustedEps",
    "gaapEps",
    "operatingMargin",
    "roic",
  ];
  const latestOffset = latestIncome ? latestId - latestIncome.id : 0;
  const trailingSamples = Array.from({ length: 41 }, (_, i) => {
    const offset = i + latestOffset;
    const current = aggregate(quarters.slice(offset, offset + 4));
    const prior = aggregate(quarters.slice(offset + 4, offset + 8));
    if (!current || current.currency !== trailing?.currency) return {};
    return Object.fromEntries(
      growthFields.map((field) => [
        field,
        field === "operatingMargin" || field === "roic"
          ? current.values[field]
          : current.currency === prior?.currency
            ? grow(current.values[field], prior.values[field])
            : null,
      ]),
    );
  });
  const average = (field, count) => {
    const values = trailingSamples.slice(1, count + 1).map((row) => row[field]);
    const total = sum(values);
    return total === null ? null : total / count;
  };
  const growth = growthFields.map((field) => ({
    field,
    current: trailingSamples[0][field] ?? null,
    fiveYear: average(field, 20),
    tenYear: average(field, 40),
  }));
  return { quarters: dated, years, trailing, latestIncome, growth };
}

export function reviewedEarnings(input, symbol, issuer, cutoff) {
  if (
    input?.symbol !== symbol ||
    input?.issuer !== issuer ||
    !validDate(input.reviewedOn) ||
    input.reviewedOn > cutoff ||
    !validDate(input.validThrough) ||
    input.validThrough < cutoff ||
    !/^https:\/\/[^\s]+$/.test(input.evidence ?? "") ||
    !/^[A-Z]{3}$/.test(input.currency ?? "") ||
    input.perShareBasis !== "current-listed-share"
  )
    return {};
  const adjusted = {};
  const adjustedAvailability = {};
  const adjustedComparability = {};
  for (const row of Array.isArray(input.adjustedActuals)
    ? input.adjustedActuals
    : []) {
    if (!row || typeof row !== "object") continue;
    const id = fiscalQuarter({
      fiscalYear: row.year,
      period: "Q" + row.quarter,
    });
    if (
      id !== null &&
      validDate(row.availableOn) &&
      row.availableOn <= cutoff &&
      finite(row.eps) &&
      (!adjustedAvailability[id] || adjustedAvailability[id] <= row.availableOn)
    ) {
      adjusted[id] = row.eps;
      adjustedAvailability[id] = row.availableOn;
      adjustedComparability[id] =
        typeof row.adjustmentDefinition === "string" && row.adjustmentDefinition.trim() &&
        typeof row.adjustedShareBasis === "string" && row.adjustedShareBasis.trim()
          ? { adjustmentDefinition: row.adjustmentDefinition, adjustedShareBasis: row.adjustedShareBasis }
          : null;
    }
  }
  const forecast = input.forecast;
  const eligibleForecast =
    ["Adjusted", "GAAP"].includes(forecast?.basis) &&
    validDate(forecast.asOf) &&
    forecast.asOf <= cutoff
      ? forecast
      : null;
  return {
    adjusted,
    adjustedAvailability,
    adjustedComparability,
    currency: input.currency,
    forecast: eligibleForecast,
    evidence: input.evidence,
    gaapPerShareBasisVerified: input.gaapPerShareBasisVerified === true,
    pricePerShareBasisVerified: input.pricePerShareBasisVerified === true,
    historicalConsensus: Array.isArray(input.historicalConsensus)
      ? input.historicalConsensus
      : [],
    fundamentals: input.companySummary,
    excelMomentum: input.excelMomentum,
  };
}

// Historical multiples only use retained consensus snapshots with an original
// observation date. A current forecast is never used to populate this series.
export function historicalValuations(prices, statements, reviewed, currency) {
  const income = statements
    .filter(
      (row) =>
        row.kind === "income" &&
        Number.isInteger(row.fiscal_quarter) &&
        row.payload.period !== "FY" &&
        validDate(row.available_date) &&
        validDate(row.period_end) &&
        validDate(row.observed_at?.slice(0, 10)) &&
        row.period_end <= row.available_date,
    )
    .map((row) => ({
      ...row,
      available_date: [row.available_date, row.observed_at.slice(0, 10)]
        .sort()
        .at(-1),
    }));
  const index = statementIndex(income);
  const snapshots = (reviewed.historicalConsensus ?? [])
    .filter(
      (row) =>
        validDate(row?.asOf) &&
        validDate(row.observedOn) &&
        row.asOf <= row.observedOn &&
        row.currency === currency &&
        row.perShareBasis === "current-listed-share" &&
        ["Adjusted", "GAAP"].includes(row.basis) &&
        Number.isInteger(row.latestReportedQuarter),
    )
    .sort(
      (a, b) =>
        a.asOf.localeCompare(b.asOf) ||
        a.observedOn.localeCompare(b.observedOn),
    );
  return prices.map(({ date, value }) => {
    // Daily observation timestamps are only resolved to a date. Exclude same-day events.
    const priorDay = new Date(Date.parse(date) - 86400000)
      .toISOString()
      .slice(0, 10);
    const latest = income.reduce(
      (id, row) =>
        row.available_date <= priorDay ? Math.max(id, row.fiscal_quarter) : id,
      -1,
    );
    const eps =
      latest >= 0 && reviewed.gaapPerShareBasisVerified
        ? sum(
            Array.from({ length: 4 }, (_, i) => {
              const row = index.lookup(latest - i, "income", priorDay);
              return row?.payload.reportedCurrency === currency
                ? (row.payload.epsDiluted ?? row.payload.epsdiluted)
                : null;
            }),
          )
        : null;
    const consensus = snapshots.findLast(
      (row) =>
        row.observedOn <= priorDay &&
        row.latestReportedQuarter === latest &&
        index.lookup(latest, "income", priorDay)?.payload.reportedCurrency ===
          currency,
    );
    const forward = consensus
      ? sum(
          Array.from(
            { length: 4 },
            (_, i) => consensus.quarters?.[latest + i + 1],
          ),
        )
      : null;
    return {
      date,
      trailingPe: per(value, eps),
      forwardPe: per(value, forward),
      forwardBasis: forward !== null ? consensus.basis : null,
    };
  });
}

export function estimateStatements(forecast, currency, latestIncome) {
  if (!forecast || !latestIncome || !Array.isArray(forecast.fiscalPeriods))
    return { quarters: [], years: [] };
  const periods = forecast.fiscalPeriods.filter(
    (row) =>
      Number.isInteger(row?.year) &&
      validDate(row.start) &&
      validDate(row.end) &&
      row.start <= row.end,
  );
  const earningsField =
    forecast.basis === "Adjusted" ? "adjustedEps" : "gaapEps";
  const values = (eps, revenue) => ({
    [earningsField]: finite(eps) ? eps : null,
    revenue: finite(revenue) ? revenue : null,
  });
  const makeRows = (epsMap, revenueMap, annual) =>
    [
      ...new Set([
        ...Object.keys(epsMap ?? {}),
        ...Object.keys(revenueMap ?? {}),
      ]),
    ]
      .map(Number)
      .filter(Number.isInteger)
      .sort((a, b) => a - b)
      .flatMap((id) => {
        const fiscalYear = annual ? id : Math.floor(id / 4);
        const quarter = annual ? null : (id % 4) + 1;
        const period = periods.find((row) => row.year === fiscalYear);
        const fields = values(epsMap?.[id], revenueMap?.[id]);
        if (
          !period ||
          (annual ? fiscalYear * 4 + 3 : id) <= latestIncome.id ||
          !Object.values(fields).some(finite)
        )
          return [];
        return [
          {
            id,
            fiscalYear,
            quarter,
            currency,
            date: annual ? period.end : null,
            values: fields,
            estimate: true,
            asOf: forecast.asOf,
          },
        ];
      });
  return {
    quarters: makeRows(forecast.quarters, forecast.quarterRevenue, false),
    years: makeRows(forecast.years, forecast.yearRevenue, true),
  };
}
