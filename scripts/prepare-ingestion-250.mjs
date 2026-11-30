// Offline preparation only: no database binding, network or job creation.
import fs from "node:fs";
import {
  ingestionManifest,
  ingestionManifestHash,
} from "../src/ingestion-manifest.js";
import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
const output = process.argv[2];
if (!output) throw Error("Output JSON path required");
const plan = {
  status: "prepared-not-created",
  preparedOn: "2026-11-30",
  manifestHash: await ingestionManifestHash(),
  selection: {
    version: universe.version,
    source: universe.source,
    frozenAt: universe.frozenAt,
    holdingsAsOf: universe.holdingsAsOf,
    rule: universe.rule,
  },
  ...ingestionManifest,
  expectedReuse: { financialCompanies: 100, adjustedAssets: 112 },
  additional: {
    companies: 150,
    financialAttempts: 900,
    adjustedPriceAttempts: 450,
    maximumAttempts: 1350,
    retryReserve: 0,
  },
  maximumEngineUnits: 1771,
  baselineDatabaseBytes: 1436246016,
  baselineObservedOn: '2026-11-30',
  projectedDatabaseBytes: [1736246016, 1886246016],
  storageStopBytes: 6000000000,
  livePreflightRequired: true,
  providerCalls: 0,
  jobCreated: false,
  ingestionStarted: false,
};
fs.writeFileSync(output, JSON.stringify(plan, null, 2) + "\n");
console.log("Prepared frozen plan; provider calls: 0; live jobs: 0");
