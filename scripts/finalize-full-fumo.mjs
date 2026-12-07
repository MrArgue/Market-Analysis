import fs from "node:fs";
import path from "node:path";
import { modelComparisons } from "../src/fundamental-study-math.js";
import { adjustedP, average } from "../src/portfolio-research.js";
const root = path.resolve("../../outputs/fumo-full"),
  read = (p) => JSON.parse(fs.readFileSync(p)),
  r = read(root + "/study-results.json"),
  csv = (file, rows) => {
    const cols = [...new Set(rows.flatMap(Object.keys))],
      q = (x) =>
        '"' +
        String(
          x == null ? "" : typeof x === "object" ? JSON.stringify(x) : x,
        ).replaceAll('"', '""') +
        '"';
    fs.writeFileSync(
      root + "/" + file,
      [
        cols.map(q).join(","),
        ...rows.map((r) => cols.map((k) => q(r[k])).join(",")),
      ].join("\r\n"),
    );
  };
const seen = new Set();
r.annual = r.annual.filter((x) => {
  const k = [x.model, x.cohort, x.rebalance, x.group, x.period].join("|");
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});
for (const x of r.annual) {
  if (x.period.startsWith("SPY "))
    for (const key of [
      "fullPeriodCagr",
      "relativeCagr",
      "cost10bps",
      "cost25bps",
      "cost50bps",
    ])
      x[key] = null;
  if (x.turnoverMissingDays > 0)
    for (const key of ["cost10bps", "cost25bps", "cost50bps"]) x[key] = null;
}
for (const x of r.transitions) {
  x.suppressed = x.companies < 20 || x.hac_n < 60;
  x.inference = "exploratory event-date HAC63; not strategy CAGR";
  if (x.suppressed)
    for (const key of ["hac_p", "hac_t", "hac_se"]) x[key] = null;
}
for (const model of "ABCDEF")
  for (const cohort of ["model-specific", "all-six-matched"])
    for (const a of ["Q1", "Q2", "Q3", "Q4"])
      for (const b of ["Q1", "Q2", "Q3", "Q4"]) {
        if (
          a === b ||
          r.transitions.some(
            (x) =>
              x.model === model &&
              x.cohort === cohort &&
              x.transition === a + " to " + b,
          )
        )
          continue;
        r.transitions.push({
          model,
          cohort,
          transition: a + " to " + b,
          holdingSessions: 63,
          events: 0,
          observed: 0,
          companies: 0,
          suppressed: true,
          reason:
            (["Q1", "Q4"].includes(a) && b === "Q2") ||
            (["Q2", "Q3"].includes(a) && b === "Q4")
              ? "incompatible with consecutive-quarter level/direction boundaries"
              : "no observed eligible events",
        });
      }
const bh = adjustedP(
  r.transitions.map((x) => x.hac_p),
  "bh",
);
r.transitions.forEach(
  (x, i) => (x.exploratoryBH = x.suppressed ? null : bh[i]),
);
for (const x of r.forward) {
  x.minimumCoverage = "quintile formation n>=50; decile n>=100; midrank ties";
  x.inferenceSuppressed = x.completeDates < 60;
  if (x.inferenceSuppressed)
    for (const k of ["hac_p", "hac_t", "hac_se"]) x[k] = null;
  x.observedOnlyMeanWarning =
    x.missing > 0
      ? "Incomplete outcomes excluded only from observed-only summary; complete-date mean/inference withheld on incomplete date"
      : "";
}
const stocks = fs
  .readdirSync(root + "/signals")
  .map((p) => read(root + "/signals/" + p))
  .map((s) => ({
    ...s,
    signals: Object.fromEntries(
      Object.entries(s.signals).map(([m, rows]) => [
        m,
        rows.filter((r) => r.available && r.available <= "2026-11-20"),
      ]),
    ),
  }));
const comparisons = modelComparisons(stocks);
fs.writeFileSync(
  root + "/model-correlations.json",
  JSON.stringify(comparisons),
);
csv(
  "model-correlations.csv",
  comparisons.pairs.map((x) => ({
    modelA: x.a,
    modelB: x.b,
    ...x.pairwise,
    allSixN: x.allSixMatched.n,
    allSixCorrelation: x.allSixMatched.pearson,
    allSixSignAgreement: x.allSixMatched.signAgreement,
    unmatchedA: x.unmatchedA,
    unmatchedB: x.unmatchedB,
  })),
);
csv("annual-subperiod-regimes.csv", r.annual);
csv("quadrant-transitions.csv", r.transitions);
csv("forward-returns.csv", r.forward);
fs.writeFileSync(root + "/study-results.json", JSON.stringify(r));
const manifest = read(root + "/input-manifest-private.json");
csv("research-exclusions.csv", [
  ...manifest.quarantines.map((q) => ({
    symbol: q.symbol,
    dataset: q.dataset,
    rule: q.rule,
    status: "existing production quarantine; preserved",
    observationsPreserved: true,
    additionalProviderRequests: 0,
  })),
  ...r.coverage
    .filter((c) => c.reason)
    .map((c) => ({
      symbol: c.symbol,
      dataset: "fundamental research",
      rule: c.detail,
      status:
        "additional research-only identity exclusion; no production mutation",
      observationsPreserved: true,
      additionalProviderRequests: 0,
    })),
]);
const coverage = [];
for (const m of "ABCDEF") {
  const rows = r.coverage.filter((c) => Number(c[m + "ValidQuarters"]) > 0),
    q = rows.reduce((s, c) => s + c[m + "ValidQuarters"], 0),
    all = r.summary.find(
      (x) =>
        x.model === m &&
        x.cohort === "model-specific" &&
        x.group === "All" &&
        x.rebalance === "daily" &&
        x.benchmark === "sector",
    ),
    matched = r.summary.find(
      (x) =>
        x.model === m &&
        x.cohort === "all-six-matched" &&
        x.group === "All" &&
        x.rebalance === "daily" &&
        x.benchmark === "sector",
    );
  coverage.push({
    model: m,
    companiesWithValidQuarterHistory: rows.length,
    companiesAlsoWithPriceDataset: rows.filter((c) => c.priceAvailable).length,
    validHistoricalQuarters: q,
    averageDailyEligible: all.averageCount,
    minimumDailyEligible: all.minimumCount,
    matchedAverageDaily: matched.averageCount,
    matchedMinimumDaily: matched.minimumCount,
    allPortfolioMissingDays: all.missing,
    matchedPortfolioMissingDays: matched.missing,
  });
}
csv("model-coverage-summary.csv", coverage);
console.log(
  JSON.stringify(
    {
      coverage,
      holmSignificant: r.hypotheses.filter((x) => x.holmP < 0.05).length,
      smallestRawP: Math.min(...r.hypotheses.map((x) => x.p ?? 1)),
      completeCagrRows: r.summary.filter((x) =>
        Number.isFinite(x.fullPeriodCagr),
      ).length,
      totalPortfolioRows: r.summary.length,
    },
    null,
    2,
  ),
);
