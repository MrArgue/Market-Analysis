import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { Readable } from "node:stream";
import test from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import worker from "../src/index.js";
import {
  consumeFeasibility,
  createFeasibilityHandler,
  feasibilityMessage,
} from "../src/fmp-feasibility.js";

const migrations = new URL("../migrations/", import.meta.url);
const additive = "0011_fmp_feasibility_journal.sql";
const before = readdirSync(migrations)
  .filter((name) => name.endsWith(".sql") && name < additive)
  .sort();
const host = "fixture.example.test";
const base = `https://${host}/diagnostics/fmp-feasibility/v1/`;
const identity = {
  FMP_FEASIBILITY_HOST: host,
  FMP_FEASIBILITY_ISSUER: "https://fixture.cloudflareaccess.com",
  FMP_FEASIBILITY_AUDIENCE: "a".repeat(64),
  FMP_FEASIBILITY_CLIENT_ID: "b".repeat(32) + ".access",
  WAREHOUSE_ACCESS_AUDIENCE: "c".repeat(64),
  WAREHOUSE_ACCESS_CLIENT_ID: "d".repeat(32) + ".access",
};
const fakeKey = "synthetic-key-for-local-test";
const { privateKey, publicKey } = await generateKeyPair("RS256");
async function token({
  audience = identity.FMP_FEASIBILITY_AUDIENCE,
  client = identity.FMP_FEASIBILITY_CLIENT_ID,
  claims = {},
  expires = "5m",
} = {}) {
  return new SignJWT({ common_name: client, ...claims })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(identity.FMP_FEASIBILITY_ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(privateKey);
}
const approvedToken = await token();

function migrate(db, files) {
  for (const file of files)
    db.exec(readFileSync(new URL(file, migrations), "utf8"));
}
function sqlite(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON");
  return db;
}
async function setup(
  t,
  {
    retries = 0,
    slots,
    draft = {},
    version = true,
    numeric = false,
    licensed = numeric,
    initialTime = Date.parse("2026-12-27T12:00:00Z"),
  } = {},
) {
  const sql = sqlite(t);
  migrate(sql, version ? [...before, additive] : before);
  if (numeric) migrate(sql, ["0012_stock_report_numeric_observations.sql"]);
  let now = initialTime;
  const clock = () => now;
  const advance = (amount) => {
    now += amount;
  };
  const plan = {
    id: "fixture-feasibility-v1",
    expiresAt: now + 7200000,
    initialCeiling: 2,
    retryCeiling: retries,
    slots: slots ?? [
      {
        endpoint: "earnings",
        symbol: "APH",
        limit: 3,
        fields: ["date", "epsActual", "epsEstimated"],
        retry: !!retries,
      },
      {
        endpoint: "profile",
        symbol: "AAPL",
        limit: 1,
        fields: ["cik"],
        retry: false,
      },
    ],
    ...draft,
  };
  const raw = JSON.stringify(plan);
  const digest = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)),
  ).toString("hex");
  if (licensed)
    sql
      .prepare("INSERT INTO stock_report_numeric_policy VALUES(?,?,?,?,?)")
      .run(
        plan.id,
        digest,
        "synthetic-license",
        now,
        plan.expiresAt + 86400000,
      );
  const pending = [];
  let failEnqueue = false;
  let failSettlement = false;
  let loseClaim = false;
  let bytes = 10000000;
  const env = {
    ...identity,
    FMP_API_KEY: fakeKey,
    FMP_FEASIBILITY_MANIFEST: raw,
    FMP_FEASIBILITY_APPROVAL_SHA256: digest,
    DB: {
      async batch(operations) {
        sql.exec("BEGIN");
        try {
          const results = await Promise.all(
            operations.map((operation) => operation.all()),
          );
          if (failSettlement) throw new Error(fakeKey);
          sql.exec("COMMIT");
          return results;
        } catch (error) {
          sql.exec("ROLLBACK");
          throw error;
        }
      },
      prepare(query) {
        const stmt = sql.prepare(query);
        return {
          bind: (...params) => ({
            first: async () => {
              if (
                failSettlement &&
                query.includes("UPDATE fmp_feasibility_attempts")
              )
                throw new Error(fakeKey);
              const result = stmt.get(...params) ?? null;
              if (
                loseClaim &&
                query.includes("INSERT INTO fmp_feasibility_attempts")
              )
                throw new Error(fakeKey);
              return result;
            },
            all: async () => ({ results: stmt.all(...params) }),
            run: async () => {
              stmt.run(...params);
              return { meta: { size_after: bytes } };
            },
          }),
        };
      },
    },
    INGESTION_QUEUE: {
      async send(body, options) {
        if (failEnqueue) throw new Error(fakeKey);
        pending.push({ body, options });
      },
    },
  };
  const handle = createFeasibilityHandler({ keys: publicKey, clock });
  function request(
    path = "status",
    {
      method = "GET",
      auth = approvedToken,
      headers = {},
      body,
      url = base,
      bindings = env,
    } = {},
  ) {
    const requestHeaders = new Headers(headers);
    if (auth) requestHeaders.set("Cf-Access-Jwt-Assertion", auth);
    return handle(
      new Request(url + path, {
        method,
        body,
        headers: requestHeaders,
        duplex: "half",
      }),
      bindings,
    );
  }
  const start = (options = {}) =>
    request("start", {
      method: "POST",
      headers: { "X-FMP-Feasibility-Approval": digest },
      ...options,
    });
  const payload = (slot) => ({
    type: feasibilityMessage,
    id: plan.id,
    digest,
    slot,
  });
  const counts = () =>
    sql
      .prepare(
        "SELECT ordinal,state,http FROM fmp_feasibility_attempts ORDER BY slot,ordinal",
      )
      .all()
      .map((item) => ({ ...item }));
  const details = { seen: [] };
  function fetchOk(url, options) {
    details.seen.push(url.searchParams.get("symbol"));
    assert.equal(url.origin, "https://financialmodelingprep.com");
    assert.equal(url.searchParams.get("apikey"), fakeKey);
    assert.equal(options.redirect, "manual");
    return Response.json([
      {
        symbol: url.searchParams.get("symbol"),
        date: "2026-11-11",
        epsActual: 0,
        epsEstimated: null,
        hidden: fakeKey,
        cik: "123456",
      },
    ]);
  }
  async function deliver(body, fetchImpl = fetchOk) {
    const outcome = {};
    await consumeFeasibility(
      {
        messages: [
          {
            body,
            ack() {
              outcome.ack = true;
            },
            retry(options) {
              outcome.retry = options.delaySeconds;
            },
          },
        ],
      },
      env,
      { clock, fetchImpl },
    );
    return outcome;
  }
  return {
    sql,
    env,
    plan,
    digest,
    start,
    request,
    pending,
    payload,
    counts,
    details,
    deliver,
    advance,
    clock,
    setEnqueueFailure: (value) => {
      failEnqueue = value;
    },
    setSettlementFailure: (value) => {
      failSettlement = value;
    },
    setLoseClaim: (value) => {
      loseClaim = value;
    },
    setDatabaseBytes: (value) => {
      bytes = value;
    },
  };
}

test("additive migration preserves representative legacy rows, schemas and budgets plus its own constraints", (t) => {
  const db = sqlite(t);
  migrate(db, before);
  db.exec(`INSERT INTO market_history_cache VALUES('monitor-v1:provider-budget','[1,2,3]',3);
    INSERT INTO market_history_cache VALUES('monitor-v1:approved-run:iwb','{"state":"blocked","turn":23}',3);
    INSERT INTO fundamental_companies VALUES('APH','820313','Company','Sector',NULL,'2026-10-01');
    INSERT INTO maintenance_months VALUES('2026-12',90,3,30,2,0,0);
    INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,
      state,attempt_ceiling,consumed,created_at,updated_at)
      VALUES('old','old','fundamental-milestone-250-queue-v1','hash','{}','fixture','running',1350,122,1,1);
    INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at,finished_at,http,receipt)
      VALUES('old','fixture-request',1,'checked',1,2,200,'[]');
    UPDATE ingestion_jobs SET state='paused' WHERE id='old';
    INSERT INTO historical_ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,
      state,attempt_ceiling,consumed,created_at,updated_at)
      VALUES('historic','historic','historical-security-acquisition-v1','hash','{}','fixture','ready',4,1,1,1);`);
  const schema = () =>
    db
      .prepare(
        "SELECT * FROM sqlite_schema WHERE name NOT LIKE '%fmp_feasibility%' AND name NOT LIKE 'sqlite_autoindex_fmp%' ORDER BY name",
      )
      .all();
  const snapshot = () =>
    Object.fromEntries(
      schema()
        .filter((item) => item.type === "table")
        .map((item) => [
          item.name,
          db.prepare('SELECT * FROM "' + item.name + '"').all(),
        ]),
    );
  const previous = schema();
  const rows = snapshot();
  migrate(db, [additive]);
  assert.deepEqual(schema(), previous);
  assert.deepEqual(snapshot(), rows);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(
    db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  assert.equal(
    db
      .prepare("PRAGMA index_list(fmp_feasibility_attempts)")
      .all()
      .some((i) => i.name === "fmp_feasibility_attempts_class"),
    true,
  );
  assert.throws(() =>
    db.exec(
      "INSERT INTO fmp_feasibility_attempts (allocation_id,slot,ordinal,state,reserved_at) VALUES ('missing',0,1,'reserved',0)",
    ),
  );
});

test("service identity is separate and the review deployment is inert without approved configuration", async (t) => {
  const f = await setup(t);
  assert.equal((await f.request("status", { auth: null })).status, 401);
  assert.equal(
    (
      await f.request("status", {
        auth: await token({ expires: "1 second ago" }),
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await f.request("status", {
        auth: await token({
          audience: identity.WAREHOUSE_ACCESS_AUDIENCE,
          client: identity.WAREHOUSE_ACCESS_CLIENT_ID,
        }),
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await f.request("status", {
        auth: await token({ client: identity.WAREHOUSE_ACCESS_CLIENT_ID }),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await f.request("status", {
        auth: await token({ claims: { email: "operator@example.test" } }),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await f.request("status", {
        url: "https://preview.example.test/diagnostics/fmp-feasibility/v1/",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await f.request("status", {
        bindings: { ...f.env, FMP_FEASIBILITY_APPROVAL_SHA256: undefined },
      })
    ).status,
    503,
  );
  assert.equal(
    (
      await f.request("status", {
        bindings: {
          ...f.env,
          WAREHOUSE_ACCESS_CLIENT_ID: identity.FMP_FEASIBILITY_CLIENT_ID,
        },
      })
    ).status,
    503,
  );
  assert.equal((await f.request("start", { method: "POST" })).status, 400);
  assert.equal(
    (
      await f.request("start", {
        method: "POST",
        body: "{}",
        headers: { "X-FMP-Feasibility-Approval": f.digest },
      })
    ).status,
    400,
  );
  const operator = await worker.fetch(
    new Request(`https://${host}/diagnostics/fmp`, {
      method: "POST",
      headers: { "CF-Access-Client-Id": identity.FMP_FEASIBILITY_CLIENT_ID },
    }),
    { DIAGNOSTICS_AUTHORIZED_EMAIL: "operator@example.test" },
    {
      access: { getIdentity: async () => ({ email: "operator@example.test" }) },
    },
  );
  assert.equal(operator.status, 403);
  assert.deepEqual(f.pending, []);
  const inert = await setup(t, { version: false });
  assert.equal((await inert.start()).status, 503);
  assert.deepEqual(inert.pending, []);
});

test("immutable manifest and concurrent start/delivery consume one initial per slot and expose only evidence", async (t) => {
  const f = await setup(t);
  const [a, b] = await Promise.all([f.start(), f.start()]);
  assert.deepEqual([a.status, b.status], [202, 202]);
  assert.equal(
    f.sql.prepare("SELECT count(*) AS n FROM fmp_feasibility_allocations").get()
      .n,
    1,
  );
  assert.throws(() =>
    f.sql.exec("UPDATE fmp_feasibility_allocations SET retry_ceiling=1"),
  );
  assert.throws(() => f.sql.exec("DELETE FROM fmp_feasibility_allocations"));
  await Promise.all([
    f.deliver(f.payload(0)),
    f.deliver(f.payload(0)),
    f.deliver(f.payload(0)),
  ]);
  await Promise.all([f.deliver(f.payload(1)), f.deliver(f.payload(1))]);
  assert.deepEqual(f.details.seen, ["APH", "AAPL"]);
  const data = await (await f.request()).json();
  assert.equal(data.state, "ready");
  assert.equal(data.initialUsed, 2);
  assert.equal(data.retryUsed, 0);
  assert.equal(data.attempts[0].evidence.fields.epsActual.populated, 1);
  assert.equal(data.attempts[0].evidence.fields.epsEstimated.null, 1);
  assert.equal(data.attempts[0].evidence.epsBasis, "unverified");
  assert.doesNotMatch(JSON.stringify(data), /123456|synthetic-key|hidden/);
  assert.throws(() => f.sql.exec("DELETE FROM fmp_feasibility_attempts"));
  assert.throws(() =>
    f.sql.exec("UPDATE fmp_feasibility_attempts SET summary='{}'"),
  );
});

test("lost claim or receipt leaves a durable debit and cannot repeat the slot", async (t) => {
  for (const lost of ["claim", "settlement"]) {
    const f = await setup(t);
    await f.start();
    if (lost === "claim") f.setLoseClaim(true);
    else f.setSettlementFailure(true);
    assert.equal((await f.deliver(f.payload(0))).retry, 60);
    assert.equal(f.counts()[0].state, "reserved");
    f.setLoseClaim(false);
    f.setSettlementFailure(false);
    await f.deliver(f.payload(0));
    f.advance(90001);
    await f.deliver(f.payload(0));
    assert.equal(f.counts()[0].state, "uncertain");
    assert.equal(f.counts().length, 1);
    assert.equal(f.details.seen.length, lost === "claim" ? 0 : 1);
    assert.equal((await (await f.request()).json()).state, "blocked");
  }
});

test("507-like storage pressure, shared rate or conflicting work block before any provider debit", async (t) => {
  const high = await setup(t);
  await high.start();
  high.setDatabaseBytes(6000000000);
  await high.deliver(high.payload(0));
  assert.deepEqual(high.counts(), []);
  const held = await setup(t);
  await held.start();
  held.sql
    .prepare("INSERT INTO market_history_cache VALUES(?,?,?)")
    .run(
      "monitor-v1:provider-hold",
      JSON.stringify({ until: held.clock() + 60000 }),
      held.clock(),
    );
  assert.equal((await held.deliver(held.payload(0))).retry, 60);
  assert.deepEqual(held.counts(), []);
  const busy = await setup(t);
  await busy.start();
  busy.sql.exec(`INSERT INTO market_history_cache
    VALUES('monitor-v1:approved-run:iwb','{"state":"running"}',1)`);
  assert.equal((await busy.deliver(busy.payload(0))).retry, 60);
  assert.deepEqual(busy.counts(), []);
});

test("retry class is separately capped and a denied or ambiguous response never retries", async (t) => {
  const zero = await setup(t, {
    draft: { id: "stock-report-assessment-v1", initialCeiling: 100 },
  });
  await zero.start();
  await zero.deliver(
    zero.payload(0),
    async () => new Response(null, { status: 503 }),
  );
  zero.advance(61000);
  await zero.deliver(zero.payload(0));
  assert.equal(zero.counts().length, 1);
  const retry = await setup(t, { retries: 1 });
  await retry.start();
  await retry.deliver(
    retry.payload(0),
    async () =>
      new Response(null, { status: 429, headers: { "Retry-After": "120" } }),
  );
  const hold = JSON.parse(
    retry.sql
      .prepare(
        "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-hold'",
      )
      .get().payload,
  );
  assert.equal(hold.until, retry.clock() + 120000);
  await retry.deliver(retry.payload(0));
  assert.equal(retry.counts().length, 1);
  retry.advance(120001);
  await retry.deliver(retry.payload(0));
  await retry.deliver(
    retry.payload(1),
    async () => new Response(fakeKey, { status: 402 }),
  );
  assert.deepEqual(
    retry.counts().map((a) => [a.ordinal, a.state]),
    [
      [1, "failed"],
      [2, "checked"],
      [1, "failed"],
    ],
  );
  assert.doesNotMatch(await (await retry.request()).text(), /synthetic-key/);
  const uncertain = await setup(t, { retries: 1 });
  await uncertain.start();
  await uncertain.deliver(uncertain.payload(0), async () => {
    throw new Error(fakeKey);
  });
  uncertain.advance(190000);
  await uncertain.deliver(uncertain.payload(0));
  assert.deepEqual(
    uncertain.counts().map((a) => a.state),
    ["uncertain"],
  );
});

test("a lost dispatch is recoverable using the same approval and foreign messages are inert", async (t) => {
  const f = await setup(t);
  f.setEnqueueFailure(true);
  assert.equal((await f.start()).status, 503);
  assert.deepEqual(f.counts(), []);
  f.setEnqueueFailure(false);
  assert.equal((await f.start()).status, 202);
  assert.equal(f.pending[0].body.slot, 0);
  await f.deliver({ ...f.payload(0), digest: "wrong" });
  assert.deepEqual(f.counts(), []);
  f.setEnqueueFailure(true);
  assert.equal((await f.deliver(f.payload(0))).retry, 60);
  f.setEnqueueFailure(false);
  await f.deliver(f.payload(0));
  assert.equal(f.pending.at(-1).body.slot, 1);
  assert.deepEqual(f.details.seen, ["APH"]);
});

test("the exact digest, fixed request schema and the Stock Report allocation cannot be expanded", async (t) => {
  for (const draft of [
    { id: "stock-report-assessment-v1", initialCeiling: 101 },
    { id: "stock-report-assessment-v1", initialCeiling: 100, retryCeiling: 1 },
    {
      slots: [
        {
          endpoint: "https://fixture.example/path",
          symbol: "APH",
          fields: ["date"],
          limit: 1,
          retry: false,
        },
      ],
    },
    {
      slots: [
        {
          endpoint: "profile",
          symbol: "APH",
          fields: ["cik"],
          limit: 1,
          retry: false,
          url: "https://fixture.example/path",
        },
      ],
    },
    {
      slots: Array.from({ length: 2 }, () => ({
        endpoint: "profile",
        symbol: "APH",
        fields: ["cik"],
        limit: 1,
        retry: false,
      })),
    },
  ]) {
    const f = await setup(t, { draft });
    assert.equal((await f.start()).status, 503);
    assert.deepEqual(f.pending, []);
  }
  const f = await setup(t);
  assert.equal((await f.start()).status, 202);
  const modified = JSON.stringify({ ...f.plan, initialCeiling: 3 });
  const digest = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(modified)),
  ).toString("hex");
  assert.equal(
    (
      await f.request("start", {
        method: "POST",
        headers: { "X-FMP-Feasibility-Approval": digest },
        bindings: {
          ...f.env,
          FMP_FEASIBILITY_MANIFEST: modified,
          FMP_FEASIBILITY_APPROVAL_SHA256: digest,
        },
      })
    ).status,
    409,
  );
  delete f.env.FMP_FEASIBILITY_APPROVAL_SHA256;
  await f.deliver(f.payload(0));
  assert.deepEqual(f.counts(), []);
});

test("shared rolling limit is atomic and an approved retry cannot borrow a second retry", async (t) => {
  const capped = await setup(t);
  await capped.start();
  const timestamps = JSON.stringify(Array(550).fill(capped.clock()));
  capped.sql
    .prepare("INSERT INTO market_history_cache VALUES(?,?,?)")
    .run("monitor-v1:provider-budget", timestamps, capped.clock());
  assert.equal((await capped.deliver(capped.payload(0))).retry, 60);
  assert.deepEqual(capped.counts(), []);
  assert.equal(
    capped.sql
      .prepare(
        "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-budget'",
      )
      .get().payload,
    timestamps,
  );
  capped.advance(60001);
  await capped.deliver(capped.payload(0));
  assert.equal(capped.counts().length, 1);
  const f = await setup(t, {
    retries: 1,
    slots: ["APH", "AAPL"].map((symbol) => ({
      endpoint: "profile",
      symbol,
      fields: ["cik"],
      limit: 1,
      retry: true,
    })),
  });
  await f.start();
  await f.deliver(
    f.payload(0),
    async () => new Response(null, { status: 503 }),
  );
  f.advance(60001);
  await f.deliver(f.payload(0));
  await f.deliver(
    f.payload(1),
    async () => new Response(null, { status: 503 }),
  );
  f.advance(60001);
  await f.deliver(f.payload(1));
  assert.deepEqual(
    f.counts().map((row) => row.ordinal),
    [1, 2, 1],
  );
  assert.equal((await (await f.request()).json()).state, "blocked");
});

test("Worker entry points isolate authenticated feasibility dispatch from legacy job consumers", async (t) => {
  const f = await setup(t, { initialTime: Date.now() });
  const publicJwk = await exportJWK(publicKey);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const target = new URL(url);
    calls.push(target.origin);
    if (target.origin === identity.FMP_FEASIBILITY_ISSUER) {
      assert.equal(target.pathname, "/cdn-cgi/access/certs");
      return Response.json({
        keys: [{ ...publicJwk, alg: "RS256", use: "sig" }],
      });
    }
    assert.equal(target.origin, "https://financialmodelingprep.com");
    assert.equal(target.pathname, "/stable/earnings");
    assert.equal(options.redirect, "manual");
    return Response.json([{ symbol: "APH", date: "2026-11-11", epsActual: 0 }]);
  });
  const headers = { "Cf-Access-Jwt-Assertion": approvedToken };
  assert.equal(
    (await worker.fetch(new Request(base + "status", { headers }), f.env))
      .status,
    200,
  );
  assert.deepEqual(calls, [identity.FMP_FEASIBILITY_ISSUER]);

  const warehouseEnv = {
    ...f.env,
    WAREHOUSE_ACCESS_HOST: host,
    WAREHOUSE_ACCESS_ISSUER: identity.FMP_FEASIBILITY_ISSUER,
    DIAGNOSTICS_AUTHORIZED_EMAIL: "operator@example.test",
  };
  const warehouseHeaders = {
    "Cf-Access-Jwt-Assertion": await token({
      audience: identity.WAREHOUSE_ACCESS_AUDIENCE,
      client: identity.WAREHOUSE_ACCESS_CLIENT_ID,
    }),
  };
  const warehouseStatus = `https://${host}/diagnostics/warehouse/v1/status`;
  assert.equal(
    (
      await worker.fetch(
        new Request(warehouseStatus, { headers: warehouseHeaders }),
        warehouseEnv,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(warehouseStatus, { headers }),
        warehouseEnv,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(base + "start", {
          method: "POST",
          headers: {
            ...warehouseHeaders,
            "X-FMP-Feasibility-Approval": f.digest,
          },
        }),
        warehouseEnv,
      )
    ).status,
    401,
  );
  const operatorRoute = `https://${host}/diagnostics/auth-check`;
  for (const serviceHeaders of [headers, warehouseHeaders])
    assert.equal(
      (
        await worker.fetch(
          new Request(operatorRoute, { headers: serviceHeaders }),
          warehouseEnv,
          {
            access: {
              getIdentity: async () => ({ common_name: "fixture-service" }),
            },
          },
        )
      ).status,
      401,
    );
  assert.equal(
    (
      await worker.fetch(new Request(operatorRoute), warehouseEnv, {
        access: {
          getIdentity: async () => ({ email: "operator@example.test" }),
        },
      })
    ).status,
    200,
  );
  assert.deepEqual(f.counts(), []);
  assert.equal(f.pending.length, 0);

  const start = await worker.fetch(
    new Request(base + "start", {
      method: "POST",
      headers: { ...headers, "X-FMP-Feasibility-Approval": f.digest },
    }),
    f.env,
  );
  assert.equal(start.status, 202);
  let acks = 0;
  await worker.queue(
    {
      messages: [
        {
          body: f.pending[0].body,
          ack: () => {
            acks++;
          },
          retry: () => assert.fail("unexpected retry"),
        },
      ],
    },
    f.env,
  );
  assert.equal(acks, 1);
  assert.deepEqual(calls, [
    identity.FMP_FEASIBILITY_ISSUER,
    identity.FMP_FEASIBILITY_ISSUER,
    "https://financialmodelingprep.com",
  ]);
  assert.equal(f.counts()[0].state, "checked");
});

test("definitive endpoint outcomes advance independently under the zero-retry Stock Report ceiling", async (t) => {
  const slots = [
    { endpoint: "earnings", fields: ["epsActual"] },
    { endpoint: "price-target-consensus", fields: ["targetConsensus"] },
    { endpoint: "profile", fields: ["description"] },
  ].map((slot) => ({ ...slot, symbol: "APH", limit: 3, retry: false }));
  const f = await setup(t, {
    draft: { id: "stock-report-assessment-v1", initialCeiling: 100, slots },
  });
  await f.start();
  for (const [index, [http, payload]] of [
    [
      402,
      {
        "Error Message":
          "Restricted Endpoint : This endpoint is not available under your current subscription.",
      },
    ],
    [404, { "Error Message": "Endpoint not found" }],
  ].entries()) {
    let sent = 0;
    const reply = async () => {
      sent++;
      return Response.json(payload, { status: http });
    };
    await Promise.all([
      f.deliver(f.payload(index), reply),
      f.deliver(f.payload(index), reply),
    ]);
    await f.deliver(f.payload(index), reply);
    assert.equal(sent, 1);
    assert.equal(f.pending.at(-1).body.slot, index + 1);
  }
  await f.deliver(f.payload(2), async () =>
    Response.json([{ symbol: "APH", description: fakeKey }]),
  );
  const saved = await (await f.request()).json();
  assert.equal(saved.state, "ready");
  assert.equal(saved.initialUsed, 3);
  assert.equal(saved.retryUsed, 0);
  assert.deepEqual(
    saved.attempts.map(({ state, evidence }) => [state, evidence.outcome]),
    [
      ["assessed", "entitlement-denied"],
      ["assessed", "endpoint-unsupported"],
      ["checked", "observed"],
    ],
  );
  assert.doesNotMatch(
    JSON.stringify(saved),
    /Restricted Endpoint|Endpoint not found|synthetic-key/,
  );
});

test("systemic or ambiguous failures cannot complete a slot or schedule an independent call", async (t) => {
  const fixtures = [
    [401, { code: "ENDPOINT_NOT_ENTITLED" }],
    [403, { code: "ENDPOINT_NOT_ENTITLED" }],
    [402, { "Error Message": "Invalid API Key" }],
    [402, { code: "ENDPOINT_NOT_ENTITLED", detail: "Invalid API Key" }],
    [404, { "Error Message": "Symbol not found" }],
    [429, { code: "ENDPOINT_NOT_ENTITLED" }],
    [302, {}],
    [200, { "Error Message": "Endpoint not found" }],
    [200, [{ symbol: "AAPL", date: "2026-01-01" }]],
    [200, [{ symbol: "APH", date: "2026-02-30" }]],
  ];
  for (const [http, payload] of fixtures) {
    const f = await setup(t);
    await f.start();
    const respond = async () => Response.json(payload, { status: http });
    await f.deliver(f.payload(0), respond);
    await f.deliver(f.payload(1), () => assert.fail("unexpected transmission"));
    const saved = await (await f.request()).json();
    assert.equal(saved.state, "blocked");
    assert.equal(saved.initialUsed, 1);
    assert.equal(saved.retryUsed, 0);
    assert.equal(f.pending.length, 1);
  }
});

test("journal refuses to advance an assessed settlement with a forged status or outcome", async (t) => {
  const f = await setup(t);
  await f.start();
  f.setSettlementFailure(true);
  await f.deliver(f.payload(0));
  const settle = f.sql.prepare(
    "UPDATE fmp_feasibility_attempts SET state='assessed',finished_at=reserved_at,summary=?,http=?",
  );
  for (const [outcome, http] of [
    ["entitlement-denied", 401],
    ["endpoint-unsupported", 402],
    ["http-rejected", 404],
    [null, 404],
    ["entitlement-denied", null],
  ])
    assert.throws(() => settle.run(JSON.stringify({ outcome }), http));
  assert.equal(f.counts()[0].state, "reserved");
});

test("request conventions and evidence respect pagination and separate observed dates from field samples", async (t) => {
  const slots = [
    {
      endpoint: "analyst-estimates",
      period: "quarter",
      page: 1,
      fields: ["date", "epsAvg"],
    },
    {
      endpoint: "sec-filings-search/symbol",
      from: "2025-01-01",
      to: "2025-12-31",
      fields: ["link"],
    },
    {
      endpoint: "historical-price-eod/full",
      from: "2025-01-01",
      to: "2025-12-31",
      fields: ["close"],
    },
    {
      endpoint: "earning-call-transcript",
      year: 2025,
      quarter: 2,
      fields: ["content"],
    },
    {
      endpoint: "earning-call-transcript-dates",
      fields: ["date", "fiscalYear"],
    },
  ].map((slot) => ({ ...slot, symbol: "APH", limit: 1, retry: false }));
  const f = await setup(t, { draft: { initialCeiling: slots.length, slots } });
  const requests = [
    [
      "analyst-estimates?symbol=APH&period=quarter&page=1&limit=1",
      [{ symbol: "APH", date: "2027-03-31", epsAvg: 0 }],
    ],
    [
      "sec-filings-search/symbol?symbol=APH&from=2025-01-01&to=2025-12-31&page=0",
      [
        {
          symbol: null,
          filingDate: "2025-03-01 00:00:00",
          acceptedDate: "2025-03-02T12:40:00Z",
          link: fakeKey,
        },
      ],
    ],
    [
      "historical-price-eod/full?symbol=APH&from=2025-01-01&to=2025-12-31",
      [
        { symbol: "APH", date: "2025-01-06", close: 50 },
        { symbol: "APH", date: "2025-01-03", close: 51 },
      ],
    ],
    [
      "earning-call-transcript?symbol=APH&year=2025&quarter=2",
      [
        {
          symbol: "APH",
          year: 2025,
          period: "Q2",
          date: "2025-07-31",
          content: fakeKey,
        },
      ],
    ],
    [
      "earning-call-transcript-dates?symbol=APH",
      [{ fiscalYear: 2025, quarter: 2, date: "2025-07-31" }],
    ],
  ];
  const observed = [];
  await f.start();
  for (const [index, [, rows]] of requests.entries()) {
    await f.deliver(f.payload(index), async (url) => {
      url.searchParams.delete("apikey");
      observed.push(
        url.href.replace("https://financialmodelingprep.com/stable/", ""),
      );
      return Response.json(rows);
    });
  }
  assert.deepEqual(
    observed,
    requests.map(([url]) => url),
  );
  const saved = await (await f.request()).json();
  assert.equal(saved.state, "ready");
  assert.equal(saved.attempts[0].evidence.estimateVintage, "unverified");
  assert.equal(saved.attempts[0].evidence.dateCoverage.date.last, "2027-03-31");
  assert.equal(
    saved.attempts[1].evidence.dateCoverage.acceptedDate.last,
    "2025-03-02",
  );
  assert.equal(saved.attempts[1].evidence.reportedSymbols, 0);
  assert.equal(saved.attempts[2].evidence.rowsReceived, 2);
  assert.equal(saved.attempts[2].evidence.rows, 1);
  assert.equal(saved.attempts[2].evidence.firstDate, "2025-01-03");
  assert.equal(saved.attempts[3].evidence.fields.content.populated, 1);
  assert.doesNotMatch(JSON.stringify(saved), /synthetic-key/);
});

test("out-of-window rows beyond the field sample or incorrect transcript quarters block", async (t) => {
  for (const [endpoint, params, rows] of [
    [
      "historical-price-eod/full",
      { from: "2025-01-01", to: "2025-12-31" },
      [
        { symbol: "APH", date: "2025-01-01" },
        { symbol: "APH", date: "2024-12-31" },
      ],
    ],
    [
      "earning-call-transcript",
      { year: 2025, quarter: 2 },
      [{ symbol: "APH", date: "2025-07-31", year: 2025, period: "Q1" }],
    ],
  ]) {
    const f = await setup(t, {
      slots: [
        {
          endpoint,
          ...params,
          symbol: "APH",
          limit: 1,
          fields: ["date"],
          retry: false,
        },
      ],
    });
    await f.start();
    await f.deliver(f.payload(0), async () => Response.json(rows));
    assert.equal((await (await f.request()).json()).state, "blocked");
  }
});

test("manifest rejects ambiguous paging, duplicate effective URLs, and foreign endpoint parameters", async (t) => {
  const estimate = {
    endpoint: "analyst-estimates",
    symbol: "APH",
    period: "quarter",
    fields: ["epsAvg"],
    retry: false,
    limit: 2,
  };
  const profile = {
    endpoint: "profile",
    symbol: "APH",
    fields: ["description"],
    retry: false,
    limit: 2,
  };
  for (const slots of [
    [estimate, { ...estimate, page: 0 }],
    [estimate, { ...estimate, page: 1, limit: 3 }],
    [profile, { ...profile, limit: 1 }],
    [{ ...estimate, page: 10 }],
    [{ ...estimate, period: "Q1" }],
    [{ ...estimate, from: "2025-01-01" }],
    [{ ...profile, page: 1 }],
    [{ ...profile, endpoint: { toString: null } }],
    [{ ...profile, endpoint: "historical-analyst-estimates" }],
    [{ ...profile, endpoint: "sec-filings-search/symbol", fields: ["link"] }],
    [
      {
        ...profile,
        endpoint: "earning-call-transcript",
        fields: ["content"],
        year: 2025,
        quarter: 5,
      },
    ],
  ]) {
    const f = await setup(t, { slots });
    assert.equal((await f.start()).status, 503);
    assert.deepEqual(f.counts(), []);
  }
});

test("annual and quarterly statement requests require the matching response period", async (t) => {
  for (const [period, returnedPeriod, expected] of [
    ["annual", "FY", "ready"],
    ["quarter", "Q3", "ready"],
    ["quarter", "FY", "blocked"],
  ]) {
    const f = await setup(t, {
      slots: [
        {
          endpoint: "balance-sheet-statement",
          symbol: "APH",
          period,
          limit: 1,
          fields: ["netReceivables", "goodwill"],
          retry: false,
        },
      ],
    });
    await f.start();
    const observed = [];
    await f.deliver(f.payload(0), async (url) => {
      observed.push(url.searchParams.get("period"));
      return Response.json([
        {
          symbol: "APH",
          period: returnedPeriod,
          date: "2025-09-30",
          filingDate: "2025-11-01",
          acceptedDate: "2025-11-01 15:00:01",
          netReceivables: 400,
          goodwill: 500,
        },
      ]);
    });
    assert.deepEqual(observed, [period]);
    const saved = await (await f.request()).json();
    assert.equal(saved.state, expected);
  }
});

test("a failed error-stream cancellation still accounts for a received 429 and saves the shared hold", async (t) => {
  const f = await setup(t);
  await f.start();
  await f.deliver(
    f.payload(0),
    async () =>
      new Response(
        new ReadableStream({
          cancel: () => {
            throw new Error(fakeKey);
          },
        }),
        { status: 429, headers: { "Retry-After": "120" } },
      ),
  );
  assert.deepEqual(f.counts(), [{ ordinal: 1, state: "failed", http: 429 }]);
  const saved = await (await f.request()).json();
  assert.equal(saved.state, "blocked");
  assert.equal(saved.retryUsed, 0);
  const hold = f.sql
    .prepare(
      "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-hold'",
    )
    .get();
  assert.equal(JSON.parse(hold.payload).until, f.clock() + 120000);
});

test("start accepts absent and normalized empty bodies without duplicating an allocation", async (t) => {
  const f = await setup(t, {
    draft: { id: "stock-report-assessment-v1", initialCeiling: 100 },
  });
  const approval = { "X-FMP-Feasibility-Approval": f.digest };
  const variants = [
    { body: null },
    { body: null, headers: { ...approval, "Content-Length": "0" } },
    { body: "", headers: { ...approval, "Content-Length": "0" } },
    { body: new ReadableStream({ start: (stream) => stream.close() }) },
    {
      body: new ReadableStream({
        start(stream) {
          stream.enqueue(new Uint8Array());
          stream.close();
        },
      }),
    },
  ];
  const starts = await Promise.all(variants.map((options) => f.start(options)));
  for (const response of starts) {
    assert.equal(response.status, 202);
    assert.equal((await response.json()).cursor, 0);
  }
  assert.equal(
    f.sql.prepare("SELECT count(*) AS n FROM fmp_feasibility_allocations").get()
      .n,
    1,
  );
  assert.deepEqual(f.counts(), []);
  await Promise.all(f.pending.map((message) => f.deliver(message.body)));
  assert.deepEqual(f.counts(), [{ ordinal: 1, state: "checked", http: 200 }]);
  assert.deepEqual(f.details.seen, ["APH"]);
});

test("start rejects body and approval failures with separate sanitized codes", async (t) => {
  const f = await setup(t);
  const name = "X-FMP-Feasibility-Approval";
  let cancelled = false;
  const cases = [
    [{ body: "{}" }, "empty-start-body-required"],
    [{ body: " \t\n" }, "empty-start-body-required"],
    [
      { body: null, headers: { [name]: f.digest, "Content-Length": "1" } },
      "empty-start-body-required",
    ],
    [
      {
        body: new ReadableStream({
          start: (stream) => stream.enqueue(new Uint8Array([1])),
          cancel() {
            cancelled = true;
            return new Promise(() => {});
          },
        }),
        headers: { [name]: f.digest, "Content-Length": "0" },
      },
      "empty-start-body-required",
    ],
    [
      {
        body: new ReadableStream({
          start: (stream) => stream.error(new Error(fakeKey)),
        }),
      },
      "start-body-unreadable",
    ],
    [
      {
        body: new ReadableStream({
          pull: (stream) => stream.enqueue(new Uint8Array()),
        }),
      },
      "start-body-unreadable",
    ],
    [
      { body: new ReadableStream({ pull: () => new Promise(() => {}) }) },
      "start-body-unreadable",
    ],
    [{ headers: {} }, "missing-approval-header"],
    [{ headers: { [name]: "invalid" } }, "malformed-approval-header"],
    [
      { headers: { [name]: f.digest.toUpperCase() } },
      "malformed-approval-header",
    ],
    [
      {
        headers: {
          [name]: (f.digest[0] === "0" ? "1" : "0") + f.digest.slice(1),
        },
      },
      "approval-header-mismatch",
    ],
    [
      {
        headers: [
          [name, f.digest],
          [name, f.digest],
        ],
      },
      "duplicate-approval-header",
    ],
  ];
  for (const [options, error] of cases) {
    const response = await f.start(options);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error });
  }
  assert.equal(cancelled, true);
  assert.equal(
    (await (await f.request()).json()).state,
    "approved-not-started",
  );
  assert.deepEqual(f.counts(), []);
  assert.deepEqual(f.pending, []);
});

test("start authenticates before exposing validation and checks expiration after reading", async (t) => {
  const f = await setup(t);
  for (const [auth, status] of [
    [null, 401],
    [await token({ audience: identity.WAREHOUSE_ACCESS_AUDIENCE }), 401],
    [await token({ claims: { email: "operator@example.test" } }), 403],
  ]) {
    const response = await f.start({ auth, headers: {}, body: "{}" });
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), {
      error: "feasibility-access-required",
    });
  }
  const body = new ReadableStream(
    {
      pull(stream) {
        f.advance(7200000);
        stream.close();
      },
    },
    { highWaterMark: 0 },
  );
  const expired = await f.start({ body });
  assert.equal(expired.status, 409);
  assert.deepEqual(await expired.json(), { error: "approval-expired" });
  assert.equal(
    (await (await f.request()).json()).state,
    "approved-not-started",
  );
  assert.deepEqual(f.counts(), []);
  assert.deepEqual(f.pending, []);
});

test("start accepts an HTTP intermediary's zero-length normalized POST", async (t) => {
  const f = await setup(t);
  const proxy = createServer(async (incoming, outgoing) => {
    try {
      const result = await f.start({
        headers: {
          "X-FMP-Feasibility-Approval":
            incoming.headers["x-fmp-feasibility-approval"],
          "Content-Length": incoming.headers["content-length"] ?? "0",
        },
        body: Readable.toWeb(incoming),
      });
      outgoing.writeHead(result.status, { "Content-Type": "application/json" });
      outgoing.end(await result.text());
    } catch {
      outgoing.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => {
    proxy.once("error", reject);
    proxy.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => proxy.close(resolve)));
  const response = await fetch(
    `http://127.0.0.1:${proxy.address().port}/start`,
    {
      method: "POST",
      headers: { "X-FMP-Feasibility-Approval": f.digest },
    },
  );
  assert.equal(response.status, 202);
  assert.equal((await response.json()).cursor, 0);
  assert.equal(f.pending.length, 1);
  assert.deepEqual(f.counts(), []);
});

const numericManifest = JSON.parse(
  readFileSync(
    new URL(
      "../docs/stock-report-numeric-pilot.proposed.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const pageZero = numericManifest.slots[1];
const pageOne = numericManifest.slots.find((slot) => slot.ifMissing);
const aphQuote = numericManifest.slots.find(
  (slot) => slot.symbol === "APH" && slot.endpoint === "quote",
);

test("numeric capture settles private rows atomically and sends a conditional page at most once", async (t) => {
  const f = await setup(t, {
    numeric: true,
    draft: {
      ...numericManifest,
      initialCeiling: 3,
      slots: [pageZero, pageOne, aphQuote],
    },
  });
  assert.equal((await f.start()).status, 202);
  const seen = [];
  const reply = (url) => {
    const page = url.searchParams.get("page");
    seen.push(page);
    const cursors =
      page === "0"
        ? Array.from(
            { length: 12 },
            (_, i) =>
              `${2029 - Math.floor(i / 4)}-${["12-31", "09-30", "06-30", "03-31"][i % 4]}`,
          )
        : ["2026-12-31"];
    return Response.json(
      cursors.map((date) => ({
        symbol: "APH",
        date,
        epsAvg: 123.456789,
        revenueAvg: 120,
        numAnalystsEps: 3,
        numAnalystsRevenue: 2,
        hidden: fakeKey,
      })),
    );
  };
  assert.equal((await f.deliver(f.payload(0), reply)).ack, true);
  await Promise.all([
    f.deliver(f.payload(1), reply),
    f.deliver(f.payload(1), reply),
  ]);
  assert.deepEqual(seen, ["0", "1"]);
  await f.deliver(f.payload(2), async (url) => {
    assert.equal(url.pathname, "/stable/quote");
    return Response.json([{ symbol: "APH", price: 77, timestamp: 1798376400 }]);
  });
  const persisted = f.sql
    .prepare(
      "SELECT target_date,requested_issuer_cik,observed_at,values_json FROM stock_report_numeric_observations",
    )
    .all();
  assert.equal(persisted.length, 14);
  assert.ok(
    persisted.every(
      (row) =>
        row.requested_issuer_cik === "820313" && row.observed_at === f.clock(),
    ),
  );
  assert.ok(
    persisted.some(
      (r) =>
        r.target_date === "2026-12-31" &&
        JSON.parse(r.values_json).epsAvg === 123.456789,
    ),
  );
  assert.ok(persisted.every((r) => !r.values_json.includes(fakeKey)));
  const status = await f.request();
  const body = await status.json();
  assert.equal(body.state, "ready");
  assert.equal(body.initialUsed, 3);
  assert.equal(body.retryUsed, 0);
  assert.ok(!JSON.stringify(body).includes("123.456789"));
  assert.equal((await f.request("status", { auth: null })).status, 401);
  assert.throws(() =>
    f.sql.exec("DELETE FROM stock_report_numeric_observations"),
  );
  assert.equal(f.sql.prepare("PRAGMA foreign_key_check").all().length, 0);
});

test("optional page skips without a debit when the page is present or non-paginating", async (t) => {
  const f = await setup(t, {
    numeric: true,
    draft: {
      ...numericManifest,
      initialCeiling: 3,
      slots: [pageZero, pageOne, aphQuote],
    },
  });
  await f.start();
  await f.deliver(f.payload(0), async () =>
    Response.json([{ symbol: "APH", date: "2026-12-31", epsAvg: 0 }]),
  );
  const noCall = () => assert.fail("conditional page should not run");
  await f.deliver(f.payload(1), noCall);
  const next = await (await f.request()).json();
  assert.equal(next.state, "running");
  assert.equal(next.cursor, 2);
  assert.equal(next.initialUsed, 1);
  assert.equal(next.optionalPageSkipped, true);
  await f.deliver(f.payload(2), async () =>
    Response.json([{ symbol: "APH", price: 77, timestamp: 1798376400 }]),
  );
  const report = await (await f.request()).json();
  assert.equal(report.state, "ready");
  assert.equal(report.cursor, 3);
  assert.equal(report.initialUsed, 2);
  assert.equal(report.optionalPageSkipped, true);
  assert.equal(
    f.sql
      .prepare("SELECT values_json FROM stock_report_numeric_observations")
      .get().values_json,
    '{"epsAvg":0}',
  );
});

test("numeric settlement failure preserves the debit but rolls back private data; missing migration blocks start", async (t) => {
  const draft = { ...numericManifest, initialCeiling: 1, slots: [pageZero] };
  const missing = await setup(t, { draft });
  assert.equal((await missing.start()).status, 503);
  const f = await setup(t, { numeric: true, draft });
  await f.start();
  f.setSettlementFailure(true);
  const response = () =>
    Response.json([{ symbol: "APH", date: "2026-12-31", epsAvg: 1 }]);
  assert.equal((await f.deliver(f.payload(0), response)).retry, 60);
  assert.equal(
    f.sql
      .prepare("SELECT count(*) AS n FROM stock_report_numeric_observations")
      .get().n,
    0,
  );
  assert.equal(f.counts()[0].state, "reserved");
  f.setSettlementFailure(false);
  f.advance(96000);
  await f.deliver(f.payload(0), () =>
    assert.fail("debited request must not repeat"),
  );
  assert.equal(f.counts()[0].state, "uncertain");
});

test("numeric acquisition requires an exact retention authorization and rejects a quote before APH pagination", async (t) => {
  const draft = {
    ...numericManifest,
    initialCeiling: 3,
    slots: [pageZero, pageOne, aphQuote],
  };
  const unlicensed = await setup(t, { numeric: true, licensed: false, draft });
  assert.equal((await unlicensed.start()).status, 409);
  assert.equal(unlicensed.pending.length, 0);
  assert.deepEqual(unlicensed.counts(), []);
  const invalidOrder = await setup(t, {
    numeric: true,
    draft: { ...draft, slots: [pageZero, aphQuote, pageOne] },
  });
  assert.equal((await invalidOrder.start()).status, 503);
  assert.deepEqual(invalidOrder.counts(), []);
  const valid = await setup(t, { numeric: true, draft: numericManifest });
  assert.equal((await valid.start()).status, 202);
  assert.equal(valid.plan.initialCeiling, 25);
  assert.equal(valid.plan.retryCeiling, 0);
});

test("licensed removal eliminates protected values atomically and preserves the original request and audit history", async (t) => {
  const f = await setup(t, {
    numeric: true,
    draft: { ...numericManifest, initialCeiling: 1, slots: [pageZero] },
  });
  const start = await f.start();
  assert.equal(start.status, 202);
  const remove = f.sql.prepare(
    `INSERT INTO stock_report_numeric_purge VALUES(?,?,?,?,?)`,
  );
  assert.throws(() =>
    remove.run(
      f.plan.id,
      "licensed-removal",
      "synthetic-approval",
      f.clock(),
      0,
    ),
  );
  await f.deliver(f.payload(0), async () =>
    Response.json([{ symbol: "APH", date: "2026-12-31", epsAvg: 381.942 }]),
  );
  const rows = f.counts();
  assert.equal(rows.length, 1);
  assert.throws(() =>
    remove.run(f.plan.id, "expired", "synthetic-approval", f.clock(), 1),
  );
  assert.throws(() =>
    remove.run(
      f.plan.id,
      "licensed-removal",
      "synthetic-approval",
      f.clock(),
      0,
    ),
  );
  remove.run(f.plan.id, "licensed-removal", "synthetic-approval", f.clock(), 1);
  assert.equal(
    f.sql
      .prepare("SELECT count(*) n FROM stock_report_numeric_observations")
      .get().n,
    0,
  );
  assert.equal(
    f.sql.prepare("SELECT removed_rows FROM stock_report_numeric_purge").get()
      .removed_rows,
    1,
  );
  assert.deepEqual(f.counts(), rows);
  assert.throws(() =>
    remove.run(
      f.plan.id,
      "licensed-removal",
      "synthetic-approval",
      f.clock(),
      0,
    ),
  );
  assert.throws(() =>
    f.sql
      .prepare(
        "INSERT OR REPLACE INTO stock_report_numeric_purge VALUES(?,?,?,?,?)",
      )
      .run(f.plan.id, "licensed-removal", "replacement", f.clock(), 0),
  );
  assert.throws(() =>
    f.sql
      .prepare(
        "INSERT OR REPLACE INTO stock_report_numeric_policy VALUES(?,?,?,?,?)",
      )
      .run(
        f.plan.id,
        f.digest,
        "replacement",
        f.clock(),
        f.plan.expiresAt + 172800000,
      ),
  );
  assert.throws(() => f.sql.exec("DELETE FROM stock_report_numeric_purge"));
  assert.equal(f.sql.prepare("PRAGMA foreign_key_check").all().length, 0);
  assert.equal(
    f.sql.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );

  const newBindings = {
    ...f.env,
    FMP_FEASIBILITY_MANIFEST: undefined,
    FMP_FEASIBILITY_APPROVAL_SHA256: undefined,
  };
  const url = "status?allocation=" + f.plan.id;
  assert.equal(
    (await f.request(url, { auth: null, bindings: newBindings })).status,
    401,
  );
  const response = await f.request(url, { bindings: newBindings });
  assert.equal(response.status, 200);
  const archive = await response.json();
  assert.equal(archive.initialUsed, 1);
  assert.equal(archive.retryUsed, 0);
  assert.equal(archive.digest, f.digest);
  assert.equal(archive.state, "ready");
  assert.doesNotMatch(
    JSON.stringify(archive),
    /381\.942|synthetic-license|synthetic-approval/,
  );
  assert.equal((await f.request(url + "&allocation=" + f.plan.id)).status, 400);
  assert.equal((await f.request("status?allocation=missing")).status, 404);
});

test("migration 0012 leaves preexisting allocation bytes, debits, and frozen operational rows unchanged", async (t) => {
  const f = await setup(t);
  assert.equal((await f.start()).status, 202);
  await f.deliver(f.payload(0));
  await f.deliver(f.payload(1));
  const existing = () =>
    [
      "fmp_feasibility_allocations",
      "fmp_feasibility_attempts",
      "market_history_cache",
      "maintenance_policy",
      "maintenance_months",
    ].map((table) => f.sql.prepare("SELECT * FROM " + table).all());
  const beforeRows = existing();
  migrate(f.sql, ["0012_stock_report_numeric_observations.sql"]);
  assert.deepEqual(existing(), beforeRows);
  const archived = await f.request("status?allocation=" + f.plan.id, {
    bindings: { ...f.env, FMP_FEASIBILITY_MANIFEST: "replacement" },
  });
  assert.equal(archived.status, 200);
  assert.equal((await archived.json()).initialUsed, 2);
  assert.equal(f.sql.prepare("PRAGMA foreign_key_check").all().length, 0);
});
