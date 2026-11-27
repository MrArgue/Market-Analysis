// Offline only: accepts private prepared statement/price JSON; performs no network or database writes.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { runFactorResearch } from "../src/factor-research.js";
import { statementIndex, metricCoverage } from "../src/financial-metrics.js";
const [inputFile, configFile, outputDirectory] = process.argv.slice(2);
if (!inputFile || !configFile || !outputDirectory)
  throw Error(
    "Usage: node scripts/financial-factor-research.js INPUT.json CONFIG.json OUTPUT_DIRECTORY",
  );
const input = JSON.parse(readFileSync(inputFile)),
  config = JSON.parse(readFileSync(configFile)),
  out = resolve(outputDirectory);
mkdirSync(out, { recursive: true });
const report = runFactorResearch(input, config);
const coverage = input.companies.map((c) => ({
  symbol: c.symbol,
  companyId: c.companyId,
  sector: c.sector,
  metrics: metricCoverage(statementIndex(c.statements), input.asOf),
}));
const write = (name, object) =>
  writeFileSync(join(out, name), JSON.stringify(object));
write("factor-results.json", report);
write("factor-coverage.json", { cutoff: input.asOf, coverage });
function csv(name, rows) {
  const keys = [...new Set(rows.flatMap(Object.keys))],
    quote = (v) =>
      '"' +
      String(
        v === null || v === undefined
          ? ""
          : typeof v === "object"
            ? JSON.stringify(v)
            : v,
      ).replaceAll('"', '""') +
      '"';
  writeFileSync(
    join(out, name),
    [
      keys.map(quote).join(","),
      ...rows.map((r) => keys.map((k) => quote(r[k])).join(",")),
    ].join("\r\n"),
  );
}
csv("factor-observations.csv", Object.values(report.observations).flat());
csv("factor-panels.csv", [...report.panels, ...report.pairwisePanels]);
csv("factor-comparisons.csv", report.comparisons);
csv(
  "factor-coverage.csv",
  coverage.flatMap((c) =>
    c.metrics.map((m) => ({
      symbol: c.symbol,
      companyId: c.companyId,
      sector: c.sector,
      ...m,
    })),
  ),
);
console.log(
  JSON.stringify({
    version: report.version,
    companies: report.companies,
    factors: config.factors.map((f) => f.id),
    panels: report.panels.length,
    pairwisePanels: report.pairwisePanels.length,
    commonCompanyDates: report.commonCompanyDates,
    providerRequests: 0,
    output: out,
  }),
);
