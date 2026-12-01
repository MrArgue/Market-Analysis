# Fundamental Database: 250-Company Research Results

This report uses the unchanged first 250 entries of the frozen November 27 manifest and the November 20, 2026 return cutoff. It is current-member exploratory research, not a historical point-in-time Russell 1000 backtest. The earlier 2021–2025 interval was already examined; it is not an untouched holdout. Production calculation defaults and frozen Models A–F remain unchanged.

## Coverage and Price Quarantines

Frozen company slots processed: **250**. Completed financial datasets: **249**. Financial datasets quarantined: **1**. Validated stock histories: **249**. Quarantined stock price datasets: **1**. Metric and composite eligibility depend separately on history, reporting dates and economic input checks. A financial dataset is not automatically an eligible forward-return observation.

| Model | Companies With Any Score | Eligible Quarterly Scores |
| --- | --- | --- |
| A | 190 | 11607 |
| B | 157 | 7504 |
| C | 156 | 7163 |
| D | 155 | 6603 |
| E | 156 | 7163 |
| F | 156 | 7163 |

All-six matched quarterly observations: **6597**. [Company/model coverage](fundamental-250-company-coverage.csv) retains component/exclusion flags and price-quarantine status. [All 30 metrics and 11 transformations](fundamental-250-metric-coverage.csv) and [native/NOPAT/pretax composite coverage](fundamental-250-roic-composite-coverage.csv) are separate coverage analyses, not selected alternatives.

The [complete dataset-quarantine export](fundamental-250-dataset-quarantines.csv) records datasets, dates, sources, rules and unresolved status. PL retains its financial data while unvalidated prices are excluded. PEG retains its parent profile and validated prices but its unresolved financial dataset is excluded from all metrics and dependent studies. Original provider responses are preserved. See [the recovery methodology](price-dataset-quarantine.md).

## Frozen Model Results

All **864 panels** cover six models, 1/3/6/12-month horizons, absolute/market/sector bases, original subperiods, matched/model-specific samples and quintile/decile protocols. [Complete compact results](fundamental-250-results.csv) retain coverage, spreads, hit rates, rank ICs, intervals, turnover and significance fields. Full local study exports additionally retain formations, regimes, percentiles, components, sectors and leave-one-company-out sensitivity.

The following are **2021–2025 exploratory, six-model-matched, sector-relative** spreads, in percentage points. They are equal-formation-month conditional returns, not CAGR or an implementable portfolio backtest.

Positive-minus-negative:

| Model | 1 Month | 3 Months | 6 Months | 12 Months |
| --- | --- | --- | --- | --- |
| A | -0.03 | 0.12 | 0.12 | -0.68 |
| B | -0.04 | 0.08 | 0.12 | -0.13 |
| C | 0.10 | 0.60 | 0.91 | 1.24 |
| D | 0.29 | 1.21 | 1.82 | 1.90 |
| E | 0.08 | 0.54 | 0.83 | 1.25 |
| F | 0.10 | 0.62 | 0.89 | 1.33 |

Top-minus-bottom quintile:

| Model | 1 Month | 3 Months | 6 Months | 12 Months |
| --- | --- | --- | --- | --- |
| A | 0.32 | 1.35 | 1.47 | 1.64 |
| B | 0.83 | 2.67 | 3.49 | 4.63 |
| C | 0.42 | 1.58 | 2.61 | 4.17 |
| D | 0.45 | 1.79 | 2.70 | 4.69 |
| E | 0.62 | 2.08 | 3.50 | 4.95 |
| F | 0.67 | 2.12 | 3.51 | 4.89 |

Three-month tail comparison:

| Model | Quintile Spread | Decile Spread | Quintile 95% HAC Interval |
| --- | --- | --- | --- |
| A | 1.35 | 3.67 | -0.33 to 3.03 |
| B | 2.67 | 2.98 | 0.63 to 4.70 |
| C | 1.58 | 3.63 | -0.28 to 3.44 |
| D | 1.79 | 2.99 | 0.32 to 3.25 |
| E | 2.08 | 4.25 | 0.22 to 3.95 |
| F | 2.12 | 4.45 | 0.06 to 4.18 |

Formation counts and model-specific coverage are retained in exports; comparisons must use the matched sample rather than treating differently covered models as identical cohorts. Existing formation-size gates withhold insufficient quintile/decile sorts. Inference uses formation-month Newey–West overlap adjustment and unchanged minimum-company/month and multiplicity rules. Extra component/sector/subperiod/sensitivity intervals are descriptive; the full expanded collection has no new global significance guarantee.

## Standalone Factors and Limits

The prespecified CFO level, native ROIC, NOPAT ROIC and pretax ROIC checks use prior-40/minimum-20 z-scores with no parameter search. [Standalone results](fundamental-250-standalone-results.csv) retain own/common/pairwise coverage for both bucket protocols, all periods, horizons and return bases. These cohorts differ from the FuMo matched sample.

Consistent dividend/split-adjusted stock, SPY and current-sector ETF histories are used with next-session-open entries and unchanged open-to-open exits. The internal market alias ^GSPC refers here to the actual adjusted SPY proxy, not index total returns. Returns for a quarantined or incomplete path remain missing; no price-basis mixing or value repair occurs.

Missing reporting dates, inferred metric availability, restatement-vintage bias, current membership/sector survivorship, short listing histories and predecessor-security continuity remain. APH CFO, XOM interest, JAN source identifiers and new retained source flags are not automatically overwritten. No winning methodology, subscription change, valuation expansion or 500-company ingestion is selected by these exploratory results.

## Matched Coverage, Sensitivity and Interpretation

The 2021–2025 matched sector-relative 1/3/6-month panels contain 6,465 company-months, 131 companies and 60 formation months, with 96–114 eligible companies per formation. The 12-month panel has 6,243 observations and 58 formations; inference is withheld under the unchanged 60-month minimum. No prespecified matched-quintile sign, tail-spread or rank-IC test across the three return bases passes the existing Bonferroni-adjusted 5% threshold. The unadjusted HAC intervals above must not be interpreted as corrected significance.

Three-month model-specific coverage differs: A 188 companies/10,353 observations; B 152/7,249; C 145/6,938; D 131/6,465; E and F 145/6,938 each. These are separate from the common cohort used in the comparison tables.

Leave-one-company-out three-month sign-spread ranges are A -0.04 to 0.29, B -0.08 to 0.25, C 0.45 to 0.76, D 1.07 to 1.37, E 0.39 to 0.69 and F 0.46 to 0.77 percentage points. Corresponding quintile-tail ranges are 1.05–1.53, 2.25–2.82, 1.29–1.74, 1.47–1.96, 1.83–2.27 and 1.80–2.27. Individual companies can change the sign of already-small A/B sign spreads. This sensitivity is descriptive and does not select a model.

CFO alone illustrates cohort sensitivity. Its three-month sector-relative positive-minus-negative spread is 0.78 points and quintile spread 0.82 points on its own 208-company/11,604-observation cohort, versus 1.79 and 1.74 points on the standalone-factor common 174-company/8,487-observation cohort. Its own-cohort 1/3/6/12-month sign spreads are 0.09/0.78/1.65/-0.56 points; tail spreads are 0.23/0.82/1.31/-2.67. These are not the six-model matched cohort. The three-month CFO tail test does not survive multiplicity adjustment; differences across samples and horizons discourage a simple investment rule.

[Historical methodology correlations](fundamental-250-methodology-correlations.csv) and [signal persistence](fundamental-250-signal-persistence.csv) retain agreement and turnover diagnostics. [Verified operational completion and source-quality findings](fundamental-250-completion.md) document reporting-date, tax, capital and interest exclusions. Full formation, regime, component, sector and company-sensitivity CSVs are retained in the private delivery directory; compact public exports contain no raw statement receipts or credentials.

## Additional Downloadable Tables

- [Individual Components and Leave-One-Component-Out](fundamental-250-component-results.csv)
- [Sector Results](fundamental-250-sector-results.csv)
- [Leave-One-Company-Out Range Summary](fundamental-250-company-sensitivity.csv)
- [Formation Group Sizes](fundamental-250-formation-groups.csv)
- [Available-Case Forward Coverage Before Panel Gates](fundamental-250-company-forward-coverage.csv)

The sensitivity download summarizes the range across individual omissions; full individual-omission rows remain in the private export bundle. Formation and sector tables are descriptive and retain their own counts.
