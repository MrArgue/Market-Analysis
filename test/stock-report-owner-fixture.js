import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { ownerStockReportKey } from "../src/stock-report-owner.js";
import { fmpConsensusAdjustment } from "../src/stock-report-current.js";

const migrations = new URL("../migrations/", import.meta.url);
const fiscalDate = (year, quarter) =>
  year + "-" + ["03-31", "06-30", "09-30", "12-31"][quarter - 1];
const time = (s) => Date.parse("2026-12-30T" + s + "Z");
const identity = { symbol: "APH", issuer: "820313" };
export const ownerFixtureNow = time("22:00:00");
export const ownerFixtureClose = 120;

export function ownerProjectionFixture({
  pending = false,
  lateAnnual = false,
  unverifiedQuarter = false,
  unverifiedAnnual = false,
} = {}) {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys=ON");
  for (const name of readdirSync(migrations)
    .filter((name) => name.endsWith(".sql"))
    .sort())
    sql.exec(readFileSync(new URL(name, migrations), "utf8"));

  const id = "stock-report-numeric-pilot-v1";
  const expiresAt = Date.parse("2027-01-02T00:00:00Z");
  const retainUntil = Date.parse("2027-01-04T00:00:00Z");
  const entries = [
    {
      endpoint: "analyst-estimates",
      period: "quarter",
      rows: [
        [2026, 4],
        [2027, 1],
        [2027, 2],
        [2027, 3],
      ].map(([y, q]) => [
        fiscalDate(y, q),
        {
          epsAvg: 2,
          numAnalystsEps: 5,
          revenueAvg: 10e9,
          numAnalystsRevenue: 4,
        },
      ]),
    },
    {
      endpoint: "analyst-estimates",
      period: "annual",
      rows: [2026, 2027].map((y) => [
        fiscalDate(y, 4),
        { epsAvg: 8, numAnalystsEps: 5 },
      ]),
    },
    {
      endpoint: "price-target-consensus",
      rows: [
        [
          null,
          {
            targetLow: 80,
            targetHigh: 150,
            targetMedian: 120,
            targetConsensus: 126,
          },
        ],
      ],
    },
    {
      endpoint: "grades-consensus",
      rows: [
        [
          null,
          {
            strongBuy: 2,
            buy: 4,
            hold: 1,
            sell: 0,
            strongSell: 0,
            consensus: "Buy",
          },
        ],
      ],
    },
    { endpoint: "ratios-ttm", rows: [[null, { dividendYieldTTM: 1.25 }]] },
    {
      endpoint: "quote",
      rows: [
        [
          null,
          { price: ownerFixtureClose, timestamp: time("21:00:00") / 1000 },
        ],
      ],
    },
  ];
  const manifest = JSON.stringify({
    id,
    expiresAt,
    initialCeiling: entries.length,
    retryCeiling: 0,
    slots: entries.map(({ endpoint, period, rows }) => ({
      endpoint,
      period,
      symbol: identity.symbol,
      limit: rows.length,
      retry: false,
    })),
  });
  const digest = createHash("sha256").update(manifest).digest("hex");
  sql
    .prepare("INSERT INTO stock_report_numeric_policy VALUES(?,?,?,?,?)")
    .run(id, digest, "synthetic-test-license", time("15:00:00"), retainUntil);
  sql
    .prepare(
      `INSERT INTO fmp_feasibility_allocations
    (id,digest,manifest,initial_ceiling,retry_ceiling,expires_at,created_at) VALUES (?,?,?,?,?,?,?)`,
    )
    .run(id, digest, manifest, entries.length, 0, expiresAt, time("15:00:01"));
  entries.forEach(({ endpoint, period, rows }, slot) => {
    if (pending && slot === entries.length - 1) return;
    const observed = lateAnnual && period === "annual"
      ? time("21:10:00")
      : slot === 5 ? time("21:01:00") : time("15:05:00") + slot * 1000;
    sql
      .prepare(
        "INSERT INTO fmp_feasibility_attempts (allocation_id,slot,ordinal,state,reserved_at) VALUES(?,?,1,'reserved',?)",
      )
      .run(id, slot, observed - 1);
    rows.forEach(([date, values], i) => {
      sql
        .prepare(
          `INSERT INTO stock_report_numeric_observations
        (allocation_id,slot,ordinal,row_index,symbol,requested_issuer_cik,endpoint,frequency,target_date,observed_at,values_json)
        VALUES(?,?,1,?,?,?,?,?,?,?,?)`,
        )
        .run(
          id,
          slot,
          i,
          identity.symbol,
          identity.issuer,
          endpoint,
          period ?? null,
          date,
          observed,
          JSON.stringify({
            ...values,
            notForDisplay: "private synthetic marker",
          }),
        );
    });
    sql
      .prepare(
        "UPDATE fmp_feasibility_attempts SET state='checked',http=200,summary='{}',finished_at=? WHERE allocation_id=? AND slot=?",
      )
      .run(observed, id, slot);
  });
  const review = {
    ...identity,
    issuerVerified: true,
    allocationId: id,
    manifestDigest: digest,
    currency: "USD",
    shareBasis: "test-verified-basis",
    publication: {
      scope: "owner",
      reference: "synthetic review only",
      reviewedOn: "2026-12-30",
      validThrough: "2027-01-05",
    },
    fiscalPeriods: [2026, 2027].map((year) => ({
      year,
      start: year + "-01-01",
      end: fiscalDate(year, 4),
      quarters: [1, 2, 3, 4].map((q) => fiscalDate(year, q)),
    })),
    estimates: [
      ...[8107, 8108, 8109, 8110].map((id, rowIndex) => ({
        slot: 0,
        rowIndex,
        id,
        basis: unverifiedQuarter && rowIndex === 0 ? "Unverified" : "Adjusted",
        revenueBasisVerified: true,
      })),
      ...[2026, 2027].map((id, rowIndex) => ({
        slot: 1,
        rowIndex,
        id,
        basis: unverifiedAnnual && rowIndex === 1 ? "Unverified" : "Adjusted",
      })),
    ],
    target: { slot: 2, rowIndex: 0 },
    recommendations: { slot: 3, rowIndex: 0, definitionVerified: true },
    dividendYield: { slot: 4, rowIndex: 0, unit: "percent" },
    quote: {
      slot: 5,
      rowIndex: 0,
      kind: "regular-close",
      session: "2026-12-30",
    },
  };
  // Only these synthetic retained filings and captured observations are read by the preview.
  const nowDate = "2026-10-31";
  const financials = Array.from({ length: 24 }, (_, i) => {
    const id = 8083 + i,
      year = Math.floor(id / 4),
      quarter = (id % 4) + 1,
      date = fiscalDate(year, quarter);
    const known = new Date(Date.parse(date) + 30 * 86400000)
      .toISOString()
      .slice(0, 10);
    return ["income", "balance", "cash"].map((kind) => ({
      fiscal_quarter: id,
      symbol: identity.symbol,
      kind,
      period_end: date,
      available_date: known,
      observed_at: known,
      revision: "fixture",
      source: "synthetic",
      payload: JSON.stringify({
        symbol: identity.symbol,
        cik: identity.issuer,
        reportedCurrency: "USD",
        revenue: 1000000000 + i * 17000000,
        epsDiluted: 1 + i / 100,
        totalAssets: 3000000000,
        operatingCashFlow: 150000000,
        netCashProvidedByInvestingActivities: -42000000,
        netDividendsPaid: -12000000,
      }),
    }));
  }).flat();
  const reviewedEarnings = {
    ...identity,
    reviewedOn: nowDate,
    validThrough: "2027-01-01",
    evidence: "https://example.test/synthetic-earnings",
    currency: "USD",
    perShareBasis: "current-listed-share",
    adjustedActuals: financials.filter((row) => row.kind === "income").slice(-8).map((row) => ({
      year: Math.floor(row.fiscal_quarter / 4),
      quarter: row.fiscal_quarter % 4 + 1,
      eps: 1.6,
      availableOn: row.available_date,
      adjustmentDefinition: fmpConsensusAdjustment,
      adjustedShareBasis: review.shareBasis,
    })),
  };
  const ctx = {
    ...identity,
    now: ownerFixtureNow,
    latestIncome: {
      id: 8106,
      date: "2026-09-30",
      currency: "USD",
      incomeAvailable: nowDate,
      incomeObserved: nowDate,
    },
  };
  const store = {
    async read(key) {
      return key === ownerStockReportKey + identity.symbol
        ? { data: review }
        : null;
    },
  };
  const db = {
    prepare(query) {
      if (!query.startsWith("SELECT"))
        throw Error("Expected SELECT-only fixture");
      return {
        bind(...args) {
          return {
            async first() {
              if (query.includes("FROM fundamental_companies"))
                return {
                  name: "Synthetic Industry Company",
                  sector: "Technology",
                  cik: identity.issuer,
                };
              if (args[0] === ownerStockReportKey + identity.symbol)
                return { payload: JSON.stringify(review) };
              if (args[0] === "stock-report:reviewed-earnings:v1:" + identity.symbol)
                return { payload: JSON.stringify(reviewedEarnings) };
              return null;
            },
            async all() {
              if (query.includes("FROM stock_report_numeric_observations"))
                return { results: sql.prepare(query).all(...args) };
              return { results: financials };
            },
          };
        },
      };
    },
  };
  return {
    sql,
    review,
    ctx,
    db,
    store,
    retainUntil,
    purge() {
      sql
        .prepare("INSERT INTO stock_report_numeric_purge VALUES(?,?,?,?,?)")
        .run(
          id,
          "licensed-removal",
          "synthetic-removal",
          ownerFixtureNow,
          entries.reduce((n, e) => n + e.rows.length, 0),
        );
    },
  };
}
