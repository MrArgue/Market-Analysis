import { ownerFetch } from "./research-access-fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { technicalResearchScript } from "../src/technical-research-page.js";
test("saved Technical Score research is read-only, owner-only, bounded and preserves administration protection", async () => {
  const env = {
    DIAGNOSTICS_AUTHORIZED_EMAIL: "owner@example.test",
    DB: { prepare: () => assert.fail("DB access") },
    INGESTION_QUEUE: { send: () => assert.fail("dispatch") },
  };
  for (const path of [
    "/technical-research",
    "/technical-research.js",
    "/technical-research-data.json",
    "/technical-research.csv?table=summary&cohort=aligned",
    "/technical-research.csv?table=monthly",
    "/technical-research.csv?table=coverage",
  ]) {
    const r = await ownerFetch(worker,
      new Request("https://example.test" + path),
      env,
      {},
    );
    assert.equal(r.status, 200);
    assert.match(r.headers.get("Cache-Control"), /no-store/);
  }
  assert.equal(
    (
      await ownerFetch(worker,
        new Request("https://example.test/technical-research", {
          method: "POST",
        }),
        env,
      )
    ).status,
    405,
  );
  assert.equal(
    (
      await ownerFetch(worker,
        new Request(
          "https://example.test/technical-research.csv?table=__proto__",
        ),
        env,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await ownerFetch(worker,
        new Request(
          "https://example.test/technical-research.csv?cohort=unknown",
        ),
        env,
      )
    ).status,
    400,
  );
  const head = await ownerFetch(worker,
    new Request("https://example.test/technical-research", { method: "HEAD" }),
    env,
  );
  assert.equal(await head.text(), "");
  const protectedResponse = await worker.fetch(
    new Request("https://example.test/diagnostics/data-management"),
    env,
    {},
  );
  assert.ok([401, 403].includes(protectedResponse.status));
});
test("research client is independently parseable after Worker bundling and contains explicit gaps/execution warnings", () => {
  assert.doesNotThrow(
    () => new Function("return (async()=>{" + technicalResearchScript + "})"),
  );
  assert.match(technicalResearchScript, /Nonimplementable/);
  assert.match(technicalResearchScript, /Full-calendar CAGR is withheld/);
});
