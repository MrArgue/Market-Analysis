# Development Roadmap

## December 14, 2026 — Corporate-action reconciliation and dataset exceptions

Add automated corporate-action reconciliation to the shared Data Warehouse roadmap. Link issuer/exchange evidence to the exact security and share class, action ratio, effective and first adjusted trading dates, source endpoint, adjustment basis and volume convention. Keep original, staged and accepted vintages plus immutable request and review evidence. Before a revised price series becomes eligible, apply deterministic checks for listing/session coverage, unique dates, OHLC and volume integrity, split-adjusted overlap, continuity, agreement with independent reference prices, and artificial return detection. Keep full OHLCV and dividend-adjusted series distinct.

Represent exceptions at the security and dataset level. A reviewed, isolated price exception may suppress only its dependent metrics, with coverage and reasons visible, while independently validated securities and datasets continue within the same checkpoint and budget. Pause on unresolved identity, reference, accounting or systemic integrity failures. Preserve published reports until their existing validation rules pass.

AI may collect issuer, exchange and provider evidence, propose an explanation, and prepare review notes. It may not approve a repair, change a source observation, adjust a tolerance, bypass a hold or allocate provider requests. Deterministic rules and authorized approval govern staging and publication. This roadmap entry does not implement the broader capability.

## December 8, 2026 — Historical Universe Quality and Development Efficiency

This decision supersedes any earlier requirement to postpone historical S&P 500 development until complete independent membership certification or an institutional subscription is obtained. FMP remains the primary provider; avoid dependence on Bloomberg or other expensive subscriptions.

Distinguish three research-universe quality levels: **Level 1**, current constituents applied historically; **Level 2**, FMP-reconstructed historical membership with documented uncertainties; **Level 3**, independently reconciled historical membership. The next historical milestone is Level 2, with explicit uncertainty and sensitivity analysis. Future research should compare current-member, reconstructed and stricter historical samples rather than present provisional membership as point-in-time certification.

Separate verified security identity and dataset acquisition eligibility from membership certification. Valid identity-resolved datasets may be acquired and staged under a separately approved bounded manifest while membership intervals remain provisional. Preserve all unresolved discrepancies, corporate-action dependencies, accounting boundaries, quarantines and data-quality safeguards. This roadmap decision authorizes no provider request, historical ingestion, PR #88 deployment or migration.

The immediate development priority is the separately scoped completion of PR #90. Preserve PRs #81–83 and #88. Reuse verified checkpoints, calculations and risk-appropriate tests; prefer deterministic processing and concise evidence. Future bounded multi-request acquisition should use the existing autonomous Queue/D1 infrastructure rather than individual browser confirmations. End each assignment with a concise handoff and stop; do not monitor autonomous ingestion continuously. See [Current State](CURRENT-STATE.md) and [standing instructions](../AGENTS.md).


## December 7, 2026 — Sustainable Maintenance Review (Not Deployed)

The isolated membership helper is a separate rollout. This PR prepares compact current metric artifacts, eligibility-aware reuse, separate freshness metadata and dataset-scoped classification exclusions. Original source records, immutable versions, frozen Models A–F, Technical Score and OBOS definitions, research snapshots, the6GBsafeguard and request allocations remain unchanged. Recurring maintenance remains off;60,000/1,200monthly is not approved.

[Architecture, measured21-session fixtures, compatibility/recovery and production canary requirements](maintenance-sustainability-review.md). Fixture reductions do not delete the existing291.5MBand are not a physical-capacity guarantee. No new infrastructure/migration is required. Deployment and the bounded stored-only canary need separate approval. Research PR81→82→83remain separate/unmerged.


**December 3 maintenance preparation:** review the completed-universe documentation and staged maintenance kernel; separately authorize at most 18 endpoint probes before selecting live transport/bulk optimizations. Future rollout must complete monthly budget policy, global locking/dispatch, revision-aware live publication and controlled canary validation. Do not enable schedules or alter frozen snapshots in this review. Historical S&P 500 membership remains the next comprehensive-validation priority; [existing-code inspection and maintenance gates](automated-maintenance-preparation.md) distinguish current-member analysis from dated membership reconstruction.

## December 7, 2026 — Completed Current-Member FuMo Research

The immediate full-universe Models A–F exploratory run is complete for review: [actual results](full-universe-fumo-findings.md). Preserve historical snapshots, all30metrics and production defaults; no winner selected. Next review the FuMo evidence and the separately specified standalone OBOS, six-component diagnostics and combined3×3 technical initiative; do not execute those automatically. Historical S&P500 reconstruction remains a separate requirement for rigorous membership/terminal-return validation. Quarantine/adjustment/classification/retention/recurring-budget and protected-status investigations remain separately bounded backlog; no repairs or maintenance schedules activated. Review-only code/results, no deployment.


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


**December 3 maintenance preparation:** review the completed-universe documentation and staged maintenance kernel; separately authorize at most 18 endpoint probes before selecting live transport/bulk optimizations. Future rollout must complete monthly budget policy, global locking/dispatch, revision-aware live publication and controlled canary validation. Do not enable schedules or alter frozen snapshots in this review. Historical S&P 500 membership remains the next comprehensive-validation priority; [existing-code inspection and maintenance gates](automated-maintenance-preparation.md) distinguish current-member analysis from dated membership reconstruction.

## December 3, 2026 — Verified Full-Universe Completion

Financial-data retrieval across the frozen 1,011-company proxy is complete; further retrieval is exception reconciliation, not another universe expansion. Prioritize the separately reconstructed historical S&P 500 membership universe before another comprehensive investment-efficacy study. This assessment did not begin membership development, valuation, scheduled maintenance or a full empirical rerun. Preserve the 500-company snapshot and 25 public CSV exports.

[Completion audit, coverage and limitations](full-universe-completion-verification.md). This verified update supersedes the earlier preparation-only status below; earlier dated snapshots remain historical.

## December 2, 2026 — Historical S&P 500 Validation Universe Decision

The frozen Russell 1000 proxy will primarily support contemporary stock selection and exploratory historical research. Plan a separately reconstructed historical S&P 500 constituent universe for more rigorous factor validation and reduced current-member survivorship bias.

Future work: inspect existing historical S&P 500 membership functionality in the sector/industry platform; validate FMP constituent-changelog entitlement, completeness and historical depth; reconstruct dated membership intervals; reconcile former constituents against the completed financial database; identify missing companies and assess delisted, merged and acquired issuer data; account explicitly for delisting and terminal investment returns; preserve historical reporting-date eligibility and disclose provider restatement and vintage limitations. Membership reconstruction alone does not establish a point-in-time, investable backtest.

This is a roadmap decision only. No S&P 500 provider request, former-constituent ingestion, membership implementation, new research calculation, maintenance schedule or valuation ingestion is authorized by this rollout.

## December 2, 2026 — Final Universe Prepared, Execution Deferred

Verified PR #71, ready 500 checkpoint, 2,238 settled attempts, five exclusions and saved research without repeating statistics. Remaining **511 companies**, exact one-pass **4,599 attempts**, proposed separate **92 retry reserve**. Estimated final D1 storage about 3.39 GB; actual headroom and account FMP bandwidth require pre-rollout checks. [Frozen plan and exact operator instructions](full-universe-expansion.md).

Review changes extend existing selector/Queues, pin the predecessor, separate request classes, block unbudgeted old-dataset refetch and batch final coverage reads. Migration 0006 needs separate approval and four-table preservation rehearsal. Feature disabled; no new infrastructure, production job or subscription change.

Next sequence: PR review → separate rollout/migration/budget approval → disabled production verification → approved enablement → user instructions → **user starts ingestion; Codex task ends**. No continuous Codex polling. A supplied failure creates a separate investigation; completion creates a separate integrity/research/export task. Preserve earlier snapshots.

Later design only: [incremental maintenance](incremental-maintenance-design.md), revision-aware prices and budgeted recurring updates; [partitioned private research execution](research-automation-assessment.md). No new research architecture or broad valuation ingestion during this task. Full-universe research needs partitioning, durable panel recovery and equality checks against the 500 study.

## December 2, 2026 — 500 Companies Complete; Stored-Data Research Delivery

The original 500 job is ready: 496 complete financial datasets, 499 validated stock histories, 495 intersections, and 2,238/2,250 attempts. All receipts are settled. The reusable protected rejection workflow handled VSNT and VNOM without accepting issuer aliases or resetting checkpoints; PL, PEG and SAIL remain quarantined. [Verified completion, costs and next-milestone requirements](fundamental-500-completion.md).

The saved study contains all 864 six-model and 1,440 standalone CFO/ROIC panels. [Findings, coverage and CSV exports](fundamental-500-results.md) retain both quintile and decile protocols, adjusted-significant findings, weak subperiods and data-quality limitations. No completed six-model or quintile run was repeated during the standalone recovery; no additional provider requests were required. Quantitative defaults and frozen Models A–F remain unchanged. Routine ingestion is independent of Codex; expanded empirical research and publication currently remain local operator tasks. Large-file serialization is incremental, with saved compact summaries available for export recovery without recalculating statistics.

The remaining frozen proxy universe contains 511 companies. A one-pass estimate is 4,599 additional attempts, without a retry reserve; neither that budget nor execution is authorized. Future work requires a reviewed milestone manifest/control extension, storage and provider checks, continued isolated dataset exclusions, and partitioned research inputs/exports. No final-universe or valuation ingestion has started. Earlier entries below are historical snapshots.

## December 1, 2026 — SAIL Recovery Deployed; VSNT Review Required

PR #68 is live and verified. The same job now has 463 processed slots, 461 financial datasets, 462 validated stock histories and 460 intersections; 335 of its original 2,250 attempts remain. SAIL financials, PEG financials and PL prices are quarantined. VSNT is a new unresolved issuer conflict, so processing remains paused without an automatic alias or new quarantine. Finish that separate review before resuming, then complete the frozen coverage/research refresh from stored data. Preserve earlier studies and all model/default settings. No 1,000-company or valuation expansion has begun. See [the recovery and new stop](sail-recovery-production-and-vsnt-stop.md).

## December 1, 2026 — 500-Company Review Preparation

The next frozen 250 identities/calendars are verified; 2,250 one-pass requests are required. Prepare/review the 250/500 selector, inherited exception register, separate disabled feature flag and migration 0005 before any production change. Server ingestion is independent of Codex; broader research still requires local exported inputs and the established Node engine. No 500 job, provider attempt, migration or deployment has started. [Runbook and remaining independence limits](operational-independence-and-500.md). Full 1,011-company coverage, incremental update policy and fully automated research are future milestones.

## December 1, 2026 â€” Frozen 250-Company Milestone Complete

The existing job completed 250 slots using 1,345/1,350 attempts, preserving the original 100-company data and research. There are 249 complete financial datasets and 249 validated stock histories, with separate unresolved PL-price and PEG-financial quarantines. All 30 metrics, six frozen models and standalone factor studies were evaluated without selecting a winner or changing defaults. [Completion, recovery and future budget](fundamental-250-completion.md) and [research results](fundamental-250-results.md) are current. The proposed 500-company milestone requires a separate manifest, explicit retry reserve and authorization; it has not started. Earlier entries are historical snapshots.

## November 30, 2026 â€” Queue Validation Passed; PL Data Exception Paused Expansion

PR #62 resolved the bounded confirmation-size issue and is deployed. The same persistent job passed the hard three-company/27-attempt validation, pause/resume, stale-message and background-execution checks, then advanced to **116 financial companies**. It automatically paused at **143/1,350 attempts** when PL's June 11, 2021 adjusted close (9.96) exceeded its high (9.95). Original receipts remain intact; no price correction, retry or budget reset occurred. Review an explicit price-history quarantine/recovery approach before processing further. [Verified evidence and current status](server-ingestion-validation-stop-20261130.md).

Full 250-company coverage/empirical studies and final exports are pending successful recovery. The original 100-company data/results, 30 metrics, frozen Aâ€“F, public research and protected diagnostics remain preserved. The 250â†’500 estimate remains provisional at 2,250 one-pass attempts; that milestone is not initiated. Earlier entries below are historical snapshots.

## November 30, 2026 â€” Server Execution Deployed; Expansion Paused Before Creation

Completed: PR #61 code rollout, two Queues, additive migration 0004 after a private recovery checkpoint, a five-minute repair Cron and disabled feature configuration. Final review added a hard three-company/27-attempt validation gate within the unchanged 1,350 cumulative ceiling. Existing public/admin access, saved calculations and research data passed bounded preservation checks.

The first real create request exposed an inherited 128-byte confirmation limit. It stopped before any new job, provider request or financial data write. Processing is disabled; review/deploy the narrow bounded-size fix, then resume staged validation before enabling full expansion. [Observed rollout and recovery](server-ingestion-rollout-20261130.md) are authoritative; no 250-company coverage/results, queue throughput or empirical expansion is claimed yet. Original 100-company history, all 30 metrics, frozen Aâ€“F, old snapshots and defaults remain preserved. Future 500-company estimate is 2,250 attempts **after** reaching 250; that milestone is not initiated.

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

Completed: PR #55 production rollout, 59-company identity audit, all 30 metric definitions/coverage, live cache-only lab/calculation/CSV verification, and the nine-call valuation feasibility test. XOM continuity is filing-backed; source IDs/data remain original. Six JAN null IDs/stub periods and original APH CFO/XOM interest issues remain flagged.

Next decision is the [frozen broad-universe plan](https://github.com/MrArgue/Market-Analysis/blob/main/docs/factor-universe-milestones.md), not additional hand-selected performance pilots. It contains 1,011 identified companies from existing October 29 IWB holdings, deterministic cached-first/nonfinancial-first/hash ordering, share-class mapping and explicit exclusions. Current-member exploratory coverage is distinct from historical PIT index membership. Refresh/re-freeze the manifest deliberately before an approved build; do not change it mid-run.

Cumulative new financial + adjusted-price attempts at 100/250/500/1,000 companies are estimated at 399/1,749/3,999/8,499 including a once-only three-call XLF reserve; the nine feasibility calls are already consumed separately. The ten nonfinancial sector ETFs plus SPY are already adjusted; XLF is not, and its three requests may be deferred if financial-sector returns stay disabled. No broad valuation budget is established. Financial-sector definitions must be reviewed before applying operating-capital ratios broadly. Reuse stored statements/prices, shared rate reservations, checkpointed bounded batches and incremental filing/revision updates.

Measured D1 starting size is 1.32 GB; illustrative physical planning envelopes are 1.40â€“1.44 / 1.58â€“1.74 / 1.90â€“2.25 / 2.53â€“3.26 GB, using explicitly assumed overhead on new logical allowances. Calibrate bytes/query/CPU at the first approved milestone. Propose compaction/reference audits and recovery tests; no deletion, restore or background schedule was initiated.

Resolve valuation share/date/class/currency methodology before broad valuation ingestion. Preserve source vintages and frozen studies. Future stages: standalone valuation factors, conditional/multifactor comparisons, technical interactions, incremental information and portfolio exposure analysis. No model selection or full-universe ingestion is authorized by this preparation report.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).


## December 3: Incremental Maintenance Validation and Review

See [Maintenance Validation and Completion](maintenance-validation-and-completion.md) for the completed Queue/Cron adapter, additive draft 0007, durable monthly budgets, separate validated live heads, actual 18-attempt entitlement evidence, API/storage forecasts and protected Data Management Dashboard requirements. PR #76 is the separately approved validation helper; maintenance PR #75 remains unmerged/undeployed. No schedules, new research, migration or broad ingestion was initiated. Frozen source data, 30 metrics, Models A–F and the completed full-universe snapshot remain unchanged. Bulk/latest feeds returned 402; dividend calendar was potentially capped. Earnings prioritization is backed by a five-session safety cohort. Full-vintage repair is bounded and opt-in; older financial revisions, month rollover disposition and deployment provenance remain explicit operational limits.


## December 4: Disabled Maintenance Production Rollout

[Rollout record and live-validation plan](incremental-maintenance-rollout.md) documents the resolved helper deployment provenance, successful additive 0007 preservation checks, recurring/catch-up provider budgets, unchanged 6 GB safeguard and the separately proposed 24-attempt APH/CRM/MSFT/SPY canary. The exact merged revision and active Worker version are recorded in PR #75 verification. Maintenance remains globally disabled, with no approved policy, recurring schedule or canary execution. No new provider requests, empirical runs or quarantine releases are authorized here. The protected Data Management Dashboard remains a roadmap requirement; no substantial visual redesign was undertaken.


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

## Post-Catch-Up Historical Adjustment Reconciliation (Rollout Decision: December 6, 2026)

After catch-up completion, collectively review retained historical price-revision holds. Separate legitimate dividend adjustments, stock splits and other corporate actions from volume-only revisions, provider corrections and genuine integrity failures. Preserve original/revised observations, receipt hashes, dates and prior validated vintages; establish security, adjustment-factor and event evidence before changing research eligibility.

Valid volume-only changes may use the existing narrowly validated, versioned recovery path. OHLC vintage changes require their own reviewed reconciliation: verify consistent adjustment bases over the affected history and benchmark before publication. An apparently uniform rescaling is evidence to investigate, not automatic acceptance. Keep unresolved revisions held and previously validated data visibly dated. Reconciliation must distinguish stored-response analysis from additional retrieval, with separately approved bounded budgets for any necessary provider calls. No broad historical retrieval, automatic release, new empirical study or schedule activation is authorized by the PR #80 rollout.


## December 7 Feasibility and Historical Membership Priorities

1. Review and separately authorize the fixed 31-slot helper; then execute only its approved manifest and measure entitlement, historical coverage and retained bytes.
2. Complete a maximum three-unit reuse check only after a subsequent naturally completed session with comparable unchanged inputs; no clock manipulation or continuous polling.
3. Review the independent deployment-configuration correction; preserve existing approved values, fail-closed defaults and disabled recurring schedules.
4. Correct the local blank-name/explicit-addedTicker parser issue, then resolve dated security lineage and acquire or evaluate a commercially licensed historical membership reference. No membership interval is yet certified.
5. Separately review current-reader adapters; do not silently replace frozen research publications.
6. Preserve comparison A: frozen Russell 1000 proxy; B: current S&P 500 retrospectively; C: reconciled historical S&P 500. Retest frozen methods before FuMo component redesign. No new backtest or parameter optimization is authorized here.

## December 6, 2026 — Executed Exploratory Research

[Technical Score results](technical-score-portfolio-research.md) now precede historical S&P 500 reconstruction under explicit authorization; formal historical validation still requires dated membership, former constituents and terminal returns. Primary incomplete 1,004 and ex-post coverage 998 sensitivity are distinct. No model selected. [Catch-up completion/reconciliation](catchup-completion-verification.md). Next empirical assignment retains FuMo A–F, 30 metrics, quarterly direction, quadrants/transitions and shared fixed/daily/CAGR calculations; not executed here. No provider calls, scheduled activation or deployment. Intermittent protected status/replay failures remain open.
## December 7, 2026 — Catch-Up Follow-Up Backlog (Not Executed)

Retain the149-row catch-up register:86classification holds,52historical price-revision holds,5invalid adjusted-session holds,1issuer conflict and5skipped endpoints. Storage approximately3.787GB, growth369MB. Prepare a subsequent separately bounded investigation into dividend/split adjustment factors versus provider corrections, classification reconciliation, storage-growth attribution/retention, recurring endpoint schedules/budgets and intermittent protected status-read/recovery failures. No repairs or maintenance activation occur during empirical research. Original observations, prior heads and frozen snapshots remain preserved.

The reviewed Technical Score pattern of declining realized beta and maximum drawdown across scores0–6 remains a preliminary risk-management observation. It is not evidence of incremental information beyond beta; the separately planned controlled diagnostic study must address that question.


## Reviewed FuMo Conclusions And Subsequent Fundamental Research

The completed review distinguishes descriptive point estimates from established evidence. All six models favor rising over falling FuMo, Q1 over Q3 and Q2 over Q4 in gross matched-sample CAGR; positive-versus-negative levels are mixed. Gross quadrant spreads largely survive matched-sector comparison, but standalone outperformance is substantially reduced after costs. Quintile/decile and rank-IC results do not establish compelling monotonicity. Transition results are inconclusive. None of144primary tests meets significance requirements; no preferred model is selected. ROIC and interest-burden coverage materially constrain eligibility. Uncapped ModelF has low Pearson but very high rank correlation with capped models; the magnitude of extreme scores requires a separately scoped investigation.

Future fundamental research should evaluate individual components, alternative measures from the unchanged30-metric library, fundamental breadth, component direction and incremental information controlling for other factors. These studies are recorded requirements, not executed by the OBOS/combined technical assignment. Recurring-maintenance readiness, storage attribution and exception reconciliation remain a separate operational assignment; no schedules or repairs are activated.


## December 7, 2026 — Completed OBOS and Combined Technical Review

The frozen 50/100 Technical Score and independent 200-session OBOS reference were verified without changing production defaults. Prior-valid percentile normalization retains 2,511 observations, minimum 252, midrank ties and inclusive 5th/95th boundaries. The completed review uses five-session score direction and 5/10/21/63/126-session forward outcomes. None of six prespecified 63-session sector-relative contrasts is significant (all Holm p=1). Sparse overbought/weak and oversold/strong cells are suppressed; the fully interacted downside model is unsupported under frozen minimum-cell rules. Gross daily extreme performance is sensitive to beta, drawdown and turnover; no signal or threshold was selected. See [complete findings](obos-combined-findings.md).

This is current-member exploratory research, not point-in-time validation. Existing Technical Score/FuMo numerical outputs and provider observations remain unchanged. No provider requests, production deployment, maintenance activation or operational repairs were performed. Future historical-member validation, accumulated adjustment/classification exceptions, storage attribution and maintenance readiness remain separately scoped work.

## Latest Verified State — December 7, 2026 Historical Preparation

PR #86 completed the fixed 31-request former-constituent pilot and its execution flag is disabled. PR #87 is now merged and deployed: commit 2046d389fcef1a4ce1de5ce46ba31eff374ed9c4, Worker 98c25b6f. Effective runtime values and resource bindings were unchanged; the bounded pre/post journal, policy and checkpoint result hashes matched. No provider request, new job, migration or recurring schedule was initiated in this assignment. See [Historical Ingestion Preparation](historical-ingestion-preparation.md) for actual eligibility, supplemental manifests and release blockers.
Next: review the 29-initial/2-retry supplemental security manifest; resolve permanent security/class/accounting and dated membership evidence; freeze a genuinely executable historical scope and journal registration; complete raw-byte durable adapter integration and protected operator wiring; review the separate nine-initial/one-retry benchmark-warmup proposal. The 1,471 conditional broad-call inventory is not an approved budget. Preserve the licensed alternative-source assessment. Complete the next-session stored-only canary when naturally possible, then review current-reader integration, corporate-action/revision resolution, account-wide bandwidth, measured storage growth and an independently approved recurring budget. No automatic 60,000/1,200 activation.


## December 8 Supplemental Evidence and Integration Review

PR #89 is deployed at 9304aafe4266a19bf135bdbfacd3800b6b33d323. The separately approved supplemental/benchmark allocations consumed 29/9 initial attempts, zero retries, and retained 1,730,431 exact bytes. All 38 private response hashes verified; the new execution gate is disabled. Existing journals, budgets, policies and checkpoints matched the six saved result-set hashes; all original jobs remain ready. Recurring maintenance remains disabled.

See [the integration review](historical-integration-review.md) for actual endpoint depth, the 93-row identity/membership register, benchmark vintage limitations and exact release requirements. The historical queue/route integration remains REVIEW ONLY. Its sole compiled scope validates nine retained benchmark sources at zero new provider attempts; proposed migrations 0008/0009 are unapplied. This is not a ready or authorized broad stock-acquisition manifest: the conditional 1,471-attempt inventory still contains unresolved permanent identities. No arbitrary runtime manifest or positive historical budget is registered.

A separate current-financial reader change is prepared for independent review, not deployment. Current published FuMo uses its unchanged default calculator; frozen Models A–F and published empirical readers remain untouched. Raw Tech Chart and dividend-adjusted maintenance price bases must not be silently mixed.

The subsequent APH/CRM/MSFT zero-call canary remains pending until a naturally later completed calculation session. A future financial-sector-specific FuMo initiative is recorded after historical membership reconciliation and frozen-methodology retesting; current models are not redesigned. Technical Score 50/100 and OBOS 200/2,511, minimum 252 prior valid distances and inclusive 5/95 thresholds remain unchanged.
