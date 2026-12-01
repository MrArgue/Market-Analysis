import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
import {
  milestone500Manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
const out = process.argv[2];
if (!out) throw Error("Output plan required");
const sorted = [...universe.entries].sort(
  (a, b) =>
    Number(b.cached) - Number(a.cached) ||
    Number(a.sector === "Financials") - Number(b.sector === "Financials") ||
    createHash("sha256")
      .update(universe.version + "|" + a.companyId)
      .digest("hex")
      .localeCompare(
        createHash("sha256")
          .update(universe.version + "|" + b.companyId)
          .digest("hex"),
      ),
);
if (sorted.some((c, i) => c.companyId !== universe.entries[i].companyId))
  throw Error("Frozen selection rule/order differs");
const plan = {
  status: "prepared-review-required-not-created",
  preparedOn: "2026-12-01",
  manifestHash: await hashManifest(milestone500Manifest),
  selection: {
    version: universe.version,
    source: universe.source,
    frozenAt: universe.frozenAt,
    holdingsAsOf: universe.holdingsAsOf,
    rule: universe.rule,
  },
  ...milestone500Manifest,
  newMembers: milestone500Manifest.members
    .slice(250)
    .map((c, i) => ({ selectionOrder: i + 251, ...c })),
  existing: {
    processed: 250,
    financialDatasets: 249,
    validatedStockHistories: 249,
    companiesWithBoth: 248,
    sharedReferences: 12,
    priorAttempts: 1345,
    priorUnusedAttemptsNotTransferable: 5,
  },
  additional: {
    companies: 250,
    financialAttempts: 1500,
    priceAttempts: 750,
    onePassAttempts: 2250,
    approvedCeiling: 2250,
    retryReserve: 0,
    optionalUnapprovedTwoPercentReserve: 45,
  },
  storage: {
    latestEngineBytes: 1753935872,
    dashboardGB: 1.75,
    observedExpansionGrowthBytes: 317603840,
    forecastAdditionalBytes: (317603840 / 150) * 250,
    conservativeHeadroomBytes: 750000000,
    stopBytes: 6000000000,
  },
  operationalUnitsUpperBound: 3042,
  ordinaryQueueOperationsUpperBound: 9126,
  queueCostIfAllowanceExhaustedUsd: (9126 * 0.4) / 1e6,
  providerCalls: 0,
  jobCreated: false,
  ingestionStarted: false,
};
fs.writeFileSync(out, JSON.stringify(plan, null, 2) + "\n");
console.log(
  JSON.stringify({
    hash: plan.manifestHash,
    companyCount: plan.members.length,
    newCompanies: plan.newMembers.length,
    budget: plan.additional.approvedCeiling,
    providerCalls: 0,
  }),
);
