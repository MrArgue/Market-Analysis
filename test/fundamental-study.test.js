import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  modelSignals,
  studySpec,
  eligibleSignal,
  returnOutcomes,
  monthAnniversary,
  monthlyFormations,
  formObservations,
  studyPanel,
  ranks,
  spearman,
  hacMean,
  modelComparisons,
} from "../src/fundamental-study-math.js";
import { analyzeStudy, observationsCsv } from "../src/fundamental-study.js";
import { stratifiedSample } from "../src/fundamental-study-sample.js";
import { researchIdentity } from "../src/fundamental-study-identities.js";
import {
  cacheStore,
  studyOperator,
  handleFundamentalStudy,
  handleFrozenModels,
  sampleIngestionOperator,
} from "../src/fundamental-study-data.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
import { sectorEtfs } from "../src/sectors.js";

function fixture(n = 65) {
  return Array.from({ length: n }, (_, i) => {
    const common = {
      fiscal_quarter: 1990 * 4 + i,
      period_end: new Date(Date.UTC(1990, 3 * i + 3, 0))
        .toISOString()
        .slice(0, 10),
      available_date: new Date(Date.UTC(1990, 3 * i + 3, 20))
        .toISOString()
        .slice(0, 10),
      observed_at: "2026-11-01",
    };
    return Object.entries({
      income: {
        revenue: 1000 + i * i,
        operatingIncome: 150 + (i * i) / 3,
        ebit: 170 + (i * i) / 4,
        verifiedInterestExpense: 30 - i / 10,
        incomeBeforeTax: 120 + (i * i) / 4,
        incomeTaxExpense: 25 + (i * i) / 20,
        netIncome: 95 + (i * i) / 5,
      },
      cash: { operatingCashFlow: 70 + (i * i) / 8 },
      balance: {
        totalStockholdersEquity: 500 + i * 4,
        totalDebt: 100,
        cashAndCashEquivalents: 30,
      },
      metrics: { returnOnInvestedCapital: 0.01 + (i * i) / 100000 },
    }).map(([kind, payload]) => ({ ...common, kind, payload }));
  }).flat();
}
const emptyComponents = () =>
  Object.fromEntries(
    ["roic", "interest", "revenue", "cash", "margin"].map((k) => [
      k,
      { z: 1, capped: 1, flags: [] },
    ]),
  );
function obs(companyId, score, formation = "2021-01-29", value = 2) {
  return {
    model: "A",
    companyId: String(companyId),
    symbol: "T" + companyId,
    sector: "Industrials",
    formation,
    score,
    matched: true,
    regime: score > 0 ? "positive-rising" : "negative-falling",
    components: emptyComponents(),
    returns: Object.fromEntries(
      [1, 3, 6, 12].map((h) => [
        h,
        { absolute: value, market: value - 1, sector: value - 0.5 },
      ]),
    ),
  };
}
function database() {
  const sql = new DatabaseSync(":memory:");
  for (const name of [
    "0002_market_history.sql",
    "0003_fundamental_momentum.sql",
  ])
    sql.exec(
      readFileSync(new URL("../migrations/" + name, import.meta.url), "utf8"),
    );
  const DB = {
    prepare: (query) => ({
      bind: (...args) => ({
        first: async () => sql.prepare(query).get(...args),
        all: async () => ({ results: sql.prepare(query).all(...args) }),
        run: async () => sql.prepare(query).run(...args),
      }),
    }),
    batch: async (statements) => {
      sql.exec("BEGIN");
      try {
        for (const s of statements) await s.run();
        sql.exec("COMMIT");
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return { sql, DB };
}

test("six frozen models, caps, minimum four components including uncapped, future append invariance", () => {
  const source = fixture(),
    a = modelSignals(source),
    b = modelSignals(fixture(69));
  assert.deepEqual(
    studySpec.models.map((m) => [m.id, m.years, m.cap]),
    [
      ["A", 20, 2],
      ["B", 20, 2],
      ["C", 10, 2],
      ["D", 5, 2],
      ["E", 10, 3],
      ["F", 10, null],
    ],
  );
  for (const m of studySpec.models) {
    assert.deepEqual(b[m.id].slice(0, 65), a[m.id]);
    assert.ok(a[m.id].some((r) => r.score !== null));
    for (const r of a[m.id]) {
      if (r.validComponents < 4) {
        assert.equal(r.score, null);
        assert.equal(r.uncapped, null);
      }
      assert.equal(r.robust, r.score);
      assert.equal(r.normalization.cap, m.cap);
      if (r.score !== null && m.cap !== null)
        assert.ok(Math.abs(r.score) <= m.cap);
    }
  }
  const sparse = source.filter((r) => !["cash", "balance"].includes(r.kind));
  for (const rows of Object.values(modelSignals(sparse)))
    for (const r of rows)
      if (r.validComponents < 4) assert.equal(r.score, null);
  for (const rows of Object.values(modelSignals(source, { financial: true })))
    assert.ok(rows.every((r) => r.score === null));
});

test("eligibility uses availability and execution session, never falls back past latest unscorable quarter", () => {
  const rows = [
    {
      fiscalQuarter: 1,
      available: "2021-01-10",
      eligibleSession: "2021-01-11",
      score: 1,
    },
    {
      fiscalQuarter: 2,
      available: "2021-02-01",
      eligibleSession: "2021-02-02",
      score: null,
    },
  ];
  assert.equal(
    eligibleSignal(rows, "2021-01-29", "2021-02-01").fiscalQuarter,
    1,
  );
  assert.equal(eligibleSignal(rows, "2021-02-26", "2021-03-01").score, null);
  assert.equal(eligibleSignal(rows, "2021-01-09", "2021-01-11"), null);
});

test("forward returns use common next-session opens and calendar anniversaries, require full paths", () => {
  const market = [];
  for (
    let d = new Date("2021-01-01T12:00:00Z");
    d < new Date("2022-04-01");
    d.setUTCDate(d.getUTCDate() + 1)
  )
    if (d.getUTCDay() % 6 !== 0)
      market.push({
        date: d.toISOString().slice(0, 10),
        open: 100 + market.length,
      });
  const stock = market.map((r) => ({ ...r, open: r.open * 2 })),
    sector = market.map((r) => ({ ...r, open: 100 }));
  const r = returnOutcomes(stock, sector, market, "2021-01-29", "2022-04-01");
  assert.equal(r[1].entry, "2021-02-01");
  assert.equal(r[1].exit, "2021-03-01");
  assert.equal(r[12].exit, "2022-02-01");
  assert.equal(r[3].market, 0);
  assert.equal(r[3].sector, r[3].absolute);
  assert.equal(
    returnOutcomes(
      stock.filter((r) => r.date !== "2021-02-05"),
      sector,
      market,
      "2021-01-29",
      "2022-04-01",
    )[1].absolute,
    null,
  );
  assert.equal(
    returnOutcomes(stock, [], market, "2021-01-29", "2022-04-01")[1].sector,
    null,
  );
  assert.equal(
    returnOutcomes(stock, sector, market, "2021-01-29", "2021-03-01")[1]
      .absolute,
    null,
  );
  assert.equal(
    returnOutcomes(stock, sector, market, "2021-01-30", "2022-04-01")[1].entry,
    null,
  );
  assert.equal(monthAnniversary("2020-01-31", 1), "2020-02-29");
  assert.equal(monthAnniversary("2021-01-31", 1), "2021-02-28");
  assert.deepEqual(
    monthlyFormations(
      market.map((r) => r.date),
      "2021-03-12",
    ),
    ["2021-01-29", "2021-02-26"],
  );
});

test("regime delta is previous fiscal quarter rather than previous monthly observation", () => {
  const row = (q, s, a) => ({
    fiscalQuarter: q,
    score: s,
    available: a,
    eligibleSession: a,
    components: emptyComponents(),
    validComponents: 5,
    periodEnd: "2020-12-31",
  });
  const signals = Object.fromEntries(
    studySpec.models.map((m) => [
      m.id,
      [row(1, 1, "2021-01-01"), row(2, 2, "2021-01-20")],
    ]),
  );
  const dates = [
    "2021-01-29",
    "2021-02-01",
    "2021-02-26",
    "2021-03-01",
    "2021-03-31",
    "2021-04-01",
  ].map((date) => ({ date, open: 100 }));
  const rows = formObservations(
    { symbol: "T", companyId: "1", sector: "Industrials", signals },
    { "^GSPC": dates, T: dates, XLI: dates },
    "2021-04-02",
  );
  assert.ok(rows.every((r) => r.delta === 1 && r.regime === "positive-rising"));
  signals.A[0].fiscalQuarter = -1;
  assert.equal(
    formObservations(
      { symbol: "T", companyId: "1", sector: "Industrials", signals },
      { "^GSPC": dates, T: dates, XLI: dates },
      "2021-04-02",
    )[0].delta,
    null,
  );
});

test("matched cohorts, missing outcomes, component LOO minimum, tied ranks and quintile thresholds", () => {
  const rows = Array.from({ length: 20 }, (_, i) => obs(i, i - 10));
  rows[0].matched = false;
  assert.equal(studyPanel(rows).overall.observations, 19);
  assert.ok(studyPanel(rows).quintileLimitation);
  rows[0].matched = true;
  const complete = studyPanel(rows);
  assert.equal(
    complete.buckets.reduce((s, b) => s + b.observations, 0),
    20,
  );
  assert.equal(complete.components[0].leaveOneOut.coverage, 20);
  rows[0].returns[3].sector = null;
  assert.equal(studyPanel(rows).overall.observations, 0);
  assert.equal(studyPanel(rows).coverage.availableCaseOutcomes, 19);
  rows[0].returns[3].sector = 2;
  rows[0].components.margin.z = null;
  rows[0].components.margin.capped = null;
  assert.equal(
    studyPanel(rows).components.find((c) => c.component === "roic").leaveOneOut
      .coverage,
    19,
  );
  assert.ok(studyPanel(rows, { bins: 10 }).quintileLimitation);
  assert.deepEqual(ranks([2, 1, 2, 3]), [2.5, 1, 2.5, 4]);
  assert.equal(spearman([1, 1, 3], [2, 2, 4]), 1);
});

test("turnover depends on ex-ante signals and does not bridge missing formation months", () => {
  const a = Array.from({ length: 20 }, (_, i) => obs(i, i, "2021-01-29")),
    b = Array.from({ length: 20 }, (_, i) =>
      obs(i, 20 - i, "2021-02-26", null),
    );
  const p = studyPanel([...a, ...b]);
  assert.equal(p.turnover.panels.length, 1);
  assert.equal(p.turnover.topBucketMean, 1);
  for (const r of b) r.formation = "2021-03-31";
  assert.equal(studyPanel([...a, ...b]).turnover.panels.length, 0);
});

test("overlap-aware HAC uses calendar gaps and suppresses pilot significance", () => {
  const values = Array.from(
    { length: 72 },
    (_, i) => Math.sin(i / 8) + i / 100,
  );
  assert.equal(hacMean(values, 12, 7).eligible, false);
  const a = hacMean(values, 12, 25);
  assert.equal(a.eligible, true);
  assert.equal(a.lag, 12);
  const dated = values.map((value, i) => ({
    formation: new Date(Date.UTC(2000, 2 * i, 1)).toISOString().slice(0, 10),
    value,
  }));
  assert.notEqual(hacMean(dated, 12, 25).standardError, a.standardError);
});

test("stable identity bridges are explicit; sample ignores outcomes and input order", async () => {
  assert.equal(
    researchIdentity("XOM", ["000034088", "2115436"]).companyId,
    "34088",
  );
  assert.throws(() => researchIdentity("OTHER", ["1", "2"]));
  const members = Object.keys(sectorEtfs)
    .filter((s) => s !== "Financials")
    .flatMap((sector, j) =>
      Array.from({ length: 7 }, (_, i) => ({
        symbol: "T" + j + "X" + i,
        cik: String(100 + j * 10 + i),
        name: "Test",
        sector,
        return: 999,
      })),
    );
  const a = await stratifiedSample(members),
    b = await stratifiedSample(
      [...members].reverse().map((r) => ({ ...r, return: -100 })),
    );
  assert.deepEqual(a.selected, b.selected);
  assert.equal(a.selected.length, 50);
  assert.equal(new Set(a.selected.map((s) => s.companyId)).size, 50);
});

test("public research never builds or fetches, validates controls and requires explicit price basis", async () => {
  const { DB, sql } = database();
  const req = (query) =>
    new Request("https://example.test/api/fundamental-study" + query);
  assert.equal(
    (await (await handleFundamentalStudy(req(""), { DB })).json()).state,
    "not-loaded",
  );
  assert.equal(
    sql.prepare("SELECT count(*) n FROM market_history_cache").get().n,
    0,
  );
  assert.equal(
    (await handleFundamentalStudy(req("?model=Z"), { DB })).status,
    400,
  );
  assert.equal(
    (
      await handleFundamentalStudy(
        new Request(req("").url, { method: "POST" }),
        { DB },
      )
    ).status,
    405,
  );
  assert.throws(
    () => analyzeStudy({ companies: [], prices: {}, asOf: "2026-11-20" }),
    /basis/,
  );
  assert.equal(
    (
      await handleFrozenModels(
        new Request("https://example.test/?symbol=OTHER"),
        { DB },
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await sampleIngestionOperator({ DB }, { symbol: "AAPL" }, () => {
        throw Error("No provider calls");
      })
    ).status,
    400,
  );
});

test("protected research operator retains authentication, origin and explicit confirmation checks", async () => {
  const anonymous = createDiagnosticsHandler({
    authenticate: async () => ({ status: 403, error: "Denied" }),
  });
  for (const path of ["build", "ingest"])
    assert.equal(
      (
        await anonymous(
          new Request(
            "https://example.test/diagnostics/fundamental-study/" + path,
            { method: "POST" },
          ),
          {},
          {},
        )
      ).status,
      403,
    );
  const authorized = createDiagnosticsHandler({
    authenticate: async () => ({ status: 200 }),
  });
  assert.equal(
    (
      await authorized(
        new Request(
          "https://example.test/diagnostics/fundamental-study/build",
          { method: "POST" },
        ),
        {},
        {},
      )
    ).status,
    403,
  );
});

test("cache-only build is resumable, leases isolate jobs and previous report remains readable", async () => {
  const { DB } = database(),
    store = cacheStore(DB),
    prefix = studySpec.id + ":";
  await store.write("monitor-v1:history:^GSPC", {
    until: "2026-11-20",
    rows: [
      ["2026-10-30", 100, 101, 99, 100, 1],
      ["2026-11-02", 100, 101, 99, 100, 1],
    ],
  });
  await store.write(
    "monitor-v1:members:iwb:" + new Date().toISOString().slice(0, 7),
    {
      members: [
        { symbol: "AAPL", sector: "Information Technology", cik: "320193" },
      ],
    },
  );
  const start = await (await studyOperator({ DB }, { action: "start" })).json();
  assert.equal(start.calls, 0);
  assert.ok(start.id);
  assert.equal(
    (await (await studyOperator({ DB }, { action: "start" })).json()).id,
    start.id,
  );
  assert.equal(
    (await studyOperator({ DB }, { action: "step", id: "wrong" })).status,
    409,
  );
  const step = await (
    await studyOperator({ DB }, { action: "step", id: start.id })
  ).json();
  assert.equal(step.errors.length, 1);
  await store.write(prefix + "report:pilot", {
    id: "previous",
    state: "ready",
  });
  await store.write(prefix + "lease:pilot", "someone");
  await DB.prepare(
    "UPDATE market_history_cache SET fetched_at=? WHERE cache_key=?",
  )
    .bind(Date.now() + 120000, prefix + "lease:pilot")
    .run();
  assert.equal(
    (await studyOperator({ DB }, { action: "step", id: start.id })).status,
    409,
  );
  assert.equal((await store.read(prefix + "report:pilot")).data.id, "previous");
  await assert.rejects(
    () => store.write("too-large", "x".repeat(1600001)),
    /too large/,
  );
});

test("sample ingestion counts actual attempts, shares monitor rate limits and honors Retry-After", async () => {
  const { DB, sql } = database(),
    store = cacheStore(DB),
    env = { DB, FMP_API_KEY: "local-test-only" },
    budget = studySpec.id + ":sample-ingestion-budget";
  let calls = 0;
  const provider = async () => {
    calls++;
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "45" },
    });
  };
  await sampleIngestionOperator(env, { symbol: "IRDM" }, provider);
  assert.equal(calls, 1);
  assert.equal((await store.read(budget)).data, 1);
  assert.ok(
    (await store.read("monitor-v1:provider-hold")).data.until > Date.now(),
  );
  await sampleIngestionOperator(env, { symbol: "CMCSA" }, provider);
  assert.equal(calls, 1);
  assert.equal((await store.read(budget)).data, 1);
  await store.write("monitor-v1:provider-hold", { until: 0 });
  await store.write(budget, 300);
  await sampleIngestionOperator(env, { symbol: "SPOT" }, provider);
  assert.equal(calls, 1);
  assert.equal((await store.read(budget)).data, 300);
  await store.write(budget, 0);
  await store.write("monitor-v1:provider-budget", Array(550).fill(Date.now()));
  await sampleIngestionOperator(env, { symbol: "APP" }, provider);
  assert.equal(calls, 1);
  assert.equal((await store.read(budget)).data, 0);
  sql
    .prepare("UPDATE fundamental_ingestion SET completed_at=? WHERE symbol=?")
    .run(new Date().toISOString(), "IRDM");
  assert.equal(
    (
      await (
        await sampleIngestionOperator(env, { symbol: "IRDM" }, provider)
      ).json()
    ).calls,
    0,
  );
  assert.equal((await store.read(budget)).data, 0);
});

test("stored study publishes after all partitions and exports real intermediate fields without provider calls", async () => {
  const { DB, sql } = database(),
    store = cacheStore(DB),
    prefix = studySpec.id + ":";
  sql
    .prepare("INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)")
    .run(
      "AAPL",
      "320193",
      "Fixture",
      "Information Technology",
      "Software",
      "2026-01-01",
    );
  for (const r of fixture())
    sql
      .prepare(
        "INSERT INTO fundamental_statements VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      )
      .run(
        "AAPL",
        r.kind,
        r.fiscal_quarter,
        r.period_end,
        r.available_date,
        null,
        null,
        r.available_date,
        r.observed_at,
        "fixture",
        "revision",
        JSON.stringify(r.payload),
      );
  for (const symbol of ["AAPL", "XLK", "^GSPC"])
    await store.write("monitor-v1:history:" + symbol, {
      until: "2026-11-20",
      identity: symbol === "AAPL" ? "320193" : null,
      rows: [
        ["2021-01-29", 100, 101, 99, 100, 1],
        ["2021-02-01", 100, 101, 99, 100, 1],
        ["2021-03-01", 110, 111, 109, 110, 1],
      ],
    });
  await store.write(
    "monitor-v1:members:iwb:" + new Date().toISOString().slice(0, 7),
    {
      members: [
        { symbol: "AAPL", sector: "Information Technology", cik: "320193" },
      ],
    },
  );
  let state = await (await studyOperator({ DB }, { action: "start" })).json();
  const id = state.id;
  for (let i = 0; i < 70 && state.state !== "ready"; i++) {
    const response = await studyOperator({ DB }, { action: "step", id });
    assert.equal(response.status, 200);
    state = await response.json();
  }
  assert.equal(state.state, "ready");
  const get = (format) =>
    handleFundamentalStudy(
      new Request("https://example.test/api?format=" + format),
      { DB },
    );
  assert.equal((await (await get("json")).json()).coverage.length, 1);
  for (const [format, header] of [
    ["observations-csv", "eligibleSession"],
    ["results-csv", "hacEligible"],
    ["quality-csv", "zeroInterest"],
    ["signals-csv", "roic.normalizationStart"],
    ["exclusions-csv", "includedOutcomes"],
  ]) {
    const r = await get(format);
    assert.equal(r.status, 200);
    assert.match(await r.text(), new RegExp(header));
  }
  const before = sql
    .prepare("SELECT count(*) n FROM market_history_cache")
    .get().n;
  await get("json");
  assert.equal(
    sql.prepare("SELECT count(*) n FROM market_history_cache").get().n,
    before,
  );
  assert.equal(
    (await (await studyOperator({ DB }, { action: "start" })).json()).id,
    id,
  );
});

test("later-known revisions cannot rewrite earlier signals in any frozen ROIC/window model", () => {
  const source = fixture(65),
    before = modelSignals(source),
    revision = {
      ...source[80],
      available_date: "2027-01-01",
      observed_at: "2027-02-01",
      payload: { ...source[80].payload, revenue: 99999999 },
    };
  assert.deepEqual(modelSignals([...source, revision]), before);
  assert.throws(
    () =>
      analyzeStudy({
        priceBasis: "verified-split-and-dividend-adjusted",
        companies: [],
        prices: { T: [] },
        asOf: "2026-11-20",
      }),
    /evidence/,
  );
  assert.throws(
    () =>
      analyzeStudy({
        priceBasis: "vendor-split-adjusted-price-only",
        priceBasisBySymbol: { T: "unadjusted" },
        companies: [],
        prices: { T: [] },
        asOf: "2026-11-20",
      }),
    /Mixed/,
  );
});

test("company sensitivity reranks fixed matched cohorts, preserves formation sizes and conservative inference", () => {
  const rows = Array.from({ length: 25 }, (_, i) =>
    obs(i, i - 12, "2021-01-29", i === 24 ? 100 : i / 10),
  );
  const panel = studyPanel(rows);
  assert.equal(panel.formationGroups[0].eligible, 25);
  assert.equal(panel.companySensitivity.length, 25);
  const excluded = panel.companySensitivity.find(
    (r) => r.excludedCompanyId === "24",
  );
  assert.equal(excluded.remainingCompanies, 24);
  assert.notEqual(excluded.signSpread, panel.positiveMinusNegative.mean);
  const p = hacMean(
    Array.from({ length: 72 }, (_, i) => Math.sin(i / 5) + 0.5),
    3,
    25,
  );
  assert.ok(p.pBonferroni >= p.pApproximate);
  assert.equal(p.bonferroniFamily, 216);
  assert.match(studySpec.periodLabels.holdout, /Exploratory/);
});

test("fixed adjustment probes are bounded, cached and never expose credentials", async () => {
  const { priceAdjustmentProbe } =
    await import("../src/fundamental-price-probe.js");
  const { DB } = database();
  let calls = 0;
  const env = { DB, FMP_API_KEY: "fixture-secret" },
    fetchImpl = async () => {
      calls++;
      return Response.json([
        { symbol: "AAPL", date: "2020-01-02", adjOpen: 50, adjClose: 51 },
      ]);
    };
  assert.equal(
    (await priceAdjustmentProbe(env, { symbol: "OTHER" }, fetchImpl)).status,
    400,
  );
  const first = await (
    await priceAdjustmentProbe(env, { symbol: "AAPL" }, fetchImpl)
  ).json();
  assert.equal(first.adjustedOpenCoverage, 1);
  assert.equal(first.calls, 1);
  assert.equal(
    (
      await (
        await priceAdjustmentProbe(env, { symbol: "AAPL" }, fetchImpl)
      ).json()
    ).calls,
    0,
  );
  assert.equal(calls, 1);
  assert.doesNotMatch(JSON.stringify(first), /fixture-secret/);
});

test("diagnostics scripts compile with bounded batch controls and no automatic ingestion on page load", async () => {
  const handler = createDiagnosticsHandler({
      authenticate: async () => ({ status: 200 }),
    }),
    r = await handler(
      new Request("https://example.test/diagnostics/client.js"),
      {},
      {},
    ),
    script = await r.text();
  assert.doesNotThrow(() => new Function(script));
  assert.match(script, /step<8/);
  assert.match(script, /if\(running\)return/);
});

test("adjusted-history loader freezes 61 assets, resumes 183 bounded windows, preserves original caches", async () => {
  const { adjustedHistoryOperator, adjustedAssets } =
    await import("../src/fundamental-adjusted-data.js");
  const { DB } = database(),
    store = cacheStore(DB),
    env = { DB, FMP_API_KEY: "fixture-secret" };
  assert.equal(adjustedAssets.length, 61);
  const rows = [
    ["2016-01-04", 100, 101, 99, 100, 1],
    ["2021-01-04", 100, 101, 99, 100, 1],
    ["2026-01-05", 100, 101, 99, 100, 1],
  ];
  for (const symbol of [...adjustedAssets, "^GSPC"])
    await store.write("monitor-v1:history:" + symbol, {
      until: "2026-11-20",
      identity: "123",
      rows,
    });
  for (const symbol of ["AAPL", "XLK", "SPY"])
    await store.write("fundamental-empirical-v1:price-probe:" + symbol, {
      http: 200,
      rows: 1,
      adjustedOpenCoverage: 1,
    });
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    const q = new URL(url).searchParams,
      from = q.get("from");
    const date =
      from === "2015-11-20"
        ? "2016-01-04"
        : from === "2020-11-20"
          ? "2021-01-04"
          : "2026-01-05";
    return Response.json([
      {
        symbol: q.get("symbol"),
        date,
        adjOpen: 50,
        adjHigh: 51,
        adjLow: 49,
        adjClose: 50,
        volume: 1,
      },
    ]);
  };
  const start = await (
    await adjustedHistoryOperator(env, { action: "start" }, fetchImpl)
  ).json();
  assert.equal(start.total, 183);
  assert.equal(
    (
      await adjustedHistoryOperator(
        env,
        { action: "step", id: "other" },
        fetchImpl,
      )
    ).status,
    409,
  );
  for (let i = 0; i < 183; i++) {
    const response = await adjustedHistoryOperator(
      env,
      { action: "step", id: start.id },
      fetchImpl,
    );
    assert.equal(response.status, 200);
  }
  assert.equal(calls, 183);
  assert.equal(
    (await store.read("fundamental-empirical-v1:adjusted-attempts")).data,
    183,
  );
  assert.equal(
    (
      await (
        await adjustedHistoryOperator(env, { action: "start" }, fetchImpl)
      ).json()
    ).state,
    "ready",
  );
  assert.equal(
    (await store.read("monitor-v1:history:SPY")).data.rows[0][1],
    100,
  );
  assert.equal(
    (await store.read("fundamental-empirical-v1:adjusted-history:SPY")).data
      .rows[0][1],
    50,
  );
  assert.equal(
    (
      await studyOperator(env, {
        action: "restart",
        dataset: "pilot",
        priceMode: "total",
      })
    ).status,
    400,
  );
});

test("pre-listing financial history does not make a stock investable at an earlier formation", () => {
  const row = {
    fiscalQuarter: 1,
    score: 1,
    available: "2020-01-01",
    eligibleSession: "2020-01-02",
    components: emptyComponents(),
    validComponents: 5,
    periodEnd: "2019-12-31",
  };
  const signals = Object.fromEntries(
    studySpec.models.map((m) => [m.id, [row]]),
  );
  const calendar = ["2021-01-29", "2021-02-01", "2021-02-26", "2021-03-01"].map(
    (date) => ({ date, open: 100 }),
  );
  const rows = formObservations(
    { symbol: "IPO", companyId: "1", sector: "Industrials", signals },
    { "^GSPC": calendar, XLI: calendar, IPO: calendar.slice(1) },
    "2021-03-02",
  );
  assert.equal(rows.find((r) => r.formation === "2021-01-29").score, null);
  assert.equal(rows.find((r) => r.formation === "2021-02-26").score, 1);
});

test("research CSV identifies SPY adjusted returns and the exploratory period explicitly", () => {
  const csv = observationsCsv([obs(1, 1)], {
    priceBasis: "verified-split-and-dividend-adjusted",
    asOf: "2026-11-20",
    marketProxy: "SPY",
  });
  assert.match(csv, /"marketProxy"/);
  assert.match(csv, /"SPY"/);
  assert.match(csv, /Exploratory 2021-2025/);
});

test("stored sample company views are read-only while ordinary ingestion retains the pilot whitelist", async () => {
  const { handleFundamentals, fundamentalOperator } =
    await import("../src/fundamental-data.js");
  const { DB, sql } = database();
  sql
    .prepare("INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)")
    .run("CNC", "123", "Fixture", "Health Care", "Services", "2026-11-27");
  assert.equal(
    (
      await handleFundamentals(
        new Request("https://example.test/?symbol=CNC&format=audit-csv"),
        { DB },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await handleFrozenModels(
        new Request("https://example.test/?symbol=CNC"),
        { DB },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await fundamentalOperator(
        { DB, FMP_API_KEY: "fixture" },
        "/diagnostics/fundamentals/step",
        { symbol: "CNC" },
        () => {
          throw Error("No provider calls");
        },
      )
    ).status,
    400,
  );
  assert.equal(
    sql.prepare("SELECT count(*) n FROM fundamental_ingestion").get().n,
    0,
  );
});
