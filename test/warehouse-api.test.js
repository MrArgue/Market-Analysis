import { ownerFetch } from "./research-access-fixture.js";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import worker from "../src/index.js";
import { fingerprint } from "../src/maintenance-core.js";
import { createWarehouseHandler } from "../src/warehouse-api.js";

const host = "market-analysis.example.test";
const base = `https://${host}/diagnostics/warehouse/v1/`;
const env = Object.freeze({
  WAREHOUSE_ACCESS_HOST: host,
  WAREHOUSE_ACCESS_ISSUER: "https://fixture.cloudflareaccess.com",
  WAREHOUSE_ACCESS_AUDIENCE: "a".repeat(64),
  WAREHOUSE_ACCESS_CLIENT_ID: "b".repeat(32) + ".access",
});
const clock = () => Date.parse("2026-12-20T12:30:00Z");
const { privateKey, publicKey } = await generateKeyPair("RS256");

async function assertion({
  issuer = env.WAREHOUSE_ACCESS_ISSUER,
  audiences = [env.WAREHOUSE_ACCESS_AUDIENCE],
  expiration = "10m",
  claims = {},
  key = privateKey,
} = {}) {
  return new SignJWT({
    type: "app",
    common_name: env.WAREHOUSE_ACCESS_CLIENT_ID,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(issuer)
    .setAudience(audiences)
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(key);
}
const good = await assertion();

function setup(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  const migrations = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(migrations)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    sqlite.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
  const db = {
    sql: [],
    prepare(sql) {
      assert.match(sql, /^SELECT\b/);
      this.sql.push(sql);
      const statement = sqlite.prepare(sql);
      return {
        bind: (...values) => ({
          first: async () => statement.get(...values),
          all: async () => ({ results: statement.all(...values) }),
        }),
      };
    },
  };
  const put = (key, data) =>
    sqlite
      .prepare("INSERT INTO market_history_cache VALUES (?, ?, ?)")
      .run(key, JSON.stringify(data), 1790000000000);
  const company = (symbol, cik) =>
    sqlite
      .prepare(
        "INSERT INTO fundamental_companies VALUES (?, ?, ?, 'Sector', 'Industry', '2026-09-12')",
      )
      .run(symbol, cik, symbol + " Company");
  const statement = (
    symbol,
    kind,
    revision,
    payload,
    source = "fmp/stable/fixture",
  ) =>
    sqlite
      .prepare(
        `INSERT INTO fundamental_statements
      VALUES (?, ?, 8106, '2026-09-30', NULL, NULL, '2026-10-18', '2026-10-18',
      '2026-10-19', ?, ?, ?)`,
      )
      .run(symbol, kind, source, revision, JSON.stringify(payload));
  const ro = () => sqlite.exec("PRAGMA query_only=ON");
  return { sqlite, db, put, company, statement, ro };
}

function fixtureHandler(db, clockOverride = clock) {
  const handler = createWarehouseHandler({
    keys: publicKey,
    clock: clockOverride,
  });
  return (
    path,
    { token = good, method = "GET", customEnv = env, url = base } = {},
  ) =>
    handler(
      new Request(url + path, {
        method,
        headers: token ? { "Cf-Access-Jwt-Assertion": token } : {},
      }),
      { ...customEnv, DB: db },
    );
}

test("Warehouse authorization rejects missing, tampered, expired, or wrong-scope assertions before D1", async () => {
  const { db } = {
    db: {
      prepare() {
        assert.fail("D1 touched before authorization");
      },
    },
  };
  const request = fixtureHandler(db);
  const other = await generateKeyPair("RS256");
  const results = await Promise.all([
    request("status", { token: null }),
    request("status", { token: await assertion({ key: other.privateKey }) }),
    request("status", {
      token: await assertion({ expiration: "1 second ago" }),
    }),
    request("status", {
      token: await assertion({ issuer: "https://other.cloudflareaccess.com" }),
    }),
    request("status", {
      token: await assertion({ audiences: ["c".repeat(64)] }),
    }),
    request("status", {
      token: await assertion({ claims: { common_name: "another-service" } }),
    }),
    request("status", {
      token: await assertion({ claims: { email: "operator@example.test" } }),
    }),
    request("status", {
      token: await assertion({
        audiences: [env.WAREHOUSE_ACCESS_AUDIENCE, "operator"],
      }),
    }),
    request("status", {
      url: "https://preview.example.test/diagnostics/warehouse/v1/",
    }),
    request("status", { customEnv: {} }),
  ]);
  assert.deepEqual(
    results.map((response) => response.status),
    [401, 401, 401, 401, 401, 403, 403, 403, 403, 503],
  );
});

test("the Worker disables Warehouse when any dedicated setting is absent", async (t) => {
  t.mock.method(globalThis, "fetch", () => {
    assert.fail("a disabled Warehouse route attempted a network request");
  });
  const route = new Request(base + "status", {
    headers: {
      "Cf-Access-Jwt-Assertion": good,
      "CF-Access-Client-Id": env.WAREHOUSE_ACCESS_CLIENT_ID,
    },
  });
  const bindings = {
    get DB() {
      assert.fail("a disabled Warehouse route accessed D1");
    },
    get FMP_API_KEY() {
      assert.fail("a disabled Warehouse route accessed provider credentials");
    },
  };
  assert.equal((await worker.fetch(route, bindings)).status, 503);
  for (const name of Object.keys(env)) {
    const partial = Object.create(bindings);
    Object.assign(partial, env, { [name]: undefined });
    assert.equal((await worker.fetch(route, partial)).status, 503, name);
  }
});

test("the Worker verifies the service assertion using the configured team's public keys", async (t) => {
  const key = await exportJWK(publicKey);
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(
      String(url),
      env.WAREHOUSE_ACCESS_ISSUER + "/cdn-cgi/access/certs",
    );
    return Response.json({ keys: [{ ...key, alg: "RS256", use: "sig" }] });
  });
  const { db, ro } = setup(t);
  ro();
  const bindings = {
    ...env,
    DB: db,
    get FMP_API_KEY() {
      assert.fail("provider credentials were accessed");
    },
    INGESTION_QUEUE: {
      send() {
        assert.fail("a job was dispatched");
      },
    },
  };
  const req = () =>
    new Request(base + "status", {
      headers: { "Cf-Access-Jwt-Assertion": good },
    });
  assert.equal((await worker.fetch(req(), bindings)).status, 200);
  assert.equal((await worker.fetch(req(), bindings)).status, 200);
  assert.equal(fetch.mock.callCount(), 1);
});

test("Worker dispatch keeps Warehouse identity out of operator actions and preserves human and owner routes", async () => {
  const context = {
    access: {
      getIdentity: async () => ({
        common_name: env.WAREHOUSE_ACCESS_CLIENT_ID,
      }),
    },
  };
  const operator = {
    access: { getIdentity: async () => ({ email: "operator@example.test" }) },
  };
  const bindings = {
    ...env,
    DIAGNOSTICS_AUTHORIZED_EMAIL: "operator@example.test",
    DB: {
      prepare() {
        assert.fail("unexpected D1 operation");
      },
    },
  };
  const headers = {
    "Cf-Access-Jwt-Assertion": good,
    "CF-Access-Client-Id": env.WAREHOUSE_ACCESS_CLIENT_ID,
  };
  for (const path of [
    "d1",
    "fmp",
    "ingestion",
    "maintenance-control",
    "monitor-refresh",
    "historical-ingestion",
  ]) {
    const req = new Request(`https://${host}/diagnostics/${path}`, {
      method: "POST",
      headers,
    });
    assert.equal((await worker.fetch(req, bindings, context)).status, 403);
  }
  const assertionOnly = new Request(`https://${host}/diagnostics/d1`, {
    method: "POST",
    headers: { "Cf-Access-Jwt-Assertion": good },
  });
  assert.equal(
    (await worker.fetch(assertionOnly, bindings, context)).status,
    401,
  );
  const human = new Request(`https://${host}/diagnostics/auth-check`);
  assert.equal((await worker.fetch(human, bindings, operator)).status, 200);
  const researchRoute = new Request(`https://${host}/stock-report`);
  assert.equal((await ownerFetch(worker, researchRoute, bindings)).status, 200);
  assert.equal(
    (await worker.fetch(new Request(base + "status"), bindings, operator))
      .status,
    401,
  );
});

test("request schema, methods, range, pagination and per-isolate request ceiling are enforced", async () => {
  const db = statusOnlyDb();
  let now = clock();
  const request = fixtureHandler(db, () => now);
  const query = "symbol=APH&from=2025-01-01&to=2026-08-01";
  const badRequests = [
    "status?sql=SELECT+1",
    "identity?symbol=APH&symbol=XOM",
    "identity?symbol=AAA%27",
    "identity?symbol=APH&limit=101",
    "identity?symbol=APH&offset=1000",
    "financials?" + query + "&kind=constructor",
    "financials?symbol=APH&from=2010-01-01&to=2026-01-01",
    "prices?" + query + "&basis=unknown",
    "prices?symbol=APH&from=2026-02-30&to=2026-03-01",
  ];
  for (const path of badRequests)
    assert.equal((await request(path)).status, 400, path);
  assert.equal((await request("status", { method: "POST" })).status, 405);
  assert.equal((await request("raw")).status, 404);
  assert.equal(
    (await request("status?padding=" + "a".repeat(1024))).status,
    414,
  );
  assert.equal(db.sql.length, 0);
  for (let i = badRequests.length; i < 30; i++)
    assert.equal((await request("status")).status, 200);
  const throttled = await request("status");
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get("Retry-After"), "60");
  now += 60000;
  assert.equal((await request("status")).status, 200);
});

function statusOnlyDb() {
  // No writes are possible in this fixture, including while rate limiting.
  return {
    sql: [],
    prepare(sql) {
      assert.match(sql, /^SELECT\b/);
      this.sql.push(sql);
      return { bind: () => ({ first: async () => null }) };
    },
  };
}

test("retained financial rows, reviewed EPS, field coverage, daily prices and status use the live schema shape", async (t) => {
  const { sqlite, db, put, company, statement, ro } = setup(t);
  company("APH", "820313");
  sqlite.exec(
    "INSERT INTO fundamental_ticker_history VALUES ('820313','APH','2026-09-12')",
  );
  statement("APH", "earnings", "a", {
    symbol: "APH",
    epsActual: 0,
    epsEstimated: 1.2,
    date: "2026-10-18",
    privateProviderField: "never serialize",
  });
  statement("APH", "income", "a", {
    cik: "000820313",
    period: "Q3",
    revenue: 120,
    epsDiluted: 0.8,
  });
  statement("APH", "income", "b", {
    cik: "820313",
    period: "Q3",
    revenue: 124,
    epsDiluted: 0.9,
  });
  statement("APH", "cash", "a", {
    cik: "820313",
    period: "Q3",
    netCashProvidedByInvestingActivities: -1275.6,
    netInvestingCashFlow: 0,
    netFinancingCashFlow: 2,
    privateProviderField: "never serialize",
  });
  put("stock-report:reviewed-earnings:v1:APH", {
    symbol: "APH",
    issuer: "820313",
    reviewedOn: "2026-10-20",
    validThrough: "2027-01-05",
    evidence: "https://fixture.example/secret-source",
    perShareBasis: "current-listed-share",
    currency: "USD",
    adjustedActuals: [
      { year: 2026, quarter: 3, availableOn: "2026-10-18", eps: 0.95 },
    ],
  });
  put("monitor-v1:history:APH", {
    until: "2026-10-19",
    identity: "820313",
    rows: [
      ["2026-10-18", 1, 3, 1, 2, 100],
      ["2026-10-19", 2, 4, 2, 3, 200],
    ],
  });
  put("monitor-v1:approved-run:iwb", {
    state: "blocked",
    turn: 5,
    session: "2026-10-19",
    normalUsed: 4,
    recoveryBookmark: "private",
  });
  put("fundamental-milestone-full-queue-v1:job", {
    state: "ready",
    priceCutoff: "2026-10-19",
  });
  sqlite.exec(`INSERT INTO ingestion_jobs
    (id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at)
    VALUES ('fixture','fixture','fundamental-milestone-250-queue-v1','hash','{}','private','running',1350,1,1)`);
  sqlite
    .prepare(
      `INSERT INTO ingestion_attempts
    (job_id,request_key,ordinal,state,reserved_at,finished_at,http,receipt)
    VALUES ('fixture','financial:APH:profile',1,'checked',1,2,200,?)`,
    )
    .run(
      JSON.stringify([
        {
          symbol: "APH",
          cik: "000820313",
          exchangeShortName: "NYSE",
          marketCap: 100,
          extraProviderField: "never expose this",
        },
      ]),
    );
  sqlite.exec("UPDATE ingestion_jobs SET state = 'ready' WHERE id = 'fixture'");
  ro();
  const request = fixtureHandler(db);
  const data = async (path) => {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    return response.json();
  };
  const q = "symbol=APH&from=2026-01-01&to=2026-11-01";
  const earnings = await data("financials?" + q + "&kind=earnings");
  assert.equal(earnings.epsBasis, "unverified-provider-earnings-event");
  assert.equal(earnings.rows[0].fields.epsActual, 0);
  assert.equal(earnings.rows[0].providerDate, "2026-10-18");
  assert.ok(!JSON.stringify(earnings).includes("never serialize"));
  const adjusted = await data("financials?" + q + "&kind=reviewed-adjusted");
  assert.equal(adjusted.rows[0].eps, 0.95);
  assert.equal(adjusted.perShareBasis, "current-listed-share");
  assert.ok(!JSON.stringify(adjusted).includes("secret-source"));
  const adjustedCoverage = await data(
    "coverage?" + q + "&kind=reviewed-adjusted",
  );
  assert.equal(adjustedCoverage.populatedPeriods, 1);
  assert.equal(adjustedCoverage.firstAvailability, "2026-10-18");
  const first = await data("financials?" + q + "&limit=1");
  assert.equal(first.nextOffset, 1);
  assert.equal(first.rows[0].revision, "a");
  assert.equal(
    (await data("financials?" + q + "&limit=1&offset=1")).rows[0].revision,
    "b",
  );
  const cash = await data("financials?" + q + "&kind=cash");
  assert.equal(
    cash.rows[0].fields.netCashProvidedByInvestingActivities,
    -1275.6,
  );
  assert.equal(cash.rows[0].fields.netInvestingCashFlow, 0);
  assert.equal(cash.rows[0].fields.netFinancingCashFlow, 2);
  assert.equal(cash.rows[0].fields.netCashUsedForInvestingActivities, null);
  assert.ok(!JSON.stringify(cash).includes("never serialize"));
  const cashCoverage = await data("coverage?" + q + "&kind=cash");
  const investing = cashCoverage.fields.find(
    (field) => field.field === "netCashProvidedByInvestingActivities",
  );
  assert.equal(investing.populatedRevisions, 1);
  assert.equal(investing.positiveRevisions, 0);
  const current = await data("financials?" + q + "&version=current");
  assert.equal(current.source, "retained-baseline");
  assert.equal(current.currentFallback, "current-reader-disabled");
  const coverage = await data("coverage?" + q);
  assert.equal(coverage.revisions, 2);
  assert.deepEqual(
    coverage.fields.find((field) => field.field === "epsDiluted"),
    {
      field: "epsDiluted",
      populatedRevisions: 2,
      populatedPeriods: 1,
      positiveRevisions: 2,
      firstPeriod: "2026-09-30",
      lastPeriod: "2026-09-30",
      sources: ["fmp/stable/fixture"],
    },
  );
  assert.equal(
    (await data("identity?symbol=APH")).issuerHistory[0].reportedIssuer,
    "820313",
  );
  const identity = await data("identity?symbol=APH");
  assert.equal(identity.listingEvidence.exchange, "NYSE");
  assert.equal(identity.listingEvidence.marketCap, 100);
  assert.ok(!JSON.stringify(identity).includes("never expose this"));
  const receiptQuery = db.sql.find((sql) =>
    sql.includes("FROM ingestion_jobs j CROSS JOIN"),
  );
  const receiptPlan = sqlite
    .prepare("EXPLAIN QUERY PLAN " + receiptQuery)
    .all("financial:APH:profile");
  assert.ok(
    receiptPlan.some((item) =>
      item.detail.includes("job_id=? AND request_key=?"),
    ),
  );
  const prices = await data("prices?" + q + "&limit=1");
  assert.deepEqual(prices.rows, [
    { date: "2026-10-18", close: 2, open: 1, high: 3, low: 1, volume: 100 },
  ]);
  assert.equal(prices.nextOffset, 1);
  assert.equal(prices.adjustment, "retained-close-basis-unverified");
  const status = await data("status");
  assert.equal(status.monitor.checkpoint, 5);
  assert.equal(status.baseline.state, "ready");
  assert.ok(!JSON.stringify(status).includes("private"));
});

test("quarantines and unresolved legal issuer joins withhold values even when pagination omits the conflict", async (t) => {
  const { db, put, company, statement, ro } = setup(t);
  company("XOM", "2115436");
  company("APH", "820313");
  statement("XOM", "income", "a", { cik: "2115436", revenue: 1 });
  statement("XOM", "cash", "b", { cik: "34088", netDividendsPaid: 1 });
  put("monitor-v1:history:XOM", {
    until: "2026-10-19",
    identity: "34088",
    rows: [["2026-10-18", 1, 3, 1, 2, 100]],
  });
  put("fundamental-milestone-full-queue-v1:job", {
    quarantines: [{ symbol: "APH", dataset: "fundamental-statements" }],
  });
  ro();
  const request = fixtureHandler(db);
  const q = "&from=2026-01-01&to=2026-11-01";
  assert.equal(
    (await (await request("financials?symbol=XOM" + q)).json()).state,
    "issuer-mismatch",
  );
  assert.equal(
    (await (await request("prices?symbol=XOM" + q)).json()).state,
    "issuer-mismatch",
  );
  assert.equal(
    (await (await request("identity?symbol=XOM")).json()).documentedBridge
      .action,
    "review-required",
  );
  assert.equal(
    (await (await request("coverage?symbol=APH" + q)).json()).state,
    "quarantined",
  );
});

test("current mode uses a bounded, ready, hash-compatible maintenance revision", async (t) => {
  const { sqlite, db, company, statement, ro } = setup(t);
  company("APH", "820313");
  statement("APH", "income", "a", {
    cik: "820313",
    period: "Q3",
    revenue: 120,
  });
  const baseline = sqlite
    .prepare("SELECT * FROM fundamental_statements WHERE symbol = 'APH'")
    .all();
  const revision = {
    ...baseline[0],
    revision: "b",
    observed_at: "2026-12-03T14:00:00Z",
    payload: JSON.stringify({ cik: "820313", period: "Q3", revenue: 135 }),
  };
  const hash = await fingerprint(revision);
  const head = {
    status: "changed",
    baseline: "fundamental_statements",
    baselineHash: await fingerprint(baseline),
    observationHashes: [hash],
  };
  const headHash = await fingerprint(head);
  sqlite
    .prepare(
      `INSERT INTO maintenance_runs
    (id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint,kind)
    VALUES ('fixture','plan','manifest',?,'ready',0,0,1,'financial-reconciliation')`,
    )
    .run(JSON.stringify({ units: [{ symbol: "APH", companyId: "820313" }] }));
  sqlite
    .prepare("INSERT INTO maintenance_observations VALUES (?,?)")
    .run(hash, JSON.stringify(revision));
  sqlite
    .prepare(
      "INSERT INTO maintenance_versions VALUES ('APH','financials',?,?,'2026-12-03','fixture')",
    )
    .run(headHash, JSON.stringify(head));
  sqlite
    .prepare(
      "INSERT INTO maintenance_heads VALUES ('APH','financials',?,?,'fixture')",
    )
    .run(headHash, Date.parse(revision.observed_at));
  ro();
  const registry = readFileSync(
    new URL(
      "../docs/current-maintenance-reader-identities.json",
      import.meta.url,
    ),
    "utf8",
  );
  const response = await fixtureHandler(db)(
    "financials?symbol=APH&from=2026-01-01&to=2026-12-10&version=current",
    {
      customEnv: {
        ...env,
        MAINTENANCE_READERS_ENABLED: "approved-current-v1",
        MAINTENANCE_READER_IDENTITIES: registry,
      },
    },
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.source, "validated-maintenance");
  assert.deepEqual(
    result.rows.map((item) => item.fields.revenue),
    [120, 135],
  );
  assert.equal(result.rows[1].availableDate, "2026-12-03");
});

test("concurrent reads and oversized responses are bounded", async (t) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let reached = 0;
  let ready;
  const twoReads = new Promise((resolve) => {
    ready = resolve;
  });
  const blockedDb = {
    prepare(sql) {
      assert.match(sql, /^SELECT\b/);
      return {
        bind: () => ({
          first: async () => {
            if (sql.includes("fundamental_companies") && ++reached === 2)
              ready();
            await gate;
            return null;
          },
        }),
      };
    },
  };
  const blocked = fixtureHandler(blockedDb);
  const active = [
    blocked("identity?symbol=APH"),
    blocked("identity?symbol=AAPL"),
  ];
  await twoReads;
  assert.equal((await blocked("identity?symbol=XOM")).status, 429);
  release();
  assert.deepEqual(
    (await Promise.all(active)).map((item) => item.status),
    [200, 200],
  );

  const { db, company, statement, ro } = setup(t);
  company("APH", "820313");
  for (let i = 0; i < 400; i++) {
    statement(
      "APH",
      "income",
      String(i),
      {
        cik: "820313",
        period: "Q3",
        revenue: 120,
        netIncome: 1,
        epsDiluted: 2,
        eps: 2,
      },
      "fmp/stable/" + "a".repeat(100) + i,
    );
  }
  ro();
  const range = "?symbol=APH&from=2026-01-01&to=2026-11-01";
  const request = fixtureHandler(db);
  const page = await request("financials" + range + "&limit=100");
  assert.equal(page.status, 200);
  assert.ok((await page.arrayBuffer()).byteLength < 128 * 1024);
  const oversized = await request("coverage" + range);
  assert.equal(oversized.status, 422);
  assert.match((await oversized.json()).error, /Response limit/);
});
