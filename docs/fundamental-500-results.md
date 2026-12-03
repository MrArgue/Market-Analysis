# Fundamental Database: 500-Company Research Results

This report uses the unchanged first 500 entries of the frozen November 27 manifest and the November 20, 2026 return cutoff. It is current-member exploratory research, not a historical point-in-time Russell 1000 backtest. The earlier 2021–2025 interval was already examined; it is not an untouched holdout. Production calculation defaults and frozen Models A–F remain unchanged.

## Coverage and Price Quarantines

Frozen company slots processed: **500**. Completed financial datasets: **496**. Financial datasets quarantined: **4**. Validated stock histories: **499**. Quarantined stock price datasets: **1**. Metric and composite eligibility depend separately on history, reporting dates and economic input checks. A financial dataset is not automatically an eligible forward-return observation.

| Model | Companies With Any Score | Eligible Quarterly Scores |
| --- | --- | --- |
| A | 379 | 22735 |
| B | 317 | 15120 |
| C | 315 | 14503 |
| D | 309 | 13373 |
| E | 315 | 14503 |
| F | 315 | 14503 |

All-six matched quarterly observations: **13365**. [Company/model coverage](fundamental-500-company-coverage.csv) retains component/exclusion flags and price-quarantine status. [All 30 metrics and 11 transformations](fundamental-500-metric-coverage.csv) and [native/NOPAT/pretax composite coverage](fundamental-500-roic-composite-coverage.csv) are separate coverage analyses, not selected alternatives.

The [complete dataset-quarantine export](fundamental-500-dataset-quarantines.csv) records datasets, dates, sources, rules and unresolved status. PL retains its financial data while unvalidated prices are excluded. PEG, SAIL, VSNT and VNOM retain their profiles and independently validated prices, but their unresolved financial datasets are excluded from all metrics and dependent studies. Original provider responses are preserved. See [the recovery methodology](price-dataset-quarantine.md), [VSNT and reusable operator rejection](vsnt-and-operator-quarantine.md), and [VNOM review](vnom-operator-quarantine.md).

The frozen plan retains its original parameter definitions. Its operationalGate prose still refers to the earlier 250-company/1,350-attempt test; that is a documentation carryover, not this milestone’s authorization. The actual immutable 500-company scope has a 2,250 additional-attempt ceiling and no transfer from prior jobs. The plan’s preparation-status field is historical metadata, not the completed job’s current state. This erratum does not change the analysis plan or quantitative parameters.

## Frozen Model Results

All **864 panels** cover six models, 1/3/6/12-month horizons, absolute/market/sector bases, original subperiods, matched/model-specific samples and quintile/decile protocols. [Complete compact results](fundamental-500-results.csv) retain coverage, spreads, hit rates, rank ICs, intervals, turnover and significance fields. Full local study exports additionally retain formations, regimes, percentiles, components, sectors and leave-one-company-out sensitivity.

The following are **2021–2025 exploratory, six-model-matched, sector-relative** spreads, in percentage points. They are equal-formation-month conditional returns, not CAGR or an implementable portfolio backtest.

Positive-minus-negative:

| Model | 1 Month | 3 Months | 6 Months | 12 Months |
| --- | --- | --- | --- | --- |
| A | 0.14 | 0.56 | 0.90 | 0.89 |
| B | 0.13 | 0.64 | 1.10 | 1.44 |
| C | 0.12 | 0.66 | 1.10 | 1.66 |
| D | 0.25 | 1.03 | 1.76 | 2.30 |
| E | 0.10 | 0.64 | 1.01 | 1.60 |
| F | 0.10 | 0.66 | 1.05 | 1.57 |

Top-minus-bottom quintile:

| Model | 1 Month | 3 Months | 6 Months | 12 Months |
| --- | --- | --- | --- | --- |
| A | 0.52 | 1.65 | 2.30 | 3.08 |
| B | 0.50 | 1.61 | 2.40 | 3.54 |
| C | 0.34 | 1.48 | 2.83 | 3.78 |
| D | 0.29 | 1.52 | 2.75 | 4.38 |
| E | 0.39 | 1.72 | 3.00 | 4.10 |
| F | 0.40 | 1.74 | 3.11 | 4.28 |

Three-month tail comparison:

| Model | Quintile Spread | Decile Spread | Quintile 95% HAC Interval |
| --- | --- | --- | --- |
| A | 1.65 | 2.55 | 0.26 to 3.04 |
| B | 1.61 | 2.56 | 0.12 to 3.11 |
| C | 1.48 | 2.76 | -0.14 to 3.11 |
| D | 1.52 | 1.68 | 0.10 to 2.93 |
| E | 1.72 | 3.51 | 0.01 to 3.42 |
| F | 1.74 | 3.50 | 0.01 to 3.46 |

Formation counts and model-specific coverage are retained in exports; comparisons must use the matched sample rather than treating differently covered models as identical cohorts. Existing formation-size gates withhold insufficient quintile/decile sorts. Inference uses formation-month Newey–West overlap adjustment and unchanged minimum-company/month and multiplicity rules. Extra component/sector/subperiod/sensitivity intervals are descriptive; the full expanded collection has no new global significance guarantee.

## Standalone Factors and Limits

The prespecified CFO level, native ROIC, NOPAT ROIC and pretax ROIC checks use prior-40/minimum-20 z-scores with no parameter search. [Standalone results](fundamental-500-standalone-results.csv) retain own/common/pairwise coverage for both bucket protocols, all periods, horizons and return bases. These cohorts differ from the FuMo matched sample.

Consistent dividend/split-adjusted stock, SPY and current-sector ETF histories are used with next-session-open entries and unchanged open-to-open exits. The internal market alias ^GSPC refers here to the actual adjusted SPY proxy, not index total returns. Returns for a quarantined or incomplete path remain missing; no price-basis mixing or value repair occurs.

Missing reporting dates, inferred metric availability, restatement-vintage bias, current membership/sector survivorship, short listing histories and predecessor-security continuity remain. APH CFO, XOM interest, JAN source identifiers and new retained source flags are not automatically overwritten. No winning methodology, subscription change, valuation expansion or final-universe ingestion is selected by these exploratory results.

## Interpretation of the Main Results

The matched 2021–2025 three-month sector-relative top-minus-bottom quintile spreads are positive for all six models (1.48–1.74 percentage points), but none survives the prespecified 216-test-family correction. Model B's spread is not higher than A's in this comparison. Shorter normalization does not improve every measure uniformly: sign spreads and tail spreads can tell different stories. These observations do not select a preferred model.

Three-month conditional sector-excess levels and hit rates for that same matched sample:

| Model | Positive Mean | Negative Mean | Positive Median | Negative Median | Positive Hit Rate | Negative Hit Rate |
| --- | --- | --- | --- | --- | --- | --- |
| A | 0.40 | -0.16 | -0.15 | -0.65 | 49.7% | 48.0% |
| B | 0.46 | -0.18 | 0.16 | -0.57 | 49.9% | 48.0% |
| C | 0.46 | -0.21 | 0.11 | -0.59 | 50.0% | 47.7% |
| D | 0.66 | -0.37 | 0.15 | -0.27 | 50.5% | 47.2% |
| E | 0.45 | -0.18 | 0.07 | -0.68 | 49.9% | 47.9% |
| F | 0.47 | -0.18 | 0.10 | -0.68 | 50.1% | 47.8% |

Means equally weight formation-month cross-sectional means. The engine's median is the median of monthly cross-sectional medians; hit rates average monthly fractions with positive excess returns. Distribution percentiles in the CSVs pool the underlying company-month returns. Positive-group hit rates remain around 50%, so positive mean spreads are not evidence of a high-probability entry signal or a validated trading strategy.

Three-month sector-relative subperiod results, using the unchanged matched cohort and quintile protocol:

| Model | 2016–2020 Sign / Tail Spread | 2021–2025 Sign / Tail Spread | 2026 Monitoring Sign / Tail Spread |
| --- | --- | --- | --- |
| A | 0.11 / -0.41 | 0.56 / 1.65 | -2.61 / -5.09 |
| B | -0.03 / 0.03 | 0.64 / 1.61 | -3.27 / -5.29 |
| C | 0.25 / -0.51 | 0.66 / 1.48 | -2.66 / -7.12 |
| D | -0.06 / -0.24 | 1.03 / 1.52 | -3.67 / -5.43 |
| E | 0.18 / -0.57 | 0.64 / 1.72 | -2.91 / -6.12 |
| F | 0.14 / -0.57 | 0.66 / 1.74 | -2.78 / -6.18 |

The eligible main panels contain 31 development, 60 exploratory and only seven monitoring formation months for this three-month comparison. The negative 2026 monitoring results must be retained alongside the positive 2021–2025 results. Seven months are insufficient for the existing 60-month inference gate; monitoring is retrospective, not a newly untouched holdout. Twelve-month 2021–2025 outcomes cover only 58 mature formation months at the frozen cutoff, so their intervals/significance are withheld under the unchanged rule.

Single-company omission does not reverse the positive matched three-month sign or quintile spreads for any model. That does not exclude joint concentration, sector/style exposure or broader selection effects. The company-sensitivity export retains omission extrema. Sector rows in the existing engine describe cohort-average sector excess returns and coverage, **not separately estimated within-sector long/short model spreads**; matched-model sector averages can therefore be identical. Small sector cohorts and short subperiods remain limited.

## Decile Protocol and Adjusted Findings

The absence of adjusted significance in the quintile protocol must not be generalized to deciles. The full saved-protocol review identifies **12 adjusted-significant comparisons**, all sector-relative decile tails in the already examined 2021–2025 interval: four six-model-matched and eight model-specific. These related comparisons are not independent discoveries. The fixed 216-test adjustment is separately scoped to a period/cohort/bucket protocol, not the complete expanded collection. No parameters, thresholds or model definitions were changed in response.

| Model | Sample | Horizon (Months) | Decile Tail Spread (pp) | Adjusted p | Declared Family |
| --- | --- | --- | --- | --- | --- |
| B | six-model-matched | 3 | 2.56 | 0.01610 | 216 |
| E | six-model-matched | 3 | 3.51 | 0.006741 | 216 |
| F | six-model-matched | 3 | 3.50 | 0.01282 | 216 |
| F | six-model-matched | 6 | 5.98 | 0.02296 | 216 |
| B | model-specific | 3 | 2.94 | 0.0004347 | 216 |
| C | model-specific | 3 | 3.08 | 0.02373 | 216 |
| E | model-specific | 1 | 1.12 | 0.01928 | 216 |
| E | model-specific | 3 | 3.70 | 0.0001495 | 216 |
| E | model-specific | 6 | 5.78 | 0.03786 | 216 |
| F | model-specific | 1 | 1.20 | 0.01013 | 216 |
| F | model-specific | 3 | 3.97 | 0.00004506 | 216 |
| F | model-specific | 6 | 6.57 | 0.0006714 | 216 |

[All adjusted findings](fundamental-500-adjusted-findings.csv) and [all panels, including nonsignificant and ineligible comparisons](fundamental-500-results.csv) retain the complete context. Several models' three-month decile means are similar despite different significance outcomes; differences in uncertainty matter. A significant result for one model and a nonsignificant result for another does not establish a significant difference between those models. Model-specific rows must not substitute for matched rows when comparing models. Small tail groups and correlated style/sector exposures remain limitations.

Matched three-month sector-relative decile tails across the original subperiods:

| Model | 2016–2020 Decile Tail | 2021–2025 Decile Tail | 2026 Decile Tail |
| --- | --- | --- | --- |
| A | -1.36 | 2.55 | -6.40 |
| B | -0.95 | 2.56 | -5.37 |
| C | -1.10 | 2.76 | -4.53 |
| D | -1.09 | 1.68 | -7.23 |
| E | -1.34 | 3.51 | -4.85 |
| F | -1.23 | 3.50 | -5.28 |

All six three-month matched decile tails are negative in both the 31-month development sample and seven-month monitoring sample. Those short samples fail the existing 60-month inference gate. The significant 2021–2025 decile findings are statistically interesting within their declared families, but do not establish stability, select a winning methodology, or turn this restatement/current-member exploratory study into formal point-in-time validation.

## Source Depth and Metric Eligibility

The [per-company, per-statement coverage export](fundamental-500-statement-coverage.csv) separates source types and raw stored reporting-date fields. Quarantined financial datasets have no accepted statement rows; their original checked provider receipts remain retained independently. Pooled source-period counts in the model coverage export must not be interpreted as complete aligned quarters of every statement type.

| Source Type | Companies | Minimum / Median / Maximum Fiscal Periods | Source Records | Missing Stored Availability |
| --- | --- | --- | --- | --- |
| income | 496 | 5 / 119 / 120 | 45082 | 3270 |
| balance | 496 | 3 / 117 / 120 | 44547 | 2745 |
| cash | 496 | 3 / 117 / 120 | 44777 | 2986 |
| metrics | 496 | 5 / 119 / 120 | 45182 | 45182 |
| earnings | 496 | 2 / 113 / 119 | 44303 | 44303 |

Key-metric and earnings endpoints do not supply direct stored statement-availability dates here. The existing research logic infers metric availability only from the necessary dated statements and applies its revision gates; raw null counts are not equivalent to the number of unusable metric observations. Income/balance/cash periods, missing fields and stub/gap histories still differ. Adjusted prices cover at most the frozen eleven-year window; earlier fundamentals provide normalization history, not earlier priced outcomes.

| Metric | Latest Raw Eligible Companies | Latest Prior-40 Z-Score Eligible Companies | Valid Historical Quarters |
| --- | --- | --- | --- |
| revenue | 496 | 449 | 41792 |
| revenue_yoy | 484 | 429 | 39360 |
| revenue_acceleration | 478 | 419 | 38520 |
| gross_profit | 496 | 450 | 41792 |
| gross_profit_yoy | 478 | 422 | 38517 |
| gross_margin | 484 | 425 | 39596 |
| gross_margin_expansion | 466 | 409 | 37319 |
| operating_margin | 484 | 425 | 39596 |
| operating_margin_expansion | 466 | 409 | 37319 |
| ebit_ttm | 485 | 429 | 39764 |
| ebit_growth | 420 | 359 | 33191 |
| incremental_operating_margin | 468 | 410 | 37396 |
| roic_provider_quarterly | 496 | 449 | 41702 |
| roic_nopat | 384 | 314 | 30926 |
| roic_pretax | 477 | 418 | 38698 |
| return_on_assets | 480 | 425 | 39118 |
| asset_turnover | 480 | 424 | 39118 |
| ocf_ttm | 483 | 429 | 39747 |
| ocf_growth | 450 | 392 | 35101 |
| ocf_margin | 482 | 424 | 39539 |
| fcf_ttm | 472 | 418 | 38832 |
| fcf_growth | 381 | 308 | 28737 |
| fcf_margin | 471 | 414 | 38641 |
| cash_return_on_capital | 475 | 417 | 38713 |
| cash_conversion | 417 | 354 | 34053 |
| interest_verified | 344 | 289 | 22507 |
| interest_reported | 411 | 344 | 34930 |
| net_debt | 496 | 449 | 41782 |
| net_debt_ebitda | 456 | 392 | 36632 |
| change_net_debt | 484 | 432 | 39605 |

Raw input problem counts are source-quarter observations, may overlap, and are **not numbers of distinct companies**: interest {"missing":3,"zero":14731,"negative":177,"nonpositiveEbit":6097}; tax {"missingFields":1,"nonpositiveTtmPretax":5626,"invalidRate":2641,"missingTtmRate":7826}; invested capital {"missing":1,"nonpositive":697}. Provider-reported zero and negative interest remain separate from missing fields and nonpositive EBIT. No value was changed to improve eligibility. Original APH CFO, XOM interest, JAN source/stub and retained new-company flags remain review issues. Internal NOPAT tax/capital checks naturally provide less coverage than finite native-provider ROIC.

The separate strict prior-12/prior-80 coverage exercise reports:

| ROIC Alternative | Companies With Any Composite | Quarterly Composite Observations |
| --- | --- | --- |
| native | 379 | 22735 |
| nopat | 317 | 15120 |
| pretax | 374 | 22511 |

These coverage variants do not replace frozen Models A–F or select a methodology.

## Formation-Date and Quarantine Verification

The read-only audit checked **390,000** company/model/month records, including **181,238** scored records. It found **0** stored-date/execution violations and **0** quarantined-price outcomes. **374** companies have at least one scored, available forward outcome across models/horizons/periods, before individual formation/cohort gates. [Company/model/period forward coverage](fundamental-500-company-forward-coverage.csv) retains the horizon-specific and matched counts.

These checks establish consistency with stored availability fields and the frozen execution convention. They do not independently verify every filing timestamp, original financial vintage, corporate-action adjustment or historical sector. Current-member survivorship, restatements, provider-defined reporting scope and benchmark inception remain limitations. Eligibility also depends on company age, reporting quality and tax/capital conditions; missingness is not random. Matching methodologies does not remove that broader selection bias.

## Detailed Comparison Exports

- [Formation-date sizes and withheld sorts](fundamental-500-formation-groups.csv).
- [Individual quintile/decile bucket returns and distributions](fundamental-500-bucket-results.csv), and [Fundamental Momentum level/change regimes](fundamental-500-regime-results.csv).
- [Component efficacy and leave-one-component-out matched outcomes](fundamental-500-component-results.csv).
- [Sector and subperiod panels](fundamental-500-sector-results.csv).
- [Leave-one-company-out extrema](fundamental-500-company-sensitivity.csv); full individual omission rows remain in the separate local study export.
- [Methodology correlations/sign agreement](fundamental-500-methodology-correlations.csv) and [persistence/turnover](fundamental-500-signal-persistence.csv).

## Signal Similarity and Persistence

All-six matched historical quarterly observations: **13,365**. These quarterly counts span the available histories before the cutoff; they are not the same denominator as formation-month return panels.

| Pair | Matched Pearson Correlation | Matched Rank Correlation | Matched Sign Agreement |
| --- | --- | --- | --- |
| A / B | 0.950 | 0.944 | 90.3% |
| B / C | 0.962 | 0.962 | 93.4% |
| B / D | 0.881 | 0.878 | 86.0% |
| C / E | 0.991 | 0.996 | 99.3% |
| C / F | 0.865 | 0.990 | 99.0% |

| Model | Consecutive Quarterly Pairs | Lag-One Score Correlation | Quarterly Sign Persistence | Quarterly Sign Change |
| --- | --- | --- | --- | --- |
| A | 22285 | 0.793 | 81.3% | 18.7% |
| B | 14670 | 0.867 | 85.2% | 14.8% |
| C | 14078 | 0.869 | 85.2% | 14.8% |
| D | 13000 | 0.859 | 85.0% | 15.0% |
| E | 14078 | 0.860 | 85.0% | 15.0% |
| F | 14078 | 0.668 | 84.8% | 15.2% |

High rank/sign agreement can coexist with different score magnitudes, especially for capped versus uncapped variants. Similarity is not evidence that one methodology predicts returns better. Quarterly sign persistence is not portfolio turnover; monthly top-bucket turnover is separately retained in the main results. Repeated observations are not counted as independent significance evidence.

Fundamental Momentum is an input to the broader fundamental, valuation, technical and risk process. These conditional exploratory returns are not a claim that it is a standalone strategy that must outperform in every environment. No parameter search or winning model selection was performed.

## Standalone CFO and ROIC: Matched Comparisons

These four prespecified factors are prior-40/minimum-20 quarterly z-scores of TTM operating cash flow, native quarterly ROIC, internal NOPAT ROIC, and internal pretax ROIC. They are not raw company-size rankings, and they are not the cash-flow change component of FuMo. No cap or parameter was chosen after viewing these outcomes. Their four-factor common sample differs from the stricter six-model FuMo cohort; compare factors on their own common/pairwise samples rather than comparing unmatched return spreads directly with FuMo.

| Factor | Horizon (Months) | Companies | Formation Months | Positive Mean | Negative Mean | Q5−Q1 (pp) | Mean Rank IC |
| --- | --- | --- | --- | --- | --- | --- | --- |
| cfo_level | 1 | 350 | 60 | 0.18 | -0.13 | 0.56 | 0.02 |
| cfo_level | 3 | 350 | 60 | 0.50 | -0.61 | 1.42 | 0.03 |
| cfo_level | 6 | 346 | 57 | 0.82 | -1.47 | 2.29 | 0.04 |
| cfo_level | 12 | 341 | 51 | 1.00 | -0.58 | 2.07 | 0.02 |
| roic_native | 1 | 350 | 60 | 0.23 | -0.05 | 0.64 | 0.02 |
| roic_native | 3 | 350 | 60 | 0.64 | -0.17 | 1.74 | 0.04 |
| roic_native | 6 | 346 | 57 | 1.18 | -0.69 | 4.03 | 0.06 |
| roic_native | 12 | 341 | 51 | 2.60 | -2.44 | 8.53 | 0.09 |
| roic_nopat | 1 | 350 | 60 | 0.29 | -0.04 | 0.87 | 0.03 |
| roic_nopat | 3 | 350 | 60 | 0.74 | -0.11 | 2.30 | 0.05 |
| roic_nopat | 6 | 346 | 57 | 1.30 | -0.48 | 4.96 | 0.07 |
| roic_nopat | 12 | 341 | 51 | 2.36 | -1.41 | 10.92 | 0.09 |
| roic_pretax | 1 | 350 | 60 | 0.28 | -0.01 | 0.73 | 0.03 |
| roic_pretax | 3 | 350 | 60 | 0.72 | -0.04 | 2.14 | 0.04 |
| roic_pretax | 6 | 346 | 57 | 1.37 | -0.42 | 4.63 | 0.06 |
| roic_pretax | 12 | 341 | 51 | 2.65 | -1.53 | 9.54 | 0.08 |

The 2021–2025 common standalone cohort has 350 distinct companies at 1/3 months, 346 at 6 months and 341 at 12 months. Only 57 and 51 eligible formation months remain at 6/12 months, respectively, so the unchanged 60-month inference gate withholds significance there despite large descriptive ROIC spreads. No winning ROIC definition or forecasting claim follows from those long-horizon means.

| Factor | 3-Month Q5−Q1 | Minimum After One Company Omitted | Omitted at Minimum | Maximum After One Company Omitted | Omitted at Maximum |
| --- | --- | --- | --- | --- | --- |
| cfo_level | 1.42 | 1.26 | STRL | 1.52 | ELF |
| roic_native | 1.74 | 1.27 | SMCI | 1.85 | TPL |
| roic_nopat | 2.30 | 2.02 | SMCI | 2.44 | CIEN |
| roic_pretax | 2.14 | 1.91 | SMCI | 2.35 | CIEN |

No single omission reverses the positive descriptive 3-month common-sample quintile tail. However, native ROIC falls from about 1.74 pp to 1.27 pp when SMCI is omitted, showing material company sensitivity. This calculation neither diagnoses a source-data error nor establishes robustness to simultaneous omissions, sectors, styles or selection bias.

| Factor | 2026 3-Month Common Q5−Q1 (pp) | Eligible Formation Months |
| --- | --- | --- |
| cfo_level | 2.09 | 4 |
| roic_native | 3.57 | 4 |
| roic_nopat | 1.55 | 4 |
| roic_pretax | 1.79 | 4 |

The standalone monitoring sample is only four formation months and differs from the seven-month FuMo sample. Its positive descriptive tails do not contradict the negative FuMo monitoring tails on a different cohort, and neither supports a formal 2026 significance claim.

| Bucket Protocol | Planned Family per Period | Adjusted Sign/Tail/IC Results Below 0.05 (All Periods/Bases/Samples) |
| --- | --- | --- |
| 5 | 720 | 0 |
| 10 | 720 | 9 |

These are the frozen custom-factor, per-period families, separately evaluated for quintiles and deciles; they are not an additional global correction across every research experiment. Marginal HAC intervals remain descriptive and are not simultaneous confidence bands. No inference is reported below the engine's minimum company/month gates.

The decile protocol has nine adjusted-significant saved comparisons, all 2021–2025 tails. The common sample includes native ROIC's 3-month sector tail of about 2.84 pp and pretax ROIC's 3-month sector tail of about 4.00 pp. These results do not select either definition over NOPAT or establish a significant difference between their effects.

| Factor | Pair (If Applicable) | Sample | Horizon | Basis | Tail Spread (pp) | Adjusted p |
| --- | --- | --- | --- | --- | --- | --- |
| roic_native | — | common | 3 | absolute | 3.22 | 0.001465 |
| roic_native | — | common | 3 | market | 3.22 | 0.001465 |
| roic_native | — | common | 3 | sector | 2.84 | 0.00004792 |
| roic_pretax | — | common | 3 | sector | 4.00 | 0.01752 |
| roic_native | roic_native/roic_nopat | pairwise | 1 | sector | 1.06 | 0.03645 |
| roic_native | roic_native/roic_nopat | pairwise | 3 | absolute | 3.25 | 0.001836 |
| roic_native | roic_native/roic_nopat | pairwise | 3 | market | 3.25 | 0.001836 |
| roic_native | roic_native/roic_nopat | pairwise | 3 | sector | 2.93 | 0.00003936 |
| roic_pretax | roic_nopat/roic_pretax | pairwise | 3 | sector | 3.99 | 0.02047 |

[Standalone adjusted findings](fundamental-500-standalone-adjusted-findings.csv) retain every qualifying comparison. These are overlapping comparisons, not nine independent discoveries. In particular, a common market benchmark cancels from a same-formation top-minus-bottom spread, so its absolute and market-relative versions duplicate the economic contrast. No CFO comparison passes the frozen adjustment in either bucket protocol; that does not establish that cash flow lacks investment relevance or validate a competing model.

[Standalone results](fundamental-500-standalone-results.csv) include nested saved statistics with means, medians, hit rates, return percentiles, HAC intervals and adjusted p-values; [bucket returns](fundamental-500-standalone-buckets.csv), [formation-date groups](fundamental-500-standalone-formation-groups.csv), [company-sensitivity extrema](fundamental-500-standalone-company-sensitivity.csv), [sector coverage/returns](fundamental-500-standalone-sectors.csv), [factor correlations](fundamental-500-standalone-correlations.csv) and [quarterly persistence](fundamental-500-standalone-persistence.csv) expose the retained comparisons. Sector rows are cohort summaries, not conditional within-sector signal tests. Sensitivity exports summarize exact saved leave-one-company-out calculations, not a new recomputation.

Standalone correlations use matched company/formation dates, which can repeat a quarterly signal; their observation counts are not independent quarterly samples. The standalone persistence calculation separately deduplicates fiscal quarters. Native versus internal ROIC shows substantially higher rank correlation than Pearson correlation in the saved pairwise comparisons. Native quarterly score persistence has Pearson correlation near zero but sign persistence around 77%; internal NOPAT/pretax sign persistence is around 92–93%. This is a warning that uncapped magnitude behavior differs, not proof of a provider error or grounds for silently winsorizing the frozen protocol. Raw observations and all existing quality flags are retained.
