import test from "node:test";
import assert from "node:assert/strict";
import { fixture, createInput, message } from "./ingestion-fixture.js";
import {
  ingestionOperator,
  consumeIngestion,
  repairIngestion,
} from "../src/ingestion-jobs.js";
import { ingestionSpec, ingestionMembers } from "../src/ingestion-manifest.js";
import { returnHistoryKey } from "../src/fundamental-return-basis.js";
import {
  eligibleResearchPrices,
  validateAdjustedRows,
} from "../src/price-quarantine.js";
import { analyzeStudy } from "../src/fundamental-study.js";
import { runFactorResearch } from "../src/factor-research.js";
import { researchIdentity } from "../src/fundamental-study-identities.js";
const prefix = ingestionSpec.id + ":";
const symbol = ingestionMembers[100].representative;

test("AU accepts only its filing-supported predecessor/successor pair and preserves original source CIK", async () => {
  const identity = researchIdentity("AU", ["0001067428", "0001973832"]);
  assert.equal(identity.companyId, "1973832");
  assert.equal(identity.bridge.effective, "2023-09-25");
  assert.throws(() => researchIdentity("AU", ["1973832", "9999999"]));
  assert.throws(() => researchIdentity("UNRELATED", ["1067428", "1973832"]));
  const f = fixture();
  await start(f);
  while (f.read(prefix + "job")?.state !== "loading") await step(f);
  const engine = f.read(prefix + "job");
  engine.cursor = engine.work.findIndex(
    (u) => u.symbol === "AU" && u.type === "financial" && u.stage === 0,
  );
  assert.ok(engine.cursor > 0);
  f.write(prefix + "job", engine);
  const fetcher = async (url, options) => {
    const r = await f.fetcher(url, options),
      u = new URL(url);
    if (
      u.pathname.endsWith("/income-statement") &&
      u.searchParams.get("symbol") === "AU"
    ) {
      const rows = await r.json();
      for (const row of rows) row.cik = "0001067428";
      return Response.json(rows);
    }
    return r;
  };
  await step(f, fetcher);
  await step(f, fetcher);
  assert.notEqual(f.job().state, "paused");
  assert.equal(f.job().consumed, 2);
  const source = f.sql
    .prepare(
      "SELECT payload FROM fundamental_statements WHERE symbol='AU' AND kind='income'",
    )
    .get();
  assert.equal(JSON.parse(source.payload).cik, "0001067428");
  assert.equal(
    f.sql
      .prepare("SELECT cik FROM fundamental_companies WHERE symbol='AU'")
      .get().cik,
    "1973832",
  );
});
async function step(f, fetchImpl = f.fetcher) {
  const body = f.queue.shift();
  assert.ok(body);
  await consumeIngestion({ messages: [message(body)] }, f.env, {
    clock: f.clock,
    fetchImpl,
  });
  f.tick();
}
async function start(f) {
  await ingestionOperator(f.env, createInput, f.clock);
}
function badProvider(f, mode = "ohlc") {
  return async (url, options) => {
    const response = await f.fetcher(url, options),
      u = new URL(url);
    if (
      u.pathname.endsWith("/dividend-adjusted") &&
      u.searchParams.get("symbol") === symbol &&
      u.searchParams.get("from") === "2020-11-20"
    ) {
      const rows = await response.json();
      if (mode === "symbol") rows[0].symbol = "UNEXPECTED";
      else rows[0].adjClose = 13;
      return Response.json(rows);
    }
    return response;
  };
}
test("isolated price quarantine preserves receipts and fundamentals; remaining frozen build completes under original budget", async () => {
  const f = fixture();
  await start(f);
  const fetcher = badProvider(f);
  for (let n = 0; n < 2000 && f.job().state !== "ready"; n++) {
    assert.notEqual(f.job().state, "paused");
    await step(f, fetcher);
  }
  assert.equal(f.job().state, "ready");
  assert.equal(f.job().consumed, 1349);
  assert.equal(f.calls.length, 1349);
  const record = f.read(prefix + "quarantine:" + symbol),
    engine = f.read(prefix + "job");
  assert.equal(record.rule, "adjusted_ohlc_integrity");
  assert.equal(record.status, "quarantined");
  assert.deepEqual(record.dates, ["2021-01-04"]);
  assert.equal(record.invalidObservations, 1);
  assert.equal(engine.quarantines.length, 1);
  assert.equal(engine.completedCompanies.length, 150);
  assert.equal(engine.completedPrices.length, 149);
  assert.equal(f.read(returnHistoryKey(symbol, "total")), null);
  assert.ok(
    f.sql
      .prepare("SELECT completed_at FROM fundamental_ingestion WHERE symbol=?")
      .get(symbol).completed_at,
  );
  const receipt = f.sql
    .prepare("SELECT receipt FROM ingestion_attempts WHERE request_key=?")
    .get("price:" + symbol + ":1");
  assert.equal(JSON.parse(receipt.receipt)[0].adjClose, 13);
  assert.equal(
    f.sql
      .prepare("SELECT count(*) n FROM ingestion_attempts WHERE request_key=?")
      .get("price:" + symbol + ":2").n,
    0,
  );
  assert.equal(f.read("fundamental-milestone-100-v1:job").attempts, 399);
  const status = await (
    await ingestionOperator(f.env, { action: "status" }, f.clock)
  ).json();
  assert.equal(status.exceptions[0].symbol, symbol);
  assert.equal(status.validatedPriceHistories, 261);
});
test("failed quarantine persistence pauses; replay uses checked receipt without another provider attempt", async () => {
  const f = fixture();
  await start(f);
  const fetcher = badProvider(f);
  let failed = false;
  f.fail((q, args) => {
    if (
      !failed &&
      q.startsWith("INSERT INTO market_history_cache") &&
      args[0] === prefix + "quarantine:" + symbol
    ) {
      failed = true;
      return true;
    }
    return false;
  });
  for (let n = 0; n < 100 && f.job().state !== "paused"; n++)
    await step(f, fetcher);
  assert.ok(failed);
  assert.equal(f.job().state, "paused");
  assert.equal(f.read(prefix + "quarantine:" + symbol), null);
  const consumed = f.job().consumed,
    requests = f.calls.length;
  await ingestionOperator(
    f.env,
    { action: "resume", id: f.job().id, confirm: true },
    f.clock,
  );
  if (!f.queue.length) {
    f.tick(180001);
    await repairIngestion(f.env, f.clock);
  }
  await step(f, fetcher);
  assert.equal(f.job().consumed, consumed);
  assert.equal(f.calls.length, requests);
  assert.equal(f.read(prefix + "quarantine:" + symbol).status, "quarantined");
  // Replay an old delivery after checkpoint completion, including the skip unit.
  const old = {
    jobId: f.job().id,
    seq: f.job().seq - 1,
    manifestHash: f.job().manifest_hash,
  };
  await consumeIngestion({ messages: [message(old), message(old)] }, f.env, {
    clock: f.clock,
    fetchImpl: fetcher,
  });
  assert.equal(f.job().consumed, consumed);
});
test("unexpected provider identity remains a job-level stop and cannot become a quarantine", async () => {
  const f = fixture();
  await start(f);
  const fetcher = badProvider(f, "symbol");
  for (let n = 0; n < 100 && f.job().state !== "paused"; n++)
    await step(f, fetcher);
  assert.equal(f.job().state, "paused");
  assert.equal(f.read(prefix + "quarantine:" + symbol), null);
  assert.match(
    f.read(prefix + "job").error,
    /Unexpected adjusted security symbol/,
  );
});

test("quarantine marker committed before interrupted engine checkpoint recovers without another request", async () => {
  const f = fixture();
  await start(f);
  const fetcher = badProvider(f);
  f.fail(
    (q, args) =>
      q.startsWith("INSERT INTO market_history_cache") &&
      args[0] === prefix + "job" &&
      !!f.read(prefix + "quarantine:" + symbol),
  );
  for (let n = 0; n < 100 && f.job().state !== "paused"; n++)
    await step(f, fetcher);
  assert.equal(f.job().state, "paused");
  assert.ok(f.read(prefix + "quarantine:" + symbol));
  const consumed = f.job().consumed,
    requests = f.calls.length;
  f.fail(null);
  await ingestionOperator(
    f.env,
    { action: "resume", id: f.job().id, confirm: true },
    f.clock,
  );
  if (!f.queue.length) {
    f.tick(180001);
    await repairIngestion(f.env, f.clock);
  }
  await step(f, fetcher);
  assert.equal(f.job().consumed, consumed);
  assert.equal(f.calls.length, requests);
  assert.equal(f.read(prefix + "job").quarantines.length, 1);
});

test("invalid shared benchmark remains a global stop even when stock also has a dataset issue", async () => {
  const f = fixture();
  await start(f);
  while (f.read(prefix + "job")?.state !== "loading") await step(f);
  f.write(returnHistoryKey("SPY", "total"), { basis: "unverified", rows: [] });
  for (let n = 0; n < 100 && f.job().state !== "paused"; n++)
    await step(f, badProvider(f));
  assert.equal(f.job().state, "paused");
  assert.match(f.read(prefix + "job").error, /market calendar/);
  assert.equal(f.read(prefix + "quarantine:" + symbol), null);
});

test("missing volume is an observation warning while valid OHLC remains publishable", async () => {
  const f = fixture();
  await start(f);
  const fetcher = async (url, options) => {
    const r = await f.fetcher(url, options),
      u = new URL(url);
    if (u.pathname.endsWith("/dividend-adjusted")) {
      const rows = await r.json();
      for (const row of rows) row.volume = null;
      return Response.json(rows);
    }
    return r;
  };
  for (let n = 0; n < 100 && !f.read(returnHistoryKey(symbol, "total")); n++)
    await step(f, fetcher);
  assert.ok(f.read(returnHistoryKey(symbol, "total")));
  assert.equal(f.read(prefix + "quarantine:" + symbol), null);
  assert.ok(
    f
      .read(prefix + "job")
      .quality.some(
        (q) => q.symbol === symbol && q.flag === "invalid_volume_preserved",
      ),
  );
});
test("fourth isolated dataset exception pauses for systemic review", async () => {
  const f = fixture();
  await start(f);
  const fetcher = badProvider(f);
  while (f.read(prefix + "job")?.state !== "loading") await step(f);
  const engine = f.read(prefix + "job");
  engine.quarantines = [
    { symbol: "one", dataset: "dividend-adjusted-history" },
    { symbol: "two", dataset: "dividend-adjusted-history" },
    { symbol: "three", dataset: "dividend-adjusted-history" },
  ];
  f.write(prefix + "job", engine);
  for (let n = 0; n < 100 && f.job().state !== "paused"; n++)
    await step(f, fetcher);
  assert.equal(f.job().state, "paused");
  assert.match(f.read(prefix + "job").error, /systemic review/);
  assert.equal(f.read(prefix + "quarantine:" + symbol), null);
});
test("strict OHLC validation never repairs rounded values; research quarantine overrides supplied prices", () => {
  const row = {
    date: "2021-06-11",
    adjOpen: 9.95,
    adjHigh: 9.95,
    adjLow: 9.95,
    adjClose: 9.96,
  };
  assert.throws(() => validateAdjustedRows([row], "2021-01-01", "2021-12-31"));
  assert.equal(row.adjClose, 9.96);
  assert.equal(row.adjHigh, 9.95);
  const input = {
    companies: [
      {
        symbol: "PL",
        companyId: "1836833",
        sector: "Industrials",
        statements: [],
      },
    ],
    prices: { PL: [{ date: "2021-06-11", open: 10 }], SPY: [], "^GSPC": [] },
    asOf: "2026-11-20",
    priceBasis: "vendor-split-adjusted-price-only",
    priceQuarantines: [
      {
        symbol: "PL",
        status: "quarantined",
        dataset: "dividend-adjusted-history",
      },
    ],
  };
  assert.equal(eligibleResearchPrices(input).PL, undefined);
  assert.equal(input.prices.PL.length, 1);
  const study = analyzeStudy(input, { includePanels: false });
  assert.equal(study.report.coverage.length, 1);
  assert.equal(study.report.priceQuarantines[0].symbol, "PL");
  const factors = runFactorResearch(input, {
    factors: [{ id: "cash", metric: "ocf_ttm", operations: [] }],
    bins: 5,
  });
  assert.deepEqual(factors.unpricedCompanies, ["PL"]);
  assert.equal(factors.companies, 1);
  assert.throws(() =>
    eligibleResearchPrices({
      ...input,
      priceQuarantines: [
        {
          symbol: "SPY",
          status: "quarantined",
          dataset: "dividend-adjusted-history",
        },
      ],
    }),
  );
});
