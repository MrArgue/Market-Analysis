import assert from "node:assert/strict";
import test from "node:test";
import { currentStockReport, fmpConsensusAdjustment } from "../src/stock-report-current.js";
import {
  issuerReportYears,
  stockReportIssuer,
} from "../src/stock-report-issuer.js";

const now = Date.parse("2026-12-30T22:00:00Z");
const id = 8106;
const asOf = "2026-12-30T15:00:00Z";
const shared = {
  currency: "USD",
  shareBasis: "APH-2026-split",
  observedAt: asOf,
  validThrough: "2027-01-02",
};
const period = (year) => ({
  year,
  start: year + "-01-01",
  end: year + "-12-31",
  quarters: ["03-31", "06-30", "09-30", "12-31"].map((end) => year + "-" + end),
});
const context = {
  symbol: "APH",
  issuer: "820313",
  now,
  latestIncome: {
    id,
    date: "2026-09-30",
    currency: "USD",
    incomeAvailable: "2026-10-28",
    incomeObserved: "2026-11-27",
  },
};
const fixture = () => ({
  ...shared,
  symbol: "APH",
  issuer: "820313",
  publication: {
    scope: "public",
    reference: "Synthetic fixture",
    reviewedOn: "2026-12-30",
    validThrough: "2027-01-02",
  },
  fiscalPeriods: [period(2026), period(2027)],
  quote: {
    ...shared,
    kind: "regular-close",
    price: 120,
    session: "2026-12-30",
    quotedAt: "2026-12-30T21:00:00Z",
    observedAt: "2026-12-30T21:01:00Z",
  },
  target: { ...shared, consensus: 150, low: 110, high: 160, median: 151 },
  dividendYield: { ...shared, value: 0, unit: "fraction", zeroVerified: true },
  recommendations: {
    ...shared,
    definitionVerified: true,
    strongBuy: 1,
    buy: 3,
    hold: 2,
    sell: 0,
    strongSell: 0,
    consensus: "Buy",
  },
  estimates: [
    ...[2026, 2027].map((i) => ({
      ...shared,
      id: i,
      date: i + "-12-31",
      frequency: "FY",
      basis: "GAAP",
      eps: 6,
      epsAnalysts: 9,
    })),
    ...["2026-12-31", "2027-03-31", "2027-06-30", "2027-09-30"].map(
      (date, i) => ({
        ...shared,
        id: id + i + 1,
        date,
        frequency: "quarter",
        eps: 2,
        basis: "Adjusted",
        epsAnalysts: 8,
        revenue: 100,
        revenueAnalysts: 12,
        revenueBasisVerified: true,
      }),
    ),
  ],
});

test("licensed current snapshot separates FY valuation, Forward 4Q and dated market fields", () => {
  const result = currentStockReport(fixture(), context);
  assert.deepEqual(
    result.valuation.map((r) => r.multiple),
    [15, 20, 20],
  );
  assert.equal(result.valuation[0].label, "Forward 4Q");
  assert.equal(result.valuation[0].basis, "Adjusted");
  assert.equal(result.valuation[1].fiscalEnd, "2026-12-31");
  assert.equal(result.valuation[1].priceAsOf, "2026-12-30");
  assert.equal(result.summary.upside, 0.25);
  assert.equal(result.summary.dividendYield, 0);
  assert.equal(result.summary.recommendationCounts.sell, 0);
  assert.equal(result.estimates.quarters[0].revenueAnalysts, 12);
});

test("missing, stale, wrong-split and mixed-basis data cannot create a forward multiple", () => {
  const variants = [
    (x) => x.estimates.splice(2, 1),
    (x) => {
      x.estimates[3].basis = "GAAP";
    },
    (x) => {
      x.estimates[3].shareBasis = "unadjusted";
    },
    (x) => {
      x.estimates[3].date = "2027-03-30";
    },
    (x) => {
      x.estimates[3].observedAt = "2026-12-30T21:02:00Z";
    },
    (x) => {
      x.quote.session = "2026-12-29";
    },
    (x) => {
      x.quote.shareBasis = "unadjusted";
    },
    (x) => {
      x.estimates.slice(-4).forEach((r) => {
        r.eps = -1;
      });
    },
  ];
  for (const mutate of variants) {
    const sample = fixture();
    mutate(sample);
    assert.equal(
      currentStockReport(sample, context).valuation[0].multiple,
      null,
    );
  }
  const sample = fixture();
  sample.dividendYield.zeroVerified = false;
  sample.publication.scope = "internal";
  assert.equal(currentStockReport(sample, context), null);
  sample.publication.scope = "public";
  assert.equal(
    currentStockReport(sample, context).summary.dividendYield,
    undefined,
  );
});

test("current indicative upside accepts a newer target while forward P/E still requires as-of consensus", () => {
  const sample = fixture();
  const late = "2026-12-30T21:30:00Z";
  sample.target.observedAt = late;
  for (const estimate of sample.estimates) estimate.observedAt = late;
  const result = currentStockReport(sample, context);
  assert.equal(result.summary.upside, 0.25);
  assert.equal(result.summary.targetObservedAt, late);
  assert.equal(result.summary.upsideQuoteAt, sample.quote.quotedAt);
  assert.equal(result.quote.observedAt, sample.quote.observedAt);
  assert.ok(result.valuation.every((row) => row.multiple === null));
  assert.deepEqual(result.indicativeValuation, []);

  sample.publication.scope = "owner";
  const ownerContext = { ...context, scope: "owner" };
  const owner = currentStockReport(sample, ownerContext);
  assert.ok(owner.valuation.every((row) => row.multiple === null));
  assert.deepEqual(owner.indicativeValuation.map((row) => row.multiple), [15, 20, 20]);
  assert.ok(owner.indicativeValuation.every((row) =>
    row.priceQuotedAt === sample.quote.quotedAt &&
      Date.parse(row.estimateObservedAt) === Date.parse(late),
  ));
  sample.estimates[0].basis = "Unverified";
  const unclassified = currentStockReport(sample, ownerContext);
  assert.equal(unclassified.estimates.years[0].values.unclassifiedEps, 6);
  assert.equal(unclassified.estimates.years[0].values.gaapEps, null);
  assert.deepEqual(unclassified.indicativeValuation.map((row) => row.multiple), [15, 20]);
  sample.estimates[0].basis = "GAAP";
  sample.estimates[3].basis = "GAAP";
  assert.deepEqual(
    currentStockReport(sample, ownerContext).indicativeValuation.map((row) => row.multiple),
    [20, 20],
  );
  sample.quote.session = "2026-12-29";
  assert.deepEqual(currentStockReport(sample, ownerContext).indicativeValuation, []);

  for (const invalidate of [
    (x) => { x.target.validThrough = "2026-12-29"; },
    (x) => { x.target.currency = "EUR"; },
    (x) => { x.target.shareBasis = "unadjusted"; },
    (x) => { x.quote.session = "2026-12-29"; },
    (x) => { x.target.observedAt = "2026-12-30T23:00:00Z"; },
  ]) {
    const invalid = fixture();
    invalidate(invalid);
    const { summary } = currentStockReport(invalid, context);
    assert.equal(summary.upside, undefined);
    assert.equal(summary.upsideQuoteAt, undefined);
  }
});

test("owner Forward Consensus P/E uses only compatible provider-adjusted EPS", () => {
  const sample = fixture();
  sample.publication.scope = "owner";
  const ownerContext = { ...context, scope: "owner" };
  for (const estimate of sample.estimates) {
    estimate.basis = "Adjusted";
    estimate.adjustmentDefinition = fmpConsensusAdjustment;
    estimate.observedAt = "2026-12-30T21:03:00Z";
  }
  const result = currentStockReport(sample, ownerContext);
  assert.ok(result.valuation.every((row) => row.multiple === null));
  assert.deepEqual(result.indicativeValuation, []);
  const [fourQuarters, currentYear, nextYear] = result.forwardConsensusValuation;
  assert.equal(fourQuarters.multiple, 15);
  assert.deepEqual(fourQuarters.fiscalPeriodEnds, [
    "2026-12-31", "2027-03-31", "2027-06-30", "2027-09-30",
  ]);
  assert.equal(fourQuarters.basis, "Adjusted");
  assert.equal(fourQuarters.adjustmentDefinition, fmpConsensusAdjustment);
  assert.equal(fourQuarters.knownAtClose, false);
  assert.equal(fourQuarters.priceObservedAt, sample.quote.observedAt);
  assert.equal(currentYear.multiple, 20);
  assert.equal(nextYear.multiple, 20);

  for (const invalidate of [
    (x) => { x.estimates[3].basis = "GAAP"; },
    (x) => { x.estimates[3].currency = "EUR"; },
    (x) => { x.estimates[3].shareBasis = "other"; },
    (x) => { x.estimates[3].date = "2027-03-30"; },
    (x) => { x.estimates.slice(2).forEach((r) => { r.observedAt = "2026-12-30T21:18:00Z"; }); },
    (x) => { x.estimates.slice(2).forEach((r) => { r.eps = 0; }); },
  ]) {
    const invalid = structuredClone(sample);
    invalidate(invalid);
    assert.deepEqual(
      currentStockReport(invalid, ownerContext).forwardConsensusValuation.map((row) => row.fiscalYear),
      [2026, 2027],
    );
  }
  const oldQuote = structuredClone(sample);
  oldQuote.quote.session = "2026-12-29";
  assert.deepEqual(currentStockReport(oldQuote, ownerContext).forwardConsensusValuation, []);
  sample.publication.scope = "public";
  assert.deepEqual(currentStockReport(sample, context).forwardConsensusValuation, []);
});

test("filed annuals retain native provenance, split basis and explicit derived fallback", () => {
  const issuer = stockReportIssuer("APH", "820313");
  const year = issuerReportYears(
    [{ fiscalYear: 2023, values: { gaapEps: 1 } }],
    issuer,
    "2026-12-30",
    false,
  );
  assert.equal(year[0].annualBasis, "Reported");
  assert.equal(year[0].reportedGaapEps, 3.34);
  assert.equal(year[0].values.gaapEps, 1.67);
  assert.equal(year[1].values.investingCash, -2648600000);
  assert.equal(year.at(-1).annualBasis, "Derived");
  assert.equal(stockReportIssuer("XOM", "2115436"), null);
  const bank = issuerReportYears(
    [],
    stockReportIssuer("JPM", "19617"),
    "2026-12-30",
    true,
  );
  assert.equal(bank[0].values.freeCashFlow, null);
  assert.equal(bank[0].values.operatingCashFlow, -147782000000);
});

test("calendar IDs handle Apple FY rollover and a verified same-cohort extra page", () => {
  const aph = fixture();
  aph.estimates
    .filter((r) => r.frequency === "quarter")
    .forEach((r) => {
      r.cohort = "pilot-1";
    });
  aph.estimates[2].observedAt = "2026-12-30T15:03:00Z";
  const leg = currentStockReport(aph, context).valuation[0];
  assert.equal(leg.multiple, 15);
  assert.equal(leg.estimateObservedAt, "2026-12-30T15:03:00.000Z");
  aph.estimates[2].observedAt = "2026-12-30T15:25:00Z";
  assert.equal(currentStockReport(aph, context).valuation[0].multiple, null);

  // Request order does not establish availability before the actual market timestamp.
  for (const estimate of aph.estimates.filter(
    (row) => row.frequency === "quarter",
  ))
    estimate.observedAt = "2026-12-30T20:56:00Z";
  for (const time of ["2026-12-30T21:00:00Z", "2026-12-30T21:01:01Z"]) {
    aph.estimates[2].observedAt = time;
    const late = currentStockReport(aph, context);
    assert.ok(late.quote);
    assert.equal(late.estimates.quarters.length, 4);
    assert.equal(late.valuation[0].multiple, null);
  }

  const apple = fixture();
  apple.symbol = "AAPL";
  apple.issuer = "320193";
  apple.fiscalPeriods = [
    {
      year: 2026,
      start: "2025-09-28",
      end: "2026-09-26",
      quarters: ["2025-12-27", "2026-03-28", "2026-06-27", "2026-09-26"],
    },
    {
      year: 2027,
      start: "2026-09-27",
      end: "2027-09-25",
      quarters: ["2026-12-26", "2027-03-27", "2027-06-26", "2027-09-25"],
    },
    {
      year: 2028,
      start: "2027-09-26",
      end: "2028-09-30",
      quarters: ["2028-01-01", "2028-04-01", "2028-07-01", "2028-09-30"],
    },
  ];
  for (const [i, row] of apple.estimates.entries()) {
    if (i < 2) {
      row.id += 1;
      row.date = apple.fiscalPeriods[i + 1].end;
    } else {
      row.id += 1;
      row.date = apple.fiscalPeriods[1].quarters[i - 2];
    }
  }
  const result = currentStockReport(apple, {
    ...context,
    symbol: "AAPL",
    issuer: "320193",
    latestIncome: { ...context.latestIncome, id: 8107, date: "2026-09-26" },
  });
  assert.deepEqual(
    result.valuation.map((r) => r.fiscalEnd),
    ["2027-09-25", "2027-09-25", "2028-09-30"],
  );
  assert.equal(result.valuation[0].multiple, 15);
});
