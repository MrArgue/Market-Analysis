import test from "node:test";
import assert from "node:assert/strict";
import { estimateIngestionCapacity } from "../src/ingestion-capacity.js";
const measured = {
  physicalBytes: 1433796608,
  physicalGrowthBytes: 106315776,
  sourceGrowthBytes: 24985198,
  financialResponseBytes: 30108238,
  priceResponseBytes: 22988078,
  compactPriceBytes: 6560975,
};
test("completed baseline is reused once; first 250 forecast does not repeat XLF or spent 399", () => {
  const p = estimateIngestionCapacity(250, measured);
  assert.equal(p.additionalCompanies, 150);
  assert.equal(p.financialAttempts, 900);
  assert.equal(p.adjustedPriceAttempts, 450);
  assert.equal(p.providerAttempts, 1350);
  assert.equal(p.cumulativeAfterCompleted399, 1749);
  assert.equal(p.workflowDoSteps, 1752);
  assert.equal(p.queueOperations, 5250);
  assert.ok(p.decodedResponseBytes < 200000000);
});
test("larger milestones expose the 10000-step boundary and honest storage ranges", () => {
  const mid = estimateIngestionCapacity(500, measured),
    large = estimateIngestionCapacity(1000, measured);
  assert.equal(mid.providerAttempts, 3600);
  assert.equal(mid.workflowDoSteps, 4502);
  assert.equal(large.providerAttempts, 8100);
  assert.equal(large.workflowDoSteps, 10002);
  assert.equal(large.exceedsDefaultWorkflowSteps, true);
  assert.deepEqual(large.projectedPhysicalBytes, [3233796608, 4133796608]);
  assert.ok(large.workflowStepsAtOverageUsd < 0.081);
});
test("unknown targets and absent or invalid measurements cannot masquerade as measured forecasts", () => {
  for (const t of [100, 251, 1001])
    assert.throws(() => estimateIngestionCapacity(t, measured));
  for (const x of [0, -1, NaN, undefined])
    assert.throws(() =>
      estimateIngestionCapacity(250, { ...measured, physicalGrowthBytes: x }),
    );
});
