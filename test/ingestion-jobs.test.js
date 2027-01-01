import { ownerFetch } from "./research-access-fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture, createInput, message } from "./ingestion-fixture.js";
import {
  ingestionOperator,
  consumeIngestion,
  repairIngestion,
} from "../src/ingestion-jobs.js";
import {
  ingestionManifestHash,
  ingestionSpec,
  ingestionMembers,
} from "../src/ingestion-manifest.js";
import { ingestionProvider, retryAfter } from "../src/ingestion-provider.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
import worker from "../src/index.js";
const prefix = ingestionSpec.id + ":";
async function create(f) {
  const r = await ingestionOperator(f.env, createInput, f.clock);
  assert.equal(r.status, 200);
  return f.job();
}
async function step(f, opts = {}) {
  const b = f.queue.shift();
  assert.ok(b, "pending message");
  const m = message(b);
  const q = f.queries();
  await consumeIngestion({ messages: [m] }, f.env, {
    clock: f.clock,
    fetchImpl: f.fetcher,
    ...opts,
  });
  assert.ok(f.queries() - q < 1000, "bounded D1 queries");
  f.tick();
  return m;
}
async function prepared(f) {
  await create(f);
  while (f.read(prefix + "job")?.state !== "loading") await step(f);
}
function requestHarness(f, fetchImpl) {
  const j = f.job(),
    token = "test-lease";
  f.sql
    .prepare(
      "UPDATE ingestion_jobs SET state='running',lease_token=?,lease_until=?",
    )
    .run(token, f.clock() + 180000);
  return ingestionProvider({
    env: f.env,
    jobId: j.id,
    token,
    guard: async () => {},
    clock: f.clock,
    fetchImpl,
  });
}
const requestArgs = [
  "financial:TEST:profile",
  { symbol: "TEST", endpoint: "profile" },
  "https://financialmodelingprep.com/stable/profile?apikey=fixture-key-never-log",
  {},
];

test("protected job creation accepts maximum valid creation metadata with and without Content-Length", async () => {
  for (const includeLength of [true, false]) {
    const f = fixture(),
      email = "operator@example.test";
    const input = {
      ...createInput,
      creationKey: "approval-".padEnd(80, "a"),
      recoveryBookmark: "checkpoint-".padEnd(160, "b"),
    };
    const body = JSON.stringify(input);
    assert.ok(body.length > 128 && body.length <= 512);
    const headers = {
      Origin: "https://app.test",
      "Content-Type": "application/json",
      ...(includeLength
        ? { "Content-Length": String(Buffer.byteLength(body)) }
        : {}),
    };
    const handler = createDiagnosticsHandler({
      fetchImpl: () => assert.fail("provider call"),
    });
    const response = await handler(
      new Request("https://app.test/diagnostics/ingestion", {
        method: "POST",
        headers,
        body,
      }),
      { ...f.env, DIAGNOSTICS_AUTHORIZED_EMAIL: email },
      { access: { getIdentity: async () => ({ email }) } },
    );
    assert.equal(response.status, 200);
    assert.equal(f.job().consumed, 0);
    assert.equal(f.job().creation_key, input.creationKey);
    assert.equal(f.job().recovery_bookmark, input.recoveryBookmark);
    assert.equal(f.calls.length, 0);
  }
});

test("confirmation limits remain bounded and reject overflow before database/provider work", async () => {
  const email = "operator@example.test",
    env = {
      DIAGNOSTICS_AUTHORIZED_EMAIL: email,
      DB: {
        prepare() {
          assert.fail("database operation");
        },
      },
    },
    ctx = { access: { getIdentity: async () => ({ email }) } },
    handler = createDiagnosticsHandler({
      fetchImpl: () => assert.fail("provider call"),
    });
  for (const [path, n] of [
    ["/diagnostics/ingestion", 513],
    ["/diagnostics/auth-check", 129],
  ])
    for (const includeLength of [true, false]) {
      const body = JSON.stringify({ confirm: true, padding: "a".repeat(n) }),
        headers = {
          Origin: "https://app.test",
          "Content-Type": "application/json",
          ...(includeLength
            ? { "Content-Length": String(Buffer.byteLength(body)) }
            : {}),
        };
      const response = await handler(
        new Request("https://app.test" + path, {
          method: "POST",
          headers,
          body,
        }),
        env,
        ctx,
      );
      assert.equal(response.status, 400);
    }
});

test("validation mode finishes only three companies and 27 attempts, then resumes the same ledger only in full mode", async () => {
  const f = fixture();
  f.env.INGESTION_ENABLED = "validation-27";
  await prepared(f);
  const id = f.job().id;
  let remaining = 50;
  while (f.job().state !== "paused" && remaining--) await step(f);
  assert.equal(f.job().error_code, "validation_checkpoint");
  assert.equal(f.job().consumed, 27);
  assert.equal(f.calls.length, 27);
  assert.deepEqual(
    [...new Set(f.calls.map((c) => c[1]))],
    ingestionMembers.slice(100, 103).map((c) => c.representative),
  );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fundamental_companies").get().n,
    103,
  );
  assert.equal(f.read(prefix + "job").completedCompanies.length, 3);
  assert.equal(f.read(prefix + "job").completedPrices.length, 3);
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { action: "resume", confirm: true, id },
        f.clock,
      )
    ).status,
    409,
  );
  await consumeIngestion(
    {
      messages: [
        message({
          jobId: id,
          seq: 0,
          manifestHash: await ingestionManifestHash(),
        }),
      ],
    },
    f.env,
    {
      clock: f.clock,
      fetchImpl: () => assert.fail("duplicate must not fetch"),
    },
  );
  f.env.INGESTION_ENABLED = "approved-v1";
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { action: "resume", confirm: true, id },
        f.clock,
      )
    ).status,
    200,
  );
  await step(f);
  assert.equal(f.job().id, id);
  assert.equal(f.job().consumed, 28);
  assert.equal(f.read("fundamental-milestone-100-v1:job").attempts, 399);
});

test("full queue build reuses all 100 originals and shared references, counts exactly 1350 unique fixture requests, and completes 250 reports", async () => {
  const f = fixture(),
    original = f.sql
      .prepare("SELECT * FROM fundamental_statements ORDER BY symbol,kind")
      .all();
  await create(f);
  const first = f.queue[0];
  await Promise.all([
    consumeIngestion({ messages: [message(first)] }, f.env, {
      clock: f.clock,
      fetchImpl: f.fetcher,
    }),
    consumeIngestion({ messages: [message(first)] }, f.env, {
      clock: f.clock,
      fetchImpl: f.fetcher,
    }),
  ]);
  let max = 1900;
  while (f.job().state !== "ready" && max--) {
    await step(f);
    assert.ok(
      ["queued", "running", "ready"].includes(f.job().state),
      JSON.stringify(f.job()),
    );
  }
  assert.equal(f.job().state, "ready");
  assert.equal(f.calls.length, 1350);
  assert.equal(new Set(f.calls.map(JSON.stringify)).size, 1350);
  assert.equal(f.job().consumed, 1350);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fundamental_companies").get().n,
    250,
  );
  for (const row of original)
    assert.deepEqual(
      f.sql
        .prepare(
          "SELECT * FROM fundamental_statements WHERE symbol=? AND kind=? AND revision=?",
        )
        .get(row.symbol, row.kind, row.revision),
      row,
    );
  assert.equal(f.read(prefix + "job").coverageCursor, 250);
  assert.equal(f.read("fundamental-milestone-100-v1:job").attempts, 399);
  const before = f.calls.length;
  await consumeIngestion({ messages: [message(first)] }, f.env, {
    clock: f.clock,
    fetchImpl: f.fetcher,
  });
  assert.equal(f.calls.length, before);
});

test("create is idempotent under concurrent requests, frozen budgets cannot reset, and creation checks headroom", async () => {
  const f = fixture();
  const rs = await Promise.all([
    ingestionOperator(f.env, createInput, f.clock),
    ingestionOperator(f.env, createInput, f.clock),
  ]);
  assert.ok(rs.every((r) => r.status === 200));
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM ingestion_jobs").get().n,
    1,
  );
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { ...createInput, creationKey: "another-approval-key" },
        f.clock,
      )
    ).status,
    409,
  );
  assert.throws(
    () => f.sql.prepare("UPDATE ingestion_jobs SET attempt_ceiling=2000").run(),
    /immutable/,
  );
  const g = fixture();
  g.physical(5900000000);
  assert.equal(
    (await ingestionOperator(g.env, createInput, g.clock)).status,
    507,
  );
  assert.equal(g.queue.length, 0);
});

test("provider receipt replay survives downstream database failure without another request or debit", async () => {
  const f = fixture();
  await prepared(f);
  let failed = false;
  f.fail((q) => {
    if (!failed && q.startsWith("INSERT INTO fundamental_companies")) {
      failed = true;
      return true;
    }
  });
  await step(f);
  assert.equal(f.job().state, "paused");
  assert.equal(f.calls.length, 1);
  assert.equal(f.job().consumed, 1);
  f.fail(null);
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { confirm: true, action: "resume", id: f.job().id },
        f.clock,
      )
    ).status,
    200,
  );
  await step(f);
  assert.equal(f.calls.length, 1);
  assert.equal(f.job().consumed, 1);
});

test("source publication before interrupted outer checkpoint replays the exact financial stage, not the next endpoint", async () => {
  const f = fixture();
  await prepared(f);
  f.fail(
    (q, a) =>
      f.calls.length > 0 &&
      q.startsWith("INSERT INTO market_history_cache") &&
      a[0] === prefix + "job",
  );
  await step(f);
  assert.equal(f.calls.length, 1);
  assert.equal(f.job().state, "paused");
  assert.equal(f.read(prefix + "job").cursor, 0);
  f.fail(null);
  await ingestionOperator(
    f.env,
    { confirm: true, action: "resume", id: f.job().id },
    f.clock,
  );
  await step(f);
  assert.equal(f.calls.length, 1);
});

test("timeouts and interrupted receipt persistence retain conservative debits and cannot resume into a duplicate call", async () => {
  for (const mode of ["timeout", "receipt"]) {
    const f = fixture();
    await create(f);
    let count = 0;
    const request = requestHarness(f, async () => {
      count++;
      if (mode === "timeout") throw Error("private network details");
      return Response.json([{ ok: 1 }]);
    });
    if (mode === "receipt")
      f.fail((q) =>
        q.startsWith("UPDATE ingestion_attempts SET state='checked'"),
      );
    await assert.rejects(() => request(...requestArgs));
    f.fail(null);
    await assert.rejects(() => request(...requestArgs), /uncertain/);
    assert.equal(count, 1);
    assert.equal(f.job().consumed, 1);
    f.sql
      .prepare(
        "UPDATE ingestion_jobs SET state='paused',error_code='storage_interrupted',lease_until=0",
      )
      .run();
    assert.equal(
      (
        await ingestionOperator(
          f.env,
          { confirm: true, action: "resume", id: f.job().id },
          f.clock,
        )
      ).status,
      409,
    );
  }
});

test("known HTTP retries require explicit confirmation, obey numeric and date holds, and consume the same ceiling", async () => {
  const f = fixture();
  await create(f);
  let n = 0;
  const request = requestHarness(f, async () =>
    ++n === 1
      ? new Response("", { status: 429, headers: { "Retry-After": "120" } })
      : Response.json([{ ok: true }]),
  );
  await assert.rejects(() => request(...requestArgs), /provider_http_failure/);
  await assert.rejects(
    () => request(...requestArgs),
    /provider_retry_not_authorized/,
  );
  f.sql.prepare("UPDATE ingestion_jobs SET retry_permitted=1").run();
  await assert.rejects(() => request(...requestArgs), /rate_hold/);
  assert.equal(n, 1);
  f.tick(121000);
  await request(...requestArgs);
  assert.equal(n, 2);
  assert.equal(f.job().consumed, 2);
  assert.equal(
    retryAfter(new Date(f.clock() + 180000).toUTCString(), f.clock()),
    f.clock() + 180000,
  );
});

test("shared rate holds and budget exhaustion stop before transmission; attempts are never refunded", async () => {
  const f = fixture();
  await create(f);
  const request = requestHarness(f, () => assert.fail("unexpected FMP"));
  f.write("monitor-v1:provider-hold", { until: f.clock() + 999999 });
  await assert.rejects(() => request(...requestArgs), /rate_hold/);
  assert.equal(f.job().consumed, 0);
  f.write("monitor-v1:provider-hold", { until: 0 });
  f.sql.prepare("UPDATE ingestion_jobs SET consumed=1350").run();
  await assert.rejects(() => request(...requestArgs), /budget_exhausted/);
  assert.throws(
    () => f.sql.prepare("UPDATE ingestion_jobs SET consumed=0").run(),
    /cannot be refunded/,
  );
});

test("pause blocks stale deliveries, resume keeps identity and budget, cancellation is terminal", async () => {
  const f = fixture();
  await create(f);
  const id = f.job().id,
    b = f.queue[0];
  await ingestionOperator(
    f.env,
    { confirm: true, action: "pause", id },
    f.clock,
  );
  await consumeIngestion({ messages: [message(b)] }, f.env, {
    clock: f.clock,
    fetchImpl: () => assert.fail("provider"),
  });
  assert.equal(f.job().seq, 0);
  await ingestionOperator(
    f.env,
    { confirm: true, action: "resume", id },
    f.clock,
  );
  assert.equal(f.job().id, id);
  await ingestionOperator(
    f.env,
    { confirm: true, action: "cancel", id },
    f.clock,
  );
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { confirm: true, action: "resume", id },
        f.clock,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { ...createInput, creationKey: "replacement-job-key" },
        f.clock,
      )
    ).status,
    409,
  );
});

test("feature disable leaves protected status, pause and cancellation available while creation and resume remain blocked", async () => {
  const f = fixture();
  await create(f);
  const id = f.job().id;
  f.env.INGESTION_ENABLED = "disabled";
  for (const action of ["status", "pause", "cancel"])
    assert.equal(
      (await ingestionOperator(f.env, { action, confirm: true, id }, f.clock))
        .status,
      200,
    );
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { action: "resume", confirm: true, id },
        f.clock,
      )
    ).status,
    503,
  );
  assert.equal(f.job().state, "cancelled");
  assert.equal(f.calls.length, 0);
});

test("Cron repairs lost sends and expired worker leases; concurrent dispatch claims emit one wakeup", async () => {
  const f = fixture();
  f.env.INGESTION_QUEUE.send = async () => {
    throw Error("queue unavailable");
  };
  await create(f);
  assert.equal(f.queue.length, 0);
  f.env.INGESTION_QUEUE.send = async (b) => {
    f.queue.push(b);
  };
  f.tick(61000);
  await Promise.all([
    repairIngestion(f.env, f.clock),
    repairIngestion(f.env, f.clock),
  ]);
  assert.equal(f.queue.length, 1);
  f.sql
    .prepare(
      "UPDATE ingestion_jobs SET state='running',lease_token='terminated',lease_until=?",
    )
    .run(f.clock() + 180000);
  f.queue.length = 0;
  await repairIngestion(f.env, f.clock);
  assert.equal(f.queue.length, 0);
  f.tick(181000);
  await repairIngestion(f.env, f.clock);
  assert.equal(f.queue.length, 1);
});

test("a committed engine checkpoint recovers after process interruption without rerunning engine work", async () => {
  const f = fixture();
  await create(f);
  const j = f.job();
  f.write(prefix + "job", { id: j.id, engineSequence: 1, state: "preparing" });
  await step(f, {
    engineFactory: () => () => assert.fail("already committed engine unit"),
  });
  assert.equal(f.job().seq, 1);
  assert.equal(f.calls.length, 0);
});

test("forged HTTP identity, cross-origin controls, disabled resources and owner research cannot create a job", async () => {
  const f = fixture(),
    h = createDiagnosticsHandler(),
    url = "https://app.test/diagnostics/ingestion",
    email = "operator@example.test",
    ctx = { access: { getIdentity: async () => ({ email }) } },
    env = { ...f.env, DIAGNOSTICS_AUTHORIZED_EMAIL: email };
  const req = (origin) =>
    new Request(url, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "Cf-Access-Jwt-Assertion": "forged",
      },
      body: JSON.stringify(createInput),
    });
  assert.equal((await h(req("https://app.test"), env, {})).status, 401);
  assert.equal((await h(req("https://other.test"), env, ctx)).status, 403);
  assert.equal(
    (
      await ownerFetch(worker,
        new Request("https://app.test/api/ingestion", { method: "POST" }),
        env,
      )
    ).status,
    405,
  );
  assert.equal(
    (
      await ingestionOperator(
        { ...env, INGESTION_ENABLED: undefined },
        createInput,
      )
    ).status,
    503,
  );
  assert.equal(f.job(), undefined);
  assert.equal(f.calls.length, 0);
  const client = await h(
    new Request("https://app.test/diagnostics/client.js"),
    env,
    ctx,
  );
  const source = await client.text();
  assert.doesNotThrow(() => new Function(source));
});

test("pause and cancellation during a provider response preserve that receipt and stop subsequent dispatch", async () => {
  for (const action of ["pause", "cancel"]) {
    const f = fixture();
    await prepared(f);
    const id = f.job().id;
    await step(f, {
      fetchImpl: async (...args) => {
        const response = await f.fetcher(...args);
        await ingestionOperator(f.env, { action, confirm: true, id }, f.clock);
        return response;
      },
    });
    assert.equal(f.job().state, action === "pause" ? "paused" : "cancelled");
    assert.equal(f.calls.length, 1);
    assert.equal(f.job().consumed, 1);
    assert.equal(
      f.sql
        .prepare(
          "SELECT count(*) n FROM ingestion_attempts WHERE state='checked'",
        )
        .get().n,
      1,
    );
    f.queue.length = 0;
    f.tick(200000);
    await repairIngestion(f.env, f.clock);
    assert.equal(f.queue.length, 0);
  }
});

test("expired worker fencing prevents a stale response from publishing after a replacement consumer sees the reserved attempt", async () => {
  const f = fixture();
  await prepared(f);
  const body = f.queue[0];
  await step(f, {
    fetchImpl: async (...args) => {
      const response = await f.fetcher(...args);
      f.tick(181000);
      await consumeIngestion({ messages: [message(body)] }, f.env, {
        clock: f.clock,
        fetchImpl: () => assert.fail("ambiguous request must not repeat"),
      });
      return response;
    },
  });
  assert.equal(f.calls.length, 1);
  assert.equal(f.job().consumed, 1);
  assert.equal(f.job().state, "paused");
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM ingestion_attempts WHERE state='checked'",
      )
      .get().n,
    0,
  );
});
