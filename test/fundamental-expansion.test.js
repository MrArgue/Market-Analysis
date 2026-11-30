import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { milestone100Operator } from "../src/fundamental-expansion.js";
import {
  milestone100Members as members,
  milestone100Assets as assets,
  milestone100Spec as spec,
} from "../src/fundamental-expansion-manifest.js";
import { adjustedAssets } from "../src/fundamental-adjusted-data.js";
import {
  adjustedBasis,
  returnHistoryKey,
} from "../src/fundamental-return-basis.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
const time = Date.parse("2026-11-27T23:00:00Z"),
  clock = () => time,
  dates = ["2016-01-04", "2021-01-04", "2026-01-05"];
function fixture() {
  const sql = new DatabaseSync(":memory:");
  for (const name of [
    "0002_market_history.sql",
    "0003_fundamental_momentum.sql",
  ])
    sql.exec(
      readFileSync(new URL("../migrations/" + name, import.meta.url), "utf8"),
    );
  let physical = 1320000000,
    fail = null;
  const env = {
    FMP_API_KEY: "private-fixture-api-key",
    DB: {
      prepare(query) {
        const bound = (args = []) => ({
          bind: (...next) => bound(next),
          first: async () => {
            if (fail?.(query, args)) throw Error("injected");
            return sql.prepare(query).get(...args) ?? null;
          },
          all: async () => {
            if (fail?.(query, args)) throw Error("injected");
            return { results: sql.prepare(query).all(...args) };
          },
          run: async () => {
            if (fail?.(query, args)) throw Error("injected");
            const r = sql.prepare(query);
            if (/^SELECT/.test(query))
              return {
                results: r.all(...args),
                meta: { size_after: physical, rows_written: 0 },
              };
            return { ...r.run(...args), meta: { size_after: physical } };
          },
        });
        return bound();
      },
      batch: async (statements) => {
        sql.exec("BEGIN");
        try {
          for (const stmt of statements) await stmt.run();
          sql.exec("COMMIT");
        } catch (error) {
          sql.exec("ROLLBACK");
          throw error;
        }
      },
    },
  };
  const write = (key, data) =>
      sql
        .prepare("INSERT OR REPLACE INTO market_history_cache VALUES(?,?,?)")
        .run(key, JSON.stringify(data), time),
    read = (key) => {
      const row = sql
        .prepare("SELECT payload FROM market_history_cache WHERE cache_key=?")
        .get(key);
      return row ? JSON.parse(row.payload) : null;
    };
  for (const c of members.filter((c) => c.cached)) {
    sql
      .prepare("INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)")
      .run(
        c.representative,
        c.companyId,
        c.representative,
        c.sector,
        "fixture",
        new Date(time).toISOString(),
      );
    sql
      .prepare("INSERT INTO fundamental_ingestion VALUES(?,0,?,NULL,0)")
      .run(c.representative, new Date(time - 1000).toISOString());
    for (const kind of ["income", "balance", "cash", "metrics"])
      sql
        .prepare(
          "INSERT INTO fundamental_statements VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        )
        .run(
          c.representative,
          kind,
          8106,
          "2026-09-30",
          "2026-11-01",
          null,
          null,
          "2026-11-01",
          new Date(time).toISOString(),
          "fixture",
          "original",
          JSON.stringify({
            symbol: c.representative,
            cik: c.companyId,
            reportedCurrency: "USD",
            revenue: 100,
            returnOnInvestedCapital: 0.1,
          }),
        );
  }
  for (const symbol of assets) {
    const c = members.find((c) => c.representative === symbol),
      rows = dates.map((date) => [date, 10, 12, 9, 11, 100]);
    write("monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol), {
      rows,
      until: spec.priceCutoff,
      identity: c?.companyId ?? null,
    });
    if (adjustedAssets.includes(symbol))
      write(returnHistoryKey(symbol, "total"), {
        rows,
        until: spec.priceCutoff,
        identity: c?.companyId ?? null,
        basis: adjustedBasis,
      });
  }
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    const u = new URL(url),
      symbol = u.searchParams.get("symbol"),
      c = members.find((c) => c.representative === symbol);
    assert.equal(u.origin, "https://financialmodelingprep.com");
    assert.equal(options.redirect, "manual");
    assert.equal(u.searchParams.get("apikey"), env.FMP_API_KEY);
    if (u.pathname.endsWith("/dividend-adjusted"))
      return Response.json(
        dates
          .filter(
            (d) =>
              d >= u.searchParams.get("from") && d <= u.searchParams.get("to"),
          )
          .map((date) => ({
            symbol,
            date,
            adjOpen: 10,
            adjHigh: 12,
            adjLow: 9,
            adjClose: 11,
            volume: 100,
          })),
      );
    if (u.pathname.endsWith("/profile"))
      return Response.json([
        {
          symbol,
          cik: c.companyId,
          companyName: symbol,
          sector: c.sector,
          industry: "fixture",
        },
      ]);
    if (u.pathname.endsWith("/earnings"))
      return Response.json([{ symbol, date: "2026-11-01" }]);
    return Response.json(
      Array.from({ length: 5 }, (_, i) => {
        const q = 8102 + i,
          year = Math.floor(q / 4),
          quarter = (q % 4) + 1,
          date = new Date(Date.UTC(year, quarter * 3, 0))
            .toISOString()
            .slice(0, 10);
        return {
          symbol,
          cik: c.companyId,
          date,
          fiscalYear: year,
          period: "Q" + quarter,
          filingDate: new Date(Date.parse(date) + 35 * 86400000)
            .toISOString()
            .slice(0, 10),
          reportedCurrency: "USD",
          revenue: 100 + i,
          operatingIncome: 20,
          ebit: 22,
          netIncome: 15,
          incomeBeforeTax: 18,
          incomeTaxExpense: 3,
          interestExpense: 4,
          operatingCashFlow: 25,
          capitalExpenditure: -5,
          totalStockholdersEquity: 80,
          totalDebt: 20,
          cashAndCashEquivalents: 10,
          totalAssets: 200,
          returnOnInvestedCapital: 0.05,
        };
      }),
    );
  };
  return {
    sql,
    env,
    write,
    read,
    fetcher,
    calls: () => calls,
    physical: (n) => {
      physical = n;
    },
    fail: (f) => {
      fail = f;
    },
  };
}
async function start(f) {
  const r = await milestone100Operator(
    f.env,
    {
      confirm: true,
      action: "start",
      recoveryBookmark: "test-bookmark-20261127",
    },
    f.fetcher,
    clock,
  );
  const d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  return d.job;
}
async function step(f, job, action = "step", fetcher = f.fetcher) {
  const r = await milestone100Operator(
    f.env,
    { confirm: true, action, id: job.id },
    fetcher,
    clock,
  );
  return { r, d: await r.json() };
}
test("frozen plan reuses 59 sources and 61 adjusted series, runs exactly 399 provider attempts, then coverage with no extra requests", async () => {
  const f = fixture(),
    before = f.sql
      .prepare("SELECT * FROM fundamental_statements ORDER BY symbol,kind")
      .all();
  let job = await start(f);
  assert.equal(job.reusedCompanies.length, 59);
  assert.equal(job.reusedPrices.length, 61);
  assert.equal(job.projectedProviderAttempts, 399);
  assert.equal(job.workUnits, 440);
  assert.equal(job.recoveryBookmark, undefined);
  for (let n = 0; n < 600 && job.state !== "ready"; n++) {
    const { r, d } = await step(f, job);
    assert.equal(r.status, 200, JSON.stringify(d));
    job = d.job;
  }
  assert.equal(job.state, "ready");
  assert.equal(f.calls(), 399);
  assert.equal(f.read(spec.id + ":attempts"), 399);
  assert.equal(job.coverageCursor, 100);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fundamental_companies").get().n,
    100,
  );
  for (const old of before)
    assert.deepEqual(
      f.sql
        .prepare(
          "SELECT * FROM fundamental_statements WHERE symbol=? AND kind=? AND revision=?",
        )
        .get(old.symbol, old.kind, old.revision),
      old,
    );
  const coverage = f.read(spec.id + ":coverage:KMB");
  assert.equal(coverage.metrics.length, 30);
  assert.equal(Object.keys(coverage.models).length, 6);
  assert.equal((await step(f, job)).d.calls, 0);
  assert.equal(f.calls(), 399);
  assert.equal(
    f.read("fundamental-empirical-v1:sample-ingestion-budget"),
    null,
  );
  assert.equal(f.read("fundamental-empirical-v1:adjusted-attempts"), null);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM market_history_cache WHERE cache_key LIKE ?",
      )
      .get(spec.id + ":attempt:%").n,
    399,
  );
});
test("storage, backup confirmation and manifest bounds stop before provider calls", async () => {
  const f = fixture();
  f.physical(6100000000);
  assert.equal(
    (
      await milestone100Operator(
        f.env,
        { confirm: true, action: "start", recoveryBookmark: "test-bookmark" },
        f.fetcher,
        clock,
      )
    ).status,
    507,
  );
  f.physical(0);
  assert.equal(
    (
      await milestone100Operator(
        f.env,
        { confirm: true, action: "start", recoveryBookmark: "test-bookmark" },
        f.fetcher,
        clock,
      )
    ).status,
    503,
  );
  f.physical(1320000000);
  assert.equal(
    (
      await milestone100Operator(
        f.env,
        { confirm: true, action: "start" },
        f.fetcher,
        clock,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await milestone100Operator(
        f.env,
        {
          confirm: true,
          action: "start",
          recoveryBookmark: "test-bookmark",
          target: 1000,
        },
        f.fetcher,
        clock,
      )
    ).status,
    400,
  );
  assert.equal(f.calls(), 0);
});
test("hard ceiling and shared rate reservation cannot reset through repeated start or retry", async () => {
  const f = fixture(),
    job = await start(f);
  f.write(spec.id + ":attempts", 399);
  const a = await step(f, job);
  assert.ok(a.r.status >= 400);
  assert.equal(f.calls(), 0);
  assert.equal(f.read(spec.id + ":attempts"), 399);
  await start(f);
  assert.equal(f.read(spec.id + ":attempts"), 399);
  const g = fixture(),
    j = await start(g);
  g.write("monitor-v1:provider-budget", Array(550).fill(time));
  const b = await step(g, j);
  assert.ok(b.r.status >= 400);
  assert.equal(g.calls(), 0);
  assert.equal(g.read(spec.id + ":attempts"), null);
});
test("saved successful provider receipt survives downstream DB failure and replays without another call", async () => {
  const f = fixture(),
    job = await start(f);
  let once = true;
  f.fail((query) => {
    if (once && query.startsWith("INSERT INTO fundamental_companies")) {
      once = false;
      return true;
    }
    return false;
  });
  const a = await step(f, job);
  assert.ok(a.r.status >= 400);
  assert.equal(f.calls(), 1);
  f.fail(null);
  const b = await step(f, a.d.job, "retry");
  assert.equal(b.r.status, 200, JSON.stringify(b.d));
  assert.equal(f.calls(), 1);
  assert.equal(f.read(spec.id + ":attempts"), 1);
});
test("unknown company identifier pauses before source mutation and receipt remains original", async () => {
  const f = fixture(),
    job = await start(f);
  let calls = 0;
  const bad = async (url) => {
    calls++;
    const symbol = new URL(url).searchParams.get("symbol");
    return Response.json([
      { symbol, cik: "999999999", companyName: symbol, sector: "Industrials" },
    ]);
  };
  const result = await step(f, job, "step", bad);
  assert.ok(result.r.status >= 400);
  assert.match(result.d.error, /Conflicting company identifiers/);
  assert.equal(calls, 1);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fundamental_companies").get().n,
    59,
  );
  assert.equal(f.read(spec.id + ":attempt:1").rows[0].cik, "999999999");
});
test("leases, changed manifests and uncertain reserved attempts fail closed without provider calls", async () => {
  const f = fixture(),
    job = await start(f);
  f.sql
    .prepare(
      "UPDATE market_history_cache SET payload=?,fetched_at=? WHERE cache_key=?",
    )
    .run("other-owner", time + 60000, spec.id + ":lease");
  assert.equal((await step(f, job)).r.status, 409);
  f.sql
    .prepare("UPDATE market_history_cache SET fetched_at=0 WHERE cache_key=?")
    .run(spec.id + ":lease");
  const saved = f.read(spec.id + ":job");
  saved.manifestHash = "changed";
  f.write(spec.id + ":job", saved);
  assert.match((await step(f, job)).d.error, /version changed/);
  const g = fixture(),
    next = await start(g);
  const symbol = g.read(spec.id + ":job").work[0].symbol;
  g.write(spec.id + ":unit:financial:" + symbol + ":profile", {
    state: "reserved",
    attempt: 1,
  });
  g.write(spec.id + ":attempts", 1);
  assert.match((await step(g, next)).d.error, /uncertain/);
  assert.equal(g.calls(), 0);
  assert.equal(g.read(spec.id + ":attempts"), 1);
  assert.equal(f.calls(), 0);
});

test("frozen adjusted calendar survives a rolling monitor refresh and replays checked price receipts", async () => {
  const f = fixture(),
    job = await start(f),
    saved = f.read(spec.id + ":job");
  saved.cursor = saved.work.findIndex(
    (u) => u.type === "price" && u.symbol === "AAPL" && u.window === 0,
  );
  assert.ok(saved.cursor >= 0);
  f.write(spec.id + ":job", saved);
  const moving = f.read("monitor-v1:history:^GSPC");
  moving.rows = moving.rows.filter((r) => r[0] > dates[0]);
  f.write("monitor-v1:history:^GSPC", moving);
  const a = await step(f, job);
  assert.equal(a.r.status, 200, JSON.stringify(a.d));
  assert.equal(f.calls(), 1);
  const original = f.read(spec.id + ":attempt:1");
  saved.cursor = a.d.job.cursor - 1;
  f.write(spec.id + ":job", saved);
  const b = await step(f, job);
  assert.equal(b.r.status, 200, JSON.stringify(b.d));
  assert.equal(f.calls(), 1);
  assert.deepEqual(f.read(spec.id + ":attempt:1"), original);
  assert.deepEqual(f.read("monitor-v1:history:^GSPC"), moving);
});

test("native diagnostics authentication, origin and method gates protect new operator and public reads never ingest", async () => {
  const f = fixture();
  let calls = 0;
  const fetcher = async () => {
      calls++;
      throw Error("not authorized");
    },
    denied = createDiagnosticsHandler({
      authenticate: async () => ({ status: 403, error: "denied" }),
      fetchImpl: fetcher,
    }),
    authorized = createDiagnosticsHandler({
      authenticate: async () => ({ status: 200 }),
      fetchImpl: fetcher,
    });
  const request = (method = "GET", origin = "https://example.test") =>
    new Request("https://example.test/diagnostics/milestone-100", {
      method,
      headers: { Origin: origin, "Content-Type": "application/json" },
      ...(method === "GET"
        ? {}
        : {
            body: JSON.stringify({
              confirm: true,
              action: "start",
              recoveryBookmark: "test-bookmark",
            }),
          }),
    });
  assert.equal((await denied(request(), f.env)).status, 403);
  assert.equal(
    (await authorized(request("POST", "https://bad.test"), f.env)).status,
    403,
  );
  const status = await authorized(request(), f.env);
  assert.equal(status.status, 200);
  assert.equal((await status.json()).job, null);
  assert.equal(calls, 0);
  const script = await authorized(
    new Request("https://example.test/diagnostics/client.js"),
    f.env,
  );
  const text = await script.text();
  assert.doesNotThrow(() => new Function(text));
});
