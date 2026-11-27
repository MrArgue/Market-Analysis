# Fundamental Momentum: Frozen Empirical Study v1

Research snapshot: 2026-11-27. Source revision: `4135295f2fd24ff5e0007cdd977ef7a57d7df0a5` (PR #51). Prices through 2026-11-20. No production deployment, migration, additional provider call or sample ingestion was performed for this study. Original financial values and published calculation defaults are unchanged.

## Actual pilot findings

All six models were calculated from 4,915 existing statement records for the nine pilot names. There are 381 company-quarters scored by all six models. The headline 2021–2025 three-month sector-excess panel contains **325 matched stock-months, six distinct companies and 60 formation dates**. These are overlapping observations, not 325 independent experiments.

| Model | Positive mean % | Negative mean % | Paired spread pp | Mean Spearman IC | Stock-months |
|---|---:|---:|---:|---:|---:|
| A | 0.950 | 1.314 | -0.364 | 0.015 | 325 |
| B | 1.235 | 1.359 | -0.124 | 0.010 | 325 |
| C | 1.743 | 0.893 | 0.851 | 0.047 | 325 |
| D | 2.929 | 0.930 | 1.999 | 0.112 | 325 |
| E | 1.677 | 1.025 | 0.652 | 0.052 | 325 |
| F | 1.677 | 1.025 | 0.652 | 0.052 | 325 |

The shorter-window models show larger descriptive spreads in this panel. This is **not grounds to select D or change production defaults**. A and B have negative spreads here, and outcomes vary by horizon, subperiod, coverage and sector. E and F have identical sign-based results because uncapping changes magnitudes without changing these observed composite signs/ranks. The models themselves are not identical. No preferred model was selected.

The predeclared primary contrast—holdout three-month sector-excess quintile top-minus-bottom, B versus A—is **not estimable** in this pilot: every formation has fewer than the required 20 companies. Significance intervals and t-statistics are suppressed because fewer than 20 distinct companies contribute.

### Score agreement, all-six matched company-quarters

| Pair | N | Pearson | Spearman | Sign agreement | Mean absolute difference |
|---|---:|---:|---:|---:|---:|
| A/B | 381 | 0.953 | 0.948 | 93.438% | 0.122 |
| A/C | 381 | 0.892 | 0.902 | 88.189% | 0.240 |
| A/D | 381 | 0.787 | 0.778 | 79.265% | 0.365 |
| A/E | 381 | 0.894 | 0.904 | 88.189% | 0.267 |
| A/F | 381 | 0.888 | 0.904 | 88.189% | 0.281 |

### Scored-quarter coverage

| Company | Raw periods | A | B | C | D | E | F |
|---|---:|---:|---:|---:|---:|---:|---:|
| AAPL | 120 | 84 | 62 | 62 | 61 | 62 | 62 |
| APH | 120 | 84 | 84 | 84 | 84 | 84 | 84 |
| MSFT | 120 | 84 | 84 | 84 | 84 | 84 | 84 |
| CAT | 120 | 75 | 57 | 57 | 36 | 57 | 57 |
| XOM | 120 | 67 | 35 | 27 | 27 | 27 | 27 |
| AMZN | 120 | 72 | 50 | 50 | 47 | 50 | 50 |
| JPM | 120 | 0 | 0 | 0 | 0 | 0 | 0 |
| PLD | 115 | 79 | 42 | 42 | 42 | 42 | 42 |
| PLTR | 31 | 0 | 0 | 0 | 0 | 0 | 0 |

JPM is excluded as Financials. PLTR has too little history to satisfy prior-comparison and normalization requirements. In the all-six-matched monthly panel XOM also cannot contribute because of D/E/F eligibility; the six contributors are AAPL, APH, MSFT, CAT, AMZN and PLD. REIT accounting limits apply to PLD. Matched-model panels use fewer names than available-case per-model panels; the coverage report reports both.

### Data-quality counts (source quarterly records)

| Company | Missing interest | Zero interest | Negative interest | Nonpositive EBIT | Invalid TTM effective tax rate |
|---|---:|---:|---:|---:|---:|
| AAPL | 0 | 54 | 0 | 7 | 0 |
| APH | 0 | 46 | 0 | 0 | 0 |
| MSFT | 0 | 52 | 0 | 1 | 0 |
| CAT | 0 | 19 | 0 | 2 | 4 |
| XOM | 0 | 47 | 1 | 5 | 3 |
| AMZN | 0 | 10 | 0 | 28 | 13 |
| JPM | 0 | 0 | 0 | 5 | 3 |
| PLD | 0 | 38 | 0 | 5 | 13 |
| PLTR | 0 | 13 | 0 | 15 | 0 |

Reported zero is distinguished from verified zero and is not automatically a usable interest input. Existing APH CFO allocation and XOM interest flags/filing references propagate through component flags and quarterly exports; no provider values were corrected. Missing statements, availability dates, capital/tax issues, component valid counts and normalization shortfalls are in the Coverage CSV and Quarterly Signals CSV. Counts are record counts and should not be read as independent observations. All histories can contain provider restatements.

### Horizon and subperiod sensitivity: sector-excess positive-minus-negative spread

| Period | Horizon months | Matched stock-months | A pp | B pp | C pp | D pp | E pp | F pp |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| development | 1 | 308 | 0.432 | 0.213 | 0.316 | 0.381 | 0.316 | 0.316 |
| development | 3 | 308 | 0.959 | 1.031 | 1.275 | 0.970 | 1.275 | 1.275 |
| development | 6 | 308 | 2.523 | 2.326 | 1.384 | 1.680 | 1.384 | 1.384 |
| development | 12 | 308 | 5.240 | 6.717 | 3.369 | 8.581 | 3.369 | 3.369 |
| holdout | 1 | 325 | -0.146 | -0.144 | -0.088 | 0.400 | -0.313 | -0.313 |
| holdout | 3 | 325 | -0.364 | -0.124 | 0.851 | 1.999 | 0.652 | 0.652 |
| holdout | 6 | 325 | -0.756 | -0.018 | -0.054 | 3.658 | 0.351 | 0.351 |
| holdout | 12 | 315 | -0.512 | 2.285 | 6.683 | 12.214 | 7.165 | 7.165 |
| monitoring | 1 | 45 | -2.642 | -0.010 | -0.010 | -0.767 | -0.010 | -0.010 |
| monitoring | 3 | 35 | -8.113 | -6.538 | -6.538 | -7.584 | -6.538 | -6.538 |
| monitoring | 6 | 20 | -5.721 | -5.721 | -5.721 | -5.721 | -5.721 | -5.721 |
| monitoring | 12 | 0 | — | — | — | — | — | — |

2026 monitoring is explicitly outside development and holdout. Late 2026 horizons are unmatured and excluded. These overlapping calendar-horizon spreads are not annualized portfolio CAGRs. Each spread uses dates with both positive and negative groups, so it can differ from subtracting separately averaged group means.

### Holdout sector detail, three-month sector-excess mean

| Sector | Stock-months | Companies | A % | B % | C % | D % | E % | F % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Information Technology | 180 | 3 | 1.120 | 1.120 | 1.120 | 1.120 | 1.120 | 1.120 |
| Industrials | 60 | 1 | 4.152 | 4.152 | 4.152 | 4.152 | 4.152 | 4.152 |
| Consumer Discretionary | 25 | 1 | -3.512 | -3.512 | -3.512 | -3.512 | -3.512 | -3.512 |
| Real Estate | 60 | 1 | 1.368 | 1.368 | 1.368 | 1.368 | 1.368 | 1.368 |

The matched holdout spans four sectors, with only one to three companies per sector. Sector averages here are descriptive stock-minus-ETF outcomes, not sector portfolio forecasts.


### Pilot score persistence

| Model | Consecutive-quarter pairs | Lag-one Pearson | Sign persistence | Quarterly classification change |
|---|---:|---:|---:|---:|
| A | 537 | 0.838 | 84.7% | 15.3% |
| B | 402 | 0.888 | 87.6% | 12.4% |
| C | 395 | 0.910 | 87.3% | 12.7% |
| D | 373 | 0.889 | 83.4% | 16.6% |
| E | 395 | 0.902 | 86.3% | 13.7% |
| F | 395 | 0.889 | 86.3% | 13.7% |

## Frozen research definitions

| Model | ROIC | Rolling years | Component z cap |
|---|---|---:|---|
| A | provider-quarterly | 20 | ±2 |
| B | ttm-nopat-v1 | 20 | ±2 |
| C | ttm-nopat-v1 | 10 | ±2 |
| D | ttm-nopat-v1 | 5 | ±2 |
| E | ttm-nopat-v1 | 10 | ±3 |
| F | ttm-nopat-v1 | 10 | Uncapped |

All models retain the existing prior-12-quarter transformations, population standard deviation, exclusion of the current transformed observation, minimum 20 valid prior observations and minimum four of five valid components. Composite = equal-weighted mean of the available capped z-scores, or raw z-scores for F. Reported operating income remains the margin input. See [ROIC definitions and original-filing issues](fundamental-methodology-review.md). Raw/capped scores, normalization sample/range, flags and definitions remain separately identifiable.

The frozen specification was saved before inspecting these forward-return outcomes; this is an internal research freeze, not an external preregistration. Development is 2016–2020; holdout is 2021–2025; monitoring is 2026 onward. All six are reported with no tuning or winner selection. Periods are defined by formation date; late-development forward horizons can extend into 2021. Before future model selection, purge/embargo those overlapping development outcomes. The currently reported holdout is not claimed to be an independently untouched prospective trial. Any change to model parameters requires a new study identifier.

### Timing, returns and inference

- Form on the last cached market session of each completed month. Use the latest fiscal quarter available by that formation date and eligible by execution; never substitute an earlier scored quarter when the latest quarter is unscorable. Availability follows the existing conservative filing-date logic, including known revision timing. Fiscal period-end is not availability.
- Execute at the following market session open. Exit at the first market session open on or after the 1/3/6/12-calendar-month anniversary of entry, at most seven calendar days late. Exclude the final as-of session as an exit. Require every intervening market session in stock/reference histories; no stale-price forward filling.
- The market reference is ^GSPC. Sector ETF proxies follow the existing XLK/XLI/XLE/XLY/XLRE/etc. mapping. All three use the same open-to-open basis. Excess is stock return minus reference return, in percentage points, not the ratio of compounded wealth.
- Cached data is **vendor split-adjusted price-only**, not verified total return. Dividends, costs, slippage and borrow costs are excluded. Per-series adjustment metadata must agree for newly supplied inputs; verified-total-return inputs require affirmative evidence for every series.
- Select eligible companies and rank/tie-group them before examining outcomes. If any eligible member has a missing selected forward outcome, omit that entire formation cohort for that model/horizon/basis. This avoids silently reweighting surviving names but can reduce coverage substantially. Report both complete-cohort and available-case counts. All-six matched is the default; per-model unmatched counts are separate.
- Companies have one vote. Within a formation/group, equally weight companies; then equally weight available formation dates. Median = median of date-level within-group medians. Distribution percentiles describe pooled stock-month observations. Positive-minus-negative and Q5-minus-Q1 use paired formation dates.
- Quintiles require at least 20 eligible companies (deciles 40). Equal-score ties stay together using midranks, so bucket sizes can differ or a bucket can be empty. IC requires at least five companies per date.
- Rising/falling uses the immediate previous fiscal quarter score known at formation, not the preceding monthly observation. Missing quarter/delta is unclassified; exact-zero deltas are reported as flat outside the four principal regimes. Leave-one-out still requires four components; matched full-model coverage is shown.
- Persistence uses consecutive fiscal-quarter scores. Classification changes and top-bucket turnover use ex-ante signals, independent of forward maturity, and do not bridge missing months. Turnover is half the sum of absolute equal-weight changes, without drift/cost simulation.
- Inference uses monthly formation panels and Newey–West HAC with lag max(12,horizon−1), retaining calendar gaps. Require at least 20 distinct companies and 60 formation dates. Intervals are approximate and exploratory, without multiple-test adjustment; no bootstrap or strategy-level significance is claimed. Pilot inference is suppressed. Overlap, sector clustering and a 50-company sample still limit generalization.

## Reproducible 50-company proposal and budget

Current cached IWB frame: 1,023 securities / 1,011 identified companies; holdings dated 2026-10-29, membership cache November 2026. Deterministic filters produce 853 unique non-Financial companies. Five per sector are selected by SHA-256(seed|sector|companyId), seed `fundamental-empirical-v1-20261127`. Canonical class is lexical; conflicting sector classifications are excluded. Returns, signal scores and history length do not affect selection. [The frozen manifest](fundamental-sample-50.json) retains IDs, names and hashes. This is a current-member exploratory sample with survivorship and historical-classification bias.

| Sector | Five tickers |
|---|---|
| Communication Services | IRDM, CMCSA, SPOT, APP, PPLI |
| Consumer Discretionary | CZR, CHWY, DRI, BBWI, BFAM |
| Consumer Staples | ADM, PM, EL, STZ, CART |
| Energy | TPL, KMI, MTDR, RRC, FTI |
| Health Care | MDT, IDXX, CNC, HOLX, UNH |
| Industrials | DCI, OSK, VICR, KEX, LSTR |
| Information Technology | CCC, DELL, JBL, APPF, BSY |
| Materials | CTVA, AMCR, CDE, MOS, WLK |
| Real Estate | JAN, MAA, REXR, CCI, RYN |
| Utilities | WEC, AES, NI, SO, PPL |

All 50 already have identity-matched cached price histories; aggregate existing payload is 5,941,227 bytes. Most start in November 2015. CART starts 2023-09-19 (798 sessions), JAN 2026-03-20 (171 sessions); retain them and show unavailable metrics rather than selecting replacements. No selected name overlaps the nine-company fundamental pilot.

| Work | Additional FMP call budget |
|---|---:|
| Reuse existing 50 stock / ETF / market price caches | 0 |
| Profile + income + balance + cash + key metrics + earnings, 50 names | 300 maximum attempts |
| Conditional total-return histories: 50 stocks + 10 ETF proxies + SPY, up to three five-year windows | Up to 183 |
| Bounded ETF/market adjustment entitlement probes before total-return expansion | Up to 11, separately approved |

The prior short AAPL/ATVI dividend-adjusted probes succeeded, but do not establish eleven-year stock, ETF and SPY availability or consistent open-price adjustment. Do not mix total-return stock prices with a price-only index. Total-return expansion remains blocked pending bounded entitlement/field verification and an agreed consistent benchmark. No new probe was run in this study.

The prepared sample operator is diagnostic-only and advances one fundamental endpoint per explicit action. It shares the existing rolling 550-attempt/minute monitor budget (200/minute headroom versus the stated 750 FMP plan cap), honors shared Retry-After holds, keeps per-company checkpoints and has a non-resetting 300-attempt research ceiling. Failed attempts consume budget; exhausted retries require review, not automatic reset. Existing complete data is reused and publication consumes zero provider attempts. Other callers outside this shared budget can still consume account capacity.

Planning storage allowance: about **250–330 MB** for incremental source records plus six-model quarterly details, monthly observations and prepared reports, with material uncertainty from actual coverage/revisions. Pilot raw statement storage is 6,067,521 bytes for 4,915 records (roughly 34 MB scaled to 50 similar names before indexes/metadata); existing 50 prices are already stored. Measured serialized research results and D1 overhead should be checked after a small authorized batch before the rest. Each report partition is capped at 1.6 MB, below D1’s 2 MB row limit.

Current documented [D1 Paid limits](https://developers.cloudflare.com/d1/platform/limits/) are 10 GB per database, 1,000 queries per invocation and 2 MB per row. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) retain 128 MB memory even on Paid; CPU defaults to 30 seconds and can be configured up to five minutes. Limits checked 2026-11-27. No CPU or storage setting was changed. The previous database snapshot was approximately 832 MB; that is not a new capacity measurement. CPU/memory/load at 50 companies still needs a bounded authorized live verification.

No sample fundamentals were ingested. Before expansion: review this manifest/budget, authorize production rollout/operator use, verify total-return entitlement if required, and measure source coverage/storage on the first bounded batch. Current-membership backfills and historical financial vintages remain unresolved even if provider calls succeed.

## Research identity and unresolved risks

XOM’s stored fundamental CIK 2115436 differs from the legacy cached price/member CIK 34088. An explicit research-only continuity bridge uses canonical company 34088, based on [Exxon’s original Q2 2026 filing](https://investor.exxonmobil.com/sec-filings/all-sec-filings/content/0000034088-26-000093/xom-20260630.htm): the July 1 one-for-one successor reorganization retained the consolidated financial-reporting basis. Other mismatches fail closed; ticker similarity never implies identity. Source identities are preserved.

Financial timing is causal relative to stored availability metadata, but first provider snapshots may already contain later restatements. Therefore this is not a clean point-in-time backtest. Historical sector membership, original data vintages, APH CFO allocation, XOM negative interest, zero-interest verification, tax/capital conventions and REIT comparability remain limitations. These issues and source filing references are retained, not imputed away.

## Implementation, verification and operator instructions

New public research page: `/fundamental-research`, linked from Historical Research. GET APIs `/api/fundamental-study` and `/api/fundamental-models` only read stored data. The research page never builds or ingests on navigation. Diagnostics-only build partitions stored inputs one company / four panels per step and publishes a new report pointer only at completion. A failed build retains the old report; repeated Start resumes/returns the same checkpoint, while explicit Restart freezes new cached input signatures. Unknown/mismatched company identities are reported.

An authorized operator may later Build/Resume Stored Study in diagnostics; pilot mode has zero FMP calls. The frozen-sample ingestion control is separate and explicit. Do not run it as part of this PR review. No migration, binding, secret, subscription, Access-policy or default calculation changes are required. Old completed study partitions are retained for reproducibility; repeated explicit restarts accumulate storage and need a separately reviewed retention policy.

Offline runner: `node scripts/fundamental-empirical.mjs --input INPUT.json --output DIRECTORY`. Input includes `asOf`, explicit `priceBasis`, unique company IDs/statements and consistently adjusted OHLC price arrays. Outputs are report JSON, monthly observations JSON/CSV, results CSV, coverage CSV and full per-company six-model quarterly signal JSON. Public exports additionally provide detailed Quarterly Signals CSV. Original statement audit export remains available from the company page. Do not commit source inputs, private workbook material or raw provider exports.

Verification completed locally: 263 tests passed, one existing skip, zero failures (14 new study tests); Worker dry-run bundle; complete nine-company 64-step cache-only build, identical to offline headline results; four CSV API exports; browser filters, missing-sample state, annual company-chart labels, shared scales and six-model overlay. Independent Python recomputation audited **16,858 matured horizon observations across 4,413 eligible model-stock-month rows**, including entry/exit calendars and absolute/reference open-price arithmetic, with zero discrepancies. No production endpoints were written and no additional FMP calls were made.

All aggregate result tables are descriptive. Neither pilot size nor this historical design supports an investment recommendation or a claim of validated predictive efficacy.
