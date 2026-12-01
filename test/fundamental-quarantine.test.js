import test from "node:test";
import assert from "node:assert/strict";
import { fixture, createInput, message } from "./ingestion-fixture.js";
import {
  ingestionOperator,
  consumeIngestion,
  repairIngestion,
} from "../src/ingestion-jobs.js";
import { ingestionSpec } from "../src/ingestion-manifest.js";
import {
  reviewedFundamentalIssue,
  fundamentalQuarantineKey,
  eligibleFundamentalCompanies,
} from "../src/fundamental-quarantine.js";
import { researchIdentity } from "../src/fundamental-study-identities.js";
import { handleFundamentals } from "../src/fundamental-data.js";
import { handleFinancialFactor } from "../src/financial-factor-data.js";
const prefix = ingestionSpec.id + ":";
const badRow = { symbol: "PEG", cik: "0000081033", date: "2026-09-30" };
const provider = (f) => async (url, options) => {
  const r = await f.fetcher(url, options),
    u = new URL(url);
  if (
    u.pathname.endsWith("/income-statement") &&
    u.searchParams.get("symbol") === "PEG"
  ) {
    const rows = await r.json();
    rows[0].cik = "0000081033";
    return Response.json(rows);
  }
  return r;
};
async function step(f, fetchImpl) {
  const body = f.queue.shift();
  assert.ok(body);
  await consumeIngestion({ messages: [message(body)] }, f.env, {
    clock: f.clock,
    fetchImpl,
  });
  f.tick();
}
async function preparePeg(f) {
  await ingestionOperator(f.env, createInput, f.clock);
  while (f.read(prefix + "job")?.state !== "loading") await step(f, f.fetcher);
  const e = f.read(prefix + "job");
  e.cursor = e.work.findIndex(
    (u) => u.symbol === "PEG" && u.type === "financial" && u.stage === 0,
  );
  assert.ok(e.cursor > 0);
  f.write(prefix + "job", e);
}
test("PEG subsidiary is never accepted as parent; only the exact reviewed source is eligible for rejection/quarantine", () => {
  assert.throws(() => researchIdentity("PEG", ["788784", "81033"]));
  assert.ok(
    reviewedFundamentalIssue("PEG", "income-statement", "788784", [badRow]),
  );
  for (const rows of [
    [{ ...badRow, cik: "99999" }],
    [{ ...badRow, date: "2026-06-30" }],
    [badRow, { ...badRow, cik: "99999" }],
    [{ ...badRow, symbol: "OTHER" }],
  ])
    assert.equal(
      reviewedFundamentalIssue("PEG", "income-statement", "788784", rows),
      null,
    );
  assert.equal(
    reviewedFundamentalIssue("PEG", "balance-sheet-statement", "788784", [
      badRow,
    ]),
    null,
  );
  assert.equal(
    reviewedFundamentalIssue("OTHER", "income-statement", "788784", [badRow]),
    null,
  );
});
test("financial quarantine preserves the rejected receipt, excludes public calculations and research, and completes remaining work", async () => {
  const f = fixture();
  await ingestionOperator(f.env, createInput, f.clock);
  const fetcher = provider(f);
  for (let n = 0; n < 2000 && f.job().state !== "ready"; n++) {
    assert.notEqual(f.job().state, "paused");
    await step(f, fetcher);
  }
  assert.equal(f.job().state, "ready");
  assert.equal(f.job().consumed, 1346);
  assert.equal(f.calls.length, 1346);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM fundamental_statements WHERE symbol='PEG'",
      )
      .get().n,
    0,
  );
  assert.equal(
    f.sql
      .prepare("SELECT count(*) n FROM fundamental_results WHERE symbol='PEG'")
      .get().n,
    0,
  );
  const q = f.read(fundamentalQuarantineKey("PEG"));
  assert.equal(q.dataset, "fundamental-statements");
  assert.equal(q.reportedCompanyId, "81033");
  const receipt = f.sql
    .prepare(
      "SELECT receipt FROM ingestion_attempts WHERE request_key='financial:PEG:income-statement'",
    )
    .get();
  assert.equal(JSON.parse(receipt.receipt)[0].cik, "0000081033");
  const status = await (
    await ingestionOperator(f.env, { action: "status" }, f.clock)
  ).json();
  assert.equal(status.companiesCompleted, 249);
  assert.equal(status.companiesProcessed, 250);
  assert.equal(status.validatedStockHistories, 250);
  assert.ok(f.read(prefix + "coverage:PEG").datasetExceptions.length);
  const r = await handleFundamentals(
    new Request("https://app.test/api/fundamental-momentum?symbol=PEG"),
    f.env,
  );
  assert.equal(r.status, 409);
  const m = await handleFinancialFactor(
    new Request("https://app.test/api/financial-factor?symbol=PEG"),
    f.env,
    f.clock,
  );
  assert.equal(m.status, 409);
  const input = {
    companies: [{ symbol: "PEG", statements: [{ payload: { revenue: 1 } }] }],
    fundamentalQuarantines: [q],
  };
  assert.equal(eligibleFundamentalCompanies(input)[0].statements.length, 0);
  assert.equal(input.companies[0].statements.length, 1);
});
test("financial quarantine survives interruption after marker persistence without another request or accepting source rows", async () => {
  const f = fixture();
  await preparePeg(f);
  const fetcher = provider(f);
  await step(f, fetcher);
  f.fail(
    (q, args) =>
      q.startsWith("INSERT INTO market_history_cache") &&
      args[0] === prefix + "job" &&
      !!f.read(fundamentalQuarantineKey("PEG")),
  );
  await step(f, fetcher);
  assert.equal(f.job().state, "paused");
  assert.equal(f.job().consumed, 2);
  assert.ok(f.read(fundamentalQuarantineKey("PEG")));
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
  assert.equal(f.calls.length, 2);
  assert.equal(f.job().consumed, 2);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM fundamental_statements WHERE symbol='PEG'",
      )
      .get().n,
    0,
  );
});
test("financial marker write failures and pre-existing sources still stop globally", async () => {
  for (const priorSource of [false, true]) {
    const f = fixture();
    await preparePeg(f);
    const fetcher = provider(f);
    await step(f, fetcher);
    if (priorSource)
      f.sql
        .prepare(
          "INSERT INTO fundamental_statements SELECT 'PEG',kind,fiscal_quarter,period_end,filing_date,accepted_at,earnings_date,available_date,observed_at,source,revision,payload FROM fundamental_statements WHERE symbol='AAPL' LIMIT 1",
        )
        .run();
    else
      f.fail(
        (q, args) =>
          q.startsWith("INSERT INTO market_history_cache") &&
          args[0] === fundamentalQuarantineKey("PEG"),
      );
    await step(f, fetcher);
    assert.equal(f.job().state, "paused");
    assert.equal(f.read(fundamentalQuarantineKey("PEG")), null);
    assert.equal(f.job().consumed, 2);
  }
});
