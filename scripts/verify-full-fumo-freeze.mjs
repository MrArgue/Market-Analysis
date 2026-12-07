import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readCsv } from "./research-csv.mjs";
const root = "../../outputs/fumo-full",
  read = (p) => JSON.parse(fs.readFileSync(p)),
  hash = (p) => createHash("sha256").update(fs.readFileSync(p)).digest("hex"),
  prices = read(
    "../../outputs/technical-cagr/dataset-manifest-private.json",
  ).filter((x) => x.kind === "returns");
for (const p of prices)
  assert.equal(
    hash("../../outputs/technical-cagr/returns/" + p.symbol + ".json"),
    p.sha256,
    "Frozen adjusted history changed: " + p.symbol,
  );
const companies = read(root + "/financial-input-private.json");
for (const c of companies)
  assert.equal(hash(c.file), c.sha256, "Financial shard changed: " + c.symbol);
const old = read(
  "../../outputs/technical-cagr/methodology-amendment-verification.json",
);
for (const [p, digest] of Object.entries(old.results))
  assert.equal(hash(p), digest, "Completed Technical Score result changed");
let benchmark;
for (const m of "ABCDEF") {
  const all = readCsv(root + "/daily-" + m + "-all-six-matched.csv").filter(
    (x) => x.group === "All",
  );
  if (!benchmark) benchmark = all;
  else {
    assert.equal(all.length, benchmark.length);
    for (let i = 0; i < all.length; i++) {
      assert.equal(all[i].date, benchmark[i].date);
      for (const k of ["r", "sector", "market", "universe"])
        assert.ok(
          Math.abs(Number(all[i][k]) - Number(benchmark[i][k])) < 1e-12,
          "Matched universe differs across models",
        );
    }
  }
}
const files = [
  "src/fundamental-math.js",
  "src/fundamental-methodology.js",
  "src/fundamental-study-math.js",
  "src/fundamental-study-spec.js",
  "src/fundamental-data.js",
  "src/portfolio-research.js",
  "src/signal-portfolio-research.js",
  "scripts/full-fumo-research.mjs",
  "scripts/full-fumo-descriptive.mjs",
  "scripts/finalize-full-fumo.mjs",
];
const result = {
  priceFilesVerified: prices.length,
  financialShardsVerified: companies.length,
  technicalResultFilesUnchanged: Object.keys(old.results).length,
  matchedAllPathsAgreeAcrossSixModels: true,
  codeHashes: Object.fromEntries(files.map((p) => [p, hash(p)])),
  providerCalls: 0,
};
fs.writeFileSync(
  root + "/freeze-verification.json",
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result));
