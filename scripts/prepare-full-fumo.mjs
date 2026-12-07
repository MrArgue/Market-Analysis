import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { milestoneFullManifest } from "../src/ingestion-milestones.js";
import { studySpec } from "../src/fundamental-study-spec.js";
import { prepareStatements } from "../src/fundamental-data.js";
const out = path.resolve("../../outputs/fumo-full");
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(out + "/sources", { recursive: true });
fs.mkdirSync(out + "/signals", { recursive: true });
fs.mkdirSync(out + "/checkpoints", { recursive: true });
const hash = (x) => createHash("sha256").update(x).digest("hex");
const plan = {
  id: "fumo-full-daily-v1",
  frozenAt: new Date().toISOString(),
  cutoff: "2026-11-20",
  start: "2016-06-01",
  models: studySpec.models,
  minimumComponents: 4,
  minimumNormalization: 20,
  consecutiveFiscalQuarters: true,
  staleDays: 180,
  availability:
    "provider-reported available date <= prior completed close; eligibleSession <= next-open entry; later stored revisions never backdated; first vintage may already be restated",
  signal:
    "latest available fiscal quarter, including unavailable score; no carry of earlier valid score past invalid report",
  direction:
    "current score minus valid immediately preceding fiscal-quarter score; fiscal gap/zero/unchanged separate",
  groups: [
    "Positive",
    "Negative",
    "Zero",
    "Rising",
    "Falling",
    "Unchanged",
    "Noncomparable",
    "Q1",
    "Q2",
    "Q3",
    "Q4",
    "Q5bins",
    "D10bins",
    "All",
  ],
  rank: "midrank ties; floor((rank-1)/n*bins)+1; min50 companies quintiles/min100 deciles; no future outcome availability filter",
  rebalances: [
    "daily",
    "monthly-first-entry-session",
    "report-driven: rebalance entire portfolio when membership changes, including stale/rank changes; otherwise drift",
  ],
  timing:
    "prior completed close to next open, hold next open to following open",
  forward: {
    months: [1, 3, 6, 12],
    formation: "completed calendar month-end",
    entry: "next session open",
    exit: "first session open on/after calendar month anniversary; all intervening sessions required",
  },
  transition: {
    events:
      "latest valid quadrant differs from previous comparable fiscal-quarter quadrant",
    entry: "next-open after first available report; first event session only",
    holdingSessions: 63,
    overlap: "events may overlap; form event-date averages for inference",
  },
  costBasisPoints: [0, 10, 25, 50],
  empty: "cash return zero",
  missing:
    "whole bucket-day unknown; no survivor reweight; calendar CAGR withheld if gaps; no ex-post coverage screen in primary",
  primaryFamily: {
    models: 6,
    hypotheses: ["Positive-Negative", "Rising-Falling", "Q2-Q4", "Q1-Q3"],
    cohorts: ["model-specific", "all-six-matched"],
    rebalance: "daily",
    bases: ["absolute", "sector", "universe"],
    tests: 144,
    correction:
      "Holm across all144; HAC21;63-session date blocks500replicates; other rebalances exploratory sensitivity",
  },
  comparisons:
    "matched company/date scores across all six models; financial-sector exclusions retained; model-specific and matched separate",
  subperiods: [
    "2016-2020",
    "2021-2025-exploratory",
    "2026",
    "prior-SPY-above/below200DMA",
  ],
  biases: [
    "current member",
    "current sector",
    "first provider vintage restated",
    "missing terminal returns",
    "no untouched holdout",
  ],
  providerCalls: 0,
  newTechnicalStudies: false,
};
if (!fs.existsSync(out + "/analysis-plan.json"))
  fs.writeFileSync(out + "/analysis-plan.json", JSON.stringify(plan, null, 2));
else if (
  JSON.parse(fs.readFileSync(out + "/analysis-plan.json")).id !== plan.id
)
  throw Error("Conflicting plan");
if (
  fs.existsSync(out + "/financial-input-private.json") &&
  fs.existsSync(out + "/input-manifest-private.json")
) {
  const saved = JSON.parse(
    fs.readFileSync(out + "/input-manifest-private.json"),
  );
  if (saved.planHash !== hash(fs.readFileSync(out + "/analysis-plan.json")))
    throw Error("Frozen plan differs");
  console.log(
    "Reusing saved financial shards and manifest; no database reads or provider calls",
  );
  process.exit(0);
}
const base = JSON.parse(
  fs.readFileSync("../../outputs/rollout-500/research-input-500.json"),
);
const snap = JSON.parse(
  fs.readFileSync(
    "../../outputs/final-universe-verification/database-snapshot-private.json",
  ),
);
const engine = JSON.parse(snap.engine.results[0].payload);
const denied = new Set(
  engine.quarantines
    .filter((q) => q.dataset === "fundamental-statements")
    .map((q) => q.symbol),
);
const query = (sql, file) => {
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file));
  if (!sql.startsWith("SELECT ")) throw Error("Read only");
  const res = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "d1",
        "execute",
        "market-research-db",
        "--remote",
        "--command",
        sql,
        "--json",
      ],
      { encoding: "utf8", windowsHide: true, maxBuffer: 80 * 1024 * 1024 },
    ),
  )[0];
  if (!res.success || res.meta.rows_written)
    throw Error("Read-only export failed");
  fs.writeFileSync(file, JSON.stringify(res.results));
  return res.results;
};
const companies = [];
for (const m of milestoneFullManifest.members) {
  const prev = base.companies.find((c) => c.symbol === m.representative);
  if (prev) {
    companies.push({
      ...prev,
      statements: denied.has(m.representative) ? [] : prev.statements,
    });
    continue;
  }
  companies.push({
    symbol: m.representative,
    companyId: m.companyId,
    sector: m.sector,
    name: m.representative,
    statements: [],
    needExport: !denied.has(m.representative),
  });
}
const needed = companies.filter((c) => c.needExport);
for (let i = 0; i < needed.length; i += 20) {
  const group = needed.slice(i, i + 20),
    file = out + "/sources/batch-" + i + ".json";
  const rows = query(
    "SELECT * FROM fundamental_statements WHERE symbol IN(" +
      group.map((c) => "'" + c.symbol + "'").join(",") +
      ") ORDER BY symbol, observed_at, revision",
    file,
  );
  for (const c of group) {
    c.statements = prepareStatements(rows.filter((r) => r.symbol === c.symbol));
    delete c.needExport;
  }
  console.log(
    "Statements " + Math.min(i + 20, needed.length) + "/" + needed.length,
  );
}
const sourceFiles = [
  "../../outputs/rollout-500/research-input-500.json",
  ...fs.readdirSync(out + "/sources").map((p) => out + "/sources/" + p),
];
const manifest = {
  frozenAt: new Date().toISOString(),
  planHash: hash(fs.readFileSync(out + "/analysis-plan.json")),
  modelHash: hash(fs.readFileSync("src/fundamental-study-spec.js")),
  mathHash: hash(fs.readFileSync("src/fundamental-math.js")),
  universeHash: hash(JSON.stringify(milestoneFullManifest.members)),
  sources: sourceFiles.map((p) => ({
    file: p,
    sha256: hash(fs.readFileSync(p)),
  })),
  priceFreeze: JSON.parse(
    fs.readFileSync("../../outputs/technical-cagr/research-freeze.json"),
  ),
  quarantines: engine.quarantines,
  companies: companies.length,
};
fs.mkdirSync(out + "/companies", { recursive: true });
const index = [];
for (const c of companies) {
  const file = out + "/companies/" + c.symbol + ".json";
  fs.writeFileSync(file, JSON.stringify(c));
  index.push({ symbol: c.symbol, file, sha256: hash(fs.readFileSync(file)) });
}
fs.writeFileSync(out + "/financial-input-private.json", JSON.stringify(index));
fs.writeFileSync(
  out + "/input-manifest-private.json",
  JSON.stringify(manifest, null, 2),
);
console.log(
  JSON.stringify({
    companies: companies.length,
    financialQuarantines: denied.size,
    providerCalls: 0,
  }),
);
