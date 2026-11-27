# Fundamental Momentum: Authorized 50-Company Study Results

Study snapshot: November 27, 2026. Financial ingestion, bounded adjusted-price ingestion and all 216 prepared research panels are complete. This is current-member, potentially restatement-biased **exploratory research**, not formal point-in-time validation. No winning model was selected and no published FuMo default changed.

Calculation releases: PR #52 (`c623a2785b06ddd2d79865bed0be12dc8978517f`) and consistent-adjustment follow-up PR #53 (`b1bfc9774345f5f0b7bb2cfef926ef89f3b0337d`). Cloudflare version `8f8c139c` was verified active at 100% after PR #53. Subsequent delivery changes identify benchmark/period and complete coverage fields in CSV exports; they do not change calculations. No migrations, CPU/secret/binding settings, API subscription or Access-policy changes were required.

## Actual consumption and provenance

- Exactly **300 fundamental provider attempts**: six endpoints for each of the same frozen 50 companies. All 50 finished; no replacement company or full-universe ingestion occurred.
- Exactly **3 fixed entitlement/field probes** (AAPL, XLK, SPY) and **183 adjusted-history attempts** (61 series, three nonoverlapping windows each). Total attributable study consumption: **486 provider attempts**. Saved budgets were never reset or increased.
- Calculation builds, navigation, methodology controls, exports and verification used stored data, with zero further FMP requests. Authentication interruptions stopped safely; reload/resume retained checkpoints.
- Existing nine-company published history remained unchanged: 986 rows independently compared with the saved production baseline. Original APH CFO and XOM interest discrepancies/filing references remain intact.
- The database now contains 59 companies and 28,428 statement records. Source payloads total 34,674,722 bytes, an increase of 28,607,201 bytes from the original nine-company snapshot.
- Frozen membership source: current IWB holdings dated 2026-10-29, cached for November 2026. Selection date/seed: 2026-11-27, `fundamental-empirical-v1-20261127`. Five companies per each of ten non-Financial sectors were selected by deterministic company-ID hash, without performance or history filters. [The original manifest](fundamental-sample-50.json) is unchanged.
- Published adjusted run: `3c7ab13f-fdb8-4425-b6d0-9b783f37346e`; original price-return baseline: `3c0a665d-e43f-46b7-adac-1a451abd48cd`; pilot: `fcc327b6-e509-4fea-85f2-45d832c823e6`. All report versions and original caches are retained.

## Return-data audit

The old histories came from FMP `historical-price-eod/full`, with no stored dividend-adjustment metadata. The new separately stored dataset uses only `historical-price-eod/dividend-adjusted` and its adjusted open/high/low/close fields. The fixed probes each returned 84 complete adjusted open/close observations; AAPL and XLK values differed from the old cache, confirming that the datasets must not be mixed. FMP describes this as a [total-return-style adjusted series](https://site.financialmodelingprep.com/how-to/fmp-historical-price-apis-from-light-charts-to-dividendadjusted-analysis), not an independently reconstructed shareholder return.

All 61 series were loaded and validated against cached trading sessions. Adjusted histories contain 171–2,766 sessions per asset and total 7,362,572 serialized bytes (merged histories only). The common study cutoff is **2026-11-20**, preserving the original cached calendar rather than silently changing the research period. Most stocks span November 2015–November 2026; CART and JAN retain their shorter histories. No missing-price forward fill is used.

The adjusted market reference is **SPY**, explicitly identified in the interface and exports. It is a proxy with fund expenses/tracking differences, not the exact S&P 500 total-return index. Sector references are XLC, XLY, XLP, XLE, XLV, XLI, XLK, XLB, XLRE and XLU. Current iShares classifications are applied historically. XLC inception limits earlier sector-relative coverage; an entire formation cohort is withheld when an included company lacks the required benchmark path. No synthetic pre-inception ETF history is invented.

## Frozen methods and interpretation

Models A–F retain the requested native-quarterly/NOPAT ROIC, 20/10/5-year windows and ±2/±3/uncapped definitions. Every model uses prior-only normalization, population SD, at least 20 valid prior transformed observations, at least four components, equal component weights, prior-12-quarter transformations and reported operating income. Financials are excluded. A known quote on the formation date is required; pre-listing financial history does not make a stock retrospectively investable.

Formation splits remain **2016–2020**, **2021–2025**, and **2026 onward**, fixed before expanded outcomes were examined. The already examined 2021–2025 pilot interval is explicitly exploratory. No historical interval is claimed to be an untouched holdout. Before any prospective model selection, freeze a new protocol after 2026-11-27 and purge/embargo crossing training outcomes. No parameters were optimized.

Returns are open-to-open, entering the session after formation and exiting at the first market session on/after the calendar-month anniversary, no more than seven calendar days late. The final cutoff session is not used as an exit. Excess = stock minus reference return, in percentage points. Companies and formation dates are equally weighted within their respective groups. The reported median is the median of formation-date within-group medians; distribution percentiles are pooled observations. These are conditioned forward-return studies, not annualized strategy CAGRs or net-of-cost portfolio backtests.

## Main 2021–2025 results

The all-six matched three-month sector-excess analysis has **1,018 stock-month observations, 22 distinct companies and 60 formation dates**. Eligible monthly group size never exceeds 18. It is not a 50-company investable cross-section on every date. All-six matching avoids attributing model performance differences to different company samples; unmatched coverage is reported separately.

| Model | Positive mean % | Negative mean % | Spread pp | Mean rank IC | Bonferroni p (spread) |
|---|---:|---:|---:|---:|---:|
| A | -0.385 | -0.116 | -0.268 | 0.044 | 1.000 |
| B | -0.461 | -0.118 | -0.343 | 0.064 | 1.000 |
| C | -0.612 | 0.022 | -0.633 | 0.041 | 1.000 |
| D | -0.628 | -0.248 | -0.380 | 0.029 | 1.000 |
| E | -0.606 | 0.002 | -0.609 | 0.046 | 1.000 |
| F | -0.606 | 0.002 | -0.609 | 0.049 | 1.000 |

The apparent shorter-window improvement in the nine-company pilot does **not generalize reliably** to this expanded matched sample. All six three-month sector-relative sign spreads are negative. This is not a recommendation to reverse the signals or choose A: results depend on coverage, horizon, company composition, proxies and restated/current-member data.

### Positive-minus-negative spreads across all horizons

Each value is a paired monthly-group difference in percentage points, not an annualized return. Twelve-month 2021–2025 outcomes have 58 mature formation dates, so their significance estimates are withheld under the frozen 60-month minimum.

#### Absolute stock return

| Model | 1M pp | 3M pp | 6M pp | 12M pp |
|---|---:|---:|---:|---:|
| A | 0.076 | 1.123 | 2.511 | 6.569 |
| B | 0.125 | 0.983 | 0.878 | 3.273 |
| C | 0.066 | 0.083 | -1.140 | 1.721 |
| D | -0.102 | 0.097 | -0.946 | 1.342 |
| E | 0.120 | 0.206 | -0.635 | 2.358 |
| F | 0.120 | 0.206 | -0.635 | 2.358 |

#### SPY-relative return

| Model | 1M pp | 3M pp | 6M pp | 12M pp |
|---|---:|---:|---:|---:|
| A | 0.076 | 1.123 | 2.511 | 6.569 |
| B | 0.125 | 0.983 | 0.878 | 3.273 |
| C | 0.066 | 0.083 | -1.140 | 1.721 |
| D | -0.102 | 0.097 | -0.946 | 1.342 |
| E | 0.120 | 0.206 | -0.635 | 2.358 |
| F | 0.120 | 0.206 | -0.635 | 2.358 |

#### Sector-ETF-relative return

| Model | 1M pp | 3M pp | 6M pp | 12M pp |
|---|---:|---:|---:|---:|
| A | -0.280 | -0.268 | 0.568 | 1.004 |
| B | -0.311 | -0.343 | -1.025 | -1.242 |
| C | -0.235 | -0.633 | -1.978 | -1.954 |
| D | -0.154 | -0.380 | -1.697 | -2.331 |
| E | -0.251 | -0.609 | -1.691 | -1.748 |
| F | -0.251 | -0.609 | -1.691 | -1.748 |

Absolute and SPY-relative spreads are identical because the same market return cancels between positive and negative groups on each paired formation date. Their group means, medians and hit rates differ. Sector-relative spreads can differ because group sector compositions differ.

### Quintiles and subperiods

All 2021–2025 matched quintile results are withheld: no formation reaches 20 eligible companies. Monitoring 2026 also lacks sufficient cross-sectional coverage. Development-period quintiles are available on only 22 formation dates for absolute/SPY-relative returns and 20 dates for sector-relative returns; inference is withheld because this is fewer than 60 dates. Empty cells remain unavailable rather than zero.

| Model | Development 3M sector Q5–Q1 pp | Quintile dates | 2016–2020 sign spread pp | 2021–2025 sign spread pp | 2026 monitoring sign spread pp |
|---|---:|---:|---:|---:|---:|
| A | 1.362 | 20 | 1.975 | -0.268 | -4.157 |
| B | 2.369 | 20 | 0.077 | -0.343 | -4.201 |
| C | 2.014 | 20 | 0.294 | -0.633 | -1.858 |
| D | 3.968 | 20 | -1.598 | -0.380 | -2.340 |
| E | 2.197 | 20 | -0.108 | -0.609 | -1.858 |
| F | 2.226 | 20 | -0.108 | -0.609 | -1.858 |

Full 216-panel means, medians, hit rates, return percentiles, rank-IC stability, group counts, unmatched coverage, inference and leave-one-company-out ranges are in [the frozen results CSV](fundamental-50-results.csv). Sector, regime and component details are also available from the production controls and selected Results CSV.

### Company sensitivity

| Model | Lowest 3M sector spread when excluding | Low pp | Highest when excluding | High pp |
|---|---|---:|---|---:|
| A | WLK | -0.889 | CNC | 0.568 |
| B | WLK | -0.908 | CNC | 0.589 |
| C | WLK | -1.321 | CNC | 0.411 |
| D | WLK | -1.042 | CNC | 0.708 |
| E | WLK | -1.300 | CNC | 0.470 |
| F | WLK | -1.300 | CNC | 0.470 |

Removing CNC flips the three-month sector spread positive in every model; removing WLK makes it more negative. The inference is sensitive to individual companies. This identifies research dependence, not a provider-data error or a company-specific investment conclusion. Leave-one-out reranks surviving companies on the same complete matched formation dates and retains the minimum group thresholds.

### Method agreement

| Pair | Matched company-quarters | Pearson | Spearman | Sign agreement % | Mean absolute score difference |
|---|---:|---:|---:|---:|---:|
| A/B | 1132 | 0.947 | 0.940 | 88.6 | 0.162 |
| A/C | 1132 | 0.919 | 0.907 | 84.8 | 0.218 |
| A/D | 1132 | 0.842 | 0.833 | 82.6 | 0.315 |
| A/E | 1132 | 0.915 | 0.907 | 84.7 | 0.255 |
| A/F | 1132 | 0.750 | 0.899 | 84.3 | 0.321 |

There are 1,132 company-quarters scored by all six models. Correlation and sign agreement are descriptive; they are not predictive efficacy. Uncapping can materially change magnitudes even where sign-based return groups agree.

## Coverage and data quality

The 50-company snapshot contains 4,750 distinct company-quarter periods. Available/scored quarterly totals by methodology are: A 2316, B 1349, C 1278, D 1132, E 1278, F 1278. These quarterly counts differ from monthly formation/outcome counts.

Nine companies have no eligible composite in any methodology in the stored snapshot: **SPOT, APP, CHWY, CART, CCC, BSY, CTVA, AMCR and JAN**. Short history, missing availability, unusable component inputs and the minimum component/normalization requirements can all contribute; raw history length alone is not a sufficient explanation. No replacement or imputation was made. The Study Eligibility CSV reports selected-period company exclusions separately from raw component coverage.

Income statements report 1,467 zero and 59 negative interest-expense entries, with no absent interest field in this snapshot. Negative entries occur in PPLI (25), CZR (30), SPOT (2), CDE (1), and WLK (1). These may reflect provider classifications or genuine accounting conventions; they have not all been verified against filings. Reported zero is not automatically verified zero, and negative expense is not converted to its absolute value. There are 33 nonpositive capital observations and 332 invalid TTM effective tax-rate observations. Original values are preserved; all companies retain potential restatement bias.

| Company | Sector | Source periods | Income availability missing | A scored | B scored | C scored | D scored | E scored | F scored |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| APP | Communication Services | 31 | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| CMCSA | Communication Services | 120 | 24 | 60 | 59 | 59 | 59 | 59 | 59 |
| IRDM | Communication Services | 76 | 1 | 32 | 0 | 0 | 0 | 0 | 0 |
| PPLI | Communication Services | 120 | 19 | 13 | 0 | 0 | 0 | 0 | 0 |
| SPOT | Communication Services | 43 | 18 | 0 | 0 | 0 | 0 | 0 | 0 |
| BBWI | Consumer Discretionary | 120 | 0 | 84 | 70 | 70 | 57 | 70 | 70 |
| BFAM | Consumer Discretionary | 92 | 36 | 21 | 20 | 20 | 20 | 20 | 20 |
| CHWY | Consumer Discretionary | 34 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| CZR | Consumer Discretionary | 120 | 25 | 59 | 2 | 0 | 0 | 0 | 0 |
| DRI | Consumer Discretionary | 120 | 0 | 84 | 40 | 32 | 32 | 32 | 32 |
| ADM | Consumer Staples | 121 | 3 | 48 | 43 | 28 | 4 | 28 | 28 |
| CART | Consumer Staples | 23 | 10 | 0 | 0 | 0 | 0 | 0 | 0 |
| EL | Consumer Staples | 120 | 1 | 67 | 59 | 59 | 39 | 59 | 59 |
| PM | Consumer Staples | 82 | 4 | 40 | 39 | 39 | 39 | 39 | 39 |
| STZ | Consumer Staples | 120 | 1 | 67 | 34 | 32 | 19 | 32 | 32 |
| FTI | Energy | 103 | 59 | 4 | 0 | 0 | 0 | 0 | 0 |
| KMI | Energy | 68 | 5 | 24 | 23 | 23 | 23 | 23 | 23 |
| MTDR | Energy | 67 | 7 | 24 | 0 | 0 | 0 | 0 | 0 |
| RRC | Energy | 120 | 0 | 84 | 0 | 0 | 0 | 0 | 0 |
| TPL | Energy | 120 | 29 | 35 | 12 | 7 | 4 | 7 | 7 |
| CNC | Health Care | 99 | 0 | 63 | 39 | 39 | 39 | 39 | 39 |
| HOLX | Health Care | 120 | 0 | 75 | 0 | 0 | 0 | 0 | 0 |
| IDXX | Health Care | 120 | 0 | 84 | 76 | 76 | 76 | 76 | 76 |
| MDT | Health Care | 120 | 72 | 13 | 12 | 12 | 12 | 12 | 12 |
| UNH | Health Care | 120 | 1 | 72 | 66 | 66 | 66 | 66 | 66 |
| DCI | Industrials | 120 | 0 | 84 | 84 | 84 | 84 | 84 | 84 |
| KEX | Industrials | 120 | 1 | 73 | 51 | 46 | 46 | 46 | 46 |
| LSTR | Industrials | 120 | 0 | 84 | 84 | 84 | 84 | 84 | 84 |
| OSK | Industrials | 120 | 0 | 69 | 52 | 52 | 29 | 52 | 52 |
| VICR | Industrials | 120 | 0 | 84 | 0 | 0 | 0 | 0 | 0 |
| APPF | Information Technology | 51 | 5 | 10 | 0 | 0 | 0 | 0 | 0 |
| BSY | Information Technology | 32 | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| CCC | Information Technology | 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| DELL | Information Technology | 51 | 7 | 7 | 0 | 0 | 0 | 0 | 0 |
| JBL | Information Technology | 120 | 0 | 68 | 35 | 35 | 35 | 35 | 35 |
| AMCR | Materials | 73 | 26 | 0 | 0 | 0 | 0 | 0 | 0 |
| CDE | Materials | 120 | 0 | 61 | 0 | 0 | 0 | 0 | 0 |
| CTVA | Materials | 39 | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| MOS | Materials | 121 | 31 | 53 | 0 | 0 | 0 | 0 | 0 |
| WLK | Materials | 93 | 1 | 55 | 35 | 35 | 31 | 35 | 35 |
| CCI | Real Estate | 119 | 4 | 79 | 0 | 0 | 0 | 0 | 0 |
| JAN | Real Estate | 6 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| MAA | Real Estate | 120 | 4 | 48 | 22 | 17 | 1 | 17 | 17 |
| REXR | Real Estate | 59 | 5 | 19 | 16 | 16 | 16 | 16 | 16 |
| RYN | Real Estate | 120 | 0 | 84 | 51 | 22 | 19 | 22 | 22 |
| AES | Utilities | 120 | 0 | 82 | 35 | 35 | 19 | 35 | 35 |
| NI | Utilities | 120 | 16 | 67 | 67 | 67 | 67 | 67 | 67 |
| PPL | Utilities | 120 | 0 | 84 | 71 | 71 | 64 | 71 | 71 |
| SO | Utilities | 120 | 1 | 68 | 68 | 68 | 64 | 68 | 68 |
| WEC | Utilities | 120 | 0 | 84 | 84 | 84 | 84 | 84 | 84 |

Source periods are unique fundamental quarters, not guaranteed complete statement sets. The Coverage CSV retains each component/model’s valid observations, insufficient normalization counts, missing statement/availability counts, tax/capital issues and valid-component histograms. The Study Eligibility CSV retains every sample member and identifies absence of a usable period signal, exclusion by another frozen model, and unmatured/incomplete outcome cohorts. Full quarterly intermediate values and flags remain downloadable.

## Statistical limits and expansion recommendation

Monthly formation panels handle repeated within-date companies; Newey–West HAC at lag max(12,horizon−1) addresses serial dependence and overlapping returns. Inference requires at least 20 distinct companies and 60 formation dates. Approximate normal-tail p-values for sign spread, quintile spread and rank IC use a conservative 216-test Bonferroni family per period; component/sector intervals are descriptive, and 95% HAC intervals are marginal rather than simultaneous. **No prespecified result passes the 5% Bonferroni threshold.** Persistence longer than the chosen lag, sector clustering and nonrandom missingness remain concerns.

Full-universe ingestion is **not recommended yet**. First resolve the coverage and availability limitations, verify material negative/zero interest and tax/capital conventions against filings, and freeze a prospective point-in-time protocol. Adding today’s members alone does not remove survivorship, classification or revision bias. Do not relax the four-component or 20-observation thresholds simply to manufacture quintiles.

Capacity should also be reviewed before scaling. The retained research namespace currently contains **428,227,136 serialized payload bytes**, including the original price baseline, adjusted rebuild, pilot and price-window copies; the largest partition is 715,096 bytes. This is logical payload size, not physical database allocation or incremental billing. Linear duplication of per-model/per-run caches would grow substantially at universe scale. Compact/deduplicate derived data and adopt an explicit archival/retention policy before a larger, separately budgeted batch. Nothing was deleted in this rollout.

## Verification and production use

The calculation release passed 268 automated tests with one existing skip and a dry-run bundle; GitHub validation was successful. Public pages returned HTTP 200 without credentials; diagnostics and protected administrative POST operations redirected anonymous users to Cloudflare Access. Authorized native identity operations succeeded, and interrupted sessions failed closed and resumed safely. No authentication checks were weakened.

Both reports are live at [Fundamental Signal Research](https://market-analysis.philargue.workers.dev/fundamental-research). Company-chart six-model overlays/shared scales were verified with real AAPL data and no browser console errors. Research selectors, coverage, all research CSV forms and the original pilot were checked. Delivery adds a Study Eligibility CSV and explicit benchmark/period/quality labels, and makes the same 50 stored companies available in the read-only company-chart and statement-audit controls. The ingestion whitelist and attempt ceiling remain unchanged. No data rebuild or new provider request is required.

Independent Python recomputation (without importing application math) checked **39,000 observation rows**, **16,289 scored composites**, **136,152 matured horizon outcomes**, **3,366 grouped summaries**, **378 HAC statistics**, and **10,610 quarterly component z-score arithmetic checks**. It also reconciled calendar alignment, matching masks, rank IC and leave-one-company-out sign spreads. There were zero discrepancies. This verifies arithmetic and stored-data timing rules, not original financial vintages or the correctness of every provider statement.

No full-universe ingestion, subscription change, source-value correction, secret disclosure or Access-policy change occurred.

Final delivery validation: 270 automated tests passed, one existing skip, zero failures; Worker dry-run passed. This includes explicit benchmark/exploratory labels, coverage and eligibility exports, and read-only chart access for stored sample names while the ordinary ingestion whitelist remains unchanged.
