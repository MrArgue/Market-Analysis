import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  ingestionMembers as defaultMembers,
  ingestionAssets as defaultAssets,
  ingestionSpec as defaultSpec,
} from "../src/ingestion-manifest.js";
import {
  returnHistoryKey,
  adjustedBasis,
} from "../src/fundamental-return-basis.js";
export function fixture(options = {}) {
  const members = options.manifest?.members ?? defaultMembers;
  const assets = options.manifest?.assets ?? defaultAssets;
  const spec = options.manifest?.spec ?? defaultSpec;
  const reused = options.reused ?? 100;
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys=ON");
  for (const f of [
    "0002_market_history.sql",
    "0003_fundamental_momentum.sql",
    "0004_ingestion_jobs.sql",
  ])
    sql.exec(
      readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"),
    );
  let time = Date.parse("2026-11-30T22:00:00Z"),
    failure = null,
    physical = 1433796608,
    queries = 0;
  const queue = [],
    calls = [];
  const env = {
    FMP_API_KEY: "fixture-key-never-log",
    INGESTION_ENABLED: "approved-v1",
    INGESTION_QUEUE: {
      send: async (body) => {
        queue.push(body);
      },
    },
    DB: {
      prepare(query) {
        const bound = (args = []) => ({
          bind: (...a) => bound(a),
          first: async () => {
            queries++;
            if (failure?.(query, args)) throw Error("injected private failure");
            return sql.prepare(query).get(...args) ?? null;
          },
          all: async () => {
            queries++;
            if (failure?.(query, args)) throw Error("injected private failure");
            return { results: sql.prepare(query).all(...args) };
          },
          run: async () => {
            queries++;
            if (failure?.(query, args)) throw Error("injected private failure");
            return /^SELECT/.test(query)
              ? {
                  results: sql.prepare(query).all(...args),
                  meta: { size_after: physical },
                }
              : {
                  ...sql.prepare(query).run(...args),
                  meta: { size_after: physical },
                };
          },
        });
        return bound();
      },
      async batch(statements) {
        sql.exec("BEGIN");
        try {
          const results = [];
          for (const s of statements) results.push(await s.run());
          sql.exec("COMMIT");
          return results;
        } catch (e) {
          sql.exec("ROLLBACK");
          throw e;
        }
      },
    },
  };
  const write = (k, d) =>
    sql
      .prepare("INSERT OR REPLACE INTO market_history_cache VALUES(?,?,?)")
      .run(k, JSON.stringify(d), time);
  const read = (k) => {
    const r = sql
      .prepare("SELECT payload FROM market_history_cache WHERE cache_key=?")
      .get(k);
    return r ? JSON.parse(r.payload) : null;
  };
  write("fundamental-milestone-100-v1:job", { state: "ready", attempts: 399 });
  const dates = ["2016-01-04", "2021-01-04", "2026-01-05"];
  for (const c of members.slice(0, reused)) {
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
      .run(c.representative, new Date(time).toISOString());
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
            reportedCurrency: "USD",
            revenue: 100,
          }),
        );
  }
  for (const symbol of assets) {
    const c = members.find((c) => c.representative === symbol),
      rows = dates
        .filter((d) => symbol !== "SAIL" || d >= "2025-02-13")
        .map((d) => [d, 10, 12, 9, 11, 100]),
      data = {
        rows,
        until: spec.priceCutoff,
        identity: c?.companyId ?? null,
        basis: adjustedBasis,
      };
    write("monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol), data);
    if (!c || members.indexOf(c) < reused)
      write(returnHistoryKey(symbol, "total"), data);
  }
  const fetcher = async (url, options) => {
    const u = new URL(url),
      symbol = u.searchParams.get("symbol"),
      c = members.find((c) => c.representative === symbol);
    calls.push([u.pathname, symbol, u.searchParams.get("from")]);
    if (u.pathname.endsWith("/dividend-adjusted"))
      return Response.json(
        dates
          .filter((d) => symbol !== "SAIL" || d >= "2025-02-13")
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
    return Response.json([
      {
        symbol,
        cik: c.companyId,
        date: "2026-09-30",
        fiscalYear: 2026,
        period: "Q3",
        filingDate: "2026-11-01",
        reportedCurrency: "USD",
        revenue: 100,
        operatingIncome: 20,
        netIncome: 15,
        ebit: 22,
        interestExpense: 4,
        operatingCashFlow: 25,
      },
    ]);
  };
  return {
    sql,
    env,
    queue,
    calls,
    write,
    read,
    fetcher,
    clock: () => time,
    tick: (n = 1000) => (time += n),
    fail: (f) => (failure = f),
    physical: (n) => (physical = n),
    queries: () => queries,
    job: () => sql.prepare("SELECT * FROM ingestion_jobs").get(),
  };
}
export const createInput = {
  action: "create",
  confirm: true,
  creationKey: "test-approval-reference",
  recoveryBookmark: "fixture-private-bookmark",
};
export function message(body) {
  return {
    body,
    acked: false,
    retried: false,
    ack() {
      this.acked = true;
    },
    retry() {
      this.retried = true;
    },
  };
}
