// Offline research only. Reads private prepared inputs; never calls a provider or writes D1.
import fs from "node:fs";
import path from "node:path";
import { writeResearchJson } from "./write-research-json.mjs";
import {
  analyzeStudy,
  compactPanel,
  observationsCsv,
} from "../src/fundamental-study.js";
import {
  studyPanel,
  studySpec,
  modelComparisons,
  dataQuality,
} from "../src/fundamental-study-math.js";
import { runFactorResearch } from "../src/factor-research.js";
import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
const [inputFile, planFile, outputDir] = process.argv.slice(2);
if (!inputFile || !planFile || !outputDir)
  throw Error("Usage: INPUT.json PLAN.json OUTPUT_DIRECTORY");
const input = JSON.parse(fs.readFileSync(inputFile)),
  plan = JSON.parse(fs.readFileSync(planFile));
const target = plan.target ?? 100;
if (
  ![100, 250, 500].includes(target) ||
  input.companies.length !== target ||
  input.asOf !== plan.asOf ||
  input.companies.some(
    (company, i) => company.symbol !== universe.entries[i].representative,
  )
)
  throw Error("Frozen milestone membership/order and cutoff required");
fs.mkdirSync(outputDir, { recursive: true });
const write = (name, x) => writeResearchJson(path.join(outputDir, name), x);
const csv = (name, rows) => {
  const cols = [...new Set(rows.flatMap(Object.keys))];
  const q = (x) =>
    '"' +
    String(
      x === null || x === undefined
        ? ""
        : typeof x === "object"
          ? JSON.stringify(x)
          : x,
    ).replaceAll('"', '""') +
    '"';
  fs.writeFileSync(
    path.join(outputDir, name),
    [
      cols.map(q).join(","),
      ...rows.map((r) => cols.map((k) => q(r[k])).join(",")),
    ].join("\r\n"),
  );
};
const base = analyzeStudy(input, { includePanels: false });
// Formation returns already enforce availability. Apply the same cutoff to
// descriptive quarterly coverage/correlations, excluding later public filings.
const datedStocks = base.stocks.map((s) => ({
  ...s,
  signals: Object.fromEntries(
    Object.entries(s.signals).map(([id, rows]) => [
      id,
      rows.filter((r) => r.available && r.available <= input.asOf),
    ]),
  ),
}));
base.report.comparison = modelComparisons(datedStocks);
delete base.report.companyComparisons;
base.report.coverage = base.report.coverage.map((c, i) => ({
  ...c,
  ...dataQuality(input.companies[i].statements, datedStocks[i].signals),
}));
write("coverage.json", base.report.coverage);
write("methodology-correlations.json", base.report.comparison);
fs.writeFileSync(
  path.join(outputDir, "observations.csv"),
  observationsCsv(base.observations, {
    priceBasis: input.priceBasis,
    asOf: input.asOf,
    marketProxy: input.marketProxy ?? "^GSPC",
  }),
);
const panels = [],
  summary = [],
  groups = [],
  sensitivity = [],
  components = [],
  sectors = [];
for (const matched of [true, false])
  for (const bins of [5, 10])
    for (const model of studySpec.models)
      for (const horizon of studySpec.horizons)
        for (const basis of ["absolute", "market", "sector"])
          for (const split of ["development", "holdout", "monitoring"]) {
            const p = compactPanel(
              studyPanel(base.observations, {
                matched,
                bins,
                model: model.id,
                horizon,
                basis,
                split,
              }),
            );
            const key = {
              model: model.id,
              horizon,
              basis,
              split,
              sample: matched ? "six-model-matched" : "model-specific",
              bins,
            };
            panels.push(p);
            for (const [group, s] of [
              ["All", p.overall],
              ["Positive", p.positive],
              ["Negative", p.negative],
              ["Positive minus negative", p.positiveMinusNegative],
              ["Top minus bottom", p.topMinusBottom],
              ...p.buckets.map((b) => ["Bucket " + b.bucket, b]),
              ...Object.entries(p.regimes),
            ])
              summary.push({ ...key, group, ...s });
            groups.push(...p.formationGroups.map((g) => ({ ...key, ...g })));
            sensitivity.push(
              ...p.companySensitivity.map((s) => ({ ...key, ...s })),
            );
            components.push(...p.components.map((c) => ({ ...key, ...c })));
            sectors.push(
              ...Object.entries(p.sectors).map(([sector, s]) => ({
                ...key,
                sector,
                ...s,
              })),
            );
            if (panels.length % 24 === 0)
              console.log(
                JSON.stringify({ panels: panels.length, total: 864 }),
              );
          }
write("report.json", {
  ...base.report,
  studyId: plan.id,
  selection: input.provenance,
  analysisPlan: plan,
  panels,
});
csv("results.csv", summary);
csv("formation-groups.csv", groups);
csv("company-sensitivity.csv", sensitivity);
csv("component-results.csv", components);
csv("sector-results.csv", sectors);
for (const bins of [5, 10]) {
  const report = runFactorResearch(input, { factors: plan.standalone, bins });
  write("standalone-" + bins + ".json", report);
  write("standalone-" + bins + "-summary.json", {
    ...report,
    observations: undefined,
    panels: report.panels.map(compactPanel),
    pairwisePanels: report.pairwisePanels.map(compactPanel),
  });
  csv("standalone-" + bins + "-panels.csv", [
    ...report.panels,
    ...report.pairwisePanels,
  ]);
}
console.log(
  JSON.stringify({
    complete: true,
    companies: input.companies.length,
    panels: panels.length,
    providerRequests: 0,
    output: outputDir,
  }),
);
