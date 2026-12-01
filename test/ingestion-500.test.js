import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture, createInput, message } from "./ingestion-fixture.js";
import {
  ingestionOperator,
  consumeIngestion,
  repairIngestion,
} from "../src/ingestion-jobs.js";
import {
  milestone500Manifest,
  ingestionMilestones,
  hashManifest,
  inheritedQuarantines,
} from "../src/ingestion-milestones.js";
import { returnHistoryKey } from "../src/fundamental-return-basis.js";
const oldScope = ingestionMilestones[250].spec.id,
  scope = milestone500Manifest.spec.id;
const migration = readFileSync(
  new URL("../migrations/0005_ingestion_500_budget.sql", import.meta.url),
  "utf8",
);
const quarantines = [
  {
    symbol: "PL",
    companyId: "1836833",
    dataset: "dividend-adjusted-history",
    status: "quarantined",
    rule: "adjusted_ohlc_integrity",
    dates: ["2021-06-11"],
    source: "fixture-original",
    invalidObservations: 1,
  },
  {
    symbol: "PEG",
    companyId: "788784",
    dataset: "fundamental-statements",
    status: "quarantined",
    rule: "unverified_parent_subsidiary_reporting_scope",
    dates: ["2026-09-30"],
    source: "fixture-original",
    invalidObservations: 1,
  },
];
async function preparedFixture(migrate = true) {
  const f = fixture({ manifest: milestone500Manifest, reused: 250 });
  f.sql.prepare("DELETE FROM fundamental_statements WHERE symbol='PEG'").run();
  f.sql.prepare("DELETE FROM fundamental_ingestion WHERE symbol='PEG'").run();
  f.sql
    .prepare("DELETE FROM market_history_cache WHERE cache_key=?")
    .run(returnHistoryKey("PL", "total"));
  f.write(oldScope + ":job", {
    id: "old-job",
    state: "ready",
    coverageCursor: 250,
    quarantines,
  });
  f.sql
    .prepare(
      "INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES('old-job','old-key',?,?,?,'original-bookmark','running',1350,1,1)",
    )
    .run(
      oldScope,
      await hashManifest(ingestionMilestones[250]),
      JSON.stringify(ingestionMilestones[250]),
    );
  const ins = f.sql.prepare(
    "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) VALUES('old-job',?,1,'checked',1)",
  );
  for (let i = 0; i < 1345; i++) ins.run("original:" + i);
  f.sql
    .prepare("UPDATE ingestion_jobs SET state='ready' WHERE id='old-job'")
    .run();
  f.env.INGESTION_ENABLED = "disabled";
  f.env.INGESTION_500_ENABLED = "approved-v1";
  if (migrate) f.sql.exec("BEGIN;" + migration + "COMMIT;");
  const current = () =>
    f.sql.prepare("SELECT * FROM ingestion_jobs WHERE scope=?").get(scope);
  return { ...f, current };
}
const input = { ...createInput, milestone: 500 };
async function step(f, body = f.queue.shift()) {
  assert.ok(body);
  const m = message(body),
    n = f.queries();
  await consumeIngestion({ messages: [m] }, f.env, {
    clock: f.clock,
    fetchImpl: f.fetcher,
  });
  assert.ok(f.queries() - n < 1000);
  f.tick();
  return m;
}
test("migration preserves jobs and child receipts with foreign keys enabled", async () => {
  const f = await preparedFixture(false);
  const old = f.sql.prepare("SELECT * FROM ingestion_jobs").all(),
    attempts = f.sql
      .prepare("SELECT * FROM ingestion_attempts ORDER BY request_key")
      .all();
  f.sql.exec("BEGIN;" + migration + "COMMIT;");
  assert.deepEqual(f.sql.prepare("SELECT * FROM ingestion_jobs").all(), old);
  assert.deepEqual(
    f.sql
      .prepare("SELECT * FROM ingestion_attempts ORDER BY request_key")
      .all(),
    attempts,
  );
  assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(f.sql.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
  assert.throws(
    () => f.sql.prepare("UPDATE ingestion_jobs SET consumed=0").run(),
    /cannot be refunded/,
  );
  assert.throws(
    () => f.sql.prepare("UPDATE ingestion_jobs SET attempt_ceiling=2250").run(),
    /immutable/,
  );
  assert.equal(f.calls.length, 0);
});
test("migration refuses active or paused jobs and rolls back intact", async () => {
  const f = await preparedFixture(false);
  f.sql.prepare("UPDATE ingestion_jobs SET state='paused'").run();
  assert.throws(() => f.sql.exec("BEGIN;" + migration + "COMMIT;"), /CHECK/);
  f.sql.exec("ROLLBACK");
  assert.equal(
    f.sql.prepare("SELECT consumed FROM ingestion_jobs").get().consumed,
    1345,
  );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM ingestion_attempts").get().n,
    1345,
  );
});
test("500 defaults disabled and rejects unknown or caller-expanded milestones", async () => {
  const f = await preparedFixture();
  delete f.env.INGESTION_500_ENABLED;
  assert.equal((await ingestionOperator(f.env, input, f.clock)).status, 503);
  assert.equal(
    (await ingestionOperator(f.env, { ...input, milestone: 1000 }, f.clock))
      .status,
    400,
  );
  f.env.INGESTION_500_ENABLED = "approved-v1";
  assert.equal(
    (await ingestionOperator(f.env, { ...input, budget: 2251 }, f.clock))
      .status,
    400,
  );
  assert.equal(f.current(), undefined);
  assert.equal(f.calls.length, 0);
});
test("prior accounting and unresolved quarantine register must match before creation", async () => {
  const f = await preparedFixture();
  f.write(oldScope + ":job", {
    state: "ready",
    coverageCursor: 250,
    quarantines: [],
  });
  assert.equal((await ingestionOperator(f.env, input, f.clock)).status, 409);
  assert.equal(f.current(), undefined);
  assert.throws(() =>
    inheritedQuarantines({
      state: "ready",
      coverageCursor: 250,
      quarantines: [...quarantines, { symbol: "OTHER" }],
    }),
  );
});
test("500 build reuses prior datasets, carries quarantines and spends exactly 2250 requests once", async () => {
  const f = await preparedFixture();
  const sources = f.sql
    .prepare("SELECT * FROM fundamental_statements ORDER BY symbol,kind")
    .all();
  const oldAttempts = f.sql
    .prepare(
      "SELECT * FROM ingestion_attempts WHERE job_id='old-job' ORDER BY request_key",
    )
    .all();
  const responses = await Promise.all([
    ingestionOperator(f.env, input, f.clock),
    ingestionOperator(f.env, input, f.clock),
  ]);
  for (const r of responses) assert.equal(r.status, 200);
  const first = f.queue[0];
  await step(f);
  await step(f, first);
  let max = 3300;
  while (f.current().state !== "ready" && max--) {
    await step(f);
    assert.ok(
      ["queued", "running", "ready"].includes(f.current().state),
      JSON.stringify(f.current()),
    );
  }
  assert.equal(f.current().state, "ready");
  assert.equal(f.calls.length, 2250);
  assert.equal(new Set(f.calls.map(JSON.stringify)).size, 2250);
  assert.ok(
    f.calls.every((c) =>
      milestone500Manifest.members
        .slice(250)
        .some((x) => x.representative === c[1]),
    ),
  );
  assert.equal(f.current().consumed, 2250);
  assert.equal(f.read(scope + ":job").coverageCursor, 500);
  const status = await (
    await ingestionOperator(
      f.env,
      { action: "status", milestone: 500 },
      f.clock,
    )
  ).json();
  assert.equal(status.companiesCompleted, 499);
  assert.equal(status.validatedStockHistories, 499);
  assert.equal(status.companiesWithBoth, 498);
  assert.equal(status.companiesProcessed, 500);
  assert.equal(status.exceptions.length, 2);
  for (const row of sources)
    assert.deepEqual(
      f.sql
        .prepare(
          "SELECT * FROM fundamental_statements WHERE symbol=? AND kind=? AND revision=?",
        )
        .get(row.symbol, row.kind, row.revision),
      row,
    );
  assert.deepEqual(
    f.sql
      .prepare(
        "SELECT * FROM ingestion_attempts WHERE job_id='old-job' ORDER BY request_key",
      )
      .all(),
    oldAttempts,
  );
  assert.equal(f.read(oldScope + ":job").quarantines.length, 2);
  assert.equal(f.read(returnHistoryKey("PL", "total")), null);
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
      .prepare("SELECT consumed FROM ingestion_jobs WHERE id='old-job'")
      .get().consumed,
    1345,
  );
  await step(f, first);
  await repairIngestion(f.env, f.clock);
  assert.equal(f.calls.length, 2250);
});
test("500 pause, resume, cancel and repair preserve the old completed job", async () => {
  const f = await preparedFixture();
  await ingestionOperator(f.env, input, f.clock);
  const j = f.current(),
    first = f.queue.shift();
  await ingestionOperator(
    f.env,
    { action: "pause", confirm: true, id: j.id, milestone: 500 },
    f.clock,
  );
  await step(f, first);
  assert.equal(f.calls.length, 0);
  await repairIngestion(f.env, f.clock);
  assert.equal(f.queue.length, 0);
  await ingestionOperator(
    f.env,
    { action: "resume", confirm: true, id: j.id, milestone: 500 },
    f.clock,
  );
  assert.equal(f.current().state, "queued");
  await ingestionOperator(
    f.env,
    { action: "cancel", confirm: true, id: j.id, milestone: 500 },
    f.clock,
  );
  assert.equal(f.current().state, "cancelled");
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { action: "resume", confirm: true, id: j.id, milestone: 500 },
        f.clock,
      )
    ).status,
    409,
  );
  assert.equal(
    f.sql.prepare("SELECT state FROM ingestion_jobs WHERE id='old-job'").get()
      .state,
    "ready",
  );
  assert.equal(f.calls.length, 0);
});

test("500 budget cannot exceed 2250 and provider exhaustion never transmits", async () => {
  const { ingestionProvider } = await import("../src/ingestion-provider.js");
  const f = await preparedFixture();
  await ingestionOperator(f.env, input, f.clock);
  const j = f.current();
  f.sql
    .prepare(
      "UPDATE ingestion_jobs SET state='running',consumed=2250,lease_token='fixture',lease_until=? WHERE id=?",
    )
    .run(f.clock() + 180000, j.id);
  const request = ingestionProvider({
    env: f.env,
    jobId: j.id,
    token: "fixture",
    guard: async () => {},
    clock: f.clock,
    fetchImpl: () => assert.fail("provider request"),
  });
  await assert.rejects(
    () =>
      request(
        "financial:TSLA:profile",
        { symbol: "TSLA" },
        "https://example.test",
        {},
      ),
    /budget_exhausted/,
  );
  assert.throws(
    () =>
      f.sql
        .prepare("UPDATE ingestion_jobs SET consumed=2251 WHERE id=?")
        .run(j.id),
    /CHECK/,
  );
  assert.throws(
    () =>
      f.sql
        .prepare("UPDATE ingestion_jobs SET consumed=2249 WHERE id=?")
        .run(j.id),
    /cannot be refunded/,
  );
  assert.equal(f.calls.length, 0);
});
test("500 protected POST status verifies native identity and cannot be invoked anonymously or cross-origin", async () => {
  const { createDiagnosticsHandler } = await import("../src/diagnostics.js");
  const f = await preparedFixture(),
    handler = createDiagnosticsHandler({
      fetchImpl: () => assert.fail("provider request"),
    });
  const env = {
    ...f.env,
    DIAGNOSTICS_AUTHORIZED_EMAIL: "operator@example.test",
  };
  const ctx = {
    access: { getIdentity: async () => ({ email: "operator@example.test" }) },
  };
  const req = (origin = "https://app.test") =>
    new Request("https://app.test/diagnostics/ingestion", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status", confirm: true, milestone: 500 }),
    });
  assert.equal((await handler(req(), env, {})).status, 401);
  assert.equal((await handler(req("https://evil.test"), env, ctx)).status, 403);
  const response = await handler(req(), env, ctx);
  assert.equal(response.status, 200);
  const status = await response.json();
  assert.equal(status.approvedProviderBudget, 2250);
  assert.equal(status.exceptions.length, 2);
  assert.equal(status.job, null);
  assert.equal(status.providerRequests, 0);
  assert.equal(f.current(), undefined);
});
