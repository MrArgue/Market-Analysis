import fs from "node:fs/promises";
import { analyzeStudy, observationsCsv } from "../src/fundamental-study.js";
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .reduce(
      (a, v, i, all) =>
        v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]]] : a,
      [],
    ),
);
if (!args.input || !args.output)
  throw Error(
    "Usage: node scripts/fundamental-empirical.mjs --input input.json --output directory",
  );
const input = JSON.parse(await fs.readFile(args.input, "utf8"));
await fs.mkdir(args.output, { recursive: true });
const result = analyzeStudy(input);
await fs.writeFile(args.output + "/report.json", JSON.stringify(result.report));
await fs.writeFile(
  args.output + "/observations.json",
  JSON.stringify(result.observations),
);
await fs.writeFile(
  args.output + "/observations.csv",
  observationsCsv(result.observations, {
    priceBasis: input.priceBasis,
    asOf: input.asOf,
  }),
);
for (const stock of result.stocks)
  await fs.writeFile(
    args.output + "/" + stock.symbol + "-signals.json",
    JSON.stringify(stock.signals),
  );
console.log(
  JSON.stringify(
    {
      quarters: result.report.coverage.map((c) => ({
        symbol: c.symbol,
        models: c.models.map((m) => [m.model, m.scored]),
      })),
      comparison: result.report.comparison.pairs.filter((p) => p.a === "A"),
      holdout3mSector: result.report.panels
        .filter(
          (p) =>
            p.horizon === 3 && p.basis === "sector" && p.split === "holdout",
        )
        .map((p) => ({
          model: p.model,
          n: p.overall.observations,
          months: p.overall.months,
          positive: p.positive.mean,
          negative: p.negative.mean,
          spread: p.positiveMinusNegative.mean,
          pairedMonths: p.positiveMinusNegative.months,
          ic: p.ic.mean,
        })),
    },
    null,
    2,
  ),
);

const csv = (rows) => {
  const keys = [...new Set(rows.flatMap(Object.keys))],
    escape = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return [
    keys.map(escape).join(","),
    ...rows.map((r) => keys.map((k) => escape(r[k])).join(",")),
  ].join("\r\n");
};
await fs.writeFile(
  args.output + "/results.csv",
  csv(
    result.report.panels.flatMap((p) =>
      [
        ["All", p.overall],
        ["Positive", p.positive],
        ["Negative", p.negative],
        ["Positive minus negative", p.positiveMinusNegative],
        ["Top minus bottom", p.topMinusBottom],
        ...p.buckets.map((b) => ["Q" + b.bucket, b]),
        ...Object.entries(p.regimes),
        ...Object.entries(p.sectors),
      ].map(([group, r]) => ({
        study: result.report.spec.id,
        priceBasis: result.report.priceBasis,
        model: p.model,
        horizon: p.horizon,
        basis: p.basis,
        split: p.split,
        group,
        mean: r.mean,
        median: r.median,
        observations: r.observations,
        companies: r.companies,
        months: r.months,
        hitRate: r.hitRate,
        inference: r.inference?.eligible,
      })),
    ),
  ),
);
await fs.writeFile(
  args.output + "/coverage.csv",
  csv(
    result.report.coverage.flatMap((c) =>
      c.models.map((m) => ({
        symbol: c.symbol,
        sector: c.sector,
        model: m.model,
        periods: c.periods,
        scored: m.scored,
        firstScore: m.firstScore,
        lastScore: m.lastScore,
        missingInterest: c.interest.missing,
        zeroInterest: c.interest.zero,
        negativeInterest: c.interest.negative,
        nonpositiveEbit: c.interest.nonpositiveEbit,
        nonpositiveCapital: c.capital.nonpositive,
        invalidTax: c.tax.invalidRate,
        flags: Object.keys(m.flags).join("|"),
      })),
    ),
  ),
);
