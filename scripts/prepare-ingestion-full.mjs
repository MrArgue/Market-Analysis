// Offline preparation only: no provider, database, deployment or queue access.
import fs from "node:fs";
import { createHash } from "node:crypto";
import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
import baseline from "../docs/ingestion-full-baseline.json" with { type: "json" };
import {
  milestoneFullManifest as manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
const [out, inventoryFile] = process.argv.slice(2);
if (!out)
  throw Error(
    "Output plan required; optional second argument is saved calendar metadata",
  );
const h = (c) =>
  createHash("sha256")
    .update(universe.version + "|" + c.companyId)
    .digest("hex");
const sorted = [...universe.entries].sort(
  (a, b) =>
    Number(b.cached) - Number(a.cached) ||
    Number(a.sector === "Financials") - Number(b.sector === "Financials") ||
    h(a).localeCompare(h(b)),
);
if (sorted.some((c, i) => c.companyId !== universe.entries[i].companyId))
  throw Error("Frozen selection/order differs");
const additional = universe.entries.slice(500),
  inventory = inventoryFile
    ? JSON.parse(fs.readFileSync(inventoryFile, "utf8"))
    : null;
if (
  inventory &&
  additional.some(
    (c) =>
      !inventory.some(
        (r) =>
          r.cache_key === "monitor-v1:history:" + c.representative &&
          String(r.identity) === c.companyId &&
          r.until >= manifest.spec.priceCutoff &&
          r.periods > 0,
      ),
  )
)
  throw Error("Calendar metadata missing, stale or identity changed");
const calendar = inventory
  ? additional.map((c) => ({
      symbol: c.representative,
      ...inventory.find(
        (r) => r.cache_key === "monitor-v1:history:" + c.representative,
      ),
    }))
  : [];
const sectors = {};
for (const c of universe.entries) {
  const x = (sectors[c.sector] ??= { full: 0, remaining: 0 });
  x.full++;
  if (additional.includes(c)) x.remaining++;
}
const units =
  additional.length * 10 +
  universe.entries.length +
  Math.ceil(universe.entries.length / 25) +
  Math.ceil(manifest.assets.length / 25) +
  1;
const plan = {
  status: "prepared-review-required-not-created",
  preparedOn: baseline.verifiedOn,
  manifestHash: await hashManifest(manifest),
  selection: {
    version: universe.version,
    source: universe.source,
    frozenAt: universe.frozenAt,
    holdingsAsOf: universe.holdingsAsOf,
    rule: universe.rule,
  },
  ...manifest,
  newMembers: additional.map((c, i) => ({ selectionOrder: 501 + i, ...c })),
  counts: {
    companies: 1011,
    sourceSecurityRows: universe.securities,
    retainedSecuritySymbols: universe.entries.reduce(
      (n, c) => n + c.symbols.length,
      0,
    ),
    remainingCompanies: additional.length,
    remainingSecuritySymbols: additional.reduce(
      (n, c) => n + c.symbols.length,
      0,
    ),
    sectors,
  },
  existing: {
    processed: 500,
    financialDatasets: 496,
    validatedStockHistories: 499,
    companiesWithBoth: 495,
    sharedReferences: 12,
    priorAttempts: 2238,
    priorUnusedAttemptsNotTransferable: 12,
    quarantines: baseline.quarantines,
    remainingReusableFinancialDatasets: 0,
    remainingReusableAdjustedHistories: 0,
    cacheAuditDate: baseline.verifiedOn,
  },
  additional: {
    financialAttempts: 3066,
    priceAttempts: 1533,
    onePassAttempts: 4599,
    proposedRetryReserve: 92,
    proposedCeiling: 4691,
    approvedCeiling: null,
    reserveRule:
      "ceil(2% * one pass); only explicit known failed requests, no ambiguous replay",
  },
  calendars: {
    audited: calendar.length || null,
    allIdentitiesMatch: inventory ? true : null,
    requestedThroughCoversCutoff: inventory ? true : null,
    freshnessWarnings: calendar
      .filter((r) => r.lastDate < manifest.spec.priceCutoff)
      .map((r) => ({
        symbol: r.symbol,
        lastDate: r.lastDate,
        requestedThrough: r.until,
      })),
    note: "Calendar metadata is not a validated dividend-adjusted price dataset or certified reporting history.",
  },
  storage: {
    baselineBytes: baseline.databaseBytes,
    observedPrior250GrowthBytes: 538472448,
    forecastAdditionalBytes: (538472448 / 250) * 511,
    requiredHeadroomBytes: manifest.spec.requiredHeadroomBytes,
    applicationStopBytes: manifest.spec.maxDatabaseBytes,
    paidDatabaseLimitBytes: 10000000000,
  },
  operations: {
    upperProcessingUnits: units,
    ordinaryQueueOperations: units * 3,
    queueCostIfAllowanceExhaustedUsd: (units * 3 * 0.4) / 1e6,
    rateLimitedMinimumMinutes: 4599 / 550,
    observedPriorActiveAttemptsPerMinute: 2238 / 106.7,
    estimatedActiveMinutes: 4599 / (2238 / 106.7),
    note: "Estimates exclude exceptional repair/redelivery and operator pauses; no Codex monitoring required.",
  },
  providerCalls: 0,
  jobCreated: false,
  ingestionStarted: false,
};
fs.writeFileSync(out, JSON.stringify(plan, null, 2) + "\n");
const quote = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
const columns = [
  "selectionOrder",
  "companyId",
  "representative",
  "symbols",
  "sector",
  "financialAttempts",
  "priceAttempts",
  "calendarFirstDate",
  "calendarLastDate",
  "calendarRequestedThrough",
  "warning",
];
const rows = plan.newMembers.map((c) => {
  const r = calendar.find((r) => r.symbol === c.representative);
  return [
    c.selectionOrder,
    c.companyId,
    c.representative,
    c.symbols.join("|"),
    c.sector,
    6,
    3,
    r?.firstDate,
    r?.lastDate,
    r?.until,
    r && r.lastDate < manifest.spec.priceCutoff
      ? "actual calendar ends before frozen cutoff"
      : "",
  ];
});
fs.writeFileSync(
  out.replace(/\.json$/, ".csv"),
  [columns, ...rows].map((r) => r.map(quote).join(",")).join("\n") + "\n",
);
console.log(
  JSON.stringify({
    manifestHash: plan.manifestHash,
    remainingCompanies: additional.length,
    onePass: 4599,
    proposedReserve: 92,
    proposedCeiling: 4691,
    providerCalls: 0,
  }),
);
