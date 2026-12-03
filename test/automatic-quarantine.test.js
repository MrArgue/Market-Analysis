import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture, message } from "./ingestion-fixture.js";
import {
  milestoneFullManifest as manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
import baseline from "../docs/ingestion-full-baseline.json" with { type: "json" };
import { consumeIngestion, ingestionOperator } from "../src/ingestion-jobs.js";
import {
  isolatedIncomeConflict,
  isolationStop,
  reconciliationRows,
} from "../src/automatic-quarantine.js";
import {
  readFundamentalQuarantine,
  eligibleFundamentalCompanies,
} from "../src/fundamental-quarantine.js";
import { returnHistoryKey } from "../src/fundamental-return-basis.js";
const id = "automatic-full-fixture",
  scope = manifest.spec.id;
const rows = [
  { symbol: "CAI", date: "2026-09-30", cik: "0002019410" },
  { symbol: "CAI", date: "2021-09-30", cik: "0001388430" },
];
async function prepared() {
  const f = fixture({ manifest, reused: 0 });
  for (const file of [
    "0005_ingestion_500_budget.sql",
    "0006_full_universe_ingestion.sql",
  ])
    f.sql.exec(
      readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"),
    );
  const hash = await hashManifest(manifest);
  f.sql
    .prepare(
      "INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES(?,?,?,?,?,'fixture-recovery','running',4691,1,1)",
    )
    .run(id, "fixture-creation", scope, hash, JSON.stringify(manifest));
  for (const [endpoint, data] of [
    ["profile", [{ symbol: "CAI", cik: "2019410" }]],
    ["income-statement", rows],
  ])
    f.sql
      .prepare(
        "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,http,receipt,reserved_at) VALUES(?,?,1,'checked',200,?,1)",
      )
      .run(id, "financial:CAI:" + endpoint, JSON.stringify(data));
  f.sql
    .prepare(
      "INSERT INTO fundamental_companies VALUES('CAI','2019410','Caris','Health Care','fixture','2026-11-20')",
    )
    .run();
  f.sql
    .prepare("INSERT INTO fundamental_ingestion VALUES('CAI',1,NULL,NULL,0)")
    .run();
  f.sql.prepare("UPDATE ingestion_jobs SET state='queued' WHERE id=?").run(id);
  f.sql
    .prepare("INSERT INTO ingestion_units VALUES(?,0,'pending',NULL)")
    .run(id);
  const work = [
    ...[1, 2, 3, 4, 5, 6].map((stage) => ({
      type: "financial",
      symbol: "CAI",
      stage,
    })),
    ...[0, 1, 2].map((window) => ({ type: "price", symbol: "CAI", window })),
    ...[0, 1, 2, 3, 4, 5, 6].map((stage) => ({
      type: "financial",
      symbol: "BE",
      stage,
    })),
  ];
  f.write(scope + ":job", {
    id,
    version: scope,
    manifestHash: hash,
    state: "paused",
    engineSequence: 0,
    cursor: 0,
    coverageCursor: 0,
    work,
    reusedCompanies: [],
    completedCompanies: [],
    reusedPrices: [],
    completedPrices: [],
    quarantines: baseline.quarantines,
    quality: [],
    baseline: {},
    priceCutoff: manifest.spec.priceCutoff,
  });
  f.write(baseline.scope + ":job", {
    id: baseline.jobId,
    version: baseline.scope,
    state: "ready",
    manifestHash: baseline.manifestHash,
    coverageCursor: 500,
    quarantines: baseline.quarantines,
  });
  f.env.INGESTION_FULL_ENABLED = "approved-v1";
  f.env.INGESTION_ENABLED = "disabled";
  return {
    ...f,
    body: { jobId: id, manifestHash: hash, seq: 0 },
    current: () =>
      f.sql.prepare("SELECT * FROM ingestion_jobs WHERE id=?").get(id),
  };
}
async function step(f, body = f.queue.shift()) {
  await consumeIngestion({ messages: [message(body)] }, f.env, {
    clock: f.clock,
    fetchImpl: f.fetcher,
  });
  f.tick();
}
test("only bounded well-formed mixed current/foreign income identifiers classify; no alias is accepted", () => {
  assert.ok(isolatedIncomeConflict("CAI", "2019410", rows));
  for (const bad of [
    [],
    rows.slice(1),
    [{ ...rows[0], cik: null }, rows[1]],
    [rows[0], { ...rows[1], symbol: "OTHER" }],
    [rows[0], { ...rows[1], date: "invalid" }],
  ])
    assert.equal(isolatedIncomeConflict("CAI", "2019410", bad), null);
  assert.match(
    isolationStop(
      Array.from({ length: 21 }, () => ({})),
      {},
      id,
      0,
      1011,
    ),
    /ceiling/,
  );
  assert.match(
    isolationStop(
      [{ symbol: "OTHER", reportedCompanyIds: ["1388430"] }],
      { symbol: "CAI", reportedCompanyIds: ["1388430"] },
      id,
      0,
      1011,
    ),
    /Repeated/,
  );
  assert.match(
    isolationStop(
      [0, 1, 2].map((i) => ({ jobId: id, workCursor: i, symbol: "PRIOR" + i })),
      { symbol: "FOURTH" },
      id,
      10,
      1011,
    ),
    /Cluster/,
  );
});
test("saved CAI receipt quarantines without a provider call; duplicate replay, skipped steps, independent prices and unrelated company continue", async () => {
  const f = await prepared(),
    original = f.sql
      .prepare("SELECT * FROM ingestion_attempts ORDER BY request_key")
      .all();
  await step(f, f.body);
  assert.equal(f.current().consumed, 2);
  assert.equal(f.calls.length, 0);
  const q = await readFundamentalQuarantine(f.env.DB, "CAI");
  assert.equal(q.rule, "unresolved_financial_reporting_entity");
  assert.equal(q.minimumAdditionalRequests, 4);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM fundamental_statements WHERE symbol='CAI'",
      )
      .get().n,
    0,
  );
  assert.equal(f.read(scope + ":job").quarantines.length, 6);
  await step(f, f.body);
  assert.equal(f.calls.length, 0);
  for (let i = 1; i < 16; i++) await step(f);
  assert.equal(f.read(scope + ":job").completedPrices.includes("CAI"), true);
  assert.equal(f.read(scope + ":job").completedCompanies.includes("BE"), true);
  assert.equal(f.current().consumed, 11);
  assert.equal(f.calls.length, 9);
  assert.ok(
    !f.calls.some((c) => c[1] === "CAI" && !c[0].endsWith("dividend-adjusted")),
  );
  for (const r of original)
    assert.deepEqual(
      f.sql
        .prepare(
          "SELECT * FROM ingestion_attempts WHERE job_id=? AND request_key=? AND ordinal=?",
        )
        .get(r.job_id, r.request_key, r.ordinal),
      r,
    );
  const status = await (
    await ingestionOperator(
      f.env,
      { action: "status", milestone: 1011 },
      f.clock,
    )
  ).json();
  const report = status.datasetReconciliation.find((r) => r.symbol === "CAI");
  assert.equal(report.minimumAdditionalRequests, 4);
  assert.equal(report.independentDatasetValidated, true);
  assert.equal(report.validatedResearchEligible, false);
  const accepted = eligibleFundamentalCompanies({
    companies: [{ symbol: "CAI", statements: [{}] }],
    fundamentalQuarantines: [q],
  });
  assert.deepEqual(accepted[0].statements, []);
});
test("atomic write failure preserves receipt and stops; retry replays it without transmission", async () => {
  const f = await prepared();
  f.fail(
    (sql) =>
      sql.includes(
        "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at)",
      ) &&
      sql.includes("SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM ingestion_jobs"),
  );
  await step(f, f.body);
  assert.equal(f.current().state, "paused");
  assert.equal(f.calls.length, 0);
  assert.equal(await readFundamentalQuarantine(f.env.DB, "CAI"), null);
  assert.equal(f.current().consumed, 2);
  f.fail(null);
  const r = await ingestionOperator(
    f.env,
    { action: "resume", milestone: 1011, id, confirm: true },
    f.clock,
  );
  assert.equal(r.status, 200);
  await step(f);
  assert.equal(f.current().consumed, 2);
  assert.ok(await readFundamentalQuarantine(f.env.DB, "CAI"));
});
test("accepted source, missing identity and repeated-foreign failures remain global stops", async () => {
  for (const kind of [
    "source",
    "missing",
    "missingId",
    "repeat",
    "accounting",
  ]) {
    const f = await prepared();
    if (kind === "source")
      f.sql
        .prepare(
          "INSERT INTO fundamental_results VALUES('CAI','fixture',1,NULL,NULL,'{}')",
        )
        .run();
    if (kind === "missing")
      f.sql
        .prepare(
          "UPDATE ingestion_attempts SET receipt=? WHERE request_key='financial:CAI:income-statement'",
        )
        .run(
          JSON.stringify([
            { symbol: "CAI", date: "2021-09-30", cik: "1388430" },
          ]),
        );
    if (kind === "missingId")
      f.sql
        .prepare(
          "UPDATE ingestion_attempts SET receipt=? WHERE request_key='financial:CAI:income-statement'",
        )
        .run(
          JSON.stringify([{ symbol: "CAI", date: "2026-09-30", cik: null }]),
        );
    if (kind === "accounting")
      f.sql.prepare("UPDATE ingestion_jobs SET consumed=3 WHERE id=?").run(id);
    if (kind === "repeat") {
      const e = f.read(scope + ":job");
      e.quarantines.push({ symbol: "OTHER", reportedCompanyIds: ["1388430"] });
      f.write(scope + ":job", e);
    }
    await step(f, f.body);
    const newlyIsolated = ["missing", "missingId"].includes(kind);
    assert.equal(f.current().state, newlyIsolated ? "queued" : "paused", kind);
    assert.equal(f.calls.length, 0);
    if (newlyIsolated)
      assert.ok(await readFundamentalQuarantine(f.env.DB, "CAI"));
    else assert.equal(await readFundamentalQuarantine(f.env.DB, "CAI"), null);
    assert.equal(f.current().consumed, kind === "accounting" ? 3 : 2);
  }
});

test("interruption after deny-marker commit recovers without repeating the checked provider request", async () => {
  const f = await prepared();
  let interrupted = false;
  f.fail((sql, args) => {
    if (
      !interrupted &&
      sql.startsWith("INSERT INTO market_history_cache") &&
      args[0] === scope + ":job" &&
      f.read("fundamental-dataset-quarantine-v1:CAI")
    ) {
      interrupted = true;
      return true;
    }
    return false;
  });
  await step(f, f.body);
  assert.equal(f.current().state, "paused");
  assert.equal(f.calls.length, 0);
  assert.ok(await readFundamentalQuarantine(f.env.DB, "CAI"));
  f.fail(null);
  assert.equal(
    (
      await ingestionOperator(
        f.env,
        { action: "resume", id, confirm: true, milestone: 1011 },
        f.clock,
      )
    ).status,
    200,
  );
  await step(f);
  assert.equal(f.calls.length, 0);
  assert.equal(f.current().consumed, 2);
});

test("uncertain extra price history is quarantined independently while unrelated financial processing continues", async () => {
  const f = await prepared(),
    fetcher = f.fetcher;
  f.fetcher = async (url, options) => {
    const u = new URL(url);
    if (
      u.pathname.endsWith("dividend-adjusted") &&
      u.searchParams.get("symbol") === "CAI" &&
      u.searchParams.get("from") === "2015-11-20"
    )
      return Response.json([
        {
          symbol: "CAI",
          date: "2017-01-03",
          adjOpen: 10,
          adjHigh: 12,
          adjLow: 9,
          adjClose: 11,
        },
      ]);
    return fetcher(url, options);
  };
  // 2017 is a valid reference session but absent from CAI's saved calendar.
  const market = f.read(returnHistoryKey("SPY", "total"));
  market.rows.push(["2017-01-03", 10, 12, 9, 11, 100]);
  f.write(returnHistoryKey("SPY", "total"), market);
  await step(f, f.body);
  for (let i = 1; i < 16; i++) await step(f);
  const e = f.read(scope + ":job");
  assert.equal(e.completedPrices.includes("CAI"), false);
  assert.ok(
    e.quarantines.some(
      (q) =>
        q.symbol === "CAI" &&
        q.rule === "identity_conflict_outside_saved_calendar",
    ),
  );
  assert.ok(e.completedCompanies.includes("BE"));
  assert.equal(e.completedCompanies.includes("CAI"), false);
});
