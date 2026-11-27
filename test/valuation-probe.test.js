import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { valuationProbe, valuationProbes } from "../src/valuation-probe.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
function environment() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(
    "CREATE TABLE market_history_cache(cache_key TEXT PRIMARY KEY,payload TEXT NOT NULL,fetched_at INTEGER NOT NULL)",
  );
  return {
    sql,
    env: {
      FMP_API_KEY: "private-fixture-key",
      DB: {
        prepare(query) {
          return {
            bind(...args) {
              return {
                first: async () => sql.prepare(query).get(...args),
                run: async () => sql.prepare(query).run(...args),
              };
            },
          };
        },
      },
    },
  };
}
test("nine fixed valuation slots cannot be multiplied by repeats, concurrency or arbitrary inputs", async () => {
  const { env } = environment();
  let calls = 0;
  const mock = async (url, options) => {
    calls++;
    const u = new URL(url);
    assert.equal(u.searchParams.get("apikey"), "private-fixture-key");
    assert.equal(options.redirect, "manual");
    if (!u.pathname.endsWith("enterprise-values"))
      assert.match(u.searchParams.get("from"), /^2020-/);
    return Response.json([
      {
        symbol: u.searchParams.get("symbol"),
        date: "2020-08-31",
        marketCap: 100,
      },
    ]);
  };
  for (let probe = 0; probe < 9; probe++) {
    const responses = await Promise.all([
      valuationProbe(env, { confirm: true, probe }, mock),
      valuationProbe(env, { confirm: true, probe }, mock),
    ]);
    assert.ok(responses.some((r) => r.status === 200));
  }
  assert.equal(calls, 9);
  assert.equal(
    (await valuationProbe(env, { confirm: true, probe: 9 }, mock)).status,
    400,
  );
  assert.equal(
    (
      await valuationProbe(
        env,
        { confirm: true, probe: 0, symbol: "OTHER" },
        mock,
      )
    ).status,
    400,
  );
  const cached = await (
    await valuationProbe(env, { confirm: true, probe: 0 }, mock)
  ).json();
  assert.equal(cached.calls, 0);
  assert.equal(calls, 9);
  assert.equal(valuationProbes.length, 9);
  assert.ok(!JSON.stringify(cached).includes("private-fixture-key"));
});
test("material denial stops further probes and shared hold is respected without retries", async () => {
  const { env } = environment();
  let calls = 0;
  const fetcher = async () => {
    calls++;
    return new Response("private-fixture-key", { status: 402 });
  };
  const first = await (
    await valuationProbe(env, { confirm: true, probe: 0 }, fetcher)
  ).json();
  assert.equal(first.http, 402);
  assert.ok(!JSON.stringify(first).includes("private-fixture-key"));
  assert.equal(
    (await valuationProbe(env, { confirm: true, probe: 1 }, fetcher)).status,
    409,
  );
  assert.equal(calls, 1);
});
test("valuation route retains native auth, origin, method and confirmation guards", async () => {
  let calls = 0;
  const { env } = environment();
  const request = (
    method = "POST",
    origin = "https://example.test",
    input = { confirm: true, probe: 0 },
  ) =>
    new Request("https://example.test/diagnostics/valuation-probe", {
      method,
      headers: { Origin: origin, "Content-Type": "application/json" },
      ...(method === "GET" ? {} : { body: JSON.stringify(input) }),
    });
  const denied = createDiagnosticsHandler({
    authenticate: async () => ({ status: 403, error: "denied" }),
    fetchImpl: async () => {
      calls++;
    },
  });
  assert.equal((await denied(request(), env)).status, 403);
  const authorized = createDiagnosticsHandler({
    authenticate: async () => ({ status: 200 }),
    fetchImpl: async () => {
      calls++;
      return Response.json([
        { date: "2020-08-31", symbol: "AAPL", marketCap: 100 },
      ]);
    },
  });
  assert.equal((await authorized(request("GET"), env)).status, 405);
  assert.equal(
    (await authorized(request("POST", "https://evil.test"), env)).status,
    403,
  );
  assert.equal(
    (
      await authorized(
        request("POST", "https://example.test", { probe: 0 }),
        env,
      )
    ).status,
    400,
  );
  assert.equal(calls, 0);
  assert.equal((await authorized(request(), env)).status, 200);
  assert.equal(calls, 1);
});
