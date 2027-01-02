import { ownerFetch } from "./research-access-fixture.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.js";
import { handleStockReport } from "../src/stock-report-data.js";
import {
  retainedShareEvidence,
  retainedTrailingGaapClose,
  reviewedGaapObservation,
  retainedMarketCap,
  retainedProfile,
} from "../src/stock-report-retained.js";
import {
  addForecastGrowth,
  buildStockFinancials,
  historicalValuations,
  estimateStatements,
  reportValuation,
  reviewedEarnings,
  trendDefinitions,
} from "../src/stock-report-math.js";
import { stockReportIssuer } from "../src/stock-report-issuer.js";

const cutoff = "2026-12-26";

test("forecast growth matches corresponding fiscal periods and reviewed adjusted EPS bases", () => {
  const currency = "USD";
  const comparable = { adjustmentDefinition: "same-adjustments", adjustedShareBasis: "same-share" };
  const row = (id, fiscalYear, date, revenue, adjustedEps, extras = {}) => ({
    id, fiscalYear, date, currency, ...comparable, ...extras, values: { revenue, adjustedEps },
  });
  const result = addForecastGrowth({
    quarters: [
      row(8110, 2027, "2027-09-30", 120, 3),
      row(8109, 2027, "2027-06-30", 110, 3, { adjustedShareBasis: "other" }),
      row(8108, 2027, "2027-03-31", 110, 3),
    ],
    years: [
      row(8107, 2026, "2026-12-31", 450, 6, { estimate: true }),
      row(8111, 2027, "2027-12-31", 540, 8, { estimate: true }),
    ],
  }, {
    quarters: [
      row(8106, 2026, "2026-09-30", 100, 2),
      row(8105, 2026, "2026-06-30", 100, 2),
      row(8104, 2026, "2026-03-31", 100, 2, { currency: "EUR" }),
    ],
    years: [row(8103, 2025, "2025-12-31", 400, 5, { adjustmentDefinition: "issuer-different" })],
  });
  assert.deepEqual(result.quarters.map((r) => r.values.revenueGrowth), [0.2, 0.1, null]);
  assert.deepEqual(result.quarters.map((r) => r.values.adjustedEpsGrowth), [0.5, null, null]);
  assert.deepEqual(result.years.map((r) => r.values.revenueGrowth), [0.125, 0.2]);
  assert.deepEqual(result.years.map((r) => r.revenueGrowthPriorEstimated), [false, true]);
  assert.deepEqual(result.years.map((r) => r.values.adjustedEpsGrowth), [null, null]);
});

test("issuer reconciliations add historical adjusted EPS without qualifying GAAP price basis", () => {
  for (const [symbol, cik, id, date, gaap, adjusted] of [
    ["APH", "820313", 8098, "2024-09-30", 0.24, 0.25],
    ["AAPL", "320193", 8099, "2024-09-28", 0.97, 1.64],
  ]) {
    const input = {
      fiscal_quarter: id, period_end: date, kind: "income", revision: "1",
      observed_at: "2026-11-27", available_date: "2024-11-01",
      payload: { symbol, cik, reportedCurrency: "USD", epsDiluted: gaap },
    };
    const report = buildStockFinancials([input], cutoff, {
      issuerEvidence: stockReportIssuer(symbol, cik),
    });
    const q = report.latestIncome;
    assert.equal(q.values.adjustedEps, adjusted);
    assert.equal(q.values.gaapEps, gaap);
    assert.equal(q.gaapBasisVerified, false);
  }
});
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
              netCashProvidedByInvestingActivities: -4,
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

test("cash flow accepts the retained investing field and rejects conflicting aliases", () => {
  const revised = inputs.map((row) =>
    row.kind === "cash" && row.fiscal_quarter === 8106
      ? { ...row, payload: { ...row.payload, netInvestingCashFlow: 1 } }
      : row,
  );
  const report = buildStockFinancials(revised, cutoff);
  assert.equal(report.latestIncome.values.investingCash, null);
  assert.equal(report.trailing.values.investingCash, null);
  assert.equal(report.latestIncome.values.dividendsPaid, -1);
});

test("retained cap is a dated, observed and issuer-compatible snapshot", () => {
  const metric = (period, observed, payload) => ({
    kind: "metrics",
    period_end: period,
    observed_at: observed,
    revision: "first",
    payload: { symbol: "APH", reportedCurrency: "USD", ...payload },
  });
  const records = [
    metric("2026-09-30", "2026-11-27", { marketCap: 100 }),
    metric("2026-12-31", "2026-12-31", { marketCap: 120 }),
    metric("2026-10-31", "2026-11-27", { marketCap: 130, cik: "123" }),
    metric("2026-11-30", "2026-12-01", {
      marketCap: 140,
      reportedCurrency: "EUR",
    }),
  ];
  assert.deepEqual(retainedMarketCap(records, "APH", "820313", cutoff), {
    marketCap: 100,
    marketCapCurrency: "USD",
    marketCapAsOf: "2026-09-30",
    marketCapObservedOn: "2026-11-27",
    marketCapSource: "retained-quarter-end",
  });
});

const reviewedDate = "2026-12-28";
const evidence = retainedShareEvidence("APH", "820313", reviewedDate);
const approvedQuarters = Object.entries(evidence.gaapObservations).map(
  ([period, approved]) => ({
    fiscal_quarter: approved.fiscalQuarter,
    kind: "income",
    period_end: period,
    revision: approved.revision,
    available_date: "2026-11-01",
    observed_at: approved.observedAt,
    payload: {
      symbol: "APH",
      cik: "820313",
      reportedCurrency: "USD",
      epsDiluted: approved.eps,
    },
  }),
);

test("approved revisions restore bounded GAAP growth and reject changed vintages", () => {
  const date = reviewedDate;
  assert.equal(retainedShareEvidence("APH", "123", date), undefined);
  assert.equal(retainedShareEvidence("APH", "820313", cutoff), undefined);
  const quarters = approvedQuarters;
  const reviewed = { shareEvidence: evidence };
  const report = buildStockFinancials(quarters, date, reviewed);
  assert.ok(Math.abs(report.trailing.values.gaapEps - 2.305) < 1e-12);
  assert.ok(
    Math.abs(
      report.growth.find(({ field }) => field === "gaapEps").current -
        (2.305 - 1.5) / 1.5,
    ) < 1e-12,
  );
  assert.equal(
    report.growth.find(({ field }) => field === "gaapEps").fiveYear,
    null,
  );
  assert.equal(report.trailing.values.adjustedEps, null);
  assert.equal(
    historicalValuations([{ date, value: 120 }], quarters, reviewed, "USD")[0]
      .trailingPe,
    null,
  );
  const revised = quarters.map((row, i) =>
    i === 7 ? { ...row, revision: "unreviewed" } : row,
  );
  const withheld = buildStockFinancials(revised, date, reviewed);
  assert.equal(withheld.latestIncome.values.gaapEps, 0.79);
  assert.equal(withheld.latestIncome.values.gaapEpsGrowth, null);
  assert.equal(withheld.trailing.values.gaapEps, null);
});

test("profile fallback rejects an altered receipt and performs no lookup for another issuer", async () => {
  let reads = 0;
  const store = {
    async read(key) {
      reads++;
      return {
        data: key.endsWith(":slot:16")
          ? {
              state: "checked",
              http: 200,
              endpoint: "profile",
              params: { symbol: "APH" },
              observedAt: "2026-12-03T22:59:59.497Z",
            }
          : [
              {
                symbol: "APH",
                cik: "820313",
                currency: "USD",
                beta: 9,
                description: "Unreviewed",
              },
            ],
      };
    },
  };
  assert.deepEqual(await retainedProfile(store, "APH", "123", cutoff), {});
  assert.equal(reads, 0);
  assert.deepEqual(await retainedProfile(store, "APH", "820313", cutoff), {});
  assert.equal(reads, 2);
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

function warehouse(
  identity = "820313",
  held = false,
  verified = false,
  { statements = inputs, prices, benchmarks = {} } = {},
) {
  return {
    prepare(sql) {
      assert.match(sql, /^SELECT/);
      assert.doesNotMatch(sql, /stock_report_numeric_observations/);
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
              if (Object.hasOwn(benchmarks, key))
                return { payload: JSON.stringify(benchmarks[key]) };
              if (key === "monitor-v1:history:APH")
                return {
                  payload: JSON.stringify({
                    until: "2026-12-24",
                    identity,
                    rows: prices ?? [
                      ["2026-12-23", 114, 115, 114, 115],
                      ["2026-12-24", 120, 120, 120, 120],
                    ],
                  }),
                };
              return null;
            },
            async all() {
              return {
                results: statements.map((row) => ({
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

test("issuer release computes Stock Report technicals with complete retained histories", async () => {
  const request = new Request(
    "https://example.test/api/stock-report?symbol=APH",
  );
  const until = "2026-12-24";
  const days = Array.from(
    { length: 680 },
    (_, i) => new Date(Date.parse(until) - (679 - i) * 86400000),
  ).filter((d) => d.getUTCDay() > 0 && d.getUTCDay() < 6);
  const series = (base, step) =>
    days.map((day, index) => {
      const close = base + step * index + Math.sin(index / 7);
      return [
        day.toISOString().slice(0, 10),
        close,
        close + 1,
        close - 1,
        close,
        1000 + index,
      ];
    });
  const prices = series(45, 0.07);
  const fixture = {
    prices,
    benchmarks: {
      "monitor-v1:history:XLK": { until, rows: series(169, 0.12) },
      "monitor-v1:history:^GSPC": { until, rows: series(4000, 3.1) },
    },
  };
  const data = await (
    await handleStockReport(
      request,
      { DB: warehouse("820313", false, false, fixture) },
      () => Date.parse(cutoff),
    )
  ).json();
  assert.ok(data.technical.performance.length > 50);
  assert.equal(data.technical.sectorComponents.length, 2);
  assert.equal(data.technical.marketComponents.length, 2);
  assert.ok(Number.isFinite(data.technical.score));
  assert.ok(data.technical.obos);
  assert.equal(data.quote, undefined);
  assert.deepEqual(data.estimates, { quarters: [], years: [] });
  assert.ok(
    data.financials.years.some((row) => row.annualBasis === "Reported"),
  );

  const partial = await (
    await handleStockReport(
      request,
      { DB: warehouse("820313", false, false, { prices }) },
      () => Date.parse(cutoff),
    )
  ).json();
  assert.deepEqual(partial.technical.performance, []);
  assert.equal(partial.technical.marketComponents, null);
  assert.equal(partial.technical.score, null);
  assert.equal(partial.technical.obos, null);
});

test("owner report reads only Warehouse data and suppresses prices from a mismatched security", async () => {
  const request = new Request(
    "https://example.test/api/stock-report?symbol=aph",
  );
  const success = await ownerFetch(worker, request, { DB: warehouse() });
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
  const mismatched = await ownerFetch(worker, request, { DB: warehouse("123") });
  assert.equal((await mismatched.json()).price, null);
  const page = await ownerFetch(worker,
    new Request("https://example.test/stock-report"),
  );
  assert.match(
    await page.text(),
    /Stock Overview.*Financial Statements.*Financial Trends/,
  );
  const head = await ownerFetch(worker,
    new Request("https://example.test/stock-report.js", { method: "HEAD" }),
  );
  assert.equal(await head.text(), "");
  const method = await ownerFetch(worker, new Request(request, { method: "POST" }), {
    DB: warehouse(),
  });
  assert.equal(method.status, 405);
});

test("scoped valuation uses the reconciled dated close and withholds unmatched inputs", async () => {
  const request = new Request(
    "https://example.test/api/stock-report?symbol=APH",
  );
  const prices = [
    ["2026-12-07", 76.15, 76.15, 76.15, 76.15],
    ["2026-12-14", 73.64, 73.64, 73.64, 73.64],
  ];
  const read = async (statements, rows = prices, held = false) => {
    const response = await handleStockReport(
      request,
      { DB: warehouse("820313", held, false, { statements, prices: rows }) },
      () => Date.parse(reviewedDate),
    );
    assert.equal(response.status, 200);
    return response.json();
  };
  const data = await read(approvedQuarters);
  assert.equal(data.price.date, "2026-12-14");
  assert.equal(data.price.close, 73.64);
  assert.equal(data.valuation[0].priceAsOf, "2026-12-07");
  assert.equal(data.valuation[0].basis, "GAAP");
  assert.ok(Math.abs(data.valuation[0].multiple - 76.15 / 2.305) < 1e-12);
  assert.ok(data.valuation.slice(1).every(({ multiple }) => multiple === null));
  assert.deepEqual(data.valuationHistory, []);
  assert.equal(
    (await read(approvedQuarters, prices.slice(1))).valuation[0].multiple,
    null,
  );
  assert.equal(
    (await read(approvedQuarters, [["2026-12-07", 76.16, 76.16, 76.16, 76.16]]))
      .valuation[0].multiple,
    null,
  );
  assert.equal(
    (
      await read(
        approvedQuarters.map((row) => ({
          ...row,
          available_date: "2026-12-07",
        })),
      )
    ).valuation[0].multiple,
    null,
  );
  assert.equal(
    (await read(approvedQuarters, prices, true)).valuation[0].multiple,
    null,
  );
});

test("scoped evidence can reconcile a different issuer and rejects currency or accounting mismatches", () => {
  const other = { ...evidence, symbol: "OTHER", issuer: "123" };
  const rows = approvedQuarters.map((row) => ({
    ...row,
    payload: { ...row.payload, symbol: "OTHER", cik: "123" },
  }));
  assert.equal(reviewedGaapObservation(rows[0], evidence), false);
  const match = buildStockFinancials(rows, reviewedDate, {
    shareEvidence: other,
  }).trailing;
  const prices = [{ date: "2026-12-07", close: 76.15 }];
  assert.equal(
    retainedTrailingGaapClose(prices, "USD", match, other, reviewedDate)?.close,
    76.15,
  );
  assert.equal(
    retainedTrailingGaapClose(prices, "USD", match, other, "2026-12-27"),
    undefined,
  );
  assert.equal(
    retainedTrailingGaapClose(prices, "EUR", match, other, reviewedDate),
    undefined,
  );
  assert.equal(
    retainedTrailingGaapClose(
      prices,
      "USD",
      { ...match, epsBasis: "Adjusted" },
      other,
      reviewedDate,
    ),
    undefined,
  );
});

test("missing reviewed evidence and an unbound preview never supply report fixtures", async () => {
  const request = new Request(
    "https://example.test/api/stock-report?symbol=APH",
  );
  const preview = await ownerFetch(worker, request, {});
  assert.equal(preview.status, 503);
  assert.deepEqual(await preview.json(), {
    error: "The Warehouse is unavailable.",
  });

  const response = await handleStockReport(request, { DB: warehouse() }, () =>
    Date.parse(cutoff),
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.summary.descriptionSource, "Issuer filing");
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
