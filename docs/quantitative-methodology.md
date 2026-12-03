# Quantitative Methodology

## December 2, 2026 — Preserved 500 Study; Final-Universe Preparation

PR #71's completed 500 snapshot has 496 financial datasets, 499 validated stock histories and 495 intersections. Actual metric/reporting-date/composite eligibility is narrower: [results and 25 CSV exports](fundamental-500-results.md). Frozen A–F, all 30 metrics, reported operating income, production FuMo defaults, date splits and consistent dividend-adjusted returns are unchanged. No saved study was recalculated or overwritten here. Earlier dated scope statements below remain historical.

Proposed target 1,011 extends the same November 27 current-member manifest and November 20 price cutoff, using one representative per company rather than independent share-class votes. The remaining 511 financial and adjusted-price datasets are not yet ingested; reporting and normalization coverage is unknown. Raw calendars establish neither financial nor adjusted-return eligibility. DDS's actual last date differs from requested-through metadata and is explicitly flagged.

PL price and PEG/SAIL/VSNT/VNOM financial exclusions remain independent. Preserve strict reporting identity/availability and source values. Current-member survivorship, nonhistorical sectors, restatements, incomplete filing-date evidence, overlapping returns and multiple comparisons remain limitations. Proposed maintenance must retain source/price revisions and immutable research references, not claim a reconstructed point-in-time history. [Preparation](full-universe-expansion.md), [maintenance design](incremental-maintenance-design.md).

Expanded research is a later task. Today's runner is capped at 500 and monolithic input cannot safely scale by changing a number. Future partitioning/checkpointing must reproduce saved 500 results with frozen methodology before full-universe execution. No parameter optimization or winning model is selected. [Research automation assessment](research-automation-assessment.md).

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

Published FuMo and frozen A–F remain benchmarks with their original parameters; no winner or production-default change was selected. The independent 30-metric library covers demand, profitability, capital efficiency, cash generation and financial strength. Exact formulas, required source fields, fractions/currency units and exclusion flags are in [the consolidated coverage report](https://github.com/MrArgue/Market-Analysis/blob/main/docs/financial-metric-consolidated-coverage.md) and CSV. Latest native/NOPAT/pretax ROIC coverage is 59/47/55. Historical standalone prior-40 z-score readings are 4,090/2,773/3,776.

A separate coverage-only comparison retains the other four components and uses the same strict prior-12 mean difference, prior-80 normalization/minimum 20 and minimum four valid components. On 58 nonfinancial companies, eligible native/NOPAT/pretax composites total 2,861/1,763/2,814 quarters. Pretax improves coverage relative to NOPAT but has different economic content; no forward-return optimization was performed. Raw and transformed windows/availability, current exclusion, population SD, missing/zero/invalid handling and currency checks remain explicit. First stored vintages may be restated; historical availability is not original-vintage certification.

Nine valuation probes confirmed access in narrow samples. Native EV algebra reconciled, but AAPL/CNC EV share counts match basic weighted-average shares (5/5 quarters each), not verified point-date shares outstanding. AAPL daily market-cap implied shares in August/September 2020 match a later-quarter weighted average with stored availability October 30. Treat this as a timing/vintage warning rather than certified historical valuation. The unadjusted-price API uses misleading `adjOpen`/`adjClose` names despite retaining the split discontinuity. GOOG class aggregation, currency, availability/revisions and full historical depth remain unverified. No historical valuation factors were published or reconstructed from current shares/cap.

Future research may join independently versioned factors, valuation and technical confirmations using explicit matched cohorts, conditional sorts and incremental beta/size/style/sector controls. Portfolio exposures/costs and truly untouched prospective evaluation are future work. Current-member/sector, survivorship, restatement, ETF-proxy and original data-quality limitations remain.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).
