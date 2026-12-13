import fs from "node:fs";
const root = process.argv[2] ?? "../../outputs/technical-cagr",
  read = (p) => JSON.parse(fs.readFileSync(p)),
  round = (x) =>
    typeof x === "number"
      ? Number.isFinite(x)
        ? +x.toPrecision(10)
        : null
      : x,
  compact = (x) => JSON.parse(JSON.stringify(x, (_, v) => round(v)));
const raw = read(root + "/results/study-results.json"),
  aligned = read(root + "/results-aligned/study-results.json");
const months = [...new Set(raw.monthly.map((x) => x.month))].sort();
const datasets = [raw, aligned].map((r, i) => ({
  id: i ? "aligned" : "unrestricted",
  label: i
    ? "Coverage-Screened Sensitivity (998)"
    : "Unrestricted Frozen Universe (1004)",
  included: r.coverage.included,
  summaries: r.summaries,
  forwards: r.forwards,
  legacy: r.legacy,
  legacyEpisodes: r.legacyEpisodes,
  hypotheses: r.hypotheses,
  strongWeak: r.strongWeak,
  subperiods: r.subperiods.map((x) =>
    Object.fromEntries(
      [
        "timing",
        "group",
        "period",
        "fullPeriodCagr",
        "relativeCagr",
        "conditionalAnnualized",
        "annualVolatility",
        "maximumDrawdown",
        "observed",
        "missing",
        "annualOneWayTurnover",
      ].map((k) => [k, x[k]]),
    ),
  ),
  uncertainty: r.uncertainty,
  matchedTiming: r.matchedTiming,
  matchedForward: r.matchedForward,
  curves: [
    ...new Set(r.monthly.map((x) => [x.timing, x.group, x.basis].join("|"))),
  ].map((key) => ({
    key,
    points: r.monthly
      .filter((x) => [x.timing, x.group, x.basis].join("|") === key)
      .map((x) => [x.wealth, x.benchmarkWealth, x.cumulativeMissing]),
  })),
}));
const result = compact({
  months,
  version: raw.version,
  freeze: read(root + "/research-freeze.json"),
  plan: read(root + "/frozen-analysis-plan.json"),
  screen: read(root + "/coverage-screen-amendment.json"),
  dataSets: datasets,
  missingOutcomeSecurities: read(root + "/missing-outcome-audit.json").map(
    ({ dates, openDates, ...r }) => r,
  ),
  limitations: [
    "Frozen current-member Russell 1000 proxy, not historical index membership. Survivorship, current classifications and retrospective source-vintage biases are substantial.",
    "Unrestricted full-period CAGR is withheld where formed holdings have unobservable returns. Observed-session wealth omits those sessions and is not an investable calendar strategy.",
    "The 998-company coverage screen is explicitly ex post and can amplify survivorship and missing-terminal-return bias. It is a sensitivity, not a preferred model.",
    "CC assumes execution at the very close that reveals the completed signal and is nonimplementable. OO uses following-open execution and the next open as exit; fills, spreads, taxes and dividend timing are not certified.",
    "Broad total-return benchmark is SPY; the unchanged Technical Score signal benchmark remains ^GSPC. Sector-relative returns match each portfolio’s own sector weights using fixed contemporary ETF mapping.",
    "No thresholds, moving averages or weights were optimized. These tests do not evaluate a fundamentally filtered selection process, and no winning strategy is selected.",
    "HAC and 63-session date blocks address temporal dependence conditionally on this selected universe, not membership/restatement bias. Overlapping forward-return observations are not independent.",
    "Monthly first/last periods can be partial; regime returns are conditional, not full-calendar CAGR. Fees are hypothetical gross-traded-dollar scenarios.",
  ],
});
fs.writeFileSync("docs/technical-score-results.json", JSON.stringify(result));
for (const [a, b] of [
  ["results/portfolio-summary.csv", "technical-score-unrestricted-summary.csv"],
  [
    "results-aligned/portfolio-summary.csv",
    "technical-score-aligned-summary.csv",
  ],
  ["results/forward-returns.csv", "technical-score-unrestricted-forward.csv"],
  [
    "results-aligned/forward-returns.csv",
    "technical-score-aligned-forward.csv",
  ],
  ["results/coverage.csv", "technical-score-coverage.csv"],
  ["catchup-exceptions.csv", "catchup-completion-exceptions.csv"],
])
  fs.copyFileSync(root + "/" + a, "docs/" + b);
console.log({
  publicBytes: fs.statSync("docs/technical-score-results.json").size,
});
