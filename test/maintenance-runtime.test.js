import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture, message } from "./ingestion-fixture.js";
import {
  approveMaintenancePolicy,
  setMaintenancePolicy,
  queueMaintenance,
  repairMaintenance,
  consumeMaintenance,
  queuePriceRepair,
  maintenanceOperator,
  lastCompletedSession,
} from "../src/maintenance-runtime.js";
import {
  liveStatements,
  livePrices,
  liveHead,
} from "../src/maintenance-live.js";
import { completedSessionDates } from "../src/maintenance-live.js";
import { reconcileLive } from "../src/maintenance-live.js";
const caps = { prices: true, financials: true, profiles: true, earningsCalendar: true },
  actor = "operator@example.test";
const manifest = {
  spec: { id: "fixture-runtime", priceCutoff: "2026-11-20" },
  members: [
    {
      representative: "APH",
      companyId: "820313",
      sector: "Industrials",
      symbols: ["APH"],
    },
  ],
  assets: ["APH", "SPY"],
};
async function prepared(
  kinds = ["financial-reconciliation"],
  monthlyInitial = 100,
) {
  const f = fixture({ manifest, reused: 1 });
  f.tick(Date.parse("2026-12-03T23:00:00Z") - f.clock());
  f.sql.exec(
    readFileSync(
      new URL("../migrations/0007_maintenance_review.sql", import.meta.url),
      "utf8",
    ),
  );
  f.env.MAINTENANCE_ENABLED = "approved-v1";
  f.env.DIAGNOSTICS_AUTHORIZED_EMAIL = actor;
  f.write("fundamental-milestone-full-queue-v1:job", {
    state: "ready",
    quarantines: [],
  });
  for (const symbol of ["APH", "SPY"])
    f.write("fundamental-empirical-v1:adjusted-history:" + symbol, {
      basis: "verified-split-and-dividend-adjusted",
      rows: completedSessionDates("2026-11-16", "2026-11-20").map((d) => [
        d,
        10,
        12,
        9,
        11,
        100,
      ]),
    });
  await approveMaintenancePolicy(
    f.env,
      { kinds, monthlyInitial, monthlyRetry: 2,manualOnly:false },
    actor,
    f.clock(),
    caps,
  );
  await setMaintenancePolicy(f.env, true, actor, f.clock());
  return f;
}
async function start(f, kind) {
  const id = await queueMaintenance(f.env, kind, f.clock(), { manifest, caps });
  await repairMaintenance(f.env, f.clock(), { manifest, caps });
  return id;
}
async function step(f, options = {}) {
  const body = f.queue.shift();
  assert.ok(body);
  const msg = message(body);
  await consumeMaintenance({ messages: [msg] }, f.env, {
    clock: f.clock,
    caps,
    fetchImpl: options.fetchImpl ?? f.fetcher,
  });
  return msg;
}
test("schedule creation and outbox repair are idempotent and monthly budgets persist across separate runs", async () => {
  const f = await prepared();
  const [a, b] = await Promise.all([
    queueMaintenance(f.env, "financial-reconciliation", f.clock(), {
      manifest,
      caps,
    }),
    queueMaintenance(f.env, "financial-reconciliation", f.clock(), {
      manifest,
      caps,
    }),
  ]);
  assert.equal(a, b);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_runs").get().n,
    1,
  );
  await repairMaintenance(f.env, f.clock(), { manifest, caps });
  assert.equal(f.queue.length, 1);
  await step(f);
  assert.equal(
    f.sql.prepare("SELECT initial_used FROM maintenance_months").get()
      .initial_used,
    1,
  );
  const duplicate = message({ type: "maintenance-v1", id: a, cursor: 0 });
  await consumeMaintenance({ messages: [duplicate] }, f.env, {
    clock: f.clock,
    caps,
    fetchImpl: () => assert.fail("no duplicate transmission"),
  });
  assert.equal(
    f.sql.prepare("SELECT initial_used FROM maintenance_months").get()
      .initial_used,
    1,
  );
});
test("complete financial group publishes independent live sources and 30 metrics without changing original rows or frozen prices", async () => {
  const f = await prepared();
  const original = f.sql.prepare("SELECT * FROM fundamental_statements").all(),
    frozen = f.read("fundamental-empirical-v1:adjusted-history:APH");
  await start(f, "financial-reconciliation");
  for (let i = 0; i < 6; i++) await step(f);
  const run = f.sql.prepare("SELECT * FROM maintenance_runs").get();
  assert.equal(run.state, "ready", run.error_code);
  assert.equal(run.initial_used, 5);
  assert.deepEqual(
    f.sql.prepare("SELECT * FROM fundamental_statements").all(),
    original,
  );
  assert.deepEqual(
    f.read("fundamental-empirical-v1:adjusted-history:APH"),
    frozen,
  );
  const head = await liveHead(f.env.DB, "APH", "metrics");
  assert.ok(head);
  assert.equal(Object.keys(JSON.parse(head.payload).metrics).length, 30);
  assert.ok((await liveStatements(f.env.DB, "APH")).length > original.length);
});
test("financial failure or quarantine cannot partially replace previously validated live group", async () => {
  const f = await prepared();
  await start(f, "financial-reconciliation");
  await step(f);
  assert.equal(await liveHead(f.env.DB, "APH", "financials"), null);
  await step(f, {
    fetchImpl: async (url) => {
      const r = await f.fetcher(url),
        rows = await r.json();
      rows[0].cik = "999991";
      return Response.json(rows);
    },
  });
  for (let i = 0; i < 4; i++) await step(f);
  assert.equal(await liveHead(f.env.DB, "APH", "financials"), null);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_exceptions").get().n >= 1,
    true,
  );
  assert.equal(
    f.sql.prepare("SELECT initial_used FROM maintenance_runs").get()
      .initial_used,
    2,
  );
});
test("monthly exhaustion stops transmissions atomically and cannot be reset by creating a new run", async () => {
  const f = await prepared(["financial-reconciliation"], 1);
  await start(f, "financial-reconciliation");
  await step(f);
  await step(f);
  const run = f.sql.prepare("SELECT * FROM maintenance_runs").get();
  assert.equal(run.state, "blocked");
  assert.equal(run.error_code, "monthly_budget_exhausted");
  assert.equal(f.calls.length, 1);
  assert.throws(() =>
    f.sql.prepare("UPDATE maintenance_months SET initial_used=0").run(),
  );
});
test("daily price publication appends one consistent live vintage and leaves frozen histories unchanged", async () => {
  const f = await prepared(["prices"]);
  const original = f.read("fundamental-empirical-v1:adjusted-history:APH");
  await start(f, "prices");
  const fetchImpl = async (url) => {
    const u = new URL(url);
    return Response.json(
      completedSessionDates(
        u.searchParams.get("from"),
        u.searchParams.get("to"),
      ).map((date) => ({
        date,
        adjOpen: 10,
        adjHigh: 12,
        adjLow: 9,
        adjClose: 11,
        volume: 100,
      })),
    );
  };
  for (let i = 0; i < 3; i++) await step(f, { fetchImpl });
  const run = f.sql.prepare("SELECT * FROM maintenance_runs").get();
  assert.equal(run.state, "ready", run.error_code);
  assert.deepEqual(
    f.read("fundamental-empirical-v1:adjusted-history:APH"),
    original,
  );
  assert.equal(
    (await livePrices(f.env.DB, "APH")).rows.at(-1).date,
    "2026-12-02",
  );
});
test("a changed reference adjustment holds the whole run and preserves old live pointers", async () => {
  const f = await prepared(["prices"]);
  await start(f, "prices");
  await step(f, {
    fetchImpl: async () =>
      Response.json(
        completedSessionDates("2026-11-19", "2026-12-03").map((date) => ({
          date,
          adjOpen: 5,
          adjHigh: 6,
          adjLow: 4,
          adjClose: 5.5,
          volume: 100,
        })),
      ),
  });
  assert.equal(
    f.sql.prepare("SELECT state FROM maintenance_runs").get().state,
    "blocked",
  );
  assert.equal(await liveHead(f.env.DB, "SPY", "prices"), null);
});
test("disabled global flag and missing native operator authorization cannot create work", async () => {
  const f = await prepared();
  delete f.env.MAINTENANCE_ENABLED;
  assert.equal(
    await queueMaintenance(f.env, "prices", f.clock(), { manifest, caps }),
    null,
  );
  const r = await maintenanceOperator(
    new Request("https://example.test/diagnostics/maintenance-control", {
      method: "POST",
      headers: {
        Origin: "https://evil.test",
        "Content-Type": "application/json",
      },
      body: '{"confirm":true,"action":"enable"}',
    }),
    f.env,
    actor,
  );
  assert.equal(r.status, 403);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_runs").get().n,
    0,
  );
});
test("session planning uses completed New York sessions across weekends and DST", () => {
  assert.equal(
    lastCompletedSession(Date.parse("2026-12-03T20:00:00Z")),
    "2026-12-02",
  );
  assert.equal(
    lastCompletedSession(Date.parse("2026-12-03T23:31:00Z")),
    "2026-12-03",
  );
  assert.equal(
    lastCompletedSession(Date.parse("2026-12-06T23:31:00Z")),
    "2026-12-04",
  );
});

test("a validated bounded replacement vintage repairs only a new adjustment hold and preserves frozen prices", async () => {
  const f = await prepared(["prices"]);
  await start(f, "prices");
  const shifted = async (url) => {
    const u = new URL(url);
    return Response.json(
      completedSessionDates(
        u.searchParams.get("from"),
        u.searchParams.get("to"),
      ).map((date) => ({
        date,
        adjOpen: 5,
        adjHigh: 6,
        adjLow: 4,
        adjClose: 5.5,
        volume: 100,
      })),
    );
  };
  const frozen = f.read("fundamental-empirical-v1:adjusted-history:SPY");
  await step(f, { fetchImpl: shifted });
  const parent = f.sql.prepare("SELECT * FROM maintenance_runs").get();
  assert.equal(parent.error_code, "awaiting_reference_repair");
  const repair = await queuePriceRepair(f.env, "SPY", f.clock(), { caps });
  await repairMaintenance(f.env, f.clock(), { manifest, caps });
  await step(f, { fetchImpl: shifted });
  await step(f, { fetchImpl: shifted });
  assert.equal(
    f.sql.prepare("SELECT state FROM maintenance_runs WHERE id=?").get(repair)
      .state,
    "ready",
  );
  assert.deepEqual(
    f.read("fundamental-empirical-v1:adjusted-history:SPY"),
    frozen,
  );
  assert.equal((await livePrices(f.env.DB, "SPY")).rows.at(-1).adjClose, 5.5);
  assert.equal(
    f.sql.prepare("SELECT repair_used FROM maintenance_months").get()
      .repair_used,
    1,
  );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_resolutions").get().n,
    1,
  );
  await assert.rejects(() =>
    queuePriceRepair(f.env, "APH", f.clock(), { caps }),
  );
});

test("checked income can be reused in an event follow-up without another income transmission", async () => {
  const f = await prepared(["financial-detection", "financial-reconciliation"]);
  const id = await queueMaintenance(f.env, "financial-detection", f.clock(), {
    manifest,
    caps,
  });
  f.sql
    .prepare("UPDATE maintenance_runs SET state='running' WHERE id=?")
    .run(id);
  const body = { type: "maintenance-v1", id, cursor: 0 };
  await consumeMaintenance({ messages: [message(body)] }, f.env, {
    clock: f.clock,
    caps,
    fetchImpl: f.fetcher,
  });
  await consumeMaintenance(
    { messages: [message({ type: "maintenance-v1", id, cursor: 1 })] },
    f.env,
    { clock: f.clock, caps, fetchImpl: f.fetcher },
  );
  f.queue.length = 0;
  const follow = await queueMaintenance(
    f.env,
    "financial-reconciliation",
    f.clock(),
    {
      manifest,
      caps,
      targets: ["APH"],
      receiptRefs: { APH: { runId: id, unitKey: "0" } },
      eventKey: "test-followup:" + id,
    },
  );
  f.sql
    .prepare("UPDATE maintenance_runs SET state='running' WHERE id=?")
    .run(follow);
  for (let cursor = 0; cursor <= 5; cursor++)
    await consumeMaintenance(
      { messages: [message({ type: "maintenance-v1", id: follow, cursor })] },
      f.env,
      { clock: f.clock, caps, fetchImpl: f.fetcher },
    );
  assert.equal(
    f.sql.prepare("SELECT state FROM maintenance_runs WHERE id=?").get(follow)
      .state,
    "ready",
  );
  assert.equal(
    f.calls.filter((x) => x[0].endsWith("/income-statement")).length,
    1,
  );
  assert.equal(f.calls.length, 5);
  assert.equal(
    f.sql.prepare("SELECT initial_used FROM maintenance_months").get()
      .initial_used,
    5,
  );
});

test("stored-only metric refresh emits unchanged-model current metrics with no provider request", async () => {
  const f = await prepared(["metrics"]);
  await start(f, "metrics");
  for (let i = 0; i < 2; i++)
    await step(f, {
      fetchImpl: () => assert.fail("Stored-only work must not fetch"),
    });
  assert.equal(
    f.sql.prepare("SELECT state FROM maintenance_runs").get().state,
    "ready",
  );
  assert.equal(
    f.sql.prepare("SELECT initial_used FROM maintenance_months").get()
      .initial_used,
    0,
  );
  assert.equal(
    Object.keys(
      JSON.parse((await liveHead(f.env.DB, "APH", "metrics")).payload).models,
    ).length,
    6,
  );
});

test('calendar is prioritization only: capped evidence is held and cannot publish a calendar pointer', async()=>{
  const f=await prepared(['calendar','financial-detection']);
  const id=await queueMaintenance(f.env,'calendar',f.clock(),{manifest,caps});
  const run=f.sql.prepare('SELECT * FROM maintenance_runs WHERE id=?').get(id),unit=JSON.parse(run.plan_json).units[0];
  const result=await reconcileLive(f.env.DB,run,unit,Array.from({length:4000},()=>({symbol:'APH',date:unit.params.to})),{observedAt:new Date(f.clock()).toISOString()});
  assert.equal(result.status,'held');assert.equal(result.warning,'calendar_incomplete');
  assert.equal(await liveHead(f.env.DB,'MARKET-CALENDAR','calendar'),null);
  assert.equal(f.calls.length,0);
});

test('manual-only policy repair does not create schedules and current-month caps cannot be reset',async()=>{
  const f=await prepared(['prices']);
  await approveMaintenancePolicy(f.env,{kinds:['prices'],monthlyInitial:100,monthlyRetry:2},actor,f.clock(),caps);
  await setMaintenancePolicy(f.env,true,actor,f.clock());
  await repairMaintenance(f.env,f.clock(),{manifest,caps});
  assert.equal(f.sql.prepare('SELECT count(*) n FROM maintenance_runs').get().n,0);
  await queueMaintenance(f.env,'prices',f.clock(),{manifest,caps,manual:true,targets:['APH']});
  f.sql.prepare("UPDATE maintenance_runs SET state='cancelled'").run();
  await assert.rejects(approveMaintenancePolicy(f.env,{kinds:['prices'],monthlyInitial:101,monthlyRetry:2},actor,f.clock(),caps),/immutable/);
  assert.equal(f.sql.prepare('SELECT initial_ceiling FROM maintenance_months').get().initial_ceiling,100);
});

test('rolling safety cohort never mutates the frozen manifest or relies on complete earnings coverage',async()=>{
  const f=await prepared(['calendar','financial-detection']);
  const before=JSON.stringify(manifest);
  const id=await queueMaintenance(f.env,'financial-detection',f.clock(),{manifest,caps});
  assert.ok(id);assert.equal(JSON.stringify(manifest),before);assert.equal(f.calls.length,0);
});

test('physical storage stop and missing size telemetry block before any provider attempt',async()=>{
  for(const bytes of [6000000000,5995000000,NaN]){
    const f=await prepared(['prices']);await start(f,'prices');f.physical(bytes);
    await step(f,{fetchImpl:()=>assert.fail('storage stop must not transmit')});
    const run=f.sql.prepare('SELECT state,error_code,initial_used FROM maintenance_runs').get();
    assert.equal(run.state,'blocked');assert.equal(run.error_code,'storage_guard');assert.equal(run.initial_used,0);assert.equal(f.calls.length,0);
  }
});
