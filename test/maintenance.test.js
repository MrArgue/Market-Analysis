import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  planMaintenance,
  financialDelta,
  priceDelta,
  profileDelta,
  fingerprint,
} from "../src/maintenance-core.js";
import {
  createMaintenanceRun,
  controlMaintenance,
  stepMaintenance,
} from "../src/maintenance-journal.js";
import { fixture } from "./ingestion-fixture.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
const manifest = {
  spec: { id: "fixture-maintenance" },
  members: [
    {
      representative: "NEW",
      companyId: "11",
      sector: "Industrials",
      symbols: ["NEW"],
    },
  ],
  assets: ["NEW", "SPY"],
};
const period = (date = "2026-09-30") => ({
  symbol: "NEW",
  cik: "11",
  date,
  period: "Q3",
  fiscalYear: 2026,
  filingDate: "2026-11-01",
  revenue: 100,
});
const opts = {
  symbol: "NEW",
  companyId: "11",
  endpoint: "income-statement",
  observedAt: "2026-12-03T23:00:00Z",
};
const bar = (date, price = 10) => ({
  date,
  adjOpen: price,
  adjHigh: price + 1,
  adjLow: price - 1,
  adjClose: price,
  volume: 100,
});
test("bounded plans are deterministic, exclude quarantine by dataset, and never assume entitlement", async () => {
  const input = {
    kind: "prices",
    from: "2026-11-25",
    session: "2026-12-02",
    exceptions: [{ symbol: "NEW", dataset: "fundamental-statements" }],
  };
  const p = await planMaintenance(input, manifest);
  assert.equal(p.initial, 2);
  assert.equal(p.executionEnabled, false);
  assert.equal(p.id, (await planMaintenance(input, manifest)).id);
  assert.equal(
    (
      await planMaintenance(
        {
          ...input,
          exceptions: [{ symbol: "NEW", dataset: "dividend-adjusted-history" }],
        },
        manifest,
      )
    ).initial,
    1,
  );
  assert.equal(
    (
      await planMaintenance(
        { ...input, kind: "financial-reconciliation" },
        manifest,
      )
    ).initial,
    0,
  );
  assert.equal(
    (
      await planMaintenance(
        { ...input, kind: "metrics", exceptions: [] },
        manifest,
      )
    ).initial,
    0,
  );
  await assert.rejects(() =>
    planMaintenance({ ...input, from: "2020-01-01" }, manifest),
  );
});
test("new quarter, unchanged response and reordered fields preserve originals without duplicate source vintages", async () => {
  const row = period(),
    original = structuredClone(row),
    first = await financialDelta({ ...opts, incoming: [row] });
  assert.equal(first.status, "changed");
  assert.equal(first.accepted[0].eligibleFrom, opts.observedAt);
  assert.equal(first.accepted[0].revision, false);
  const again = await financialDelta({
    ...opts,
    previous: first.accepted,
    incoming: [{ ...row, revenue: 100 }],
  });
  assert.equal(again.status, "no-change");
  assert.deepEqual(row, original);
  assert.equal(
    await fingerprint({ b: 2, a: 1 }),
    await fingerprint({ a: 1, b: 2 }),
  );
});
test("historical revisions retain old values and first-seen eligibility rather than backdating the revision", async () => {
  const first = await financialDelta({ ...opts, incoming: [period()] });
  const revision = await financialDelta({
    ...opts,
    observedAt: "2026-12-04T23:00:00Z",
    previous: first.accepted,
    incoming: [{ ...period(), revenue: 110 }],
  });
  assert.equal(revision.accepted[0].revision, true);
  assert.equal(revision.accepted[0].eligibleFrom, "2026-12-04T23:00:00Z");
  assert.equal(first.accepted[0].row.revenue, 100);
  const undated = await financialDelta({
    ...opts,
    incoming: [{ ...period(), filingDate: undefined }],
  });
  assert.equal(undated.accepted[0].eligibleFrom, null);
});
test("issuer and historical-accounting conflicts quarantine; wrong security and widespread issuer shapes remain blocking", async () => {
  assert.equal(
    (
      await financialDelta({
        ...opts,
        incoming: [period(), { ...period(), cik: "22" }],
      })
    ).status,
    "quarantined",
  );
  assert.equal(
    (await financialDelta({ ...opts, incoming: [period()], quarantined: true }))
      .accepted.length,
    0,
  );
  await assert.rejects(() =>
    financialDelta({ ...opts, incoming: [{ ...period(), symbol: "OTHER" }] }),
  );
  await assert.rejects(() =>
    financialDelta({
      ...opts,
      incoming: ["22", "33", "44"].map((cik) => ({ ...period(), cik })),
    }),
  );
  assert.equal(
    profileDelta({
      symbol: "NEW",
      companyId: "11",
      sector: "Industrials",
      incoming: [{ symbol: "NEW", cik: "22", sector: "Industrials" }],
    }).status,
    "held",
  );
});
test("price append requires overlap and shared completed sessions; duplicate updates are no-change", () => {
  const previous = [bar("2026-12-01")],
    incoming = [...previous, bar("2026-12-02")],
    o = {
      symbol: "NEW",
      previous,
      incoming,
      from: "2026-12-01",
      to: "2026-12-02",
      expectedSessions: ["2026-12-01", "2026-12-02"],
      identityVerified: true,
    };
  const d = priceDelta(o);
  assert.equal(d.accepted.length, 1);
  assert.equal(priceDelta({ ...o, previous: incoming }).status, "no-change");
  assert.equal(
    priceDelta({ ...o, incoming: [incoming[1]] }).rule,
    "adjusted_session_integrity",
  );
  assert.equal(
    priceDelta({
      ...o,
      incoming: [previous[0], { ...incoming[1], volume: null }],
    }).rule,
    "missing_or_invalid_volume",
  );
});
test("split/dividend or provider changes hold the new vintage rather than mixing histories or repairing data", () => {
  const original = [bar("2026-12-01")],
    o = {
      symbol: "NEW",
      previous: original,
      incoming: [bar("2026-12-01", 5), bar("2026-12-02", 6)],
      from: "2026-12-01",
      to: "2026-12-02",
      expectedSessions: ["2026-12-01", "2026-12-02"],
      identityVerified: true,
    };
  const d = priceDelta(o);
  assert.equal(d.status, "held");
  assert.equal(d.accepted.length, 0);
  assert.equal(d.repairRequiresSeparateBudget, true);
  assert.equal(original[0].adjClose, 10);
  assert.equal(
    priceDelta({
      ...o,
      incoming: [{ ...o.incoming[0], adjHigh: 1 }, o.incoming[1]],
    }).status,
    "quarantined",
  );
});
async function prepared(kind = "financial-detection", retryReserve = 0) {
  const f = fixture({ reused: 0 });
  f.sql.exec(
    readFileSync(
      new URL("../migrations/0007_maintenance_review.sql", import.meta.url),
      "utf8",
    ),
  );
  const plan = await planMaintenance(
      { kind, session: "2026-12-03", retryReserve },
      manifest,
    ),
    id = await createMaintenanceRun(f.env.DB, plan, f.clock());
  await controlMaintenance(f.env.DB, id, "resume", f.clock());
  return {
    ...f,
    id,
    plan,
    request: async () => ({ http: 200, rows: [period()] }),
    reconcile: (u, raw, meta) =>
      financialDelta({ ...opts, endpoint: u.endpoint, incoming: raw, ...meta }),
    current: () =>
      f.sql.prepare("SELECT * FROM maintenance_runs WHERE id=?").get(id),
  };
}
test("durable checked response recovers after interruption without a duplicate provider request; snapshots remain byte-identical", async () => {
  const f = await prepared();
  f.write("frozen-study", { score: 1, rows: [1, 2, 3] });
  const before = f.sql
    .prepare("SELECT * FROM market_history_cache ORDER BY cache_key")
    .all();
  let calls = 0;
  const request = async () => {
    calls++;
    return f.request();
  };
  await stepMaintenance({
    ...f,
    db: f.env.DB,
    request,
    now: f.clock(),
    afterReceipt: () => {
      throw Error("interruption");
    },
  });
  assert.equal(f.current().initial_used, 1);
  assert.equal(f.current().state, "blocked");
  await controlMaintenance(f.env.DB, f.id, "resume", f.clock());
  await stepMaintenance({ ...f, db: f.env.DB, request, now: f.clock() });
  assert.equal(calls, 1);
  assert.equal(f.current().cursor, 1);
  assert.equal(
    (await stepMaintenance({ ...f, db: f.env.DB, request, now: f.clock() }))
      .state,
    "ready",
  );
  for (const row of before)
    assert.deepEqual(
      f.sql
        .prepare("SELECT * FROM market_history_cache WHERE cache_key=?")
        .get(row.cache_key),
      row,
    );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fundamental_statements").get().n,
    0,
  );
});
test("duplicate delivery and concurrent claim cannot duplicate one provider request", async () => {
  const f = await prepared();
  let release;
  const wait = new Promise((r) => (release = r));
  let calls = 0;
  const request = async () => {
    calls++;
    await wait;
    return f.request();
  };
  const first = stepMaintenance({
    ...f,
    db: f.env.DB,
    request,
    now: f.clock(),
  });
  await new Promise((r) => setTimeout(r, 15));
  const duplicate = await stepMaintenance({
    ...f,
    db: f.env.DB,
    request,
    now: f.clock(),
  });
  release();
  await first;
  assert.equal(duplicate.providerCalls, 0);
  assert.equal(calls, 1);
  assert.equal(f.current().initial_used, 1);
});
test("database write failure after receipt retains debit and replays without another request", async () => {
  const f = await prepared();
  f.fail((sql) => sql.includes("INSERT OR IGNORE INTO maintenance_versions"));
  await stepMaintenance({ ...f, db: f.env.DB, now: f.clock() });
  assert.equal(f.current().initial_used, 1);
  assert.equal(f.current().cursor, 0);
  f.fail(null);
  await controlMaintenance(f.env.DB, f.id, "resume", f.clock());
  let calls = 0;
  await stepMaintenance({
    ...f,
    db: f.env.DB,
    request: () => {
      calls++;
      throw Error("must not refetch");
    },
    now: f.clock(),
  });
  assert.equal(calls, 0);
  assert.equal(f.current().cursor, 1);
});
test("timeouts consume budget, remain ambiguous and cannot be retried automatically", async () => {
  const f = await prepared();
  await stepMaintenance({
    ...f,
    db: f.env.DB,
    request: () => {
      throw Error("timeout");
    },
    now: f.clock(),
  });
  assert.equal(f.current().initial_used, 1);
  await controlMaintenance(f.env.DB, f.id, "resume", f.clock());
  const result = await stepMaintenance({
    ...f,
    db: f.env.DB,
    now: f.clock(),
    allowRetry: true,
  });
  assert.equal(result.error, "uncertain_provider_outcome");
  assert.equal(result.providerCalls, 0);
});
test("finite retry reserve and known HTTP failures cannot reset initial accounting", async () => {
  const f = await prepared("financial-detection", 0);
  await stepMaintenance({
    ...f,
    db: f.env.DB,
    request: async () => ({ http: 503 }),
    now: f.clock(),
  });
  await controlMaintenance(f.env.DB, f.id, "resume", f.clock());
  assert.equal(
    (
      await stepMaintenance({
        ...f,
        db: f.env.DB,
        now: f.clock(),
        allowRetry: true,
      })
    ).error,
    "budget_exhausted",
  );
  assert.equal(f.current().initial_used, 1);
  assert.equal(f.current().retry_used, 0);
  assert.throws(() =>
    f.sql
      .prepare("UPDATE maintenance_runs SET initial_ceiling=9 WHERE id=?")
      .run(f.id),
  );
  assert.throws(() => f.sql.prepare("DELETE FROM maintenance_receipts").run());
});
test("pause and cancellation during provider work prevent publication and checkpoint advancement", async () => {
  for (const action of ["pause", "cancel"]) {
    const f = await prepared();
    const request = async () => {
      await controlMaintenance(f.env.DB, f.id, action, f.clock());
      return f.request();
    };
    await stepMaintenance({ ...f, db: f.env.DB, request, now: f.clock() });
    assert.equal(f.current().cursor, 0);
    assert.equal(f.current().state,action==='pause'?'paused':'cancelled');
    assert.equal(
      f.sql.prepare("SELECT count(*) n FROM maintenance_versions").get().n,
      0,
    );
    assert.equal(f.current().initial_used, 1);
  }
});
test("quarantine evidence advances unrelated work without accepting observations", async () => {
  const f = await prepared();
  await stepMaintenance({
    ...f,
    db: f.env.DB,
    reconcile: async (u, rows) =>
      financialDelta({
        ...opts,
        incoming: rows.map((r) => ({ ...r, cik: "22" })),
      }),
    now: f.clock(),
  });
  const saved = JSON.parse(
    f.sql.prepare("SELECT payload FROM maintenance_versions").get().payload,
  );
  assert.equal(saved.status, "quarantined");
  assert.equal(saved.accepted.length, 0);
  assert.equal(f.current().cursor, 1);
});
test("read-only maintenance interface stays behind trusted Access and rejects execution methods", async () => {
  const f = fixture({ reused: 0 });
  let reads = 0;
  const handler = createDiagnosticsHandler({
    authenticate: async () => ({ status: 401, error: "Access required" }),
    fetchImpl: () => assert.fail("No provider calls"),
  });
  const response = await handler(
    new Request("https://example.test/diagnostics/maintenance"),
    {
      DB: {
        prepare() {
          reads++;
          throw Error("not allowed");
        },
      },
    },
  );
  assert.equal(response.status, 401);
  assert.equal(reads, 0);
  const allowed = createDiagnosticsHandler({
    authenticate: async () => ({ status: 200 }),
    fetchImpl: () => assert.fail("No provider calls"),
  });
  const post = await allowed(
    new Request("https://example.test/diagnostics/maintenance", {
      method: "POST",
    }),
    f.env,
  );
  assert.equal(post.status, 405);
  const get = await allowed(
    new Request("https://example.test/diagnostics/maintenance?symbol=APH"),
    f.env,
  );
  assert.equal(get.status, 200);
  const data = await get.json();
  assert.equal(data.executionAvailable, false);
  assert.equal(data.schedulesEnabled, false);
  assert.equal(data.providerRequests, 0);
});

test("known rate-limited retry observes the shared hold and consumes only the separately granted reserve", async () => {
  const f = await prepared("financial-detection", 1);
  await stepMaintenance({
    ...f,
    db: f.env.DB,
    request: async () => ({ http: 429, retryAfter: "60" }),
    now: f.clock(),
  });
  await controlMaintenance(f.env.DB, f.id, "resume", f.clock());
  assert.equal(
    (
      await stepMaintenance({
        ...f,
        db: f.env.DB,
        now: f.clock(),
        allowRetry: true,
      })
    ).providerCalls,
    0,
  );
  f.tick(61000);
  await controlMaintenance(f.env.DB, f.id, "resume", f.clock());
  assert.equal(
    (
      await stepMaintenance({
        ...f,
        db: f.env.DB,
        now: f.clock(),
        allowRetry: true,
      })
    ).providerCalls,
    1,
  );
  assert.equal(f.current().initial_used, 1);
  assert.equal(f.current().retry_used, 1);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_payloads").get().n,
    1,
  );
});

test("content-addressed no-change responses share immutable evidence across independent reviewed runs", async () => {
  const f = await prepared();
  await stepMaintenance({ ...f, db: f.env.DB, now: f.clock() });
  await stepMaintenance({ ...f, db: f.env.DB, now: f.clock() });
  const next = await planMaintenance(
    { kind: "financial-detection", session: "2026-12-04" },
    manifest,
  );
  const id = await createMaintenanceRun(f.env.DB, next, f.clock());
  await controlMaintenance(f.env.DB, id, "resume", f.clock());
  await stepMaintenance({ ...f, id, db: f.env.DB, now: f.clock() });
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_receipts").get().n,
    2,
  );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_payloads").get().n,
    1,
  );
  assert.throws(() =>
    f.sql.prepare("UPDATE maintenance_payloads SET payload='[]'").run(),
  );
});

test("additive maintenance migration leaves existing schema, source rows and research snapshots unchanged", () => {
  const f = fixture({ reused: 1 });
  const tables = [
    "fundamental_companies",
    "fundamental_statements",
    "fundamental_results",
    "ingestion_jobs",
    "ingestion_attempts",
    "market_history_cache",
  ];
  const before = Object.fromEntries(
    tables.map((t) => [t, f.sql.prepare("SELECT * FROM " + t).all()]),
  );
  const schema = f.sql
    .prepare(
      "SELECT name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all();
  f.sql.exec(
    readFileSync(
      new URL("../migrations/0007_maintenance_review.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const t of tables)
    assert.deepEqual(f.sql.prepare("SELECT * FROM " + t).all(), before[t], t);
  for (const original of schema)
    assert.deepEqual(
      f.sql
        .prepare("SELECT name,sql FROM sqlite_schema WHERE name=?")
        .get(original.name),
      original,
    );
  assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(), []);
});
