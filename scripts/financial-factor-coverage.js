import fs from "node:fs";
import {
  metricLibrary,
  statementIndex,
  metricSeries,
  metricCoverage,
} from "../src/financial-metrics.js";
import { transformSeries } from "../src/factor-transformations.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validDate } from "../src/technical.js";
const [inputFile, outputDir, cutoff] = process.argv.slice(2);
if (!inputFile || !outputDir || !validDate(cutoff))
  throw Error(
    "Usage: node scripts/financial-factor-coverage.js INPUT.json OUTPUT_DIRECTORY YYYY-MM-DD",
  );
const input = JSON.parse(fs.readFileSync(inputFile));
fs.mkdirSync(outputDir, { recursive: true });
const out = pathToFileURL(resolve(outputDir) + "/"),
  rows = [],
  summary = [];
for (const c of input.companies) {
  const idx = statementIndex(c.statements);
  for (const m of metricCoverage(idx, cutoff)) {
    const transformed = transformSeries(metricSeries(idx, m.metric, cutoff), [
        { type: "zscore", window: 40, minimum: 20 },
      ]),
      latest = transformed.at(-1);
    const { latest: rawLatest, ...counts } = m;
    rows.push({
      symbol: c.symbol,
      sector: c.sector,
      ...counts,
      latestRawEligible: Number.isFinite(rawLatest),
      latestFiscalDate: latest?.periodEnd ?? null,
      latestZ40Eligible: Number.isFinite(latest?.value),
      latestZPriorN: latest?.trace.at(-1).n ?? 0,
      latestZFirst: latest?.trace.at(-1).first ?? null,
      latestZLast: latest?.trace.at(-1).last ?? null,
    });
  }
}
for (const m of Object.values(metricLibrary)) {
  const r = rows.filter((r) => r.metric === m.id);
  summary.push({
    id: m.id,
    category: m.category,
    validQuarters: r.reduce((s, x) => s + x.valid, 0),
    latestEligible: r.filter((x) => x.latestRawEligible).length,
    latestZ40Eligible: r.filter((x) => x.latestZ40Eligible).length,
  });
}
function csv(name, data) {
  const keys = [...new Set(data.flatMap(Object.keys))],
    q = (v) =>
      '"' +
      String(
        v == null ? "" : typeof v === "object" ? JSON.stringify(v) : v,
      ).replaceAll('"', '""') +
      '"';
  fs.writeFileSync(
    new URL(name, out),
    [
      keys.map(q).join(","),
      ...data.map((r) => keys.map((k) => q(r[k])).join(",")),
    ].join("\r\n"),
  );
}
csv("financial-factor-coverage.csv", rows);
csv("financial-factor-coverage-summary.csv", summary);
const analysis = [];
for (const c of input.companies) {
  const idx = statementIndex(c.statements),
    nopat = metricSeries(idx, "roic_nopat", cutoff).at(-1),
    pretax = metricSeries(idx, "roic_pretax", cutoff).at(-1),
    verified = metricSeries(idx, "interest_verified", cutoff).at(-1),
    reported = metricSeries(idx, "interest_reported", cutoff).at(-1);
  const q = reported?.fiscalQuarter;
  const raw = Array.from(
    { length: 4 },
    (_, i) => idx.lookup(q - i, "income", cutoff)?.payload.interestExpense,
  );
  analysis.push({
    symbol: c.symbol,
    sector: c.sector,
    nopatEligible: Number.isFinite(nopat?.value),
    nopatFlags: nopat?.flags,
    pretaxEligible: Number.isFinite(pretax?.value),
    verifiedInterestEligible: Number.isFinite(verified?.value),
    reportedInterestEligible: Number.isFinite(reported?.value),
    reportedInterestFlags: reported?.flags,
    missingInterestQuarters: raw.filter((v) => !Number.isFinite(v)).length,
    zeroInterestQuarters: raw.filter((v) => v === 0).length,
    negativeInterestQuarters: raw.filter((v) => v < 0).length,
  });
}
csv("financial-factor-capital-interest-audit.csv", analysis);
const defs = Object.values(metricLibrary)
  .map(
    (m) =>
      "| " +
      m.id +
      " | " +
      m.category +
      " | " +
      m.unit +
      " | " +
      m.anchor +
      " | " +
      m.formula.replaceAll("|", "\\|") +
      " |",
  )
  .join("\n");
fs.writeFileSync(
  new URL("financial-factor-definitions.md", out),
  "# Financial Metric Registry v1\n\nGenerated from `src/financial-metrics.js`. Ratios are fractions (0.10 = 10%), not percentage points unless explicitly a ratio change. Monetary fields use provider-reported currency units, not millions. All observations are quarterly; TTM is exactly four consecutive fiscal quarters. Missing quarters are not bridged.\n\n| Identifier | Category | Unit | Anchor statement | Exact formula |\n|---|---|---|---|---|\n" +
    defs +
    "\n",
);
console.log(
  JSON.stringify(
    {
      companies: input.companies.length,
      summary,
      pretaxRecovers: analysis
        .filter((r) => !r.nopatEligible && r.pretaxEligible)
        .map((r) => r.symbol),
      reportedRecovers: analysis
        .filter(
          (r) => !r.verifiedInterestEligible && r.reportedInterestEligible,
        )
        .map((r) => r.symbol),
      capitalFailures: analysis
        .filter((r) => !r.nopatEligible)
        .map((r) => ({ symbol: r.symbol, flags: r.nopatFlags })),
      negative: analysis
        .filter((r) => r.negativeInterestQuarters)
        .map((r) => r.symbol),
    },
    null,
    2,
  ),
);
