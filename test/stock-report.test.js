import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.js";
import { handleStockReport } from "../src/stock-report-data.js";
import {
  buildStockFinancials,
  historicalValuations,
  estimateStatements,
  reportValuation,
  reviewedEarnings,
  trendDefinitions,
} from "../src/stock-report-math.js";

const cutoff = "2026-12-26";
const dates = ["2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"];
const inputs = dates.flatMap((date, i) =>
  ["income", "balance", "cash"].map((kind) => ({
    fiscal_quarter: 8103 + i,
    symbol: "APH",
    kind,
    period_end: date,
    available_date: new Date(Date.parse(date) + 30 * 86400000)
      .toISOString()
      .slice(0, 10),
    observed_at: new Date(Date.parse(date) + 30 * 86400000)
      .toISOString()
      .slice(0, 10),
    revision: "first",
    source: "FMP",
    payload: {
      symbol: "APH",
      cik: "820313",
      reportedCurrency: "USD",
      ...(kind === "income"
        ? {
            revenue: 100 + i,
            grossProfit: 40,
            operatingIncome: 20,
            epsDiluted: 1 + i / 10,
          }
        : kind === "balance"
          ? {
              totalDebt: 50,
              totalStockholdersEquity: 25,
              netReceivables: 10,
              goodwillAndIntangibleAssets: 15,
            }
          : {
              operatingCashFlow: 10,
              freeCashFlow: 8,
              capitalExpenditure: -2,
              acquisitionsNet: -3,
              netInvestingCashFlow: -4,
              netDividendsPaid: -1,
              commonStockRepurchased: i === 3 ? 2 : -2,
            }),
    },
  })),
);

test("four dated quarters produce TTM flows, point-in-time balances and the reference chart series", () => {
  const report = buildStockFinancials(inputs, cutoff, {
    currency: "USD",
    gaapPerShareBasisVerified: true,
    adjusted: { 8106: 2 },
  });
  assert.equal(report.latestIncome.fiscalYear, 2026);
  assert.equal(report.latestIncome.quarter, 3);
  assert.equal(report.latestIncome.values.adjustedEps, 2);
  assert.equal(report.trailing.epsBasis, "GAAP");
  assert.equal(report.trailing.eps, 4.6);
  assert.equal(report.trailing.values.revenue, 406);
  assert.equal(report.trailing.values.totalDebt, 50);
  assert.equal(report.latestIncome.metrics.ocf_ttm, 40);
  assert.equal(report.latestIncome.metrics.fcf_ttm, 32);
  assert.equal(report.latestIncome.metrics.debtEquity, 2);
  assert.equal(report.latestIncome.metrics.dealsTtm, -12);
  assert.equal(report.latestIncome.metrics.deals, -3);
  assert.equal(report.latestIncome.values.grossMargin, 40 / 103);
  assert.equal(report.latestIncome.values.operatingMargin, 20 / 103);
  assert.equal(report.latestIncome.metrics.grossMargin, 160 / 406);
  assert.equal(report.latestIncome.values.investingCash, -4);
  assert.equal(report.latestIncome.metrics.investingTtm, -16);
  assert.equal(report.latestIncome.values.dividendsPaid, -1);
  assert.equal(report.latestIncome.values.commonStockRepurchased, 2);
  assert.equal(report.growth[0].fiveYear, null);
  assert.equal(report.latestIncome.metrics.receivablesRevenue, 10 / 103);
  assert.equal(report.years.length, 0);
  assert.equal(trendDefinitions.length, 9);
});

test("TTM valuation prefers a complete reviewed adjusted series and never mixes EPS bases", () => {
  const review = reviewedEarnings(
    {
      issuer: "820313",
      symbol: "APH",
      currency: "USD",
      perShareBasis: "current-listed-share",
      gaapPerShareBasisVerified: true,
      evidence: "https://example.test/review",
      reviewedOn: "2026-11-01",
      validThrough: cutoff,
      adjustedActuals: dates.map((_, i) => ({
        year: i === 0 ? 2025 : 2026,
        quarter: i || 4,
        eps: 2,
        availableOn: "2026-11-01",
      })),
      forecast: {
        asOf: "2026-11-01",
        basis: "Adjusted",
        quarters: { 8107: 2, 8108: 2, 8109: 3, 8110: 3 },
        years: { 2026: 8, 2027: 12 },
      },
    },
    "APH",
    "820313",
    cutoff,
  );
  const { trailing } = buildStockFinancials(inputs, cutoff, review);
  assert.equal(trailing.values.gaapEps, 4.6);
  assert.equal(trailing.eps, 8);
  assert.equal(trailing.epsBasis, "Adjusted");
  const valuation = reportValuation({
    price: 120,
    trailing,
    forecast: review.forecast,
    latestQuarter: 8106,
    currentYear: 2026,
  });
  assert.deepEqual(
    valuation.map((row) => row.multiple),
    [15, 12, 15, 10],
  );
  assert.deepEqual(
    valuation.slice(2).map((row) => row.fiscalYear),
    [2026, 2027],
  );
  assert.equal(
    reportValuation({
      price: 120,
      trailing: { eps: -1 },
      forecast: { quarters: { 8107: 2 } },
      latestQuarter: 8106,
    })[0].multiple,
    null,
  );
  assert.equal(
    reportValuation({
      price: 120,
      forecast: { quarters: { 8107: 2 } },
      latestQuarter: 8106,
    })[1].multiple,
    null,
  );
});

test("undated, future and cross-currency observations cannot create trailing EPS", () => {
  const first = inputs.map((row) =>
    row.fiscal_quarter === 8103 ? { ...row, available_date: null } : row,
  );
  assert.equal(buildStockFinancials(first, cutoff).trailing, null);
  const different = inputs.map((row) =>
    row.fiscal_quarter === 8103
      ? { ...row, payload: { ...row.payload, reportedCurrency: "EUR" } }
      : row,
  );
  assert.equal(buildStockFinancials(different, cutoff).trailing, null);
});

function warehouse(identity = "820313", held = false, verified = false) {
  return {
    prepare(sql) {
      assert.match(sql, /^SELECT/);
      return {
        bind(key) {
          return {
            async first() {
              if (sql.includes("fundamental_companies"))
                return {
                  name: "Amphenol",
                  sector: "Technology",
                  cik: "820313",
                };
              if (key.startsWith("fundamental-dataset-quarantine") && held) {
                return {
                  payload: JSON.stringify({
                    symbol: "APH",
                    dataset: "fundamental-statements",
                    status: "quarantined",
                    rule: "review",
                  }),
                };
              }
              if (verified && key === "stock-report:reviewed-earnings:v1:APH")
                return {
                  payload: JSON.stringify({
                    issuer: "820313",
                    symbol: "APH",
                    currency: "USD",
                    perShareBasis: "current-listed-share",
                    gaapPerShareBasisVerified: true,
                    pricePerShareBasisVerified: true,
                    reviewedOn: "2026-12-23",
                    validThrough: cutoff,
                    evidence: "https://example.test/review",
                  }),
                };
              if (key === "monitor-v1:history:APH")
                return {
                  payload: JSON.stringify({
                    until: "2026-12-24",
                    identity,
                    rows: [
                      ["2026-12-23", 114, 115, 114, 115],
                      ["2026-12-24", 120, 120, 120, 120],
                    ],
                  }),
                };
              return null;
            },
            async all() {
              return {
                results: inputs.map((row) => ({
                  ...row,
                  payload: JSON.stringify(row.payload),
                })),
              };
            },
          };
        },
      };
    },
  };
}

test("public report reads only Warehouse data and suppresses prices from a mismatched security", async () => {
  const request = new Request(
    "https://example.test/api/stock-report?symbol=aph",
  );
  const success = await worker.fetch(request, { DB: warehouse() });
  assert.equal(success.status, 200);
  const data = await success.json();
  assert.equal(data.symbol, "APH");
  assert.equal(data.price.close, 120);
  assert.equal(data.valuation[0].multiple, null);
  const verified = await handleStockReport(
    request,
    { DB: warehouse("820313", false, true) },
    () => Date.parse(cutoff),
  );
  assert.equal((await verified.json()).valuation[0].multiple, 120 / 4.6);
  assert.deepEqual(
    data.valuation.slice(1).map((item) => item.multiple),
    [null, null, null],
  );
  const mismatched = await worker.fetch(request, { DB: warehouse("123") });
  assert.equal((await mismatched.json()).price, null);
  const page = await worker.fetch(
    new Request("https://example.test/stock-report"),
  );
  assert.match(
    await page.text(),
    /Stock Overview.*Financial Statements.*Financial Trends/,
  );
  const head = await worker.fetch(
    new Request("https://example.test/stock-report.js", { method: "HEAD" }),
  );
  assert.equal(await head.text(), "");
  const method = await worker.fetch(new Request(request, { method: "POST" }), {
    DB: warehouse(),
  });
  assert.equal(method.status, 405);
});

test("missing reviewed evidence and an unbound preview never supply report fixtures", async () => {
  const request = new Request(
    "https://example.test/api/stock-report?symbol=APH",
  );
  const preview = await worker.fetch(request, {});
  assert.equal(preview.status, 503);
  assert.deepEqual(await preview.json(), {
    error: "The Warehouse is unavailable.",
  });

  const response = await handleStockReport(request, { DB: warehouse() }, () =>
    Date.parse(cutoff),
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.summary, {});
  assert.deepEqual(data.estimates, { quarters: [], years: [] });
  assert.deepEqual(data.momentum, []);
  assert.deepEqual(data.valuationHistory, []);
  assert.equal(data.financials.trailing.values.adjustedEps, null);
  assert.equal(data.financials.trailing.eps, null);
  assert.ok(
    data.financials.quarters.some((row) => Number.isFinite(row.values.gaapEps)),
  );
  assert.ok(data.valuation.every((row) => row.multiple === null));
});

test("historical P/E uses only original eligible vintages and a reviewed share basis", () => {
  const prices = [
    { date: "2026-11-01", value: 120 },
    { date: "2026-11-02", value: 120 },
  ];
  const vintage = {
    asOf: "2026-11-01",
    observedOn: "2026-11-01",
    basis: "Adjusted",
    currency: "USD",
    perShareBasis: "current-listed-share",
    latestReportedQuarter: 8106,
    quarters: { 8107: 2, 8108: 2, 8109: 3, 8110: 3 },
  };
  const history = inputs.map((row) => ({
    ...row,
    observed_at: row.available_date,
  }));
  const reviewed = {
    gaapPerShareBasisVerified: true,
    historicalConsensus: [
      vintage,
      {
        ...vintage,
        observedOn: "2026-11-03",
        quarters: { 8107: 1, 8108: 1, 8109: 1, 8110: 1 },
      },
    ],
    forecast: { quarters: { 8107: 1, 8108: 1, 8109: 1, 8110: 1 } },
  };
  const report = historicalValuations(prices, history, reviewed, "USD");
  assert.deepEqual(
    report.map((row) => row.forwardPe),
    [null, 12],
  );
  assert.equal(report[1].trailingPe, 120 / 4.6);
  assert.equal(
    historicalValuations(prices, history, {}, "USD")[1].trailingPe,
    null,
  );
  assert.equal(
    historicalValuations(
      prices,
      inputs.map((row) => ({ ...row, observed_at: cutoff })),
      reviewed,
      "USD",
    )[1].forwardPe,
    null,
  );
});

test("reviewed estimates retain accounting basis and FY labels without fabricating quarters", () => {
  const forecast = {
    basis: "Adjusted",
    asOf: cutoff,
    quarters: { 8106: 1.5, 8107: 2 },
    years: { 2026: 7, 2027: 8 },
    yearRevenue: { 2027: 900 },
    fiscalPeriods: [
      { year: 2026, start: "2026-01-01", end: "2026-12-31" },
      { year: 2027, start: "2027-01-01", end: "2027-12-31" },
    ],
  };
  const estimates = estimateStatements(forecast, "USD", { id: 8106 });
  assert.deepEqual(
    estimates.quarters.map(({ quarter, values }) => [quarter, values]),
    [[4, { adjustedEps: 2, revenue: null }]],
  );
  assert.deepEqual(
    estimates.years.map(({ date, values }) => [date, values]),
    [
      ["2026-12-31", { adjustedEps: 7, revenue: null }],
      ["2027-12-31", { adjustedEps: 8, revenue: 900 }],
    ],
  );
});
