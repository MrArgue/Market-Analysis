import { candidateRoic, statementIssues } from "./fundamental-methodology.js";
export const factorLibraryVersion = "financial-factors-v1";
const finite = Number.isFinite;
export function statementIndex(statements) {
  const grouped = new Map();
  const auditFields = new WeakMap();
  for (const r of statements) {
    const key = r.fiscal_quarter + ":" + r.kind;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }
  for (const rows of grouped.values())
    rows.sort(
      (a, b) =>
        (a.available_date ?? "").localeCompare(b.available_date ?? "") ||
        (a.observed_at ?? "").localeCompare(b.observed_at ?? "") ||
        String(a.revision ?? "").localeCompare(String(b.revision ?? "")),
    );
  return {
    statements,
    sourceFields(row) {
      if (!auditFields.has(row))
        auditFields.set(row, Object.freeze({ ...row.payload }));
      return auditFields.get(row);
    },
    lookup(q, kind, cutoff) {
      return (
        grouped
          .get(q + ":" + kind)
          ?.findLast(
            (r) =>
              r.available_date &&
              r.available_date <= cutoff &&
              r.period_end <= cutoff,
          ) ?? null
      );
    },
  };
}
function context(index, q, cutoff) {
  const flags = new Set(["potential_restatement_bias"]),
    sources = new Map();
  const remember = (r) => {
    if (r) {
      sources.set(r.kind + ":" + r.fiscal_quarter + ":" + r.revision, r);
      for (const flag of statementIssues(r)) flags.add(flag);
    }
    return r;
  };
  const lookup = (quarter, kind) =>
    remember(index.lookup(quarter, kind, cutoff));
  const read = (kind, field, quarter = q) => {
    const r = lookup(quarter, kind);
    if (!r) {
      flags.add(
        index.statements.some(
          (s) => s.kind === kind && s.fiscal_quarter === quarter,
        )
          ? "unavailable_by_cutoff:" + kind
          : "missing_statement:" + kind,
      );
      return null;
    }
    for (const flag of statementIssues(r)) flags.add(flag);
    if (!finite(r.payload[field])) {
      flags.add("missing_field:" + kind + "." + field);
      return null;
    }
    return r.payload[field];
  };
  const sum = (kind, field, quarter = q, n = 4) => {
    const values = Array.from({ length: n }, (_, i) =>
      read(kind, field, quarter - i),
    );
    return values.every(finite) ? values.reduce((a, b) => a + b, 0) : null;
  };
  const ratio = (a, b, name = "denominator") => {
    if (!finite(a) || !finite(b)) return null;
    if (b <= 0) {
      flags.add("nonpositive_" + name);
      return null;
    }
    return a / b;
  };
  const sub = (a, b) => (finite(a) && finite(b) ? a - b : null);
  const growth = (current, prior) => {
    if (!finite(current) || !finite(prior)) return null;
    if (prior <= 0) {
      flags.add("nonpositive_growth_base");
      return null;
    }
    if (current < 0) flags.add("negative_current_flow");
    return current / prior - 1;
  };
  const capital = (quarter = q) => {
    const values = Array.from({ length: 5 }, (_, i) => {
      const a = read("balance", "totalStockholdersEquity", quarter - i),
        b = read("balance", "totalDebt", quarter - i),
        c = read("balance", "cashAndCashEquivalents", quarter - i);
      return [a, b, c].every(finite) ? a + b - c : null;
    });
    if (!values.every(finite)) return null;
    const value = values.reduce((a, b) => a + b, 0) / 5;
    if (value <= 0) flags.add("nonpositive_average_invested_capital");
    return value;
  };
  const assets = () => {
    const values = Array.from({ length: 5 }, (_, i) =>
      read("balance", "totalAssets", q - i),
    );
    return values.every(finite) ? values.reduce((a, b) => a + b, 0) / 5 : null;
  };
  const ebit = (quarter = q, reported = false) => {
    if (!reported) {
      flags.add("stored_ebit_may_be_derived");
      return sum("income", "ebit", quarter);
    }
    const pretax = sum("income", "incomeBeforeTax", quarter),
      expenses = Array.from({ length: 4 }, (_, i) =>
        read("income", "interestExpense", quarter - i),
      );
    if (!finite(pretax) || !expenses.every(finite)) return null;
    if (expenses.some((v) => v < 0)) {
      flags.add("negative_reported_interest_requires_review");
      return null;
    }
    if (expenses.some((v) => v === 0))
      flags.add("reported_zero_interest_unverified");
    return pretax + expenses.reduce((a, b) => a + b, 0);
  };
  const fcf = (quarter = q) => {
    const values = Array.from({ length: 4 }, (_, i) => {
      const cash = read("cash", "operatingCashFlow", quarter - i),
        capex = read("cash", "capitalExpenditure", quarter - i);
      if (!finite(cash) || !finite(capex)) return null;
      if (capex > 0) {
        flags.add("positive_capex_outflow_convention_invalid");
        return null;
      }
      const provider = index.lookup(quarter - i, "cash", cutoff)?.payload
        .freeCashFlow;
      if (
        finite(provider) &&
        Math.abs(provider - cash - capex) >
          Math.max(1, Math.abs(cash + capex) * 1e-6)
      )
        flags.add("provider_fcf_disagrees_with_definition");
      return cash + capex;
    });
    return values.every(finite) ? values.reduce((a, b) => a + b, 0) : null;
  };
  const netDebt = (quarter = q) =>
    sub(
      read("balance", "totalDebt", quarter),
      read("balance", "cashAndCashEquivalents", quarter),
    );
  return {
    q,
    flags,
    sources,
    lookup,
    read,
    sum,
    ratio,
    sub,
    growth,
    capital,
    assets,
    ebit,
    fcf,
    netDebt,
  };
}
const definitions = [
  [
    "revenue",
    "Demand",
    "currency",
    "income",
    "Reported quarterly revenue",
    (c) => c.read("income", "revenue"),
  ],
  [
    "revenue_yoy",
    "Demand",
    "ratio",
    "income",
    "Revenue(q)/Revenue(q-4)-1; prior revenue >0",
    (c) =>
      c.growth(
        c.read("income", "revenue"),
        c.read("income", "revenue", c.q - 4),
      ),
  ],
  [
    "revenue_acceleration",
    "Demand",
    "ratio change",
    "income",
    "Quarterly change in year-over-year revenue growth",
    (c) =>
      c.sub(
        c.growth(
          c.read("income", "revenue"),
          c.read("income", "revenue", c.q - 4),
        ),
        c.growth(
          c.read("income", "revenue", c.q - 1),
          c.read("income", "revenue", c.q - 5),
        ),
      ),
  ],
  [
    "gross_profit",
    "Profitability",
    "currency",
    "income",
    "Reported quarterly gross profit",
    (c) => c.read("income", "grossProfit"),
  ],
  [
    "gross_profit_yoy",
    "Profitability",
    "ratio",
    "income",
    "GrossProfit(q)/GrossProfit(q-4)-1; positive prior base",
    (c) =>
      c.growth(
        c.read("income", "grossProfit"),
        c.read("income", "grossProfit", c.q - 4),
      ),
  ],
  [
    "gross_margin",
    "Profitability",
    "ratio",
    "income",
    "TTM gross profit / TTM revenue",
    (c) =>
      c.ratio(
        c.sum("income", "grossProfit"),
        c.sum("income", "revenue"),
        "revenue",
      ),
  ],
  [
    "gross_margin_expansion",
    "Profitability",
    "ratio change",
    "income",
    "TTM gross margin(q) minus TTM gross margin(q-4)",
    (c) =>
      c.sub(
        c.ratio(c.sum("income", "grossProfit"), c.sum("income", "revenue")),
        c.ratio(
          c.sum("income", "grossProfit", c.q - 4),
          c.sum("income", "revenue", c.q - 4),
        ),
      ),
  ],
  [
    "operating_margin",
    "Profitability",
    "ratio",
    "income",
    "TTM reported operating income / TTM revenue",
    (c) =>
      c.ratio(
        c.sum("income", "operatingIncome"),
        c.sum("income", "revenue"),
        "revenue",
      ),
  ],
  [
    "operating_margin_expansion",
    "Profitability",
    "ratio change",
    "income",
    "TTM reported operating margin(q) minus value(q-4)",
    (c) =>
      c.sub(
        c.ratio(c.sum("income", "operatingIncome"), c.sum("income", "revenue")),
        c.ratio(
          c.sum("income", "operatingIncome", c.q - 4),
          c.sum("income", "revenue", c.q - 4),
        ),
      ),
  ],
  [
    "ebit_ttm",
    "Profitability",
    "currency",
    "income",
    "TTM stored EBIT; stored normalizer may derive EBIT from pretax income plus verified interest",
    (c) => c.ebit(),
  ],
  [
    "ebit_growth",
    "Profitability",
    "ratio",
    "income",
    "TTM stored EBIT(q)/TTM EBIT(q-4)-1; positive prior base",
    (c) => c.growth(c.ebit(), c.ebit(c.q - 4)),
  ],
  [
    "incremental_operating_margin",
    "Profitability",
    "ratio",
    "income",
    "YoY change in TTM operating income / YoY change in TTM revenue; signed denominator; exclude |change| <=1e-6*max(1,|prior revenue|)",
    (c) => {
      const before = c.sum("income", "revenue", c.q - 4),
        d = c.sub(c.sum("income", "revenue"), before),
        n = c.sub(
          c.sum("income", "operatingIncome"),
          c.sum("income", "operatingIncome", c.q - 4),
        );
      if (!finite(d) || !finite(n)) return null;
      if (Math.abs(d) <= 1e-6 * Math.max(1, Math.abs(before))) {
        c.flags.add("near_zero_incremental_revenue");
        return null;
      }
      if (d < 0) c.flags.add("contracting_revenue_context");
      return n / d;
    },
  ],
  [
    "roic_provider_quarterly",
    "Capital Efficiency",
    "ratio",
    "metrics",
    "FMP native quarterly returnOnInvestedCapital; not annualized",
    (c) => c.read("metrics", "returnOnInvestedCapital"),
  ],
  [
    "roic_nopat",
    "Capital Efficiency",
    "ratio",
    "income",
    "TTM reported operating income*(1-TTM tax/TTM pretax income) / five-quarter average(equity+debt-cash); tax rate 0..1, pretax income >0",
    (c) => {
      const r = candidateRoic(c.q, (q, k) =>
        k === "metrics" ? null : c.lookup(q, k),
      );
      for (const f of r.flags) c.flags.add(f);
      return r.value;
    },
  ],
  [
    "roic_pretax",
    "Capital Efficiency",
    "ratio",
    "income",
    "TTM reported operating income / five-quarter average(equity+debt-cash); no tax assumption",
    (c) =>
      c.ratio(
        c.sum("income", "operatingIncome"),
        c.capital(),
        "average_invested_capital",
      ),
  ],
  [
    "return_on_assets",
    "Capital Efficiency",
    "ratio",
    "income",
    "TTM net income / five-quarter average total assets",
    (c) => c.ratio(c.sum("income", "netIncome"), c.assets(), "average_assets"),
  ],
  [
    "asset_turnover",
    "Capital Efficiency",
    "turns",
    "income",
    "TTM revenue / five-quarter average total assets",
    (c) => c.ratio(c.sum("income", "revenue"), c.assets(), "average_assets"),
  ],
  [
    "ocf_ttm",
    "Cash Generation",
    "currency",
    "cash",
    "Sum of four reported quarterly operatingCashFlow observations; no cumulative-YTD conversion assumed",
    (c) => c.sum("cash", "operatingCashFlow"),
  ],
  [
    "ocf_growth",
    "Cash Generation",
    "ratio",
    "cash",
    "TTM OCF(q)/TTM OCF(q-4)-1; positive prior base",
    (c) =>
      c.growth(
        c.sum("cash", "operatingCashFlow"),
        c.sum("cash", "operatingCashFlow", c.q - 4),
      ),
  ],
  [
    "ocf_margin",
    "Cash Generation",
    "ratio",
    "cash",
    "TTM OCF / TTM revenue; negative numerator retained",
    (c) =>
      c.ratio(
        c.sum("cash", "operatingCashFlow"),
        c.sum("income", "revenue"),
        "revenue",
      ),
  ],
  [
    "fcf_ttm",
    "Cash Generation",
    "currency",
    "cash",
    "Sum over four quarters of OCF + signed capex; capex must be <=0",
    (c) => c.fcf(),
  ],
  [
    "fcf_growth",
    "Cash Generation",
    "ratio",
    "cash",
    "TTM FCF(q)/TTM FCF(q-4)-1; positive prior base",
    (c) => c.growth(c.fcf(), c.fcf(c.q - 4)),
  ],
  [
    "fcf_margin",
    "Cash Generation",
    "ratio",
    "cash",
    "TTM internally calculated FCF / TTM revenue",
    (c) => c.ratio(c.fcf(), c.sum("income", "revenue"), "revenue"),
  ],
  [
    "cash_return_on_capital",
    "Cash Generation",
    "ratio",
    "cash",
    "TTM OCF / five-quarter average(equity+debt-cash); no tax assumption",
    (c) =>
      c.ratio(
        c.sum("cash", "operatingCashFlow"),
        c.capital(),
        "average_invested_capital",
      ),
  ],
  [
    "cash_conversion",
    "Cash Generation",
    "ratio",
    "cash",
    "TTM OCF / TTM net income; net income must be positive",
    (c) =>
      c.ratio(
        c.sum("cash", "operatingCashFlow"),
        c.sum("income", "netIncome"),
        "net_income",
      ),
  ],
  [
    "interest_verified",
    "Financial Strength",
    "ratio",
    "income",
    "TTM verifiedInterestExpense / TTM stored EBIT; positive EBIT, negative expense invalid",
    (c) => {
      const quarters = Array.from({ length: 4 }, (_, i) =>
        c.read("income", "verifiedInterestExpense", c.q - i),
      );
      const value = quarters.every(finite)
        ? quarters.reduce((a, b) => a + b, 0)
        : null;
      if (quarters.some((v) => finite(v) && v < 0)) {
        c.flags.add("negative_verified_interest");
        return null;
      }
      return c.ratio(value, c.ebit(), "ebit");
    },
  ],
  [
    "interest_reported",
    "Financial Strength",
    "ratio",
    "income",
    "TTM nonnegative reported interest expense / TTM(pretax income + reported interest); zero retained but unverified",
    (c) => {
      const denominator = c.ebit(c.q, true),
        expense = c.sum("income", "interestExpense");
      return c.ratio(expense, denominator, "reconstructed_ebit");
    },
  ],
  [
    "net_debt",
    "Financial Strength",
    "currency",
    "balance",
    "Reported total debt minus cash and cash equivalents; negative = net cash",
    (c) => c.netDebt(),
  ],
  [
    "net_debt_ebitda",
    "Financial Strength",
    "turns",
    "balance",
    "Current total debt minus cash / TTM reported EBITDA; EBITDA >0, net cash retained",
    (c) => c.ratio(c.netDebt(), c.sum("income", "ebitda"), "ebitda"),
  ],
  [
    "change_net_debt",
    "Financial Strength",
    "currency change",
    "balance",
    "Net debt(q) minus net debt(q-4), in reported currency units",
    (c) => c.sub(c.netDebt(), c.netDebt(c.q - 4)),
  ],
];
export const metricLibrary = Object.fromEntries(
  definitions.map(([id, category, unit, anchor, formula, calculate]) => [
    id,
    {
      id,
      category,
      unit,
      anchor,
      formula,
      calculate,
      frequency: "Quarterly; TTM where specified",
      version: factorLibraryVersion,
    },
  ]),
);
export function metricValue(index, id, q, cutoff) {
  const metric = metricLibrary[id];
  if (!Object.hasOwn(metricLibrary, id))
    throw Error("Unknown financial metric");
  const c = context(index, q, cutoff);
  let value = metric.calculate(c);
  const sources = [...c.sources.values()];
  if (id !== "roic_provider_quarterly") {
    const currencies = new Set(sources.map((r) => r.payload.reportedCurrency));
    if (
      currencies.size !== 1 ||
      currencies.has(undefined) ||
      currencies.has(null) ||
      currencies.has("")
    ) {
      c.flags.add("missing_or_mixed_currency");
      value = null;
    }
  }
  const inputs = sources.map((r) => ({
    kind: r.kind,
    fiscalQuarter: r.fiscal_quarter,
    periodEnd: r.period_end,
    available: r.available_date,
    observedAt: r.observed_at,
    revision: r.revision,
    source: r.source,
    currency: r.payload.reportedCurrency,
    fields: index.sourceFields(r),
  }));
  return {
    metric: id,
    fiscalQuarter: q,
    value: finite(value) ? value : null,
    unit: metric.unit,
    flags: [...c.flags],
    available:
      inputs
        .map((r) => r.available)
        .filter(Boolean)
        .sort()
        .at(-1) ?? null,
    periodEnd: index.lookup(q, metric.anchor, cutoff)?.period_end ?? null,
    inputs,
  };
}
export function metricSeries(index, id, cutoff) {
  const def = metricLibrary[id];
  if (!Object.hasOwn(metricLibrary, id))
    throw Error("Unknown financial metric");
  const qs = [
    ...new Set(
      index.statements
        .filter(
          (r) =>
            r.kind === def.anchor &&
            r.available_date &&
            r.available_date <= cutoff &&
            r.period_end <= cutoff,
        )
        .map((r) => r.fiscal_quarter),
    ),
  ].sort((a, b) => a - b);
  return qs.map((q) => metricValue(index, id, q, cutoff));
}
export function metricCoverage(index, cutoff) {
  return Object.values(metricLibrary).map((m) => {
    const rows = metricSeries(index, m.id, cutoff),
      valid = rows.filter((r) => r.value !== null),
      flags = {};
    for (const row of rows)
      for (const f of row.flags) flags[f] = (flags[f] ?? 0) + 1;
    return {
      metric: m.id,
      category: m.category,
      anchorRecords: index.statements.filter((r) => r.kind === m.anchor).length,
      datedQuarters: rows.length,
      valid: valid.length,
      zeros: valid.filter((r) => r.value === 0).length,
      latest: rows.at(-1)?.value ?? null,
      firstValid: valid[0]?.periodEnd ?? null,
      lastValid: valid.at(-1)?.periodEnd ?? null,
      flags,
    };
  });
}
