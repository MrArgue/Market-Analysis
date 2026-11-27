import fs from "node:fs";
import {
  metricLibrary,
  statementIndex,
  metricSeries,
} from "../src/financial-metrics.js";
import { transformSeries } from "../../work/market-analysis-methodology/src/factor-transformations.js";
import { calculateFundamentals } from "../../work/market-analysis-methodology/src/fundamental-math.js";
const [inputFile, outputFile, cutoff = "2026-11-27"] = process.argv.slice(2);
if (!inputFile || !outputFile)
  throw Error(
    "Usage: node scripts/factor-rollout-coverage.js INPUT.json OUTPUT.json [CUTOFF]",
  );
const input = JSON.parse(fs.readFileSync(inputFile)),
  totals = Object.fromEntries(
    Object.keys(metricLibrary).map((id) => [
      id,
      {
        metric: id,
        definition: metricLibrary[id].formula,
        unit: metricLibrary[id].unit,
        currentCompanies: 0,
        currentZ40Companies: 0,
        rawValid: 0,
        rawDated: 0,
        snapshotZ40Valid: 0,
        causalZ40Valid: 0,
        quality: {},
      },
    ]),
  ),
  composite = [],
  roicWindows = [
    { type: "difference_mean", window: 12, minimum: 12 },
    { type: "zscore", window: 80, minimum: 20 },
  ];
for (const c of input.companies) {
  const idx = statementIndex(c.statements);
  for (const id of Object.keys(metricLibrary)) {
    const series = metricSeries(idx, id, cutoff),
      z = transformSeries(series, [
        { type: "zscore", window: 40, minimum: 20 },
      ]),
      t = totals[id];
    t.currentCompanies += Number(Number.isFinite(series.at(-1)?.value));
    t.currentZ40Companies += Number(Number.isFinite(z.at(-1)?.value));
    t.rawValid += series.filter((r) => Number.isFinite(r.value)).length;
    t.rawDated += series.length;
    t.snapshotZ40Valid += z.filter((r) => Number.isFinite(r.value)).length;
    for (const r of series) {
      for (const f of r.flags) t.quality[f] = (t.quality[f] ?? 0) + 1;
      const anchor = idx.lookup(
        r.fiscalQuarter,
        metricLibrary[id].anchor,
        cutoff,
      );
      const known = [r.available, anchor?.available_date]
        .filter(Boolean)
        .sort()
        .at(-1);
      if (!known) continue;
      const point = transformSeries(metricSeries(idx, id, known), [
        { type: "zscore", window: 40, minimum: 20 },
      ]).find((v) => v.fiscalQuarter === r.fiscalQuarter);
      if (Number.isFinite(point?.value)) t.causalZ40Valid++;
    }
  }
  if (c.sector !== "Financials") {
    const rows = calculateFundamentals(c.statements, {
        years: 20,
        minimum: 20,
        roic: "provider-quarterly",
      }),
      counts = {
        symbol: c.symbol,
        quarters: rows.length,
        native: 0,
        nopat: 0,
        pretax: 0,
        nativeSignals: 0,
        nopatSignals: 0,
        pretaxSignals: 0,
      };
    for (const r of rows) {
      if (!r.available || r.available > cutoff) continue;
      const other = Object.entries(r.components).filter(
        ([k, v]) => k !== "roic" && Number.isFinite(v.z),
      ).length;
      for (const [name, id] of [
        ["native", "roic_provider_quarterly"],
        ["nopat", "roic_nopat"],
        ["pretax", "roic_pretax"],
      ]) {
        const z = transformSeries(
          metricSeries(idx, id, r.available),
          roicWindows,
        ).find((s) => s.fiscalQuarter === r.fiscalQuarter)?.value;
        if (Number.isFinite(z)) counts[name + "Signals"]++;
        if (other + Number(Number.isFinite(z)) >= 4) counts[name]++;
      }
    }
    composite.push(counts);
  }
  console.log(c.symbol + " complete");
}
const out = {
  cutoff,
  companies: 59,
  normalization: {
    signal:
      "raw metric z-score, prior 40 quarter slots, minimum 20 valid, current excluded",
    composite:
      "coverage only: ROIC minus strict previous 12 quarters, prior 80 transformed quarter slots, minimum 20; other four unchanged; minimum four valid components",
  },
  metrics: Object.values(totals),
  composite,
};
fs.writeFileSync(outputFile, JSON.stringify(out));
