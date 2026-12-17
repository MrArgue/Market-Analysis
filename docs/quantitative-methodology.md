# Quantitative Methodology

## December 14, 2026 — IWB holdings weights

IWB holdings use the issuer’s reported position market values. ETF-level implied weight is 100 × position market value ÷ total signed portfolio market value across all reported asset classes. Equity-normalized weight is 100 × position market value ÷ eligible equity market value. Both retain full numeric precision. The reported market value, price, displayed weight and issuer holdings date remain available. An unavailable displayed percentage stays missing, while an eligible equity contributes its reported market value. Numeric issuer percentages must reconcile within their display rounding. The offline parser correction allows an additional 0.00005 percentage points for the two-decimal `Weight (%)` export only. The December 11 file had two rows just beyond ordinary display rounding, and no single denominator satisfies both at that precision. The allowance applies only to validation. The denominators, calculated weights, eligibility rules and aggregation formulas are unchanged. Notional weights are excluded from this calculation.

Sector and industry price returns still use the ratio of aggregate marked values, with units estimated as issuer market value ÷ issuer price. Existing complete-company and share-class rules apply. Technical Score and OBOS breadth continue to average valid share classes within each company, then weight companies equally for each metric. Neither calculated portfolio weight enters those votes.

## December 7, 2026 — Sustainable Maintenance Review (Not Deployed)

The isolated membership helper is a separate rollout. This PR prepares compact current metric artifacts, eligibility-aware reuse, separate freshness metadata and dataset-scoped classification exclusions. Original source records, immutable versions, frozen Models A–F, Technical Score and OBOS definitions, research snapshots, the6GBsafeguard and request allocations remain unchanged. Recurring maintenance remains off;60,000/1,200monthly is not approved.

[Architecture, measured21-session fixtures, compatibility/recovery and production canary requirements](maintenance-sustainability-review.md). Fixture reductions do not delete the existing291.5MBand are not a physical-capacity guarantee. No new infrastructure/migration is required. Deployment and the bounded stored-only canary need separate approval. Research PR81→82→83remain separate/unmerged.

## December 7, 2026 — Executed Full-Universe Fundamental Momentum

[Findings and limitations](full-universe-fumo-findings.md) and [frozen research protocol](full-universe-fumo-protocol.md) supersede earlier future-only scope statements for this current-member exploratory FuMo run. All six model/component definitions are unchanged. Use prior available financial information, consecutive fiscal quarters,180-calendar-day research-only expiry, explicit zero/unchanged/noncomparable states and next-open execution. Daily/monthly/membership-driven rebalances have distinct weight paths. Preserve null held returns, unknown turnover, current-member/vintage/terminal-return limitations and paired geometric relative wealth. No full-calendar CAGR for incomplete paths or noncontiguous market regimes. No unverified issuer bridge or ex-post return-completeness filter. No significant primary hypothesis after144-test Holm correction; no winning model. Future OBOS/Technical diagnostics/combined studies below remain unexecuted.


## December 7, 2026 — Intended Technical Specification And Research Priority

The approved Technical Score uses **50/100 trading-session observations**, intentionally distinguishing short/intermediate trend from the separate **200-session OBOS reference**. The original workbook used50/200; that trace remains a historical specification, not a reason to rerun or replace PR #81. PR #81's study calls the existing calculate engine without window overrides; its frozen plan explicitly records short50/long100. Completed empirical results and their limitations remain unchanged.

Six strict binary comparisons: stock/sector ratio above50 and100 SMAs, stock/^GSPC ratio above50 and100 SMAs, and OBV above50 and100 SMAs. Equality contributes0; missing required inputs make score unavailable. Weak0–1, neutral2–4, strong5–6. Existing flat-day OBV subtraction, sector ETF proxies and benchmark definitions remain unchanged.

OBOS distance is (stock/sector ratio)/(its trailing200-observation arithmetic mean)−1. That mean includes the current completed session; unavailable benchmark values invalidate the affected mean. Rank the current distance against up to2,511 **previous valid** distances, excluding the current observation from the comparison distribution. Require252 prior valid distances; invalid distances are excluded, not filled, so this is a valid-observation window rather than a fixed calendar span. Midrank ties use the existing numerical tolerance1e−12×max(1,abs(distance)). Oversold percentile≤5; overbought≥95; otherwise neutral; unavailable percentile is a separate state. On an uninterrupted history the first distance needs200 observations and the first percentile needs252 earlier valid distances (earliest observation452). Legacy z-score is diagnostic only and does not drive percentile markers. No current or future observations enter the historical comparison sample. Existing prefix-invariance, direct prior-rank, boundary and independent200-baseline tests verify these properties.

This amendment supersedes only the Technical Score clarification section of the preceding FuMo assignment. **The immediate empirical priority remains the full-universe Fundamental Momentum study**, preserving its separately authorized scope, frozen Models A–F,30-metric definitions, existing snapshots and restrictions. It does not authorize executing the additional technical studies below. Historical S&P500 reconstruction remains necessary for stronger historical validation, but is not a prerequisite newly imposed on the authorized current-member exploratory FuMo assignment.

## Next Focused Technical Research Initiative — Documented, Not Executed

### A. Standalone Overbought/Oversold

Reverify the existing causal percentile implementation and frozen source/return bases before analysis. Evaluate oversold/neutral/overbought states and percentile-ranked classifications; initial entries into and exits from extremes; fixed-horizon forward returns including shorter trading-session horizons; daily conditional returns and full-period equal-weight portfolio CAGR; time in extremes; maximum favorable/adverse excursion; sector- and market-relative outcomes; and market-environment sensitivity. Distinguish entry/exit events from persistent daily classifications and account for overlapping holding periods and repeated company observations. Define excursion measurement prices, execution and endpoint timing in advance.

### B. Technical Score Diagnostics

Evaluate each of the six binary components independently; joint stock/sector50/100 signals; relative-strength trend level versus direction; newly versus persistently strong and weak stocks; improving versus deteriorating scores; pre/post-transition performance; signal age and persistence. Assess incremental downside-risk information after controlling for trailing beta, volatility and matched sector exposure, with controls formed only from data available at formation. Investigate measurable explanations including trend lag, mean reversion, beta exposure and composite construction; do not assume an explanation from the prior return ordering. Avoid selecting controls or specifications based on attractive retrospective results.

### C. Combined Score And OBOS

Use a3×3 matrix of weak0–1/neutral2–4/strong5–6 scores and oversold≤5/neutral(5,95)/overbought≥95 percentiles. Also evaluate overbought with rising/falling score and oversold with rising/falling score. The hypothesis is that relative trend strength, its direction and longer-term extension together may provide information unavailable from either signal alone; this is untested. Missing score/percentile inputs remain unavailable, not neutral.

Before examining new outcomes, freeze the direction lookback and equality/unchanged treatment, event/formation timing, initial entry/exit and re-entry rules, newly/persistently classified definitions, holding/rebalancing rules, cash assumptions, horizon list, excursion definition, exposure-control estimation windows, minimum company/event/date coverage and suppression rules. Exact threshold equality follows the unchanged production inclusivity above; a score or direction tie must not be silently assigned rising/falling. Report coverage for every classification and suppress unreliable comparisons. Distinguish arithmetic forward spreads, paired geometric relative wealth, conditional annualization and calendar CAGR. Address overlaps, serial/company dependence, multiplicity, turnover and cost sensitivity.

Reuse PR #81's offline portfolio/statistical engine with independently frozen signal/event classifications. Preserve production methodologies and threshold parameters; do not optimize retrospective performance. Preserve frozen sources, current-member/survivorship and terminal-return disclosures; new provider calls, deployments, recurring schedules, repairs and broader research remain outside this documentation amendment. None of A–C is executed here.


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

## Executed Exploratory Technical Portfolio Study — December 6, 2026

The latest research authorization moves current-member exploratory Technical Score analysis ahead of historical S&P500 reconstruction; that reconstruction remains necessary for formal historical validation. [Full executed definitions/results](technical-score-portfolio-research.md). Preserve existing six components and 50/100 score averages, OBV flat-day subtraction and independent 200-session extension percentile. Freeze November20 outcomes, distinguish original signal-price basis from consistently dividend-adjusted stock/SPY/sector outcomes, and match sector exposures.

Unrestricted1004 histories have missing held outcomes; withhold full-calendar CAGR. A separately identified ex-post complete-case sensitivity excludes six names, leaving998; report its additional survivorship/availability/terminal-return bias. Prior-close diagnostic is not an achievable closing fill. Following-open sensitivity uses prior-close scores and next-open→following-open outcomes. Equal-weight simultaneously, compound one daily portfolio return, cash0% for empty buckets, no reweighting missing holdings. Calendar, conditional and observed-session annualization differ. Preserve original price-return matrix separately. Account for drifted turnover, initial funding, gross-traded-dollar costs, overlapping outcomes, HAC, block intervals and multiplicity. No threshold optimization or preferred methodology selection.

Full-universe FuMo remains subsequent work: frozen Models A–F, all30 metrics, positive/negative and quarterly rising/falling levels, four quadrants and transitions, fixed-horizon versus daily conditional/CAGR, shared return engine, reporting-date eligibility, matched samples and historical-bias disclosure. FuMo was not executed in this assignment.


## Reviewed FuMo Conclusions And Subsequent Fundamental Research

The completed review distinguishes descriptive point estimates from established evidence. All six models favor rising over falling FuMo, Q1 over Q3 and Q2 over Q4 in gross matched-sample CAGR; positive-versus-negative levels are mixed. Gross quadrant spreads largely survive matched-sector comparison, but standalone outperformance is substantially reduced after costs. Quintile/decile and rank-IC results do not establish compelling monotonicity. Transition results are inconclusive. None of144primary tests meets significance requirements; no preferred model is selected. ROIC and interest-burden coverage materially constrain eligibility. Uncapped ModelF has low Pearson but very high rank correlation with capped models; the magnitude of extreme scores requires a separately scoped investigation.

Future fundamental research should evaluate individual components, alternative measures from the unchanged30-metric library, fundamental breadth, component direction and incremental information controlling for other factors. These studies are recorded requirements, not executed by the OBOS/combined technical assignment. Recurring-maintenance readiness, storage attribution and exception reconciliation remain a separate operational assignment; no schedules or repairs are activated.


## December 7, 2026 — Completed OBOS and Combined Technical Review

The frozen 50/100 Technical Score and independent 200-session OBOS reference were verified without changing production defaults. Prior-valid percentile normalization retains 2,511 observations, minimum 252, midrank ties and inclusive 5th/95th boundaries. The completed review uses five-session score direction and 5/10/21/63/126-session forward outcomes. None of six prespecified 63-session sector-relative contrasts is significant (all Holm p=1). Sparse overbought/weak and oversold/strong cells are suppressed; the fully interacted downside model is unsupported under frozen minimum-cell rules. Gross daily extreme performance is sensitive to beta, drawdown and turnover; no signal or threshold was selected. See [complete findings](obos-combined-findings.md).

This is current-member exploratory research, not point-in-time validation. Existing Technical Score/FuMo numerical outputs and provider observations remain unchanged. No provider requests, production deployment, maintenance activation or operational repairs were performed. Future historical-member validation, accumulated adjustment/classification exceptions, storage attribution and maintenance readiness remain separately scoped work.

## Latest Verified State — December 7, 2026 Historical Preparation

PR #86 completed the fixed 31-request former-constituent pilot and its execution flag is disabled. PR #87 is now merged and deployed: commit 2046d389fcef1a4ce1de5ce46ba31eff374ed9c4, Worker 98c25b6f. Effective runtime values and resource bindings were unchanged; the bounded pre/post journal, policy and checkpoint result hashes matched. No provider request, new job, migration or recurring schedule was initiated in this assignment. See [Historical Ingestion Preparation](historical-ingestion-preparation.md) for actual eligibility, supplemental manifests and release blockers.
Technical Score stays 50/100; OBOS stays 200-session reference, 2,511 prior valid distances, minimum 252, thresholds 5/95. FuMo Models A–F are frozen. Numerical availability is not publication eligibility. ATVI has a known 2008 reverse-acquisition boundary; post-first-full-quarter validation yields 22 quarterly observations per model. SIVB is excluded under the existing Financials rule. SIVBQ remains ineligible because of invalid OHLC and pre-OTC carried-price rows. No source repair, financial splice, terminal-price assumption or new efficacy study was performed.


## December 8 Supplemental Evidence and Integration Review

PR #89 is deployed at 9304aafe4266a19bf135bdbfacd3800b6b33d323. The separately approved supplemental/benchmark allocations consumed 29/9 initial attempts, zero retries, and retained 1,730,431 exact bytes. All 38 private response hashes verified; the new execution gate is disabled. Existing journals, budgets, policies and checkpoints matched the six saved result-set hashes; all original jobs remain ready. Recurring maintenance remains disabled.

See [the integration review](historical-integration-review.md) for actual endpoint depth, the 93-row identity/membership register, benchmark vintage limitations and exact release requirements. The historical queue/route integration remains REVIEW ONLY. Its sole compiled scope validates nine retained benchmark sources at zero new provider attempts; proposed migrations 0008/0009 are unapplied. This is not a ready or authorized broad stock-acquisition manifest: the conditional 1,471-attempt inventory still contains unresolved permanent identities. No arbitrary runtime manifest or positive historical budget is registered.

A separate current-financial reader change is prepared for independent review, not deployment. Current published FuMo uses its unchanged default calculator; frozen Models A–F and published empirical readers remain untouched. Raw Tech Chart and dividend-adjusted maintenance price bases must not be silently mixed.

The subsequent APH/CRM/MSFT zero-call canary remains pending until a naturally later completed calculation session. A future financial-sector-specific FuMo initiative is recorded after historical membership reconciliation and frozen-methodology retesting; current models are not redesigned. Technical Score 50/100 and OBOS 200/2,511, minimum 252 prior valid distances and inclusive 5/95 thresholds remain unchanged.
