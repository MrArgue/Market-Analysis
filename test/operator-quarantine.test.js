import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture } from "./ingestion-fixture.js";
import {
  milestone500Manifest as manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
import {
  financialQuarantineReview,
  approveFinancialQuarantine,
  genericFundamentalQuarantineKey,
} from "../src/ingestion-quarantine.js";
import { ingestionOperator } from "../src/ingestion-jobs.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
import { createExpansionOperator } from "../src/fundamental-expansion.js";
import {
  readFundamentalQuarantine,
  eligibleFundamentalCompanies,
} from "../src/fundamental-quarantine.js";
import {
  validateKnownListingHistory,
  PriceDatasetIssue,
} from "../src/price-quarantine.js";
const scope = manifest.spec.id,
  id = "operator-review-job",
  actor = "operator@example.test";
const reference =
  "https://www.sec.gov/Archives/edgar/data/2067876/000206787626000010/vsnt-20251231.htm";

test('audit status remains readable under D1 short LIKE/GLOB-pattern limits and excludes other scopes', async()=>{
 const f=await paused(),original=f.env.DB.prepare;
 f.env.DB.prepare=sql=>{const p=original(sql),bind=p.bind; p.bind=(...args)=>{if(/LIKE|GLOB/i.test(sql)&&args.some(a=>typeof a==='string'&&a.length>50))throw Error('LIKE or GLOB pattern too complex');return bind(...args);};return p;};
 const input=await f.input();assert.equal((await approveFinancialQuarantine(f.env.DB,f.job(),f.read(scope+':job'),manifest,input,actor,f.clock())).status,200);
 f.write('fundamental-milestone-250-queue-v1:decision:fundamentals:UNRELATED:1',{symbol:'UNRELATED'});
 const response=await ingestionOperator(f.env,{action:'status',milestone:500},f.clock);
 assert.equal(response.status,200);const data=await response.json();assert.equal(data.quarantineDecisions.length,1);assert.equal(data.quarantineDecisions[0].symbol,'VSNT');assert.equal(data.providerRequests,0);
});
async function paused() {
  const f = fixture({ manifest, reused: 1 });
  f.sql.exec(
    readFileSync(
      new URL("../migrations/0005_ingestion_500_budget.sql", import.meta.url),
      "utf8",
    ),
  );
  f.env.INGESTION_500_ENABLED = "approved-v1";
  f.env.DIAGNOSTICS_AUTHORIZED_EMAIL = actor;
  const manifestHash = await hashManifest(manifest);
  f.sql
    .prepare(
      "INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES(?,?,?,?,?,?,'running',2250,1,1)",
    )
    .run(
      id,
      "review-key",
      scope,
      manifestHash,
      JSON.stringify(manifest),
      "private-bookmark",
    );
  const rows = [
    { symbol: "VSNT", date: "2025-06-30", cik: "0000831114" },
    { symbol: "VSNT", date: "2026-09-30", cik: "0002067876" },
  ];
  for (const [key, data] of [
    ["profile", [{ symbol: "VSNT", cik: "0002067876" }]],
    ["income-statement", rows],
  ])
    f.sql
      .prepare(
        "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at,finished_at,http,receipt) VALUES(?,?,1,'checked',1,2,200,?)",
      )
      .run(id, "financial:VSNT:" + key, JSON.stringify(data));
  f.sql
    .prepare(
      "UPDATE ingestion_jobs SET state='paused',seq=7,error_code='engine_validation_failed' WHERE id=?",
    )
    .run(id);
  f.sql
    .prepare("INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)")
    .run(
      "VSNT",
      "2067876",
      "Fixture company",
      "Communication Services",
      "fixture",
      "2026-11-20",
    );
  f.sql
    .prepare("INSERT INTO fundamental_ingestion VALUES(?,1,NULL,NULL,0)")
    .run("VSNT");
  const engine = {
    id,
    version: scope,
    manifestHash,
    state: "paused",
    engineSequence: 7,
    cursor: 0,
    work: [1, 2, 3, 4, 5, 6].map((stage) => ({
      type: "financial",
      symbol: "VSNT",
      stage,
    })),
    coverageCursor: 0,
    reusedCompanies: [],
    reusedPrices: [],
    completedCompanies: [],
    completedPrices: [],
    quality: [],
    quarantines: [],
    error:
      "Conflicting company identifiers for VSNT; expected 2067876; reported 831114",
  };
  f.write(scope + ":job", engine);
  const job = () =>
    f.sql.prepare("SELECT * FROM ingestion_jobs WHERE id=?").get(id);
  const review = () =>
    financialQuarantineReview(
      f.env.DB,
      job(),
      f.read(scope + ":job"),
      manifest,
    );
  const input = async () => ({
    action: "quarantine",
    confirm: true,
    id,
    reviewHash: (await review()).reviewHash,
    reason:
      "Unresolved issuer attribution and carve-out accounting; reject financial dataset.",
    reference,
    priceListingStart: "2025-12-15",
  });
  return { ...f, job, review, input, engine };
}

test("operator quarantine atomically rejects data, records identity/reason, preserves receipt/budget and is idempotent", async () => {
  const f = await paused(),
    before = f.sql.prepare("SELECT * FROM ingestion_attempts").all(),
    oldSources = f.sql.prepare("SELECT * FROM fundamental_statements").all(),
    input = await f.input();
  const approve = () =>
    approveFinancialQuarantine(
      f.env.DB,
      f.job(),
      f.read(scope + ":job"),
      manifest,
      input,
      actor,
      f.clock(),
    );
  const r = await approve();
  assert.equal(r.status, 200);
  assert.equal(f.job().state, "paused");
  assert.equal(f.job().consumed, 2);
  assert.equal(f.job().seq, 7);
  const q = await readFundamentalQuarantine(f.env.DB, "VSNT");
  assert.equal(q.status, "quarantined");
  assert.equal(q.priceListingStart, "2025-12-15");
  assert.equal(q.expectedCompanyId, "2067876");
  const decision = f.read(q.decisionId);
  assert.equal(decision.actor, actor);
  assert.equal(decision.reason, input.reason);
  assert.equal(decision.receiptHash, (await f.review()).receiptHash);
  const originalDecision = JSON.stringify(decision);
  f.tick();
  assert.equal((await approve()).data.replayed, true);
  assert.equal(JSON.stringify(f.read(q.decisionId)), originalDecision);
  assert.deepEqual(
    f.sql.prepare("SELECT * FROM ingestion_attempts").all(),
    before,
  );
  assert.deepEqual(
    f.sql.prepare("SELECT * FROM fundamental_statements").all(),
    oldSources,
  );
  assert.equal(f.calls.length, 0);
  assert.equal(
    eligibleFundamentalCompanies({
      companies: [{ symbol: "VSNT", statements: [{ value: 5 }] }],
      fundamentalQuarantines: [q],
    })[0].statements.length,
    0,
  );
  const status = await (
    await ingestionOperator(
      f.env,
      { action: "status", milestone: 500 },
      f.clock,
    )
  ).json();
  assert.equal(status.quarantineReview, null);
  assert.equal(status.exceptions.at(-1).symbol, "VSNT");
  assert.equal(status.quarantineDecisions[0].actor, actor);
});

test("checkpoint/receipt changes, accepted sources, unsettled attempts, active jobs and systemic patterns are not overridable", async () => {
  const mutations = [
    (f) =>
      f.sql
        .prepare("UPDATE ingestion_jobs SET error_code='budget_exhausted'")
        .run(),
    (f) => f.sql.prepare("UPDATE ingestion_jobs SET consumed=2000").run(),
    (f) => f.sql.prepare("UPDATE ingestion_jobs SET state='running'").run(),
    (f) =>
      f.sql
        .prepare(
          "UPDATE ingestion_attempts SET state='uncertain' WHERE request_key LIKE '%income-statement'",
        )
        .run(),
    (f) =>
      f.sql
        .prepare(
          "UPDATE fundamental_ingestion SET lease_until=12345 WHERE symbol='VSNT'",
        )
        .run(),
    (f) => {
      const e = f.read(scope + ":job");
      e.engineSequence++;
      f.write(scope + ":job", e);
    },
    (f) => {
      const e = f.read(scope + ":job");
      e.quarantines = [
        {
          dataset: "fundamental-statements",
          symbol: "OTHER",
          reportedCompanyId: "831114",
        },
      ];
      f.write(scope + ":job", e);
    },
    (f) => {
      const e = f.read(scope + ":job");
      e.quarantines = Array.from({ length: 5 }, (_, i) => ({
        dataset: "fundamental-statements",
        symbol: "Q" + i,
      }));
      f.write(scope + ":job", e);
    },
    (f) =>
      f.sql
        .prepare(
          "INSERT INTO fundamental_statements SELECT 'VSNT',kind,fiscal_quarter,period_end,filing_date,accepted_at,earnings_date,available_date,observed_at,source,revision,payload FROM fundamental_statements LIMIT 1",
        )
        .run(),
  ];
  for (const mutate of mutations) {
    const f = await paused(),
      input = await f.input();
    mutate(f);
    const r = await approveFinancialQuarantine(
      f.env.DB,
      f.job(),
      f.read(scope + ":job"),
      manifest,
      input,
      actor,
      f.clock(),
    );
    assert.equal(r.status, 409);
    assert.equal(f.read(genericFundamentalQuarantineKey("VSNT")), null);
  }
  const f = await paused(),
    input = await f.input();
  f.sql
    .prepare(
      "UPDATE ingestion_attempts SET receipt=replace(receipt,'2025-06-30','2025-03-31') WHERE request_key LIKE '%income-statement'",
    )
    .run();
  assert.equal(
    (
      await approveFinancialQuarantine(
        f.env.DB,
        f.job(),
        f.read(scope + ":job"),
        manifest,
        input,
        actor,
        f.clock(),
      )
    ).status,
    409,
  );
});

test("database failure rolls back decision and both markers; concurrent duplicate decisions retain one original record", async () => {
  const f = await paused(),
    input = await f.input();
  f.fail(
    (sql, args) =>
      sql.startsWith("INSERT OR IGNORE INTO market_history_cache") &&
      args[0] === genericFundamentalQuarantineKey("VSNT"),
  );
  await assert.rejects(
    approveFinancialQuarantine(
      f.env.DB,
      f.job(),
      f.read(scope + ":job"),
      manifest,
      input,
      actor,
      f.clock(),
    ),
  );
  f.fail(null);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM market_history_cache WHERE cache_key LIKE '%decision:fundamentals:%' OR cache_key LIKE '%quarantine:fundamentals:VSNT' OR cache_key=?",
      )
      .get(genericFundamentalQuarantineKey("VSNT")).n,
    0,
  );
  const results = await Promise.all(
    [1, 2].map(() =>
      approveFinancialQuarantine(
        f.env.DB,
        f.job(),
        f.read(scope + ":job"),
        manifest,
        input,
        actor,
        f.clock(),
      ),
    ),
  );
  assert.ok(results.every((r) => r.status === 200));
  assert.equal(f.job().consumed, 2);
});

test("protected quarantine route requires native identity, origin, exact action and explicit confirmation", async () => {
  const f = await paused(),
    input = { ...(await f.input()), milestone: 500 };
  const handler = createDiagnosticsHandler({
    fetchImpl: () => assert.fail("provider request"),
  });
  const request = (body = input, origin = "https://app.test") =>
    new Request("https://app.test/diagnostics/ingestion-quarantine", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await handler(request(), f.env, {})).status, 401);
  assert.equal(
    (
      await handler(request(), f.env, {
        access: { getIdentity: async () => ({ email: "other@example.test" }) },
      })
    ).status,
    403,
  );
  const ctx = { access: { getIdentity: async () => ({ email: actor }) } };
  assert.equal(
    (await handler(request(input, "https://other.test"), f.env, ctx)).status,
    403,
  );
  assert.equal(
    (await handler(request({ ...input, confirm: false }), f.env, ctx)).status,
    400,
  );
  assert.equal(
    (await handler(request({ ...input, action: "accept" }), f.env, ctx)).status,
    400,
  );
  assert.equal((await ingestionOperator(f.env, input, f.clock)).status, 403);
  assert.equal((await handler(request(), f.env, ctx)).status, 200);
  assert.equal(f.job().state, "paused");
  assert.equal(f.job().consumed, 2);
});

test("saved financial work skips without provider calls and reviewed listing boundary rejects without trimming", async () => {
  const f = await paused(),
    input = await f.input();
  assert.equal(
    (
      await approveFinancialQuarantine(
        f.env.DB,
        f.job(),
        f.read(scope + ":job"),
        manifest,
        input,
        actor,
        f.clock(),
      )
    ).status,
    200,
  );
  const engine = createExpansionOperator(manifest, {
    boundedPreflight: true,
    datasetQuarantine: true,
    jobId: id,
    attempts: async () => 2,
    guard: async () => {},
    requestUnit: () => assert.fail("duplicate provider request"),
  });
  for (let i = 0; i < 6; i++) {
    const response = await engine(
      f.env,
      { confirm: true, action: i === 0 ? "retry" : "step", id },
      () => assert.fail("provider call"),
      f.clock,
    );
    assert.equal(response.status, 200, await response.text());
    f.tick();
  }
  assert.equal(f.read(scope + ":job").cursor, 6);
  assert.equal(f.job().consumed, 2);
  assert.equal(f.calls.length, 0);
  const rows = [{ date: "2025-12-12" }, { date: "2025-12-15" }],
    before = JSON.stringify(rows);
  assert.throws(
    () => validateKnownListingHistory("VSNT", rows, "2025-12-15"),
    PriceDatasetIssue,
  );
  assert.equal(JSON.stringify(rows), before);
  validateKnownListingHistory("VSNT", [rows[1]], "2025-12-15");
});
