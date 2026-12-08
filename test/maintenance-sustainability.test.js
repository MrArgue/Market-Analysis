import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { financialRows } from "./maintenance-financial-fixture.js";
import {
  reusableMetricContent,
  legacyMetricView,
  metricReuseSignature,
} from "../src/maintenance-metric-content.js";
import {
  classificationOnly,
  maintenanceDataset,
  blocksDataset,
} from "../src/maintenance-dependencies.js";
import { planMaintenance } from "../src/maintenance-core.js";
import { fixture } from "./ingestion-fixture.js";
import {
  livePublisher,
  activeMaintenanceException,
} from "../src/maintenance-live.js";
const unit = {
    symbol: "APH",
    companyId: "820313",
    sector: "Industrials",
    endpoint: null,
  },
  now = Date.parse("2026-11-23T23:00:00Z");
test("same financial inputs reuse compact content; current-check date is not content identity", async () => {
  const rows = financialRows(),
    a = await reusableMetricContent(rows, unit, now),
    b = await reusableMetricContent(rows, unit, now + 86400000, a.content);
  assert.equal(b.reused, true);
  assert.strictEqual(b.content, a.content);
  assert.ok(!("cutoff" in a.content));
  const old = legacyMetricView(rows, unit, now);
  for (const id of Object.keys(old.metrics))
    assert.equal(a.content.metrics[id]?.value, old.metrics[id]?.value);
  for (const id of Object.keys(old.models))
    assert.equal(a.content.models[id]?.score, old.models[id]?.score);
  assert.ok(JSON.stringify(a.content).length < JSON.stringify(old).length);
  assert.ok(a.content.sourceReferences.every((x) => !("fields" in x)));
});
test("new reports, historical revisions and methodology versions force recomputation", async () => {
  let rows = financialRows(),
    a = await reusableMetricContent(rows, unit, now);
  let revised = structuredClone(rows),
    r = revised.findLast((x) => x.kind === "cash");
  r.revision += "-revised";
  let p = JSON.parse(r.payload);
  p.operatingCashFlow += 42;
  r.payload = JSON.stringify(p);
  assert.equal(
    (await reusableMetricContent(revised, unit, now, a.content)).reused,
    false,
  );
  assert.notEqual(
    (await metricReuseSignature(rows, unit, now, "reviewed-v2")).reuseKey,
    a.content.reuseKey,
  );
  const newer = structuredClone(rows.at(-4));
  newer.fiscal_quarter++;
  newer.period_end = "2026-09-30";
  newer.available_date = "2026-11-24";
  rows.push(newer);
  assert.equal(
    (await reusableMetricContent(rows, unit, now, a.content)).reused,
    false,
  );
});
test("availability and next-session transitions are keyed; future quarter never leaks", async () => {
  const rows = financialRows(),
    future = rows.slice(-4).map((r) => ({
      ...r,
      fiscal_quarter: r.fiscal_quarter + 1,
      period_end: "2026-09-30",
      available_date: "2026-11-24",
      revision: r.revision + "new",
    }));
  rows.push(...future);
  let a = await reusableMetricContent(rows, unit, now),
    b = await reusableMetricContent(rows, unit, now + 86400000, a.content),
    c = await reusableMetricContent(rows, unit, now + 2 * 86400000, b.content);
  assert.equal(b.reused, false);
  assert.equal(c.reused, false);
  for (const r of Object.values(a.content.models))
    if (r) assert.ok(r.available <= "2026-11-23");
  for (const v of Object.values(a.content.metrics))
    if (v) assert.ok(v.available <= "2026-11-23");
});
test("stale boundary changes eligibility without deleting historical score or model definitions", async () => {
  const rows = financialRows(),
    date = rows.at(-1).available_date;
  const t = Date.parse(date) + 180 * 86400000;
  const a = await reusableMetricContent(rows, unit, t),
    b = await reusableMetricContent(rows, unit, t + 86400000, a.content);
  assert.equal(b.reused, false);
  for (const r of Object.values(b.content.models))
    if (r) {
      assert.equal(r.stale, true);
      assert.equal(r.eligibleScore, null);
    }
  assert.deepEqual(
    (await reusableMetricContent(rows, unit, t)).content,
    a.content,
  );
});
const profile = {
  symbol: "APH",
  dataset: "financials",
  rule: "identity_or_classification_review",
  details: JSON.stringify({ endpoint: "profile", identityConflict: false }),
};
test("strict classification-only scope allows finance but retains profile/sector restriction", async () => {
  assert.equal(classificationOnly(profile), true);
  assert.equal(blocksDataset(profile, "financials"), false);
  const exceptions = [{ symbol: "APH", dataset: maintenanceDataset(profile) }],
    manifest = {
      members: [{ representative: "APH", companyId: "820313" }],
      assets: ["APH", "SPY"],
    };
  assert.equal(
    (
      await planMaintenance(
        { kind: "financial-detection", session: "2026-12-04", exceptions },
        manifest,
      )
    ).initial,
    1,
  );
  assert.equal(
    (
      await planMaintenance(
        { kind: "financial-reconciliation", session: "2026-12-04", exceptions },
        manifest,
      )
    ).initial,
    5,
  );
  assert.equal(
    (
      await planMaintenance(
        { kind: "profiles", session: "2026-12-04", exceptions },
        manifest,
      )
    ).initial,
    0,
  );
  const rows = financialRows(),
    r = await reusableMetricContent(
      rows,
      { ...unit, classificationHeld: true },
      now,
    );
  assert.equal(r.content.sectorDependentEligible, false);
});
test("identity, unknown/malformed details and invalid-price dependencies remain blocked", async () => {
  for (const details of [
    "not-json",
    JSON.stringify({ endpoint: "profile", identityConflict: true }),
    JSON.stringify({ identityConflict: false }),
    JSON.stringify({ endpoint: "income-statement", identityConflict: false }),
  ])
    assert.equal(blocksDataset({ ...profile, details }, "financials"), true);
  const m = {
    members: [{ representative: "APH", companyId: "820313" }],
    assets: ["APH", "SPY"],
  };
  assert.equal(
    (
      await planMaintenance(
        {
          kind: "financial-reconciliation",
          session: "2026-12-04",
          exceptions: [{ symbol: "APH", dataset: "fundamental-statements" }],
        },
        m,
      )
    ).initial,
    0,
  );
  assert.equal(
    (
      await planMaintenance(
        {
          kind: "prices",
          session: "2026-12-04",
          from: "2026-11-30",
          exceptions: [{ symbol: "APH", dataset: "dividend-adjusted-history" }],
        },
        m,
      )
    ).initial,
    1,
  );
});
test("real guarded publisher reuses artifacts, advances freshness, and survives transaction failure without rewriting sources", async () => {
  const f = fixture({
    manifest: { members: [], assets: [], spec: {} },
    reused: 0,
  });
  f.sql.exec(
    fs.readFileSync(
      new URL("../migrations/0007_maintenance_review.sql", import.meta.url),
      "utf8",
    ),
  );
  f.sql
    .prepare("INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)")
    .run("APH", "820313", "Fixture", "Industrials", "Fixture", "2026-01-01");
  for (const r of financialRows())
    f.sql
      .prepare(
        "INSERT INTO fundamental_statements VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      )
      .run(
        ...[
          "symbol",
          "kind",
          "fiscal_quarter",
          "period_end",
          "filing_date",
          "accepted_at",
          "earnings_date",
          "available_date",
          "observed_at",
          "source",
          "revision",
          "payload",
        ].map((k) => r[k]),
      );
  f.sql
    .prepare("INSERT INTO maintenance_policy VALUES(?,?,?,?,?,?)")
    .run("default", 1, "{}", "policy", "operator", now);
  async function publish(i, fail = false) {
    f.sql.exec(
      "UPDATE maintenance_runs SET state='ready' WHERE state='running'",
    );
    const id = "run-" + i,
      t = now + i * 86400000,
      plan = JSON.stringify({ kind: "metrics", units: [unit] });
    f.sql
      .prepare(
        "INSERT OR IGNORE INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint,policy_hash,lease_token,lease_until) VALUES(?,?,?,?,'running',0,0,?,'policy','lease',?)",
      )
      .run(id, id, "fixture", plan, t, t + 60000);
    f.sql
      .prepare(
        "UPDATE maintenance_runs SET state='running',lease_token='lease',lease_until=? WHERE id=?",
      )
      .run(t + 60000, id);
    f.sql
      .prepare("INSERT OR REPLACE INTO maintenance_lock VALUES(1,?,?,?)")
      .run(id, "global", t + 60000);
    const statements = await livePublisher(f.env.DB, {
      id,
      plan_json: plan,
      globalToken: "global",
    })(
      unit,
      { status: "changed", accepted: [], storedOnly: true },
      { token: "lease", now: t, cursor: 0 },
    );
    if (fail)
      statements.push(f.env.DB.prepare("INSERT INTO missing_table VALUES(1)"));
    return f.env.DB.batch(statements);
  }
  await publish(0);
  let first = f.sql
    .prepare("SELECT * FROM maintenance_heads WHERE dataset='metrics'")
    .get();
  await publish(1);
  let next = f.sql
    .prepare("SELECT * FROM maintenance_heads WHERE dataset='metrics'")
    .get();
  assert.equal(first.version_hash, next.version_hash);
  assert.ok(
    next.validated_at > first.validated_at,
    JSON.stringify({ first, next }),
  );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_versions").get().n,
    1,
  );
  await assert.rejects(publish(2, true));
  assert.equal(
    f.sql
      .prepare(
        "SELECT validated_at FROM maintenance_heads WHERE dataset='metrics'",
      )
      .get().validated_at,
    next.validated_at,
  );
  await publish(2);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM maintenance_versions").get().n,
    1,
  );
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fundamental_statements").get().n,
    192,
  );
  f.sql
    .prepare("INSERT INTO maintenance_exceptions VALUES(?,?,?,?,?,?,?)")
    .run("run-0", "APH", "financials", "0", profile.rule, profile.details, now);
  assert.equal(
    await activeMaintenanceException(f.env.DB, "APH", "financials"),
    null,
  );
  f.sql
    .prepare("INSERT INTO maintenance_exceptions VALUES(?,?,?,?,?,?,?)")
    .run(
      "run-1",
      "APH",
      "financials",
      "0",
      "unverifiable_financial_issuer",
      "{}",
      now,
    );
  assert.ok(await activeMaintenanceException(f.env.DB, "APH", "financials"));
});

test("independent operating-margin arithmetic and immutable source references reconcile; price versions are separate", async () => {
  const rows = financialRows(),
    before = JSON.stringify(rows),
    r = await reusableMetricContent(rows, unit, now),
    last = rows
      .filter((x) => x.kind === "income")
      .slice(-4)
      .map((x) => JSON.parse(x.payload)),
    expected =
      last.reduce((n, x) => n + x.operatingIncome, 0) /
      last.reduce((n, x) => n + x.revenue, 0);
  assert.equal(r.content.metrics.operating_margin.value, expected);
  assert.equal(JSON.stringify(rows), before);
  for (const ref of r.content.sourceReferences)
    assert.ok(
      rows.some(
        (x) =>
          x.kind === ref.kind &&
          x.fiscal_quarter === ref.fiscalQuarter &&
          x.revision === ref.revision,
      ),
    );
  assert.equal(
    (
      await metricReuseSignature(
        rows,
        { ...unit, priceVersion: "different" },
        now,
      )
    ).reuseKey,
    r.content.reuseKey,
  );
  assert.notEqual(
    (
      await metricReuseSignature(
        rows,
        { ...unit, classificationHeld: true },
        now,
      )
    ).reuseKey,
    r.content.reuseKey,
  );
});

test("compact artifact hashes survive JSON storage with missing provider metadata; legacy payloads are not reused", async () => {
  const { fingerprint } = await import("../src/maintenance-core.js"),
    rows = financialRows();
  delete rows[0].source;
  const r = await reusableMetricContent(rows, unit, now, {
    cutoff: "2026-11-23",
    metrics: { injected: "ignored" },
  });
  assert.equal(r.reused, false);
  assert.equal(
    await fingerprint(r.content),
    await fingerprint(JSON.parse(JSON.stringify(r.content))),
  );
  assert.equal(r.content.metrics.injected, undefined);
});
