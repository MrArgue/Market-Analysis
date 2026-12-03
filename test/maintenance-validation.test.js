import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./ingestion-fixture.js";
import {
  maintenanceValidation,
  inspectValidationBody,
  validationSlots,
} from "../src/maintenance-validation.js";
const post = (slot) =>
  new Request("https://example.test/diagnostics/maintenance-validation", {
    method: "POST",
    headers: {
      Origin: "https://example.test",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ confirm: true, slot }),
  });
test("18 fixed slots cover price, recent financial, bulk, detection and action needs without arbitrary input", () => {
  assert.equal(validationSlots.length, 18);
  for (const endpoint of [
    "eod-bulk",
    "income-statement-bulk",
    "latest-financial-statements",
    "earnings-calendar",
    "splits-calendar",
    "dividends-calendar",
  ])
    assert.ok(validationSlots.some((x) => x.endpoint === endpoint));
  assert.equal(inspectValidationBody("[]", validationSlots[0]).suitable, false);
  assert.equal(
    inspectValidationBody('[{"symbol":"APH"}]', validationSlots[0]).suitable,
    false,
  );
});
test("CSV field checks and incomplete responses never equate HTTP success with suitability", () => {
  const row =
    "symbol,date,open,high,low,close,volume\nAPH,2026-12-02,1,2,1,2,100";
  assert.equal(inspectValidationBody(row, validationSlots[17]).suitable, true);
  assert.equal(
    inspectValidationBody(row, validationSlots[17], true).suitable,
    false,
  );
});
test("each slot is charged once across repeated calls, failures and uncertain transport", async () => {
  const f = fixture({ reused: 0 });
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return Response.json([]);
  };
  for (let i = 0; i < 18; i++)
    await maintenanceValidation(post(i), f.env, fetchImpl, f.clock);
  await maintenanceValidation(post(0), f.env, fetchImpl, f.clock);
  assert.equal(calls, 18);
  const status = await (
    await maintenanceValidation(
      new Request("https://example.test/diagnostics/maintenance-validation"),
      f.env,
    )
  ).json();
  assert.equal(status.attemptsConsumed, 18);
  assert.equal(status.remaining, 0);
  assert.equal(
    (await maintenanceValidation(post(18), f.env, fetchImpl)).status,
    400,
  );
  assert.equal(calls, 18);
});
test("denied, ambiguous and credential-echoing responses remain sanitized and nonrepeatable", async () => {
  for (const mode of ["denied", "timeout", "echo"]) {
    const f = fixture({ reused: 0 });
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      if (mode === "timeout") throw Error("private");
      return mode === "denied"
        ? new Response("private", { status: 402 })
        : Response.json([{ symbol: f.env.FMP_API_KEY }]);
    };
    const result = await maintenanceValidation(
      post(0),
      f.env,
      fetchImpl,
      f.clock,
    );
    assert.equal((await result.text()).includes(f.env.FMP_API_KEY), false);
    await maintenanceValidation(post(0), f.env, fetchImpl, f.clock);
    assert.equal(calls, 1);
  }
});
test("cross-origin and missing confirmations consume no requests", async () => {
  const f = fixture({ reused: 0 });
  const r = await maintenanceValidation(
    new Request("https://example.test/diagnostics/maintenance-validation", {
      method: "POST",
    }),
    f.env,
    () => assert.fail(),
  );
  assert.equal(r.status, 403);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM market_history_cache WHERE cache_key LIKE 'maintenance-validation%'",
      )
      .get().n,
    0,
  );
});
