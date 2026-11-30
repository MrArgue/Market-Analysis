# Fundamental Database: 100-Company Completion and Exploratory Research

Verified November 30, 2026. Documentation PR #56 is merged. [PR #57](https://github.com/MrArgue/Market-Analysis/pull/57) deployed the reviewed fixed-milestone operator; [PR #58](https://github.com/MrArgue/Market-Analysis/pull/58) corrected its frozen-calendar validation. Production commit **49af5752ef94900b46c73fd62d41a7ec4de3e0aa**, Cloudflare **4b7ac1d8**, Ready at 100% traffic. No migration, subscription, credential, security-policy or production-calculation change was required.

## Actual Ingestion and Preservation

- The same saved job completed; it was not restarted. **100 companies**, including **41 additions**, now have financial data. Reused 59 financial datasets and 61 adjusted histories; added 51 adjusted series (41 new names, nine original pilot stocks and XLF).
- **399 unique provider requests: 246 financial and 153 adjusted-price windows. Every receipt is HTTP 200; no duplicate endpoint/symbol/window requests.** The initial AAPL receipt was replayed without redownload. Highest observed rolling minute: 57 attempts, below the shared 550/minute allowance and user's stated 750/minute cap. Old budgets were not reset. No valuation calls or expansion beyond 100.
- Source records: **28,428 → 49,017**; source JSON payload bytes: **34,674,722 → 59,659,920**. The original 59 retain their exact record count/payload-byte total, and the original nine retain **986** published results. Existing research snapshots were not replaced.
- D1 physical bytes: **1,327,480,832 → 1,433,796,608**, an observed **106,315,776-byte increase**. This includes receipts, source/results, compact adjusted prices, coverage and storage overhead; concurrent ordinary cache activity is not separately attributed. No cleanup or restore occurred. The saved job finished at 2026-11-30T18:26:41.793Z; wall time 30.1 minutes includes authentication pauses, investigation and deployment, not just ingestion service time.

## Authentication and Recovery Findings

The Diagnostics page and administrative API both passed the existing trusted-identity guard. Individual requests intermittently returned the specific missing-runtime-context error; a subsequent Read Saved Milestone Status succeeded without renewed sign-in. The application still covers both /diagnostics and /diagnostics/* under the same email policy. Thus session expiry was not established; the earlier expiry diagnosis was too strong. The [Cloudflare documentation](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) states that ctx.access is absent when Access did not authenticate that invocation. The precise intermittent platform/request cause remains unresolved; no cookies, alternative credentials or security changes were used. Each failure stopped before provider work; continuation required a successful normal authenticated status read.

The separate AAPL calendar pause was reproducible: all 1,259 dates were unique, no cached AAPL session was missing, but four November 2015 sessions preceded the live monitor's newly advanced start. PR #58 uses the existing frozen adjusted SPY research calendar instead. It retains stock-session, OHLC, identity and budget checks and preserves the raw receipt. Local final regression: **293 passed, zero failed, one existing skip**; GitHub Validation and Worker build passed. All eight ingestion safety tests passed.

## Source and Metric Coverage

The universe remains the first 100 entries of the November 27 frozen manifest, from October 29 IWB holdings. It is a current-member Russell 1000 proxy, not historical Russell membership. Sector counts: Industrials 19, Information Technology 19, Consumer Discretionary 11, Health Care 10, Materials 8, Energy 7, Real Estate 7, Consumer Staples 6, Communication Services 6, Utilities 6 and Financials 1. JPM remains excluded from operating-capital FuMo composites; generic metric availability is not proof of financial-sector economic comparability.

Stored depth ranges from 6 to 123 fiscal periods. Source reporting dates remain incomplete: income 727/9864, balance 641/9767, cash 678/9805 lack usable provider availability. All native metric records lack direct availability timestamps; prepared ratios are linked only to the latest of three dated financial statements, with inferred-vintage limitations. Earnings dates serve their separately documented mapping; they are not treated as statement publication evidence by themselves.

All **30 metrics and 11 transformations** were evaluated. The [metric coverage CSV](fundamental-100-metric-coverage.csv) reports raw and prior-40/minimum-20 z-score eligibility; detailed private exports retain every transformation and quality flag. Latest native/NOPAT/pretax raw ROIC availability is **100/81/96** companies. Their historical raw valid observations are **9,115/6,805/8,484**. Strict prior-12 difference/prior-80 normalization/minimum-20, four-component-floor coverage on nonfinancial companies is **4,948/3,009/4,843** composite quarters. This is a coverage-only ROIC comparison, not a new selected model.

At the November 20 research cutoff, frozen-model score coverage is:

| Model | Companies With Any Score | Eligible Quarters |
| --- | --- | --- |
| A | 84 | 4948 |
| B | 67 | 3009 |
| C | 66 | 2828 |
| D | 66 | 2529 |
| E | 66 | 2828 |
| F | 66 | 2828 |

There are **2,529 quarterly company/date observations common to all six models**. Missing or later-publication quarters do not become historical signals. Raw source depth is retained even when a specific study excludes an observation. See [company/model coverage](fundamental-100-company-coverage.csv) for individual eligibility.

## Frozen Six-Model Results

All A–F parameters, prior-only normalization and caps remain unchanged. Returns use consistent verified dividend/split-adjusted stock, SPY and current-sector ETF histories through **2026-11-20**, next-session open entry and the original calendar-month open exit rule. The engine's internal market key is ^GSPC but its actual adjusted series/proxy here is **SPY**; exports explicitly identify that proxy. No current share counts or valuation series enter these calculations.

The study computed **864 panels**: six models × four horizons × three return bases × three original subperiods × matched/model-specific samples × quintile/decile bins. The [complete compact results CSV](fundamental-100-results.csv) includes every panel; private downloadable outputs additionally include full bucket distributions, mean/median/hit rates/percentiles, regimes, formation groups, component/leave-one-component-out results, sectors and leave-one-company-out sensitivity.

For **2021–2025 exploratory**, six-model-matched **sector-relative** returns, each cell below is an equal-formation-month average spread in **percentage points**, not CAGR or a portfolio backtest.

Positive-minus-negative FuMo:

| Model | 1 Month | 3 Months | 6 Months | 12 Months |
| --- | --- | --- | --- | --- |
| A | -0.47 | -1.29 | -2.20 | -4.62 |
| B | -0.47 | -1.21 | -2.29 | -3.38 |
| C | -0.06 | 0.02 | -0.61 | -1.63 |
| D | 0.04 | 0.52 | 0.87 | 0.29 |
| E | -0.13 | -0.10 | -0.62 | -1.61 |
| F | -0.13 | -0.10 | -0.64 | -1.61 |

Top-minus-bottom quintile:

| Model | 1 Month | 3 Months | 6 Months | 12 Months |
| --- | --- | --- | --- | --- |
| A | -0.10 | -0.72 | -3.03 | -7.61 |
| B | 0.22 | 0.64 | 0.19 | -0.72 |
| C | 0.21 | 0.86 | 0.08 | -1.19 |
| D | 0.01 | -0.08 | 0.22 | -0.41 |
| E | 0.52 | 1.43 | 1.09 | 0.35 |
| F | 0.42 | 1.33 | 0.86 | 0.36 |

The 1/3/6-month matched panels contain **2,731 company-months, 55 distinct companies and 60 formations**, with **40–49 companies per formation**. Thus both the 20-company quintile and 40-company decile gates are met in this period. Twelve-month outcomes have **2,639 company-months and 58 complete formations**; their inference is withheld by the 60-month minimum. Elsewhere insufficient group sizes or incomplete outcome paths withhold sorts or inference rather than zero-fill them.

Three-month matched sector-relative quintile and decile comparison:

| Model | Quintile Spread | Decile Spread | Quintile 95% HAC Interval |
| --- | --- | --- | --- |
| A | -0.72 | 2.31 | -3.03 to 1.60 |
| B | 0.64 | 1.29 | -2.11 to 3.40 |
| C | 0.86 | 1.06 | -1.45 to 3.17 |
| D | -0.08 | 1.70 | -2.23 to 2.07 |
| E | 1.43 | 2.16 | -0.77 to 3.63 |
| F | 1.33 | 2.44 | -1.17 to 3.83 |

None of the prespecified 2021–2025 matched quintile-panel sign-spread, quintile-spread or IC tests meets the frozen 5% Bonferroni criterion. Marginal Newey–West intervals use formation-month portfolios and lag at least 12 to account for overlap and serial dependence. Additional sample/bucket/component comparisons remain exploratory; those intervals are not a new global multiplicity guarantee. These results do not select a winner, establish a trading strategy or justify reversing a signal's sign.

Model-specific three-month sector panels differ in coverage: A 83 companies/4,514 observations; B 64/3,096; C/E/F 59/2,904; D 55/2,731. Do not compare their raw averages as if cohorts were identical. The six-model common sample provides the controlled comparison, and the full CSV preserves unmatched coverage.

Company sensitivity matters. At three months, removing one company leaves A and B sign spreads negative, while D remains positive; C's near-zero sign spread changes sign for numerous exclusions. E/F sign spreads also change sign under some exclusions. This is sensitivity evidence, not grounds to select D or discard companies. Sector and 2016–2020/2026 subperiod results, score persistence and turnover are included in the exported panels.

## Standalone Operating Cash Flow and ROIC Alternatives

The predeclared standalone checks use prior-40-quarter/minimum-20 z-scores of TTM operating cash flow, native ROIC, NOPAT ROIC and pretax ROIC, with no parameter search. The [frozen analysis plan](fundamental-100-analysis-plan.json) distinguishes these from the existing FuMo cash component's prior-12-quarter mean-difference transformation. [Standalone results](fundamental-100-standalone-results.csv) contain 1,440 own/common/pairwise panels over both bucket choices, all horizons, return bases and original periods; the financial company is excluded.

For 2021–2025 three-month sector-relative OCF, the own-factor sample has 89 companies/4,996 company-months: positive-minus-negative spread **0.97 pp**, top-minus-bottom quintile **1.27 pp**, mean rank IC **0.0146**. The common four-factor sample has 75 companies/3,730 company-months: spreads **2.22 pp / 1.39 pp**, mean rank IC **0.0114**. The corresponding decile spreads are 1.46/1.92 pp. The corrected three-month quintile tests are not significant. These are different cohorts from the six-model FuMo matched sample and are not evidence that one formulation wins.

Own-factor OCF sign spreads at 1/3/6/12 months are **0.12 / 0.97 / 1.90 / −0.82 pp**; tail spreads are **0.36 / 1.27 / 1.93 / −1.32 pp**. This variation, low rank ICs and coverage sensitivity warrant further research rather than a chosen factor. Longer-horizon complete-path losses can reduce formation counts below the inference minimum. Existing composite-component, leave-one-component-out and company-sensitivity results are also retained. Custom-factor significance families are handled separately within each bucket protocol; the expanded collection as a whole remains exploratory.

## Data-Quality and Statistical Limits

JAN's six literal-null identifiers, short history and unresolved predecessor/stub periods remain flagged. The filing-backed XOM successor bridge, APH CFO discrepancies and XOM interest-expense evidence remain unchanged. Reported operating income stays the default. Zero, negative and missing interest remain distinct; across stored income records there are 3,288 zeros, 70 negatives and two missing values. Latest verified/reported-interest alternatives have 74/84 eligible companies. Invalid tax/capital, missing currencies and warm-up limitations are retained rather than repaired.

Every exported formation/signal date was audited: **78,000 observation rows**, **37,761 eligible signal rows**, zero availability or execution-date violations. Coverage/correlations exclude post-cutoff availability; the future-dated raw records remain stored. This validates causal use of the available timestamp fields, **not original-vintage point-in-time data**. Provider restatements, current membership/sector survivorship, ETF proxies, listing/delisting gaps, class histories and known source discrepancies remain. The previously examined 2021–2025 period is exploratory; 2026 is retrospective monitoring, not an untouched holdout. No costs, implementable portfolio construction or incremental fundamental/valuation controls are established by conditional returns.

## Next Milestone, Not Authorized Here

Going from 100 to 250 requires an estimated **1,350 additional attempts**: 150 × six financial endpoints plus 150 × three adjusted-price windows. All eleven sector ETFs and SPY are now reusable, so no further XLF reserve is needed under the same cutoff. This excludes retries, refreshed cutoff/references and valuation ingestion. Measured first-milestone storage suggests budgeting roughly **0.30–0.45 GB additional physical space**, then measuring actual growth; retained receipts/default results/indexes make a raw-source-only estimate too low. Do not extrapolate duplicated frozen study snapshots or ingest 250 without a new authorization.

Prioritize reporting-date quality, unresolved source definitions and a genuinely prospective protocol over selecting a favorable exploratory model. Fundamental Momentum remains one potential input into broader stock selection; this study does not test a complete fundamental investment process.
