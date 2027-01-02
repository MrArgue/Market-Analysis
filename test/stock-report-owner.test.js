import assert from "node:assert/strict";
import test from "node:test";
import { currentStockReport } from "../src/stock-report-current.js";
import {
  handleOwnerStockReport,
  handleStockReport,
} from "../src/stock-report-data.js";
import { readOwnerCurrentSnapshot } from "../src/stock-report-owner.js";
import {
  ownerFixtureClose,
  ownerFixtureNow,
  ownerProjectionFixture,
} from "./stock-report-owner-fixture.js";

test("owner projection reconciles retained observations with the existing valuation checks", async (t) => {
  const f = ownerProjectionFixture();
  t.after(() => f.sql.close());
  const projected = await readOwnerCurrentSnapshot(f.db, f.store, f.ctx);
  assert.ok(projected);
  assert.equal(currentStockReport(projected, f.ctx), null);
  const approved = currentStockReport(projected, { ...f.ctx, scope: "owner" });
  assert.equal(approved.quote.price, ownerFixtureClose);
  assert.equal(approved.valuation[0].multiple, null);
  assert.equal(approved.forwardConsensusValuation[0].multiple, 15);
  assert.deepEqual(
    approved.estimates.years.map((r) => r.basis),
    ["Adjusted", "Adjusted"],
  );
  assert.deepEqual(
    approved.estimates.quarters.map((r) => r.basis),
    ["Adjusted", "Adjusted", "Adjusted", "Adjusted"],
  );
  assert.equal(approved.summary.upside, 126 / 120 - 1);
  assert.equal(approved.summary.dividendYield, 0.0125);
  assert.equal(approved.summary.recommendationCounts.buy, 4);
  assert.doesNotMatch(
    JSON.stringify(approved),
    /private synthetic marker|synthetic review only/,
  );

  const req = new Request("https://example.test/api/stock-report?symbol=APH");
  const allowed = await (
    await handleOwnerStockReport(req, { DB: f.db }, () => ownerFixtureNow)
  ).json();
  assert.equal(allowed.quote.price, ownerFixtureClose);
  assert.equal(allowed.estimates.quarters.length, 4);
  assert.ok(allowed.estimates.quarters.every((row) => Number.isFinite(row.values.revenueGrowth)));
  assert.ok(allowed.estimates.quarters.every((row) => Number.isFinite(row.values.adjustedEpsGrowth)));
  const baseline = await (
    await handleStockReport(req, { DB: f.db }, () => ownerFixtureNow)
  ).json();
  assert.equal(baseline.quote, undefined);
  assert.deepEqual(baseline.estimates, { quarters: [], years: [] });
});

test("wrong provenance, expired retention, pending or removed evidence cannot populate the projection", async (t) => {
  const f = ownerProjectionFixture();
  t.after(() => f.sql.close());
  const lookup = (overrides = {}) =>
    readOwnerCurrentSnapshot(f.db, f.store, { ...f.ctx, ...overrides });
  const pending = ownerProjectionFixture({ pending: true });
  t.after(() => pending.sql.close());
  assert.equal(
    await readOwnerCurrentSnapshot(pending.db, pending.store, pending.ctx),
    null,
  );
  const digest = f.review.manifestDigest;
  f.review.manifestDigest = "0".repeat(64);
  assert.equal(await lookup(), null);
  f.review.manifestDigest = digest;
  f.review.issuerVerified = false;
  assert.equal(await lookup(), null);
  f.review.issuerVerified = true;
  assert.equal(await lookup({ issuer: "12345" }), null);
  assert.equal(await lookup({ now: f.retainUntil }), null);
  f.review.estimates[0].id = 1234;
  const mismatched = currentStockReport(await lookup(), {
    ...f.ctx,
    scope: "owner",
  });
  assert.equal(mismatched.valuation[0].multiple, null);
  assert.ok(mismatched.forwardConsensusValuation.every((row) => row.fiscalYear));
  assert.equal(mismatched.estimates.quarters.length, 3);
  f.purge();
  assert.equal(await lookup(), null);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM fmp_feasibility_attempts").get().n,
    6,
  );
});
