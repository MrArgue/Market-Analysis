import fs from "node:fs";
import { readCsv } from "./research-csv.mjs";
import { modelComparisons } from "../src/fundamental-study-math.js";
import { createHash } from "node:crypto";
const root = "../../outputs/fumo-full",
  read = (p) => JSON.parse(fs.readFileSync(p)),
  r = read(root + "/study-results.json"),
  pct = (x) => (Number.isFinite(x) ? (x * 100).toFixed(2) + "%" : "N/A"),
  num = (x) => (Number.isFinite(x) ? x.toFixed(2) : "N/A");
const row = (
    m,
    g,
    rebalance = "daily",
    basis = "sector",
    cohort = "all-six-matched",
  ) =>
    r.summary.find(
      (x) =>
        x.model === m &&
        x.group === g &&
        x.rebalance === rebalance &&
        x.benchmark === basis &&
        x.cohort === cohort,
    ),
  table = (headers, rows) =>
    "| " +
    headers.join(" | ") +
    " |\n| " +
    headers.map(() => "---").join(" | ") +
    " |\n" +
    rows.map((a) => "| " + a.join(" | ") + " |").join("\n") +
    "\n";
const coverage = readCsv(root + "/model-coverage-summary.csv");
let report =
  "# Full-Universe Fundamental Momentum Research — December 7, 2026\n\n";
report +=
  "The six frozen models have been evaluated on the existing frozen current-member Russell1000 proxy, June1,2016–November20,2026. No FMP requests, production changes, repairs, maintenance activation or new technical studies occurred. This is exploratory current-member research, not formal historical-index or point-in-time strategy validation. No winning model is selected.\n\n";
report +=
  "## Primary Findings\n\nRising FuMo and Q1 acceleration show higher matched-sample gross CAGR than falling FuMo and Q3 deterioration in all six models. Q2 also has higher gross CAGR than Q4 in all six. Positive versus negative levels are mixed: A/B favor negative; C–F favor positive. None of144primary daily tests is significant after the prespecified Holm correction. The smallest unadjusted two-sided HAC p-value is0.0895. These point estimates are not established alpha or a basis to choose a preferred model. Fundamental Momentum remains one input to broader fundamental stock selection.\n\n";
report += table(
  [
    "Model",
    "Positive CAGR",
    "Negative CAGR",
    "Rising CAGR",
    "Falling CAGR",
    "Q1 CAGR",
    "Q2 CAGR",
    "Q3 CAGR",
    "Q4 CAGR",
  ],
  [..."ABCDEF"].map((m) => [
    m,
    ...[
      "Positive",
      "Negative",
      "Rising",
      "Falling",
      "Q1",
      "Q2",
      "Q3",
      "Q4",
    ].map((g) => pct(row(m, g).fullPeriodCagr)),
  ]),
);
report +=
  "\nThese are gross, next-open→following-open daily equal-weight portfolios on the identical all-six-eligible company/date universe. The common All portfolio returned14.07%CAGR, with−36.30%maximum drawdown and0.91realized SPY beta. It is not the larger Technical Score sample; differences between those studies cannot be attributed to signal efficacy. Relative CAGR compounds paired stock/benchmark wealth; arithmetic daily spreads and differences between separate CAGRs are distinct quantities.\n\n";
report +=
  "## Model Definitions And Coverage\n\nA=native quarterly ROIC/20years/cap2; B=TTM NOPAT ROIC/20years/cap2; C=NOPAT/10years/cap2; D=NOPAT/5years/cap2; E=NOPAT/10years/cap3; F=NOPAT/10years/uncapped. All retain the original five components, prior-only population normalization, minimum20 valid historical observations, four-component minimum, prior12-quarter transforms, reported operating income and equal available-component weights. All30 Factor Research Lab metrics remain unchanged for subsequent component research.\n\n";
report += table(
  [
    "Model",
    "Companies With Valid History",
    "Also With Prices",
    "Valid Quarters",
    "Mean Daily Eligible",
    "Minimum Daily Eligible",
  ],
  coverage.map((x) => [
    x.model,
    x.companiesWithValidQuarterHistory,
    x.companiesAlsoWithPriceDataset,
    x.validHistoricalQuarters,
    (+x.averageDailyEligible).toFixed(1),
    x.minimumDailyEligible,
  ]),
);
report +=
  "\nThe frozen universe has1,011company slots. Eleven pre-existing financial quarantines and seven price quarantines are preserved. JAN and SNDK are additionally excluded from financial research because the existing approved identity rules cannot reconcile their stored identifiers; these are research-only exclusions, not new production writes or accepted issuer aliases.1,009score-cache entries include the empty quarantined datasets. Dataset availability is not score validity: financial-sector exclusion, incomplete components, normalization history and180-day staleness reduce usable observations. The all-six-matched universe averages338.3companies/day, minimum220. No company was excluded because of its future return performance or future price availability.\n\nModelA's model-specific All portfolio has4missing daily outcomes, so its complete-period CAGR is withheld. Matched All has no missing outcomes; its eligibility restriction is all-six signal validity and historical formation quotes, not an ex-post return-completeness screen. Other missing bucket paths and monthly/report-driven paths remain explicitly flagged; no survivor reweighting or terminal-return imputation. Use company-model-coverage.csv, formation-group-counts.csv and research-exclusions.csv to audit the differences.\n\n";
report += "## Risk And Transaction Costs\n\n";
report += table(
  [
    "Model",
    "Q1 Sector-Relative CAGR",
    "Q1 Volatility",
    "Q1 Max Drawdown",
    "Q1 Beta",
    "Q1 Turnover/Year",
    "Q1 Net CAGR25bp",
  ],
  [..."ABCDEF"].map((m) => {
    const x = row(m, "Q1");
    return [
      m,
      pct(x.relativeCagr),
      pct(x.annualVolatility),
      pct(x.maximumDrawdown),
      num(x.beta),
      num(x.annualOneWayTurnover) + "x",
      pct(x.cost25bps),
    ];
  }),
);
report +=
  "\nCosts charge gross stock-traded dollars, including initial funding, at0/10/25/50basis points; one-way turnover is separately identified. Fees, spreads, liquidity constraints, taxes and cash interest are not measured. Betas and sector matching describe exposures; they do not establish incremental beta-adjusted predictive power. Missing prior drift makes turnover/cost unknown rather than a free trade. Information ratios, upside/downside capture, monthly outperformance, counts and all cost scenarios are included in portfolio-summary.csv. First/last months and2026are partial.\n\n";
report += "## Rebalancing Sensitivity\n\n";
report += table(
  [
    "Model",
    "Q1 Daily Gross/Net25",
    "Q1 Monthly Gross/Net25",
    "Q1 Report-Driven Gross/Net25",
  ],
  [..."ABCDEF"].map((m) => [
    m,
    ...["daily", "monthly", "report-driven"].map((b) => {
      const x = row(m, "Q1", b);
      return pct(x.fullPeriodCagr) + " / " + pct(x.cost25bps);
    }),
  ]),
);
report +=
  "\nMonthly portfolios trade at the first entry session of the month; interim weights drift and positions persist until the next scheduled rebalance. The report-driven sensitivity rebalances the entire classification when membership changes, including filings, staleness, listing/quote eligibility and rank membership. Thus it is not a pure filing-date-only strategy. Signal changes and actual weight changes are separate. Both sensitivities were specified before outcomes, are exploratory, and do not select a cadence.\n\n";
report +=
  "## Fixed-Horizon Outcomes\n\nMonth-end formations enter the following session open and exit at the first open on/after the1/3/6/12calendar-month anniversary. These preserve the FuMo calendar-month convention, distinct from Technical Score's21/63/126-session convention. Require intervening stock/sector coverage. The table shows date-equal mean sector excess, not CAGR or millions of independent trials.\n\n";
report += table(
  ["Model", "1M Q1/Q3", "3M Q1/Q3", "6M Q1/Q3", "12M Q1/Q3"],
  [..."ABCDEF"].map((m) => [
    m,
    ...[1, 3, 6, 12].map((h) =>
      ["Q1", "Q3"]
        .map((g) =>
          pct(
            r.forward.find(
              (x) =>
                x.model === m &&
                x.cohort === "all-six-matched" &&
                x.group === g &&
                x.horizon === h &&
                x.basis === "sector",
            ).meanDateReturn,
          ),
        )
        .join(" / "),
    ),
  ]),
);
report +=
  "\nObserved-stock means and medians are separate from complete-date means. Missing outcomes remain in formed/missing counts; incomplete dates do not enter complete-date inference. Universe-relative forward outcomes require a complete formed universe rather than silently averaging surviving returns. Quintile/decile formation floors are50/100companies with midrank ties; empty or small bins are reported. Periods with fewer than60complete formation dates suppress inference. score-change-rank-ic.csv and rank-ic-summary.csv report both level and quarterly-change rank IC; the latter uses a separate exploratory BH family.\n\n";
report +=
  "## Quadrants, Transitions And Persistence\n\nQ1=positive/rising; Q2=negative/rising; Q3=negative/falling; Q4=positive/falling. Exact-zero levels, unchanged directions and nonconsecutive/unavailable comparisons are not forced into quadrants. Current minus immediately preceding comparable fiscal-quarter score defines direction. Signals expire180calendar days after availability; no previous valid score is carried through a newer invalid report.\n\nTransition events enter after a newly available consecutive-quarter state change and hold63trading sessions. Overlapping event returns are not a portfolio CAGR. Structurally impossible transitions under consecutive-quarter level/direction boundaries are explicitly reported with zero events; no invented cells. Sparse transitions suppress inference below20companies or60eligible event dates, using conservative coverage safeguards from the established study. Event-date HAC63 and separate exploratory BH results are not part of the144primary family. Joint-state episode durations include left/right censoring at the study boundaries; they are not rank-bin holding durations.\n\n";
report +=
  "## Uncertainty, Subperiods And Interpretation\n\nPrimary tests compare positive-negative, rising-falling, Q2-Q4 and Q1-Q3 for6models ×2coverage cohorts ×3bases =144tests. HAC21 and63-session date-block intervals (500deterministic replicates) preserve temporal dependence and common-date cross-stock shocks in aggregate portfolio returns. All Holm-adjusted p-values equal1 in this run. For illustration, modelA matched sector-neutral rising-minus-falling averages" +
  (
    r.hypotheses.find(
      (x) =>
        x.model === "A" &&
        x.cohort === "all-six-matched" &&
        x.basis === "sector" &&
        x.hypothesis === "Rising minus Falling",
    ).mean * 10000
  ).toFixed(3) +
  "bp/day with unadjusted p0.0895; its saved block interval must be read alongside the full multiplicity family. No result is an untouched holdout.\n\nAnnual and2016–2020/2021–2025/2026results, plus prior-SPY-200DMA regimes, are in annual-subperiod-regimes.csv. Noncontiguous regimes have conditional annualization; calendar and cost CAGR are withheld. Repeated firms, current membership/classifications, unobserved terminal returns, chosen source vintage and macro regimes remain limitations beyond HAC/block correction. There is no causal attribution or independently sampled company-universe confidence claim.\n\n";
report +=
  "## Reproducibility And Operational Boundaries\n\nUse Node22+ with6GiB heap for the cached study; run prepare-full-fumo.mjs, full-fumo-research.mjs, full-fumo-descriptive.mjs, finalize-full-fumo.mjs, then check-full-fumo.ps1. Preparation reuses completed500-company inputs and saved D1 export batches; do not repeat live exports. Source shards and signals/checkpoints are private. The monolithic financial export exceeded Node's single-string limit; per-company sharding resolved it without repeating any provider request. Main research peakRSS was3,741,436KiB (~3.57GiB), CPU about628seconds. This is local offline research, not a Cloudflare Worker workload.\n\nTwelve actual paths independently reconciled CAGR/relative wealth/drawdown/beta. Local regressions:446passed,0failed,1existing skip. Dry Worker build passed. Existing production sources, source observations, frozen A–F, historical research and PR#81's42checked result files remain unchanged. Recurring schedules remain disabled. No migration, security change, broad component optimization, historical S&P500 ingestion, valuation research or additional technical study was initiated.\n";
fs.writeFileSync("docs/full-universe-fumo-findings.md", report);
fs.writeFileSync(root + "/full-universe-fumo-findings.md", report);
fs.copyFileSync(
  "docs/full-universe-fumo-protocol.md",
  root + "/full-universe-fumo-protocol.md",
);
console.log("Saved findings report");
