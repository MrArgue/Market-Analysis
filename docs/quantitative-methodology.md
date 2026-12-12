# Quantitative Methodology

## December 7, 2026 — Sustainable Maintenance Review (Not Deployed)

The isolated membership helper is a separate rollout. This PR prepares compact current metric artifacts, eligibility-aware reuse, separate freshness metadata and dataset-scoped classification exclusions. Original source records, immutable versions, frozen Models A–F, Technical Score and OBOS definitions, research snapshots, the6GBsafeguard and request allocations remain unchanged. Recurring maintenance remains off;60,000/1,200monthly is not approved.

[Architecture, measured21-session fixtures, compatibility/recovery and production canary requirements](maintenance-sustainability-review.md). Fixture reductions do not delete the existing291.5MBand are not a physical-capacity guarantee. No new infrastructure/migration is required. Deployment and the bounded stored-only canary need separate approval. Research PR81→82→83remain separate/unmerged.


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


## Planned Historical S&P 500 Technical Score Study (Decision: December 6, 2026)

This is a future research specification, not an implemented study. Reconstruct historical S&P 500 membership and establish outcome-data coverage before execution. Preserve the current Technical Score definitions, signal-price basis, parameters and existing fixed-horizon studies. Overbought/Oversold remains a separate predictive indicator whose primary test includes forward returns.

Compare Method 1 (existing 1-, 3- and 6-month forward returns) with Method 2 (daily conditional returns and compounded portfolio performance formed from the prior day's available Technical Score). Test scores 0–6 separately and grouped weak 0–1, neutral 2–4 and strong 5–6. Use dated historical membership at each formation date, with documented reporting, signal and executable-price timestamps; never use future membership or same-day unavailable signals.

For each eligible bucket, compute one equal-weighted portfolio return per trading day, then compound that daily series. Never compound sequential individual stock-day observations as though they were successive portfolio periods. Distinguish conditional annualized returns on invested observations from full-calendar strategy CAGR. Before analysis freeze the empty-bucket and uninvested-day rule, cash return assumption, rebalance/execution timing and treatment of missing prices. Show cash/empty-day exposure and coverage rather than silently deleting unfavorable or empty days.

Report absolute, broad-market-relative, sector-relative and equal-weighted-eligible-universe-relative outcomes using consistently dividend-adjusted total-return data. Preserve the original signal price methodology independently of the return basis. Specify historical sector assignment and proxy limitations, corporate actions, predecessor/successor identities, delistings, terminal investment returns and missing-data exclusions. A missing delisting return is a research limitation, not a zero return.

Deliver cumulative portfolio returns, calendar CAGR, conditional annualized returns, volatility, drawdowns, turnover, transaction-cost sensitivity, daily holdings/group sizes, invested-day frequency, eligibility and statistical uncertainty. Address dependence from overlapping forward returns and repeated companies. Compare identical periods and matched eligible universes; show unmatched coverage separately. Include prespecified subperiod and market-regime comparisons. Freeze development/holdout definitions before analysis and do not optimize or select a preferred model on the full historical sample. Current-member exploratory studies and potentially restatement-biased fundamentals remain distinct from formal historical membership validation.


## Planned Historical S&P 500 Fundamental Momentum Portfolio Study (December 6, 2026)

After historical membership reconstruction, evaluate FuMo using both the existing fixed-horizon forward-return approach and daily conditional returns/compounded portfolio performance. Preserve frozen Models A–F, current production defaults and existing study snapshots. The original five fundamental components are research candidates, not permanent requirements; any future alternative component specification must be separately identified and frozen before evaluation.

Test positive versus negative levels, rising versus falling readings, comparable prior-quarter changes, quintile/decile ranks where formation-date coverage permits, and four states: Q1 Accelerating (positive/rising), Q2 Recovering (negative/rising), Q3 Deteriorating (negative/falling), Q4 Decelerating (positive/falling). Test transitions between states. Exact-zero, unchanged and unavailable observations are separate categories rather than forced into a quadrant or removed without reporting.

Use dated historical index membership, financial reporting and observed availability dates, realistic execution timing and comparable previous-quarter readings. No future quarter, revised later observation or unavailable filing may leak into formation signals. Disclose restatement and delisting/terminal-return limitations. Match periods/universes when comparing methods and show unmatched coverage separately.

Daily portfolios use equal-weighted eligible holdings formed from prior available signals and compound one portfolio return per trading session. Define rebalance timing, empty buckets, cash/uninvested days and costs before testing. Distinguish conditional annualized returns from full-period/calendar strategy CAGR. Preserve consistent dividend-adjusted absolute and market/sector/universe-relative outcomes, sector/subperiod coverage, uncertainty, turnover, drawdowns and dependence-aware statistics. Do not optimize or select a winner on the complete historical sample.

The planned Technical Score and FuMo portfolio studies should reuse a common portfolio-return and statistical-analysis engine where practical, with distinct signal construction and availability rules. This is a roadmap requirement only: no engine, membership ingestion or empirical calculation is implemented by the maintenance recovery change.


## Historical Universe Certification and Retest Gate

Historical membership remains provisional. Equal constituent counts and reversible event replay do not establish complete security-level membership. A local parser correction preserves explicit addedTicker values when company names are blank; this changes no existing empirical result because the uncertified historical union has not been used for those studies. Retain separate issuer/security identities, class transitions, announcement/effective dates and terminal consideration. The future unchanged-methodology comparison is A: existing Russell 1000 proxy, B: current S&P members applied retrospectively, C: reconciled historical membership. No new study was run; Technical Score, OBOS and Models A–F are unchanged.


## Latest Verified State — December 7, 2026 Historical Preparation

PR #86 completed the fixed 31-request former-constituent pilot and its execution flag is disabled. PR #87 is now merged and deployed: commit 2046d389fcef1a4ce1de5ce46ba31eff374ed9c4, Worker 98c25b6f. Effective runtime values and resource bindings were unchanged; the bounded pre/post journal, policy and checkpoint result hashes matched. No provider request, new job, migration or recurring schedule was initiated in this assignment. See [Historical Ingestion Preparation](historical-ingestion-preparation.md) for actual eligibility, supplemental manifests and release blockers.
Technical Score stays 50/100; OBOS stays 200-session reference, 2,511 prior valid distances, minimum 252, thresholds 5/95. FuMo Models A–F are frozen. Numerical availability is not publication eligibility. ATVI has a known 2008 reverse-acquisition boundary; post-first-full-quarter validation yields 22 quarterly observations per model. SIVB is excluded under the existing Financials rule. SIVBQ remains ineligible because of invalid OHLC and pre-OTC carried-price rows. No source repair, financial splice, terminal-price assumption or new efficacy study was performed.


## December 8 Supplemental Evidence and Integration Review

PR #89 is deployed at 9304aafe4266a19bf135bdbfacd3800b6b33d323. The separately approved supplemental/benchmark allocations consumed 29/9 initial attempts, zero retries, and retained 1,730,431 exact bytes. All 38 private response hashes verified; the new execution gate is disabled. Existing journals, budgets, policies and checkpoints matched the six saved result-set hashes; all original jobs remain ready. Recurring maintenance remains disabled.

See [the integration review](historical-integration-review.md) for actual endpoint depth, the 93-row identity/membership register, benchmark vintage limitations and exact release requirements. The historical queue/route integration remains REVIEW ONLY. Its sole compiled scope validates nine retained benchmark sources at zero new provider attempts; proposed migrations 0008/0009 are unapplied. This is not a ready or authorized broad stock-acquisition manifest: the conditional 1,471-attempt inventory still contains unresolved permanent identities. No arbitrary runtime manifest or positive historical budget is registered.

A separate current-financial reader change is prepared for independent review, not deployment. Current published FuMo uses its unchanged default calculator; frozen Models A–F and published empirical readers remain untouched. Raw Tech Chart and dividend-adjusted maintenance price bases must not be silently mixed.

The subsequent APH/CRM/MSFT zero-call canary remains pending until a naturally later completed calculation session. A future financial-sector-specific FuMo initiative is recorded after historical membership reconciliation and frozen-methodology retesting; current models are not redesigned. Technical Score 50/100 and OBOS 200/2,511, minimum 252 prior valid distances and inclusive 5/95 thresholds remain unchanged.
