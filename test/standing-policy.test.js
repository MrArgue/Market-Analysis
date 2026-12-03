import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture, message } from "./ingestion-fixture.js";
import {
  milestoneFullManifest as manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
import baseline from "../docs/ingestion-full-baseline.json" with { type: "json" };
import {
  classifyFinancialDataset,
  unchangedQuarantinedSources,
} from "../src/dataset-rejection-policy.js";
import { consumeIngestion, ingestionOperator } from "../src/ingestion-jobs.js";
import {
  readFundamentalQuarantine,
  eligibleFundamentalCompanies,
} from "../src/fundamental-quarantine.js";
import { returnHistoryKey } from "../src/fundamental-return-basis.js";
import { handleFinancialFactor } from "../src/financial-factor-data.js";
import {
  handleFundamentals,
  fundamentalOperator,
} from "../src/fundamental-data.js";
import { expansionCoverage } from "../src/fundamental-expansion-coverage.js";
const scope = manifest.spec.id,
  id = "standing-fixture";
const record = (symbol, cik) => ({
  symbol,
  cik,
  date: "2026-09-30",
  fiscalYear: 2026,
  period: "Q3",
  revenue: 100,
  netIncome: 10,
  operatingIncome: 20,
  operatingCashFlow: 25,
  filingDate: "2026-11-01",
});
test("unseen ticker scope conflicts, predecessor/successor and parent/subsidiary shapes reject without mapping identities", () => {
  for (const [symbol, endpoint, rows] of [
    ["UNSEEN1", "profile", [{ symbol: "UNSEEN1", cik: "22" }]],
    [
      "UNSEEN2",
      "income-statement",
      [
        record("UNSEEN2", "11"),
        { ...record("UNSEEN2", "22"), date: "2021-06-30" },
      ],
    ],
    ["UNSEEN3", "balance-sheet-statement", [record("UNSEEN3", "22")]],
    [
      "UNSEEN4",
      "cash-flow-statement",
      [record("UNSEEN4", "11"), record("UNSEEN4", "22")],
    ],
    ["UNSEEN5", "key-metrics", [record("UNSEEN5", "22")]],
    ["UNSEEN6", "income-statement", [{ ...record("UNSEEN6", null) }]],
    [
      "UNSEEN7",
      "cash-flow-statement",
      [{ ...record("UNSEEN7", "11"), period: "invalid" }],
    ],
    ["UNSEEN8", "income-statement", []],
    ["UNSEEN9", "balance-sheet-statement", [null]],
  ]) {
    const q = classifyFinancialDataset(
      symbol,
      "11",
      endpoint,
      rows,
      "2026-11-30",
    );
    assert.ok(q, symbol);
    assert.equal(q.expectedCompanyId, "11");
    assert.equal(q.automatic, true);
    assert.ok(!("acceptedCompanyId" in q));
  }
  for (const [endpoint, rows] of [
    ["profile", [{ symbol: "OTHER", cik: "22" }]],
    ["profile", [{ symbol: "NEW", cik: null }]],
    ["cash-flow-statement", [record("OTHER", "22")]],
    ["income-statement", ["22", "33", "44"].map((c) => record("NEW", c))],
  ])
    assert.equal(
      classifyFinancialDataset("NEW", "11", endpoint, rows, "2026-11-30"),
      null,
    );
  assert.equal(
    classifyFinancialDataset(
      "XOM",
      "34088",
      "income-statement",
      [record("XOM", "2115436")],
      "2026-11-30",
    ),
    null,
    "Existing explicit filing bridge retained",
  );
});
async function prepared(options = {}) {
  const f = fixture({ manifest, reused: 0 });
  for (const file of [
    "0005_ingestion_500_budget.sql",
    "0006_full_universe_ingestion.sql",
  ])
    f.sql.exec(
      readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"),
    );
  const hash = await hashManifest(manifest),
    be = manifest.members.find((c) => c.representative === "BE");
  assert.ok(be);
  f.sql
    .prepare(
      "INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES(?,?,?,?,?,'fixture-bookmark','running',4691,1,1)",
    )
    .run(id, "standing-key", scope, hash, JSON.stringify(manifest));
  const saved = [
    { symbol: "BE", cik: "9999901", companyName: "Unseen profile entity" },
  ];
  f.sql
    .prepare(
      "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,http,receipt,reserved_at) VALUES(?,?,1,'checked',200,?,1)",
    )
    .run(id, "financial:BE:profile", JSON.stringify(saved));
  f.sql
    .prepare("INSERT INTO fundamental_ingestion VALUES('BE',0,NULL,NULL,0)")
    .run();
  f.sql.prepare("UPDATE ingestion_jobs SET state='queued' WHERE id=?").run(id);
  f.sql
    .prepare("INSERT INTO ingestion_units VALUES(?,0,'pending',NULL)")
    .run(id);
  const work = [
    "BE",
    options.financialSymbol ?? "FICO",
    "RBLX",
    ...(options.invalidPrice ? ["ABT"] : []),
  ].flatMap((symbol) => [
    ...[0, 1, 2, 3, 4, 5, 6].map((stage) => ({
      type: "financial",
      symbol,
      stage,
    })),
    ...[0, 1, 2].map((window) => ({ type: "price", symbol, window })),
  ]);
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
    quarantines: [],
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
  f.env.INGESTION_ENABLED = "disabled";
  f.env.INGESTION_FULL_ENABLED = "approved-v1";
  const fetcher = f.fetcher;
  f.fetcher = async (url, requestOptions) => {
    const response = await fetcher(url, requestOptions);
    const u = new URL(url);
    if (
      u.searchParams.get("symbol") === (options.financialSymbol ?? "FICO") &&
      u.pathname.endsWith(options.endpoint ?? "balance-sheet-statement")
    ) {
      const rows = await response.json();
      if (options.mixed)
        rows.push({
          ...rows[0],
          cik: "9999902",
          date: "2021-09-30",
          fiscalYear: 2021,
        });
      else rows[0].cik = "9999902";
      return Response.json(rows);
    }
    if (
      options.invalidPrice &&
      u.searchParams.get("symbol") === "RBLX" &&
      u.pathname.endsWith("dividend-adjusted") &&
      u.searchParams.get("from") === "2015-11-20"
    ) {
      const rows = await response.json();
      rows[0].adjHigh = 1;
      return Response.json(rows);
    }
    return response;
  };
  return {
    ...f,
    body: { jobId: id, seq: 0, manifestHash: hash },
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
test("multiple unseen exceptions in one saved job replay without refetch; partial records retained, counterparts and unrelated company continue", async () => {
  const f = await prepared(),
    original = f.sql.prepare("SELECT * FROM ingestion_attempts").all();
  await step(f, f.body);
  assert.equal(f.calls.length, 0);
  assert.equal(f.current().consumed, 1);
  assert.equal(
    f.sql
      .prepare("SELECT count(*) n FROM fundamental_companies WHERE symbol='BE'")
      .get().n,
    0,
    "Wrong profile never mapped",
  );
  const profileQ = await readFundamentalQuarantine(f.env.DB, "BE");
  assert.equal(profileQ.rule, "isolated_profile_issuer_conflict");
  assert.ok(f.read(scope + ":quarantine:BE"));
  await step(f, f.body);
  assert.equal(f.calls.length, 0, "Duplicate delivery");
  for (let i = 1; i < 30; i++) {
    await step(f);
    assert.notEqual(f.current().state, "paused", "unit " + i);
  }
  const engine = f.read(scope + ":job");
  assert.equal(engine.quarantines.length, 3);
  assert.ok(engine.completedCompanies.includes("RBLX"));
  assert.ok(engine.completedPrices.includes("FICO"));
  assert.equal(engine.completedPrices.includes("BE"), false);
  const q = await readFundamentalQuarantine(f.env.DB, "FICO");
  assert.equal(q.endpoint, "balance-sheet-statement");
  assert.equal(q.retainedSourceCount, 1);
  assert.equal(await unchangedQuarantinedSources(f.env.DB, q), true);
  const sources = f.sql
    .prepare("SELECT * FROM fundamental_statements WHERE symbol='FICO'")
    .all();
  assert.equal(sources.length, 1);
  assert.equal(sources[0].kind, "income");
  assert.deepEqual(
    eligibleFundamentalCompanies({
      companies: [{ symbol: "FICO", statements: sources }],
      fundamentalQuarantines: [q],
    })[0].statements,
    [],
  );
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM fundamental_results WHERE symbol IN('BE','FICO')",
      )
      .get().n,
    0,
  );
  assert.equal(f.current().consumed, 16);
  assert.equal(f.calls.length, 15);
  assert.deepEqual(
    f.sql
      .prepare(
        "SELECT * FROM ingestion_attempts WHERE request_key='financial:BE:profile'",
      )
      .all(),
    original,
  );
  const status = await (
    await ingestionOperator(
      f.env,
      { action: "status", milestone: 1011 },
      f.clock,
    )
  ).json();
  assert.equal(
    status.datasetReconciliation.find(
      (r) => r.symbol === "BE" && r.dataset === "fundamental-statements",
    ).minimumAdditionalRequests,
    5,
  );
  assert.equal(
    status.datasetReconciliation.find(
      (r) => r.symbol === "BE" && r.dataset === "dividend-adjusted-history",
    ).minimumAdditionalRequests,
    3,
  );
  // A partial source record cannot leak into the final coverage calculation.
  const e = f.read(scope + ":job");
  e.coverageCursor = manifest.members.findIndex(
    (c) => c.representative === "FICO",
  );
  f.write(scope + ":job", e);
  await step(f);
  const coverage = f.read(scope + ":coverage:FICO");
  assert.ok(coverage);
  assert.equal(
    JSON.stringify(coverage).includes("unresolved_financial_reporting_entity"),
    true,
  );
  delete coverage.datasetExceptions;
  assert.deepEqual(
    coverage,
    expansionCoverage(
      [],
      manifest.members.find((c) => c.representative === "FICO"),
      new Date(f.clock()).toISOString().slice(0, 10),
    ),
  );
  const api = await handleFinancialFactor(
    new Request(
      "https://example.test/api/financial-factor?symbol=FICO&metric=ocf_ttm",
    ),
    f.env,
    f.clock,
  );
  assert.ok(
    [404, 409].includes(api.status),
    "Actual metric API cannot expose excluded or unpublished security",
  );
});

test("mixed predecessor/successor and parent/subsidiary fixtures work at later financial stages without ticker patches", async () => {
  for (const endpoint of [
    "income-statement",
    "cash-flow-statement",
    "key-metrics",
  ]) {
    const f = await prepared({ endpoint, mixed: true });
    await step(f, f.body);
    for (let i = 1; i < 30; i++) await step(f);
    const q = await readFundamentalQuarantine(f.env.DB, "FICO");
    assert.equal(q.endpoint, endpoint);
    assert.equal(q.rule, "unresolved_financial_reporting_entity");
    assert.equal(await unchangedQuarantinedSources(f.env.DB, q), true);
    assert.ok(f.read(scope + ":job").completedCompanies.includes("RBLX"));
    assert.ok(f.read(scope + ":job").completedPrices.includes("FICO"));
    assert.equal(f.current().state, "queued");
  }
});

test("invalid prices and multiple isolated financial failures coexist while independent financial data and a fourth company finish", async () => {
  const f = await prepared({ invalidPrice: true });
  await step(f, f.body);
  for (let i = 1; i < 40; i++) await step(f);
  const e = f.read(scope + ":job");
  assert.equal(e.quarantines.length, 4);
  assert.ok(
    e.quarantines.some(
      (q) => q.symbol === "RBLX" && q.rule === "adjusted_ohlc_integrity",
    ),
  );
  assert.ok(e.completedCompanies.includes("RBLX"));
  assert.ok(e.completedCompanies.includes("ABT"));
  assert.ok(e.completedPrices.includes("ABT"));
  assert.equal(e.completedPrices.includes("RBLX"), false);
  assert.equal(f.current().consumed, 23);
});

test("quarantine source tampering is a global integrity stop rather than a validation override", async () => {
  const f = await prepared();
  await step(f, f.body);
  for (let i = 1; i < 13; i++) await step(f);
  assert.ok(await readFundamentalQuarantine(f.env.DB, "FICO"));
  const calls = f.calls.length;
  f.sql
    .prepare(
      "UPDATE fundamental_statements SET payload='{}' WHERE symbol='FICO'",
    )
    .run();
  await step(f);
  assert.equal(f.current().state, "paused");
  assert.equal(f.calls.length, calls);
});

test("known failed-then-checked retry receipts remain charged and may be replayed without a third provider request", async () => {
  const f = await prepared();
  const r = f.sql
    .prepare(
      "SELECT receipt FROM ingestion_attempts WHERE request_key='financial:BE:profile'",
    )
    .get();
  f.sql
    .prepare(
      "UPDATE ingestion_attempts SET state='failed',http=500,receipt=NULL WHERE request_key='financial:BE:profile'",
    )
    .run();
  f.sql.prepare("UPDATE ingestion_jobs SET state='running' WHERE id=?").run(id);
  f.sql
    .prepare(
      "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,http,receipt,reserved_at) VALUES(?,'financial:BE:profile',2,'checked',200,?,2)",
    )
    .run(id, r.receipt);
  f.sql.prepare("UPDATE ingestion_jobs SET state='queued' WHERE id=?").run(id);
  await step(f, f.body);
  assert.equal(f.calls.length, 0);
  assert.equal(f.current().consumed, 2);
  assert.ok(await readFundamentalQuarantine(f.env.DB, "BE"));
});
test("security-symbol violations and previously published results remain blocking and preserve receipts", async () => {
  for (const kind of ["security", "published", "uncertain"]) {
    const f = await prepared();
    if (kind === "security")
      f.sql
        .prepare(
          "UPDATE ingestion_attempts SET receipt=? WHERE request_key='financial:BE:profile'",
        )
        .run(JSON.stringify([{ symbol: "WRONG", cik: "9999901" }]));
    if (kind === "published") {
      const be = manifest.members.find((c) => c.representative === "BE");
      f.sql
        .prepare("INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)")
        .run(
          "BE",
          be.companyId,
          "Existing",
          "Industrials",
          "fixture",
          "2026-11-30",
        );
      f.sql
        .prepare(
          "INSERT INTO fundamental_results VALUES('BE','fixture',1,NULL,NULL,'{}')",
        )
        .run();
    }
    if (kind === "uncertain")
      f.sql
        .prepare(
          "UPDATE ingestion_attempts SET state='uncertain' WHERE request_key='financial:BE:profile'",
        )
        .run();
    await step(f, f.body);
    assert.equal(f.current().state, "paused", kind);
    assert.equal(f.calls.length, 0);
    assert.equal(await readFundamentalQuarantine(f.env.DB, "BE"), null);
    assert.equal(f.current().consumed, 1);
  }
});

test("canonical rejection blocks actual published metric and FuMo routes despite retained valid partial inputs", async () => {
  const f = await prepared({ financialSymbol: "APH" });
  await step(f, f.body);
  for (let i = 1; i < 30; i++) await step(f);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM fundamental_statements WHERE symbol='APH'",
      )
      .get().n,
    1,
  );
  const factor = await handleFinancialFactor(
    new Request(
      "https://example.test/api/financial-factor?symbol=APH&metric=ocf_ttm",
    ),
    f.env,
    f.clock,
  );
  const fumo = await handleFundamentals(
    new Request("https://example.test/api/fundamental-momentum?symbol=APH"),
    f.env,
  );
  assert.equal(factor.status, 409);
  assert.equal(fumo.status, 409);
  assert.deepEqual((await fumo.json()).rows, []);
  const operator = await fundamentalOperator(
    f.env,
    "/diagnostics/fundamentals/step",
    { symbol: "APH" },
    () => assert.fail("quarantine must prevent provider requests"),
    f.clock,
  );
  assert.equal(operator.status, 409);
  assert.equal(
    f.sql
      .prepare("SELECT count(*) n FROM fundamental_results WHERE symbol='APH'")
      .get().n,
    0,
  );
});

test("linked profile and price-hold markers commit atomically and recover without a duplicate request", async () => {
  const f = await prepared();
  f.fail(
    (sql, args) =>
      sql.includes("INSERT OR IGNORE INTO market_history_cache") &&
      args[0] === scope + ":quarantine:BE",
  );
  await step(f, f.body);
  assert.equal(f.current().state, "paused");
  assert.equal(f.calls.length, 0);
  assert.equal(f.current().consumed, 1);
  assert.equal(f.read(scope + ":quarantine:BE"), null);
  assert.equal(await readFundamentalQuarantine(f.env.DB, "BE"), null);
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
  assert.ok(f.read(scope + ":quarantine:BE"));
  assert.ok(await readFundamentalQuarantine(f.env.DB, "BE"));
  assert.equal(f.calls.length, 0);
  assert.equal(f.current().consumed, 1);
});
