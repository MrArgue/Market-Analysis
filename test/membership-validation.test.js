import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fixture } from "./ingestion-fixture.js";
import { membershipValidation } from "../src/membership-validation.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
const origin = "https://fixture.test",
  req = (body) =>
    new Request(origin + "/diagnostics/membership-validation", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
function setup() {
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
  f.env.MEMBERSHIP_VALIDATION_ENABLED = "approved-two-calls-v1";
  return f;
}
test("helper requires separate rollout flag and trusted diagnostics identity before writes/fetch", async () => {
  const f = setup();
  f.env.MEMBERSHIP_VALIDATION_ENABLED = "disabled";
  assert.equal(
    (
      await membershipValidation(req({ slot: 0, confirm: true }), f.env, () =>
        assert.fail(),
      )
    ).status,
    409,
  );
  const handler = createDiagnosticsHandler({
    authenticate: async () => ({
      status: 401,
      error: "Authentication required",
    }),
    fetchImpl: () => assert.fail(),
  });
  assert.equal(
    (await handler(req({ slot: 0, confirm: true }), f.env)).status,
    401,
  );
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM market_history_cache WHERE cache_key LIKE 'membership-validation%'",
      )
      .get().n,
    0,
  );
});
test("two fixed calls retain exact raw bytes and hashes, replay sends none, extra params rejected", async () => {
  const f = setup(),
    raw = '[\n {"symbol":"AAPL","name":"Fixture & Co"}\n]\n',
    urls = [];
  const fetcher = async (u) => {
    urls.push(new URL(u));
    return new Response(raw);
  };
  for (const slot of [0, 1]) {
    let r = await membershipValidation(
      req({ slot, confirm: true }),
      f.env,
      fetcher,
      f.clock,
    );
    assert.equal(r.status, 200);
    assert.equal((await r.json()).providerRequests, 1);
    let again = await membershipValidation(
      req({ slot, confirm: true }),
      f.env,
      () => assert.fail(),
    );
    assert.equal((await again.json()).providerRequests, 0);
  }
  assert.equal(urls.length, 2);
  assert.deepEqual(
    urls.map((u) => u.pathname),
    ["/stable/sp500-constituent", "/stable/historical-sp500-constituent"],
  );
  assert.ok(
    urls.every((u) => [...u.searchParams.keys()].join(",") === "apikey"),
  );
  const saved = await membershipValidation(
    new Request(origin + "/diagnostics/membership-validation?download=0"),
    f.env,
  );
  const data = await saved.json();
  assert.equal(Buffer.from(data.rawBase64, "base64").toString(), raw);
  assert.equal(
    data.sha256,
    await (
      await import("node:crypto")
    )
      .createHash("sha256")
      .update(raw)
      .digest("hex"),
  );
  assert.equal(
    (
      await membershipValidation(
        req({ slot: 0, confirm: true, params: { page: 1 } }),
        f.env,
      )
    ).status,
    400,
  );
  assert.equal(
    (await membershipValidation(req({ slot: 2, confirm: true }), f.env)).status,
    400,
  );
});
test("ambiguous outcomes consume the reserved slot and cannot trigger another request", async () => {
  const f = setup();
  let calls = 0;
  let r = await membershipValidation(
    req({ slot: 0, confirm: true }),
    f.env,
    () => {
      calls++;
      throw Error("private credential-like fixture error");
    },
    f.clock,
  );
  assert.equal(r.status, 503);
  assert.ok(!(await r.text()).includes("credential-like"));
  r = await membershipValidation(
    req({ slot: 0, confirm: true }),
    f.env,
    () => assert.fail(),
    f.clock,
  );
  assert.equal((await r.json()).state, "uncertain-provider-outcome");
  assert.equal(calls, 1);
});
test("concurrent calls to the same fixed slot dispatch once", async () => {
  const f = setup();
  let calls = 0;
  await Promise.all(
    [0, 0].map((slot) =>
      membershipValidation(
        req({ slot, confirm: true }),
        f.env,
        async () => {
          calls++;
          return Response.json([]);
        },
        f.clock,
      ),
    ),
  );
  assert.equal(calls, 1);
});

test("review control page loads with disabled actions and no provider or database operation", async () => {
  const page = await membershipValidation(
    new Request(origin + "/diagnostics/membership-validation"),
    {},
    () => assert.fail(),
  );
  const text = await page.text();
  assert.equal(page.status, 200);
  assert.match(text, /data-slot="0" disabled/);
  assert.match(text, /data-slot="1" disabled/);
  assert.ok(
    page.headers.get("Content-Security-Policy").includes("script-src 'self'"),
  );
  const script = await membershipValidation(
    new Request(origin + "/diagnostics/membership-validation.js"),
    {},
    () => assert.fail(),
  );
  assert.match(script.headers.get("Content-Type"), /javascript/);
});
