import { ownerFetch } from "./research-access-fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  metricValue,
  statementIndex,
  metricLibrary,
} from "../src/financial-metrics.js";
import {
  transformSeries,
  crossSectionalRanks,
  validateOperations,
} from "../src/factor-transformations.js";
import {
  factorObservations,
  runFactorResearch,
  validateFactorConfig,
} from "../src/factor-research.js";
import { studyPanel } from "../src/fundamental-study-math.js";
import { handleFinancialFactor } from "../src/financial-factor-data.js";
import worker from "../src/index.js";
function statements(n = 12) {
  return Array.from({ length: n }, (_, i) => {
    const year = 2018 + Math.floor(i / 4),
      month = ["03", "06", "09", "12"][i % 4],
      end =
        year + "-" + month + "-" + (["03", "12"].includes(month) ? "31" : "30"),
      available = new Date(Date.parse(end) + 45 * 86400000)
        .toISOString()
        .slice(0, 10);
    return ["income", "cash", "balance", "metrics"].map((kind) => ({
      kind,
      fiscal_quarter: 2018 * 4 + i,
      period_end: end,
      available_date: available,
      observed_at: "2026-11-20",
      source: "fixture/" + kind,
      revision: "first",
      payload: {
        reportedCurrency: "USD",
        revenue: 100 + i,
        grossProfit: 40,
        operatingIncome: 20,
        ebit: 22,
        ebitda: 24,
        incomeBeforeTax: 18,
        incomeTaxExpense: 4,
        netIncome: 14,
        interestExpense: 4,
        verifiedInterestExpense: 4,
        operatingCashFlow: 25,
        capitalExpenditure: -5,
        freeCashFlow: 20,
        totalStockholdersEquity: 80,
        totalDebt: 40,
        cashAndCashEquivalents: 20,
        totalAssets: 200,
        returnOnInvestedCapital: 0.04,
      },
    }));
  }).flat();
}
const value = (rows, id, q = 2018 * 4 + 11) =>
  metricValue(statementIndex(rows), id, q, "2026-11-20");
test("30 registered metrics retain units, exact formulas and independently named alternatives", () => {
  assert.equal(Object.keys(metricLibrary).length, 30);
  const rows = statements();
  assert.equal(value(rows, "revenue").value, 111);
  assert.equal(value(rows, "roic_pretax").value, 0.8);
  assert.equal(value(rows, "roic_nopat").value, (80 * (1 - 16 / 72)) / 100);
  assert.equal(value(rows, "fcf_ttm").value, 80);
  assert.equal(value(rows, "asset_turnover").value, 438 / 200);
  assert.equal(value(rows, "interest_reported").value, 16 / 88);
  assert.ok(value(rows, "roic_pretax").inputs[0].fields);
});
test("valid zeros, missing fields, negative expense and signed capex remain distinct", () => {
  const rows = statements();
  for (const r of rows) if (r.kind === "income") r.payload.interestExpense = 0;
  const reported = value(rows, "interest_reported");
  assert.equal(reported.value, 0);
  assert.ok(reported.flags.includes("reported_zero_interest_unverified"));
  delete rows.at(-4).payload.verifiedInterestExpense;
  assert.equal(value(rows, "interest_verified").value, null);
  rows.at(-4).payload.interestExpense = -1;
  assert.equal(value(rows, "interest_reported").value, null);
  rows.at(-3).payload.capitalExpenditure = 5;
  assert.equal(value(rows, "fcf_ttm").value, null);
  assert.ok(
    value(rows, "fcf_ttm").flags.includes(
      "positive_capex_outflow_convention_invalid",
    ),
  );
});
test("pretax capital metric isolates tax failure; cash and currency invalidity are disclosed", () => {
  const rows = statements();
  for (const r of rows) {
    if (r.kind === "income") r.payload.incomeBeforeTax = -1;
  }
  assert.equal(value(rows, "roic_nopat").value, null);
  assert.equal(value(rows, "roic_pretax").value, 0.8);
  rows.at(-2).payload.cashAndCashEquivalents = 1000;
  assert.equal(value(rows, "roic_pretax").value, null);
  const mixed = statements();
  mixed.at(-2).payload.reportedCurrency = "EUR";
  assert.equal(value(mixed, "roic_pretax").value, null);
  const gap = statements().filter(
    (r) => !(r.kind === "cash" && r.fiscal_quarter === 2018 * 4 + 9),
  );
  assert.equal(value(gap, "ocf_ttm").value, null);
});
function series() {
  return [1, 2, 3, 4, 10].map((v, i) => ({
    value: v,
    fiscalQuarter: 8000 + i,
    periodEnd: "2000-0" + (i + 1) + "-01",
    available: "2000-0" + (i + 1) + "-15",
    flags: [],
  }));
}
test("prior-only normalization, tied percentiles, calendar gaps and strict settings", () => {
  const rows = series(),
    op = { type: "zscore", window: 4, minimum: 4 },
    result = transformSeries(rows, [op]).at(-1);
  assert.equal(result.trace[0].n, 4);
  assert.equal(result.baseValue, 10);
  assert.equal(result.unit, "standard deviations");
  assert.equal(result.trace[0].inputValue, 10);
  assert.equal(result.value, (10 - 2.5) / Math.sqrt(1.25));
  assert.equal(
    transformSeries(
      [...rows, { ...rows[4], value: 1e9, fiscalQuarter: 8005 }],
      [op],
    )[4].value,
    result.value,
  );
  assert.equal(
    transformSeries(rows, [{ type: "percentile", window: 4, minimum: 4 }]).at(
      -1,
    ).value,
    100,
  );
  assert.equal(
    transformSeries([rows[0], rows[2]], [{ type: "qoq" }]).at(-1).value,
    null,
  );
  const gap = [0, 2, 4].map((i) => ({
    ...rows[0],
    value: 2 * i,
    fiscalQuarter: 8000 + i,
  }));
  assert.equal(
    transformSeries(
      [...gap, { ...rows[0], fiscalQuarter: 8005, value: 20 }],
      [{ type: "slope", window: 5, minimum: 3 }],
    ).at(-1).value,
    2,
  );
  assert.throws(() =>
    validateOperations([{ type: "zscore", includeCurrent: true }]),
  );
  assert.throws(() =>
    validateFactorConfig({
      factors: [{ id: "x", metric: "revenue", maxAgeDays: -1 }],
    }),
  );
});
test("company ranks are tied, sector-specific and do not double-vote share classes", () => {
  const rows = [1, 1, 3, 5].map((score, i) => ({
    companyId: String(i),
    formation: "2020-01-31",
    sector: i < 2 ? "A" : "B",
    score,
  }));
  assert.deepEqual(
    crossSectionalRanks(rows, { minimum: 2 }).map((r) => r.score),
    [25, 25, 62.5, 87.5],
  );
  assert.deepEqual(
    crossSectionalRanks(rows, { minimum: 2, sectorRelative: true }).map(
      (r) => r.score,
    ),
    [50, 50, 25, 75],
  );
  assert.throws(() => crossSectionalRanks([rows[0], rows[0]]));
});
function prices() {
  const rows = [];
  for (
    let t = Date.parse("2019-01-01");
    t <= Date.parse("2022-12-30");
    t += 86400000
  ) {
    const d = new Date(t);
    if (![0, 6].includes(d.getUTCDay()))
      rows.push({
        date: d.toISOString().slice(0, 10),
        close: 100 + rows.length / 10,
      });
  }
  return rows;
}
test("formation snapshots exclude same-day filings and future revisions", () => {
  const rows = statements(),
    last = rows.filter((r) => r.fiscal_quarter === 2018 * 4 + 11);
  for (const r of last) r.available_date = "2021-01-29";
  const px = prices(),
    company = {
      symbol: "X",
      companyId: "1",
      sector: "Industrials",
      statements: rows,
    },
    def = { id: "r", metric: "revenue" };
  const observations = factorObservations(
    company,
    def,
    { "^GSPC": px, X: px, XLI: px },
    "2022-12-30",
  );
  assert.equal(
    observations.find((r) => r.formation === "2021-01-29").score,
    110,
  );
  assert.equal(
    observations.find((r) => r.formation === "2021-02-26").score,
    111,
  );
  const extra = {
    ...last[0],
    available_date: "2022-01-01",
    observed_at: "2022-01-01",
    revision: "later",
    payload: { ...last[0].payload, revenue: 999 },
  };
  assert.deepEqual(
    factorObservations(
      { ...company, statements: [...rows, extra] },
      def,
      { "^GSPC": px, X: px, XLI: px },
      "2021-12-31",
    ),
    factorObservations(
      company,
      def,
      { "^GSPC": px, X: px, XLI: px },
      "2021-12-31",
    ),
  );
});
test("research provides own/common/pairwise coverage and leaves frozen panels unchanged", () => {
  const px = prices(),
    companies = [
      {
        symbol: "X",
        companyId: "1",
        sector: "Industrials",
        statements: statements(),
      },
      {
        symbol: "Y",
        companyId: "2",
        sector: "Industrials",
        statements: statements().map((r) => ({
          ...r,
          payload: { ...r.payload, operatingIncome: null },
        })),
      },
    ],
    input = {
      companies,
      prices: { "^GSPC": px, X: px, Y: px, XLI: px },
      asOf: "2022-12-30",
      priceBasis: "vendor-split-adjusted-price-only",
    },
    config = {
      bins: 10,
      factors: [
        { id: "sales", metric: "revenue" },
        { id: "op", metric: "operating_margin" },
      ],
    };
  const result = runFactorResearch(input, config);
  assert.equal(result.panels.length, 144);
  assert.equal(result.pairwisePanels.length, 72);
  assert.ok(
    result.observations.sales.some((r) => r.score !== null && !r.matched),
  );
  assert.ok(
    result.panels.every((p) => p.bins === 10 && p.components === undefined),
  );
  assert.ok(result.panels.every((p) => p.topMinusBottom.mean === null));
  assert.throws(() => studyPanel([], { model: "sales" }));
  assert.deepEqual(studyPanel([]), studyPanel([], { customFactor: false }));
  assert.throws(() =>
    runFactorResearch(
      { ...input, priceBasis: "verified-split-and-dividend-adjusted" },
      config,
    ),
  );
});
test("preview is GET-only, reads existing statements, validates inputs and exports actual history", async () => {
  const rows = statements().map((r) => ({
    ...r,
    payload: JSON.stringify(r.payload),
  }));
  let reads = 0;
  const env = {
    DB: {
      prepare(sql) {
        assert.match(sql, /^SELECT/);
        return {
          bind() {
            return {
              first: async () => null, // Read-only dataset-quarantine lookup.
              all: async () => {
                reads++;
                return { results: rows };
              },
            };
          },
        };
      },
    },
  };
  const request = (q) =>
    new Request("https://example/api/financial-factor?" + q);
  assert.equal(
    (
      await handleFinancialFactor(
        new Request("https://example/api/financial-factor", { method: "POST" }),
        env,
      )
    ).status,
    405,
  );
  assert.equal(
    (await handleFinancialFactor(request("symbol=AAPL&metric=no"), env)).status,
    400,
  );
  assert.equal(
    (await handleFinancialFactor(request("symbol=AAPL&asOf=2099-01-01"), env))
      .status,
    400,
  );
  const d = await (
    await handleFinancialFactor(
      request("symbol=AAPL&metric=roic_pretax&asOf=2022-01-01"),
      env,
    )
  ).json();
  assert.equal(d.current.value, 0.8);
  assert.equal(d.providerRequests, 0);
  assert.match(
    await (
      await handleFinancialFactor(
        request("symbol=AAPL&metric=revenue&format=csv"),
        env,
      )
    ).text(),
    /fiscalQuarter/,
  );
  assert.equal(reads, 2);
  assert.equal(
    (await ownerFetch(worker, new Request("https://example.test/financial-factors"), {}))
      .status,
    200,
  );
  assert.equal(
    (await worker.fetch(new Request("https://example/diagnostics"), {})).status,
    503,
  );
});

test("quarterly invalidity cannot hide inside positive aggregates and inherited metric names are rejected", () => {
  const rows = statements();
  rows.at(-4).payload.verifiedInterestExpense = -1;
  assert.equal(value(rows, "interest_verified").value, null);
  assert.throws(() =>
    validateFactorConfig({ factors: [{ id: "bad", metric: "constructor" }] }),
  );
  assert.throws(() =>
    metricValue(statementIndex(rows), "__proto__", 8000, "2020-01-01"),
  );
  const a = series();
  a[0].available = "2001-01-01";
  a[0].flags = ["known_source_discrepancy"];
  const result = transformSeries(a, [
    { type: "zscore", window: 4, minimum: 4 },
  ]).at(-1);
  assert.equal(result.available, "2001-01-01");
  assert.ok(result.flags.includes("known_source_discrepancy"));
  assert.equal(
    transformSeries(
      a.map((r) => ({ ...r, value: 5 })),
      [{ type: "zscore", window: 4, minimum: 4 }],
    ).at(-1).value,
    null,
  );
  assert.equal(
    transformSeries(
      a.map((r) => ({ ...r, value: 5 })),
      [{ type: "percentile", window: 4, minimum: 4 }],
    ).at(-1).value,
    50,
  );
});

test("rank samples, age limits and factor direction remain explicit", () => {
  const px = prices(),
    company = {
      symbol: "X",
      companyId: "1",
      sector: "Industrials",
      statements: statements(),
    },
    input = {
      companies: [company],
      prices: { "^GSPC": px, X: px, XLI: px },
      asOf: "2022-12-30",
      priceBasis: "vendor-split-adjusted-price-only",
    };
  const rows = factorObservations(
    company,
    { id: "r", metric: "revenue", maxAgeDays: 60, direction: "lower" },
    input.prices,
    input.asOf,
  );
  assert.ok(rows.some((r) => r.score < 0));
  assert.ok(
    rows.some((r) => r.flags.includes("stale_metric") && r.score === null),
  );
  const result = runFactorResearch(input, {
    factors: [
      { id: "ranked", metric: "revenue", rank: "universe", rankMinimum: 2 },
    ],
  });
  assert.ok(result.observations.ranked.every((r) => r.score === null));
  assert.equal(result.commonCompanyDates, 0);
});
