import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import {
  milestone500Manifest as manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
import { adjustedBasis as basis } from "../src/fundamental-return-basis.js";
const manifestHash = await hashManifest(manifest);
const root = fs.mkdtempSync(
  path.join(os.tmpdir(), "market-500-research-fixture-"),
);
const previousFile = path.join(root, "previous.json"),
  output = path.join(root, "output.json");
const quarantines = [
  {
    symbol: "PL",
    companyId: "1836833",
    dataset: "dividend-adjusted-history",
    status: "quarantined",
    rule: "adjusted_ohlc_integrity",
    dates: ["2021-06-11"],
  },
  {
    symbol: "PEG",
    companyId: "788784",
    dataset: "fundamental-statements",
    status: "quarantined",
    rule: "unverified_parent_subsidiary_reporting_scope",
    dates: ["2026-09-30"],
  },
];
const prior = {
  asOf: manifest.spec.priceCutoff,
  companies: manifest.members.slice(0, 250).map((c) => ({
    symbol: c.representative,
    companyId: c.companyId,
    sector: c.sector,
    statements: [],
  })),
  prices: {},
  priceBasisBySymbol: {},
  priceQuarantines: [quarantines[0]],
  fundamentalQuarantines: [quarantines[1]],
};
for (const s of manifest.assets.filter(
  (s) =>
    !manifest.members.slice(250).some((c) => c.representative === s) &&
    s !== "PL",
)) {
  prior.prices[s] = [
    { date: "2026-01-05", open: 10, high: 12, low: 9, close: 11, volume: 100 },
  ];
  prior.priceBasisBySymbol[s] = basis;
}
const write = (f, x) => fs.writeFileSync(path.join(root, f), JSON.stringify(x));
write("previous.json", prior);
write("status.json", {
  job: {
    state: "ready",
    universe: manifest.spec.id,
    providerAttempts: 2250,
    manifestHash,
  },
  exceptions: quarantines,
});
write(
  "company-metadata.json",
  manifest.members.map((c) => ({ symbol: c.representative, cik: c.companyId })),
);
fs.mkdirSync(path.join(root, "sources"));
fs.mkdirSync(path.join(root, "prices"));
for (const c of manifest.members.slice(250)) {
  write("sources/" + c.representative + "-sources.json", {
    rows: [
      {
        kind: "income",
        fiscal_quarter: 8106,
        period_end: "2026-09-30",
        available_date: "2026-11-01",
        observed_at: "2026-12-01",
        payload: JSON.stringify({
          symbol: c.representative,
          cik: c.companyId,
          reportedCurrency: "USD",
          revenue: 100,
        }),
      },
    ],
  });
  write("prices/" + c.representative + "-adjusted.json", {
    basis,
    until: manifest.spec.priceCutoff,
    identity: c.companyId,
    rows: [["2026-01-05", 10, 12, 9, 11, 100]],
  });
}
const run = () =>
  spawnSync(
    process.execPath,
    [
      "scripts/prepare-expansion-research-input.mjs",
      root,
      previousFile,
      output,
    ],
    { encoding: "utf8" },
  );
test("offline research preparation retains frozen order, prior companies and dataset exclusions", () => {
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(fs.readFileSync(output));
  assert.equal(out.companies.length, 500);
  assert.deepEqual(out.companies.slice(0, 250), prior.companies);
  assert.equal(out.prices.PL, undefined);
  assert.equal(out.priceQuarantines.length, 1);
  assert.equal(out.fundamentalQuarantines.length, 1);
  assert.equal(out.priceBasis, basis);
  assert.equal(out.asOf, manifest.spec.priceCutoff);
});
test("offline preparation rejects premature completion, removed quarantines and mixed return bases", () => {
  write("status.json", {
    job: { state: "running", universe: manifest.spec.id, providerAttempts: 1 },
    exceptions: quarantines,
  });
  assert.notEqual(run().status, 0);
  write("status.json", {
    job: {
      state: "ready",
      universe: manifest.spec.id,
      providerAttempts: 2250,
      manifestHash,
    },
    exceptions: [],
  });
  assert.match(run().stderr, /quarantine was silently removed/);
  write("status.json", {
    job: {
      state: "ready",
      universe: manifest.spec.id,
      providerAttempts: 2250,
      manifestHash,
    },
    exceptions: quarantines,
  });
  const changed = structuredClone(prior);
  changed.priceBasisBySymbol.SPY = "split-only";
  write("previous.json", changed);
  assert.match(run().stderr, /basis mismatch/);
});
// Generated fixture only; never remove a caller-supplied path.
test.after(() => {
  assert.ok(
    path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep),
  );
  assert.match(path.basename(root), /^market-500-research-fixture-/);
  fs.rmSync(root, { recursive: true, force: true });
});
