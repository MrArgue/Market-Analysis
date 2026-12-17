const percent = label => [label, "percent"];
const number = label => [label, "number"];
const count = label => [label, "count"];
const pValue = label => [label, "pValue"];
const portfolioColumns = {
  group: "Signal group",
  fullPeriodCagr: percent("Gross calendar CAGR"),
  conditionalAnnualized: percent("Gross conditional annualized"),
  relativeCagr: percent("Gross relative CAGR"),
  annualVolatility: percent("Volatility"),
  maximumDrawdown: percent("Max drawdown"),
  averageCount: number("Mean holdings"),
  missing: count("Missing sessions"),
  annualOneWayTurnover: ["One-way turnover / year", "multiple"],
  cost10bps: percent("Net CAGR at 10 bp"),
  cost25bps: percent("Net CAGR at 25 bp"),
  cost50bps: percent("Net CAGR at 50 bp"),
};
const statistics = {
  hypothesis: "Contrast",
  n: count("Paired dates"),
  mean: percent("Mean spread"),
  p: pValue("HAC p"),
  holmP: pValue("Holm p"),
  blockCI: ["Block 95% interval", "interval"],
};
const benchmarks = {market: "Market", sector: "Sector ETFs", universe: "Eligible universe"};
const bases = {absolute: "Absolute", sector: "Sector-relative", market: "Market-relative", universe: "Eligible universe-relative"};
const rebalance = {daily: "Daily", monthly: "Monthly", "report-driven": "Report-driven"};
const models = Object.fromEntries("ABCDEF".split("").map(model => [model, "Model " + model]));
const by = (label, initial, options = {}) => ({label, initial, options});
const table = (label, note, sources, filters, columns, options = {}) => ({
  label, note, sources, filters, columns, ...options,
});
const source = (path, fields) => ({path: "docs/" + path, fields});
const technical = (name) => [
  source("technical-score-unrestricted-" + name + ".csv", {cohort: "Unrestricted"}),
  source("technical-score-aligned-" + name + ".csv", {cohort: "Aligned"}),
];
const fumo = name => [source("fumo-full/" + name + ".csv.gz")];
const obos = name => [source("obos-combined/" + name + ".csv.gz")];
const technicalCohort = by("Cohort", "Unrestricted", {Unrestricted: "Unrestricted · 1,004 histories", Aligned: "Ex-post coverage sensitivity · 998 histories"});
const fumoCohort = by("Cohort", "all-six-matched", {"all-six-matched": "All six models matched", "model-specific": "Model-specific"});
const obosCohort = by("Cohort", "Matched", {Matched: "Matched Technical Score + OBOS", "OBOS-only": "OBOS-only", "Technical-only": "Technical Score only"});
const modelFilter = by("Model", "A", models);
const benchmark = by("Relative benchmark", "sector", benchmarks);
const technicalTiming = by("Execution", "oo", {oo: "Next open to following open", cc: "Close-to-close diagnostic"});
const fumoGroups = ["All", "Positive", "Negative", "Zero", "Rising", "Falling", "Unchanged", "Noncomparable", "Q1", "Q2", "Q3", "Q4"];
const portfolioNote = "Gross calendar CAGR compounds the entire simulated path, including cash sessions. Gross conditional annualization uses observed invested sessions. Net CAGR reflects only the stated hypothetical trading cost, charged per gross dollar traded including initial funding. Calendar and net CAGR require a complete path. Risk can describe observed sessions when paths are incomplete. Turnover is one-way.";
const forwardNote = "These are cumulative returns over fixed holding periods from formation. The portfolio view reports annualized returns from a rebalanced path. Forward outcomes can overlap. Review the date and outcome counts alongside each estimate.";

const wealthColumns = {
  group: "Signal group",
  date: "Saved date",
  wealth: "Gross wealth",
  relativeWealth: "Gross sector-relative wealth",
  cumulativeMissing: "Cumulative missing sessions",
};
const wealthNote = "Saved monthly gross wealth multiples before trading costs. Lines with missing sessions chain observed returns and omit unknown intervals. The CSV also includes saved sector-relative wealth and cumulative missing counts.";

export const studies = [
  {
    id: "technical-score-2026-11-20-v1",
    title: "Technical Score 50/100",
    description: "Six trend components, daily portfolio paths and forward returns by score.",
    revision: "f63c4fb1a7e3fea9fffae6379bcfa50bce937089",
    pull: 81,
    cutoff: "2026-11-20",
    returnFinding: "In the ex-post 998-company sensitivity, weak portfolios had higher gross CAGR than strong portfolios. Cost assumptions sharply reduced both results. The prespecified strong-minus-weak return contrast did not reach significance.",
    riskFinding: "Weak scores had greater downside semivariance after the study’s multiplicity correction. Strong portfolios generally had lower volatility and shallower drawdowns. These results describe risk in the frozen sample.",
    universe: "Frozen current-member Russell 1000 proxy. Of 1,011 slots, 1,004 have validated histories. The separately labeled 998-company sensitivity excludes six histories with missing formed outcomes.",
    methodology: "Six strict comparisons of stock-to-sector relative strength, stock-to-market relative strength and OBV against 50- and 100-session averages. Portfolio paths use equal weights and either following-open execution or diagnostic close-to-close timing. The saved nine-box study retains its price-return basis.",
    vintage: "November 20, 2026 source freeze. The main portfolio and forward tables use frozen dividend-adjusted stock, SPY and sector ETF data.",
    bias: "Current company and sector membership are applied retrospectively. Missing terminal outcomes are retained in the unrestricted cohort. The additional ex-post availability screen in the 998-company sensitivity adds survivorship bias.",
    detailedView: "/technical-research",
    evidence: {
      "Findings": "docs/technical-score-portfolio-research.md",
      "Frozen plan": "docs/technical-score-analysis-plan.json",
      "Source and engine hashes": "docs/technical-score-source-freeze.json",
      "Company coverage": "docs/technical-score-coverage.csv",
    },
    tables: {
      portfolios: table("Portfolios", portfolioNote, technical("summary"), {
        cohort: technicalCohort, timing: technicalTiming, benchmark,
      }, portfolioColumns),
      forward: table("Forward returns", forwardNote + " Horizons are trading sessions.", technical("forward"), {
        cohort: technicalCohort, horizon: by("Horizon (sessions)", "63"),
      }, {
        group: "Signal group", n: count("Stock outcomes"), formationDates: count("Formation dates"),
        meanAbsolute: percent("Mean absolute"), medianAbsolute: percent("Median absolute"),
        meanSectorExcess: percent("Mean sector excess"), hitRate: percent("Sector hit rate"), hacP: pValue("HAC p"),
      }),
      statistics: table("Statistical tests", "The tests use paired daily returns or downside second moments. Downside second moments are reported in squared return units. The block intervals are nominal.", [{...source("technical-score-cross-cohort-hypotheses.csv"), values: {cohort: {"Coverage-screened": "Aligned"}}}], {
        cohort: technicalCohort, timing: technicalTiming,
      }, {...statistics, mean: ["Mean effect", "technicalEffect"], blockCI: ["Block 95% interval", "technicalInterval"], crossCohortTimingHolmP: pValue("Cross-cohort Holm p")}),
      coverage: table("Coverage", "The ex-post sensitivity excludes these six securities because of missing formed-position outcomes. Full company history coverage and the exclusion rule are linked below.", [
        {path: "docs/technical-score-coverage-amendment.json", array: "excluded"},
      ], {}, {
        symbol: "Symbol", missingCC: count("Missing close-to-close outcomes"),
        missingOO: count("Missing open-to-open outcomes"),
      }),
    },
  },
  {
    id: "fundamental-momentum-2026-11-20-v1",
    title: "Fundamental Momentum Models A–F",
    description: "Level, quarter-to-quarter direction and the four level-by-direction quadrants.",
    revision: "6b4ed94b4323656d5ed8c8523f9cd87f48145c71",
    pull: 82,
    cutoff: "2026-11-20",
    returnFinding: "Gross matched CAGR favored rising over falling and Q1 over Q3 across all six models. Costs substantially reduced standalone outperformance. None of the 144 prespecified tests met the significance requirement.",
    riskFinding: "Drawdown, volatility, realized beta and sector-relative results describe observed portfolio exposures. The study did not establish incremental predictive power beyond beta.",
    universe: "Frozen current-member Russell 1000 proxy, 1,011 company slots. Model-specific eligibility is narrower. The all-six matched sample averages 338.3 eligible companies per day and reaches a minimum of 220.",
    methodology: "Frozen five-component models use information available before formation, a consecutive-quarter direction rule and a 180-day research expiry. Q1 is positive/rising, Q2 negative/rising, Q3 negative/falling, Q4 positive/falling. The portfolio table supports daily, monthly and report-driven rebalancing.",
    vintage: "November 20, 2026 freeze of stored financial statements and dividend-adjusted stock, SPY and sector ETF histories. Stored statement vintages may already contain revisions.",
    bias: "Company and sector membership are retrospective. Reporting availability and terminal return gaps limit inference. Missing held outcomes invalidate the bucket-day. The matched sample is screened for formation eligibility.",
    evidence: {
      "Findings and model definitions": "docs/full-universe-fumo-findings.md",
      "Frozen protocol": "docs/full-universe-fumo-protocol.md",
      "Full-resolution exports and offline charts": "docs/fumo-full/README.md",
    },
    tables: {
      portfolios: table("Portfolios", portfolioNote + " Rank portfolios are in the full-resolution exports.", fumo("portfolio-summary"), {
        model: modelFilter, cohort: fumoCohort, rebalance: by("Rebalance", "daily", rebalance), benchmark,
      }, {...portfolioColumns, beta: number("Realized beta")}, {groups: fumoGroups}),
      forward: table("Forward returns", forwardNote + " Horizons are calendar months. Date and stock means use the observed outcomes described in the frozen protocol.", fumo("forward-returns"), {
        model: modelFilter, cohort: fumoCohort, horizon: by("Horizon (months)", "3"), basis: by("Return basis", "sector", bases),
      }, {
        group: "Signal group", observed: count("Observed outcomes"), missing: count("Missing outcomes"),
        completeDates: count("Complete dates"), meanDateReturn: percent("Mean date return"),
        meanStockReturn: percent("Mean stock return"), hitRate: percent("Hit rate"), hac_p: pValue("HAC p"),
        inferenceSuppressed: "Inference suppressed",
      }, {groups: fumoGroups}),
      wealth: table("Wealth chart", wealthNote + " Daily rebalancing on the all-six matched cohort, with sector ETF comparisons.", fumo("monthly-wealth"), {
        model: modelFilter,
      }, wealthColumns, {
        chart: true, where: {cohort: "all-six-matched", rebalance: "daily", basis: "sector"},
        groups: ["Rising", "Falling", "Q1", "Q2", "Q3", "Q4"],
      }),
      statistics: table("Statistical tests", "Holm correction spans 144 daily tests across models, cohorts and return bases. Block intervals are nominal.", fumo("primary-hypotheses"), {
        model: modelFilter, cohort: fumoCohort, basis: by("Return basis", "sector", bases),
      }, statistics),
      coverage: table("Coverage", "Availability counts are distinct from signal eligibility at formation.", fumo("model-coverage-summary"), {}, {
        model: "Model", companiesWithValidQuarterHistory: count("Valid quarter history"),
        companiesAlsoWithPriceDataset: count("Also with price data"),
        companiesWithValidQuarterInStudy: count("Valid during study"),
        averageDailyEligible: number("Mean daily eligible"), minimumDailyEligible: count("Min daily eligible"),
        matchedAverageDaily: number("Matched mean daily"), matchedMinimumDaily: count("Matched min daily"),
        allPortfolioMissingDays: count("Missing days (model-specific)"), matchedPortfolioMissingDays: count("Missing days (matched)"),
      }),
    },
  },
  {
    id: "obos-combined-2026-11-20-v1",
    title: "OBOS and Combined Technical Signals",
    description: "Extreme states and events, Technical Score diagnostics, and matched interaction cells.",
    revision: "beecaa2fac769063d8bb413dd6141e9849b1ff5c",
    pull: 83,
    cutoff: "2026-11-20",
    returnFinding: "Gross daily CAGR favored oversold over overbought in the matched cohort. Longer fixed-horizon point estimates favored overbought. Costs materially reduced daily returns in both groups. All six prespecified 63-session sector-relative contrasts had Holm p = 1.",
    riskFinding: "Daily oversold portfolios showed higher beta and deeper drawdown. The exploratory weak-score downside association after beta, volatility and sector controls did not survive multiple-testing correction.",
    universe: "Frozen current-member Russell 1000 proxy. Standalone cohorts require valid OBOS or Technical Score. The matched cohort requires both at formation. Warmup delays the first eligible OBOS execution to September 7, 2017.",
    methodology: "OBOS uses a 200-session distance reference and midranks against up to 2,511 prior valid distances, with a 252-observation minimum. Oversold is at or below 5 and overbought at or above 95. The combined study uses the 50/100 score, its five-session change, and a 3 × 3 score-by-state grid.",
    vintage: "November 20, 2026 frozen stock, sector ETF and benchmark inputs. The outcome tables use the frozen dividend-adjusted basis.",
    bias: "Retrospective membership, vintage revisions and missing terminal outcomes limit inference. Sparse cells have suppressed statistics or withheld returns. Observed-session paths omit unknown outcomes.",
    evidence: {
      "Findings": "docs/obos-combined-findings.md",
      "Frozen plan": "docs/obos-combined/analysis-plan.json",
      "Validation evidence": "docs/obos-combined/verification.json",
      "Independent portfolio reconciliation": "docs/obos-combined/independent-portfolio-checks.json",
      "Full-resolution exports and offline review": "docs/obos-combined/README.md",
    },
    tables: {
      portfolios: table("Portfolios", portfolioNote, obos("portfolio-summary"), {
        cohort: obosCohort, benchmark,
      }, {...portfolioColumns, beta: number("Realized beta"), distinctCompanies: count("Distinct companies"), suppression: "Suppression"}),
      forward: table("Forward returns", forwardNote + " Horizons are trading sessions. MFE and MAE are favorable and adverse excursion.", obos("forward-summary"), {
        cohort: obosCohort, horizon: by("Horizon (sessions)", "63"), basis: by("Return basis", "sector", bases),
      }, {
        group: "Signal group", formed: count("Formed"), valid: count("Valid"), missing: count("Missing"),
        completeDates: count("Complete dates"), dateMean: percent("Mean date return"),
        dateMedian: percent("Median date return"), meanDateMFE: percent("Mean MFE"), meanDateMAE: percent("Mean MAE"),
        hac_p: pValue("HAC p"), inferenceSuppressed: "Inference suppressed",
      }),
      wealth: table("Wealth chart", wealthNote + " Daily OBOS portfolios on the matched Technical Score and OBOS cohort, with sector ETF comparisons.", obos("monthly-wealth"), {}, wealthColumns, {
        chart: true, where: {cohort: "Matched", benchmark: "sector"}, groups: ["OS", "Neutral", "OB"],
      }),
      statistics: table("Statistical tests", "Prespecified 63-session sector-relative contrasts. Holm correction spans six tests. Block intervals are nominal.", obos("primary-hypotheses"), {}, statistics),
      coverage: table("Coverage", "Eligible days and stock-days count valid cohort formation records.", obos("cohort-coverage"), {}, {
        cohort: "Cohort", firstEligible: "First eligible execution", eligibleDays: count("Eligible days"),
        totalEligibleStockDays: count("Eligible stock-days"), averageDailyEligible: number("Mean daily eligible"),
      }),
    },
  },
];
