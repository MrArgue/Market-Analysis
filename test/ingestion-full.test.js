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
  milestoneFullManifest as manifest,
  milestone500Manifest,
  ingestionMilestones,
  hashManifest,
  inheritedQuarantines,
} from "../src/ingestion-milestones.js";
import baseline from "../docs/ingestion-full-baseline.json" with { type: "json" };
import { returnHistoryKey } from "../src/fundamental-return-basis.js";
const scope = manifest.spec.id,
  prior = baseline.scope;
const migration = readFileSync(
  new URL("../migrations/0006_full_universe_ingestion.sql", import.meta.url),
  "utf8",
);
const input = { ...createInput, milestone: 1011 };
async function prepared(migrate = true) {
  const f = fixture({ manifest, reused: 500 });
  f.sql.exec(
    readFileSync(
      new URL("../migrations/0005_ingestion_500_budget.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const q of baseline.quarantines) {
    if (q.dataset === "fundamental-statements") {
      f.sql
        .prepare("DELETE FROM fundamental_statements WHERE symbol=?")
        .run(q.symbol);
      f.sql
        .prepare("DELETE FROM fundamental_ingestion WHERE symbol=?")
        .run(q.symbol);
    } else
      f.sql
        .prepare("DELETE FROM market_history_cache WHERE cache_key=?")
        .run(returnHistoryKey(q.symbol, "total"));
  }
  f.write(prior + ":job", {
    id: baseline.jobId,
    version: prior,
    state: "ready",
    manifestHash: baseline.manifestHash,
    coverageCursor: 500,
    quarantines: baseline.quarantines,
  });
  f.sql
    .prepare(
      "INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,seq,created_at,updated_at) VALUES(?,?,?,?,?,'fixture-recovery','running',2250,3041,1,1)",
    )
    .run(
      baseline.jobId,
      "prior-key",
      prior,
      await hashManifest(milestone500Manifest),
      JSON.stringify(milestone500Manifest),
    );
  const ins = f.sql.prepare(
    "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) VALUES(?,?,1,'checked',1)",
  );
  for (let i = 0; i < 2238; i++) ins.run(baseline.jobId, "original:" + i);
  f.sql
    .prepare("UPDATE ingestion_jobs SET state='ready' WHERE id=?")
    .run(baseline.jobId);
  f.sql
    .prepare("INSERT INTO ingestion_units VALUES(?,3041,'done',1)")
    .run(baseline.jobId);
  f.sql
    .prepare(
      "INSERT INTO ingestion_outbox(job_id,seq,due_at,last_sent_at) VALUES(?,3041,1,1)",
    )
    .run(baseline.jobId);
  f.env.INGESTION_ENABLED = "disabled";
  f.env.INGESTION_500_ENABLED = "disabled";
  f.env.INGESTION_FULL_ENABLED = "approved-v1";
  if (migrate) f.sql.exec("BEGIN;" + migration + "COMMIT;");
  return {
    ...f,
    current: () =>
      f.sql.prepare("SELECT * FROM ingestion_jobs WHERE scope=?").get(scope),
  };
}
const snapshot = (f) =>
  Object.fromEntries(
    [
      "ingestion_jobs",
      "ingestion_attempts",
      "ingestion_units",
      "ingestion_outbox",
      "fundamental_statements",
      "market_history_cache",
    ].map((t) => [
      t,
      f.sql.prepare("SELECT * FROM " + t + " ORDER BY 1,2").all(),
    ]),
  );
async function step(f, body = f.queue.shift()) {
  assert.ok(body);
  const m = message(body),
    n = f.queries();
  await consumeIngestion({ messages: [m] }, f.env, {
    clock: f.clock,
    fetchImpl: f.fetcher,
  });
  assert.ok(f.queries() - n < 1000, "D1 query allowance");
  f.tick();
  return m;
}
test("full manifest preserves old hashes and pins all 1011 companies and budgets", async () => {
  assert.equal(
    await hashManifest(ingestionMilestones[250]),
    "b326d8e9671f9f8d89d2dd1570e31d53f4a076abf50eeec474aaafe088e89f7f",
  );
  assert.equal(await hashManifest(milestone500Manifest), baseline.manifestHash);
  assert.equal(manifest.members.length, 1011);
  assert.equal(manifest.assets.length, 1023);
  assert.equal(manifest.spec.providerCeiling, 4691);
  assert.equal(manifest.spec.initialAttemptCeiling, 4599);
  assert.equal(manifest.spec.retryAttemptCeiling, 92);
  assert.equal(ingestionMilestones[1000], undefined);
  assert.equal(
    (
      await inheritedQuarantines(
        {
          id: baseline.jobId,
          version: prior,
          state: "ready",
          manifestHash: baseline.manifestHash,
          coverageCursor: 500,
          quarantines: baseline.quarantines,
        },
        manifest.spec,
      )
    ).length,
    5,
  );
  await assert.rejects(
    () =>
      inheritedQuarantines(
        {
          id: baseline.jobId,
          version: prior,
          state: "ready",
          manifestHash: baseline.manifestHash,
          coverageCursor: 500,
          quarantines: baseline.quarantines.slice(1),
        },
        manifest.spec,
      ),
    /checkpoint changed/,
  );
});
test("0006 preserves every control, source and quarantine record with FK enforcement", async () => {
  const f = await prepared(false),
    before = snapshot(f);
  f.sql.exec("BEGIN;" + migration + "COMMIT;");
  assert.deepEqual(snapshot(f), before);
  assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(f.sql.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
  assert.ok(
    f.sql
      .prepare(
        "SELECT name FROM sqlite_master WHERE name='ingestion_attempts_class_budget'",
      )
      .get(),
  );
  assert.throws(
    () => f.sql.prepare("UPDATE ingestion_jobs SET consumed=0").run(),
    /cannot be refunded/,
  );
  for (const state of ["queued", "running", "paused"]) {
    const x = await prepared(false);
    x.sql.prepare("UPDATE ingestion_jobs SET state=?").run(state);
    const old = snapshot(x);
    assert.throws(() => x.sql.exec("BEGIN;" + migration + "COMMIT;"));
    x.sql.exec("ROLLBACK");
    assert.deepEqual(snapshot(x), old);
  }
});
test("full feature is disabled independently and predecessor changes block creation", async () => {
  const f = await prepared();
  f.env.INGESTION_FULL_ENABLED = "disabled";
  assert.notEqual((await ingestionOperator(f.env, input, f.clock)).status, 200);
  assert.equal(f.current(), undefined);
  f.env.INGESTION_FULL_ENABLED = "approved-v1";
  f.sql
    .prepare("UPDATE ingestion_jobs SET seq=3042 WHERE id=?")
    .run(baseline.jobId);
  assert.equal((await ingestionOperator(f.env, input, f.clock)).status, 409);
  assert.equal(f.calls.length, 0);
});
test("full queue reuses first 500, handles duplicate dispatch and completes exactly 4599 unique fixture requests", async () => {
  const f = await prepared(),
    oldSources = f.sql
      .prepare("SELECT * FROM fundamental_statements ORDER BY 1,2")
      .all(),
    oldReceipts = f.sql
      .prepare("SELECT * FROM ingestion_attempts ORDER BY request_key")
      .all();
  const responses = await Promise.all([
    ingestionOperator(f.env, input, f.clock),
    ingestionOperator(f.env, input, f.clock),
  ]);
  assert.ok(responses.some((r) => r.status === 200));
  assert.equal(
    f.sql
      .prepare("SELECT count(*) n FROM ingestion_jobs WHERE scope=?")
      .get(scope).n,
    1,
  );
  const first = f.queue[0];
  await step(f);
  await step(f, first);
  let rounds = 0;
  while (f.queue.length && rounds++ < 6500) await step(f);
  assert.equal(f.current().state, "ready", JSON.stringify(f.current()));
  assert.ok(rounds < 6500);
  assert.equal(f.calls.length, 4599);
  assert.equal(new Set(f.calls.map((c) => JSON.stringify(c))).size, 4599);
  assert.ok(
    f.calls.every((c) =>
      manifest.members.slice(500).some((x) => x.representative === c[1]),
    ),
  );
  assert.equal(f.current().consumed, 4599);
  assert.equal(f.read(scope + ":job").coverageCursor, 1011);
  const s = await (
    await ingestionOperator(
      f.env,
      { action: "status", milestone: 1011 },
      f.clock,
    )
  ).json();
  assert.equal(s.companiesCompleted, 1007);
  assert.equal(s.validatedStockHistories, 1010);
  assert.equal(s.companiesWithBoth, 1006);
  assert.equal(s.companiesProcessed, 1011);
  assert.equal(s.exceptions.length, 5);
  assert.equal(s.initialAttemptsConsumed, 4599);
  assert.equal(s.retryAttemptsConsumed, 0);
  assert.deepEqual(
    f.sql
      .prepare(
        "SELECT * FROM ingestion_attempts WHERE job_id=? ORDER BY request_key",
      )
      .all(baseline.jobId),
    oldReceipts,
  );
  for (const row of oldSources)
    assert.deepEqual(
      f.sql
        .prepare(
          "SELECT * FROM fundamental_statements WHERE symbol=? AND kind=? AND revision=?",
        )
        .get(row.symbol, row.kind, row.revision),
      row,
    );
  await step(f, first);
  await repairIngestion(f.env, f.clock);
  assert.equal(f.calls.length, 4599);
});
test("loss of a previous validated dataset pauses before any provider request", async () => {
  const f = await prepared();
  f.sql
    .prepare("DELETE FROM market_history_cache WHERE cache_key=?")
    .run(returnHistoryKey("SPY", "total"));
  await ingestionOperator(f.env, input, f.clock);
  let i = 0;
  while (f.queue.length && i++ < 100) await step(f);
  assert.equal(f.current().state, "paused");
  assert.equal(f.calls.length, 0);
});
test("full pause, resume and cancellation survive duplicate delivery and repair", async () => {
  const f = await prepared();
  await ingestionOperator(f.env, input, f.clock);
  const j = f.current(),
    first = f.queue.shift();
  await ingestionOperator(
    f.env,
    { action: "pause", confirm: true, id: j.id, milestone: 1011 },
    f.clock,
  );
  await step(f, first);
  await repairIngestion(f.env, f.clock);
  assert.equal(f.calls.length, 0);
  await ingestionOperator(
    f.env,
    { action: "resume", confirm: true, id: j.id, milestone: 1011 },
    f.clock,
  );
  assert.equal(f.current().state, "queued");
  await ingestionOperator(
    f.env,
    { action: "cancel", confirm: true, id: j.id, milestone: 1011 },
    f.clock,
  );
  assert.equal(f.current().state, "cancelled");
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { action: "resume", confirm: true, id: j.id, milestone: 1011 },
        f.clock,
      )
    ).status,
    409,
  );
  assert.equal(f.calls.length, 0);
});
test("database enforces separate initial and retry ceilings, without borrowing the reserve", async () => {
  const f = await prepared();
  await ingestionOperator(f.env, input, f.clock);
  const id = f.current().id;
  f.sql.prepare("UPDATE ingestion_jobs SET state='running' WHERE id=?").run(id);
  const add = f.sql.prepare(
    "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) VALUES(?,?,?,'checked',1)",
  );
  for (let i = 0; i < 4599; i++) add.run(id, "initial:" + i, 1);
  assert.throws(() => add.run(id, "one-too-many", 1), /budget/i);
  for (let i = 0; i < 92; i++) add.run(id, "initial:" + i, 2);
  assert.throws(() => add.run(id, "initial:92", 2), /budget/i);
  assert.equal(f.current().consumed, 4691);
  assert.equal(f.calls.length, 0);
});
