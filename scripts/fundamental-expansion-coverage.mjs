// Offline coverage from prepared shared statements. No provider or database access.
import fs from "node:fs";
import path from "node:path";
import {
  statementIndex,
  metricSeries,
  metricCoverage,
} from "../src/financial-metrics.js";
import {
  transformSeries,
  transformationTypes,
} from "../src/factor-transformations.js";
import { calculateFundamentals } from "../src/fundamental-math.js";
import { eligibleFundamentalCompanies } from "../src/fundamental-quarantine.js";
const [inputFile, outputDir] = process.argv.slice(2);
if (!inputFile || !outputDir) throw Error("Usage: INPUT.json OUTPUT_DIRECTORY");
const input = JSON.parse(fs.readFileSync(inputFile));
fs.mkdirSync(outputDir, { recursive: true });
const rows = [],
  composites = [];
const operations = [
  { type: "difference_mean", window: 12, minimum: 12 },
  { type: "zscore", window: 80, minimum: 20 },
];
for (const c of eligibleFundamentalCompanies(input)) {
  const idx = statementIndex(c.statements);
  for (const m of metricCoverage(idx, input.asOf)) {
    const series = metricSeries(idx, m.metric, input.asOf);
    const transforms = Object.fromEntries(
      transformationTypes.map((type) => {
        const transformed = transformSeries(series, [
          { type, window: 40, minimum: 20 },
        ]);
        return [
          type,
          {
            valid: transformed.filter((r) => Number.isFinite(r.value)).length,
            latest: Number.isFinite(transformed.at(-1)?.value),
          },
        ];
      }),
    );
    rows.push({ symbol: c.symbol, sector: c.sector, ...m, transforms });
  }
  if (c.sector !== "Financials") {
    const result = {
      symbol: c.symbol,
      sector: c.sector,
      native: 0,
      nopat: 0,
      pretax: 0,
      nativeSignals: 0,
      nopatSignals: 0,
      pretaxSignals: 0,
    };
    for (const r of calculateFundamentals(c.statements, {
      years: 20,
      minimum: 20,
      roic: "provider-quarterly",
    })) {
      if (!r.available || r.available > input.asOf) continue;
      const other = Object.entries(r.components).filter(
        ([key, v]) => key !== "roic" && Number.isFinite(v.z),
      ).length;
      for (const [name, id] of [
        ["native", "roic_provider_quarterly"],
        ["nopat", "roic_nopat"],
        ["pretax", "roic_pretax"],
      ]) {
        const value = transformSeries(
          metricSeries(idx, id, r.available),
          operations,
        ).find((s) => s.fiscalQuarter === r.fiscalQuarter)?.value;
        if (Number.isFinite(value)) result[name + "Signals"]++;
        if (other + Number(Number.isFinite(value)) >= 4) result[name]++;
      }
    }
    composites.push(result);
  }
  console.log(c.symbol + " coverage complete");
}
const summary = [...new Set(rows.map((r) => r.metric))].map((metric) => {
  const r = rows.filter((r) => r.metric === metric),
    flags = {};
  for (const x of r)
    for (const [k, v] of Object.entries(x.flags))
      flags[k] = (flags[k] ?? 0) + v;
  return {
    metric,
    companies: r.length,
    latestEligible: r.filter((x) => Number.isFinite(x.latest)).length,
    validQuarters: r.reduce((n, x) => n + x.valid, 0),
    transforms: Object.fromEntries(
      transformationTypes.map((t) => [
        t,
        {
          valid: r.reduce((n, x) => n + x.transforms[t].valid, 0),
          latestEligible: r.filter((x) => x.transforms[t].latest).length,
        },
      ]),
    ),
    flags,
  };
});
const write = (name, x) =>
  fs.writeFileSync(path.join(outputDir, name), JSON.stringify(x));
write("metric-coverage.json", {
  asOf: input.asOf,
  companies: input.companies.length,
  rows,
  summary,
  composites,
  method:
    "ROIC alternatives are coverage-only: strict prior-12 difference, prior-80 zscore/minimum20, minimum4 components. Frozen A-F unchanged.",
});
const csv = (name, data) => {
  const keys = [...new Set(data.flatMap(Object.keys))],
    q = (x) =>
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
      keys.map(q).join(","),
      ...data.map((r) => keys.map((k) => q(r[k])).join(",")),
    ].join("\r\n"),
  );
};
csv("metric-coverage.csv", rows);
csv("metric-coverage-summary.csv", summary);
csv("roic-composite-coverage.csv", composites);
