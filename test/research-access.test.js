import assert from "node:assert/strict";
import test from "node:test";
import worker from "../src/index.js";
import {
  ownerBindings,
  ownerContext,
  ownerEmail,
  researchAudience,
} from "./research-access-fixture.js";

const host = "app.example.test";
const origin = "https://" + host;
const env = ownerBindings(host, {
  DB: {
    prepare() {
      assert.fail("unauthorized database access");
    },
  },
  INGESTION_QUEUE: {
    send() {
      assert.fail("unauthorized queue access");
    },
  },
  WAREHOUSE_ACCESS_AUDIENCE: "a".repeat(64),
  FMP_FEASIBILITY_AUDIENCE: "b".repeat(64),
});
const privateRoutes = [
  "/",
  "/chart.js",
  "/api/chart",
  "/stock-report",
  "/stock-report.js",
  "/api/stock-report?symbol=APH",
  "/sectors",
  "/api/sectors",
  "/api/monitor",
  "/monitor-sample.js",
  "/historical-research",
  "/api/historical-research",
  "/fundamental-momentum",
  "/api/fundamental-momentum",
  "/financial-factors",
  "/api/financial-factor",
  "/fundamental-research",
  "/api/fundamental-models",
  "/api/fundamental-study",
  "/research-lab",
  "/research-lab/technical-score",
  "/technical-research-data.json",
  "/technical-research.csv?table=summary",
  "/collar",
  "/api/signature-proposal",
  "/exclusion-audit",
  "/api/exclusion-audit",
];
function assertNoStore(r) {
  assert.equal(r.headers.get("Cache-Control"), "private, no-store");
  assert.equal(r.headers.get("CDN-Cache-Control"), "no-store");
  assert.equal(r.headers.get("Cloudflare-CDN-Cache-Control"), "no-store");
  assert.equal(r.headers.has("ETag"), false);
  assert.equal(r.headers.has("Last-Modified"), false);
}

test("every research surface denies anonymous access before data or provider work", async () => {
  for (const path of privateRoutes) {
    const spoofed = new Request(origin + path, {
      headers: {
        "CF-Access-Authenticated-User-Email": ownerEmail,
        "CF-Access-Jwt-Assertion": "fabricated",
        Cookie: "CF_Authorization=fabricated",
      },
    });
    const r = await worker.fetch(spoofed, env);
    assert.equal(r.status, 401, path);
    assertNoStore(r);
  }
  for (const method of ["HEAD", "POST", "OPTIONS"]) {
    const r = await worker.fetch(
      new Request(origin + "/api/stock-report", { method }),
      env,
    );
    assert.equal(r.status, 401);
    if (method === "HEAD") assert.equal(await r.text(), "");
  }
});

test("native audience, exact owner and canonical HTTPS host are required", async () => {
  const route = new Request(origin + "/stock-report");
  const ctx = (aud, identity) => ({
    access: { aud, getIdentity: async () => identity },
  });
  for (const [context, status] of [
    [ctx(researchAudience, { email: "visitor@example.test" }), 403],
    [ctx(researchAudience, null), 401],
    [ctx(env.WAREHOUSE_ACCESS_AUDIENCE, { email: ownerEmail }), 403],
    [ctx(env.FMP_FEASIBILITY_AUDIENCE, { email: ownerEmail }), 403],
    [ctx(undefined, { email: ownerEmail }), 403],
  ])
    assert.equal((await worker.fetch(route, env, context)).status, status);
  for (const url of [
    "https://preview.example.test/stock-report",
    origin + ":8443/stock-report",
    "http://" + host + "/stock-report",
  ])
    assert.equal(
      (await worker.fetch(new Request(url), env, ownerContext)).status,
      403,
    );
  const serviceHeader = new Request(route, {
    headers: { "CF-Access-Client-Id": "synthetic.access" },
  });
  assert.equal(
    (await worker.fetch(serviceHeader, env, ownerContext)).status,
    403,
  );
  assert.equal(
    (
      await worker.fetch(
        route,
        { ...env, RESEARCH_ACCESS_AUDIENCE: env.WAREHOUSE_ACCESS_AUDIENCE },
        ownerContext,
      )
    ).status,
    503,
  );
  assert.equal((await worker.fetch(route, {}, ownerContext)).status, 503);
});

test("owner response, anonymous conditional request and expired session cannot share a research representation", async () => {
  const route = new Request(
    origin + "/technical-research.csv?table=summary&cohort=aligned",
  );
  const allowed = await worker.fetch(route, env, ownerContext);
  assert.equal(allowed.status, 200);
  assertNoStore(allowed);
  assert.match(allowed.headers.get("Content-Type"), /csv/);
  const range = new Request(route, {
    headers: { "If-None-Match": "*", Range: "bytes=0-70" },
  });
  const denied = await worker.fetch(range, env);
  assert.equal(denied.status, 401);
  assertNoStore(denied);
  assert.match(denied.headers.get("Content-Type"), /json/);
  const expired = {
    access: {
      aud: researchAudience,
      async getIdentity() {
        throw Error("expired");
      },
    },
  };
  assert.equal((await worker.fetch(route, env, expired)).status, 401);
});

test("a research session is not a service credential; service paths retain their own dispatch", async () => {
  const serviceEnv = {
    ...env,
    WAREHOUSE_ACCESS_HOST: host,
    FMP_FEASIBILITY_HOST: host,
    WAREHOUSE_ACCESS_ISSUER: "https://test.cloudflareaccess.com",
    FMP_FEASIBILITY_ISSUER: "https://test.cloudflareaccess.com",
    WAREHOUSE_ACCESS_CLIENT_ID: "a".repeat(32) + ".access",
    FMP_FEASIBILITY_CLIENT_ID: "b".repeat(32) + ".access",
  };
  for (const path of [
    "/diagnostics/warehouse/v1/status",
    "/diagnostics/fmp-feasibility/v1/status",
  ])
    assert.equal(
      (await worker.fetch(new Request(origin + path), serviceEnv, ownerContext))
        .status,
      401,
    );
  assert.equal(
    (await worker.fetch(new Request(origin + "/diagnostics/auth-check"), env))
      .status,
    401,
  );
  assert.equal(
    (await worker.fetch(new Request(origin + "/health"))).status,
    200,
  );
});
