import test from "node:test";
import assert from "node:assert/strict";
import {
  diagnosticAuthEvent,
  logDiagnosticAuth,
} from "../src/diagnostics-auth-observability.js";
import { createDiagnosticsHandler } from "../src/diagnostics.js";
const secret = "never-log-this-value",
  env = { DIAGNOSTICS_AUTHORIZED_EMAIL: "owner@example.test" };
const ctx = {
  access: {
    getIdentity: async () => ({ email: env.DIAGNOSTICS_AUTHORIZED_EMAIL }),
  },
};
const make = (method = "GET", origin = "https://app.test", confirm = true) =>
  new Request("https://app.test/diagnostics/auth-check?private=" + secret, {
    method,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "Cf-Access-Jwt-Assertion": secret,
      Cookie: secret,
      Authorization: secret,
      "Cf-Ray": "0123456789abcdef-SJC",
    },
    ...(method === "POST" ? { body: JSON.stringify({ confirm }) } : {}),
  });
test("telemetry is off by default and projects only bounded non-sensitive fields", () => {
  const logs = [];
  logDiagnosticAuth(
    make(),
    env,
    { status: 401, error: "Cloudflare Access authentication required." },
    (x) => logs.push(x),
  );
  assert.equal(logs.length, 0);
  logDiagnosticAuth(
    make(),
    { ...env, DIAGNOSTICS_AUTH_TELEMETRY: "enabled" },
    { status: 401, error: "Cloudflare Access authentication required." },
    (x) => logs.push(x),
  );
  const e = JSON.parse(logs[0]);
  assert.deepEqual(Object.keys(e), [
    "event",
    "route",
    "method",
    "status",
    "result",
    "ray",
    "assertionHeaderPresent",
  ]);
  assert.equal(e.result, "runtime_context_missing");
  assert.equal(e.assertionHeaderPresent, true);
  assert.equal(e.ray, "0123456789abcdef-SJC");
  assert.ok(!logs[0].includes(secret));
  assert.ok(!logs[0].includes(env.DIAGNOSTICS_AUTHORIZED_EMAIL));
  const unsafe = new Request("https://app.test/diagnostics/" + secret, {
    headers: { "Cf-Ray": secret },
  });
  const metadata = diagnosticAuthEvent(unsafe, { status: 401, error: secret });
  assert.equal(metadata.ray, null);
  assert.equal(metadata.route, "other_diagnostics");
  assert.equal(metadata.result, "unknown_failure");
  assert.ok(!JSON.stringify(metadata).includes(secret));
});
test("logging failure cannot change the unchanged native authorization guard", async () => {
  const handler = createDiagnosticsHandler({
    authLogger: () => {
      throw Error(secret);
    },
    fetchImpl: () => assert.fail("Provider call"),
  });
  const bindings = {
    ...env,
    DIAGNOSTICS_AUTH_TELEMETRY: "enabled",
    DB: {
      prepare() {
        assert.fail("Database operation");
      },
    },
  };
  const denied = await handler(make(), bindings, {});
  assert.equal(denied.status, 401);
  assert.ok(!(await denied.text()).includes(secret));
  assert.equal((await handler(make(), bindings, ctx)).status, 200);
});
test("read-only GET and POST probes still require identity and POST origin/confirmation, never D1/FMP", async () => {
  const handler = createDiagnosticsHandler({
    fetchImpl: () => assert.fail("Provider call"),
  });
  const bindings = {
    ...env,
    DB: {
      prepare() {
        assert.fail("Database operation");
      },
    },
  };
  for (const method of ["GET", "POST"]) {
    assert.equal((await handler(make(method), bindings, {})).status, 401);
    const r = await handler(make(method), bindings, ctx);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), {
      status: "PASS",
      method,
      trustedIdentity: "verified",
      providerRequests: 0,
      databaseOperations: 0,
    });
  }
  assert.equal(
    (await handler(make("POST", "https://other.test"), bindings, ctx)).status,
    403,
  );
  assert.equal(
    (await handler(make("POST", "https://app.test", false), bindings, ctx))
      .status,
    400,
  );
  const client = await handler(
    new Request("https://app.test/diagnostics/client.js"),
    bindings,
    ctx,
  );
  const source = await client.text();
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /redirect:'error'/);
});
