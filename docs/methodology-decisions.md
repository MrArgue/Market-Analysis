# Methodology decision log

## November 30, 2026 — Queue Implementation Prepared, Quantitative Methods Preserved

PR #60's protected read-only identity probes deployed at `6f72bbcadb7616ad839271431f44a25995ffd97b` / Cloudflare `65044bb8`. The historical missing-context cause remains unresolved; session expiry is not assumed. A separate implementation reuses the bounded source/price/coverage engine behind durable Queues and D1 accounting. It prepares the unchanged PR #56 first-250 manifest with a lifetime ceiling of 1,350 additional attempts. No full-universe ingestion, provider request, production migration/resource or engine deployment is initiated. The original 100 namespace and 399 counter are sealed; raw provider values, all 30 metric definitions, frozen A–F and production FuMo defaults remain unchanged. See [the operational design, costs and recovery limitations](server-ingestion.md).

## 2026-11-27 — PR #51 production rollout authorization

Decision: release the separately identifiable research controls after final regression and production checks. This authorizes neither changing the default model nor universe-wide ingestion.

- Published **fumo-experimental-v1** remains the default: FMP native quarterly ROIC; preceding 12-quarter transformations; 80 prior quarterly normalization slots; current observation excluded; population SD; minimum 20 valid observations; ±2 component z-score caps.
- Operating margin remains **reported** TTM operating income / reported TTM revenue. APH's adjusted-margin reconciliation is explanatory research only; no YCharts replication is required.
- **fumo-research-v2** settings identify rolling 5/10/15/20 years or an explicitly anchored expanding sample; current inclusion is selectable; caps apply to standardized component z-scores, not raw statement values or percentile-based raw-data winsorization. Each response/export retains the applied settings and actual sample count/date range.
- ROIC alternatives remain native quarterly, TTM net-income/five-quarter-capital proxy, and TTM NOPAT/five-quarter-capital candidate. Internal NOPAT is the preferred candidate for empirical research, not a replacement default. The proxy's precise YCharts capital/attribution equivalence is unresolved. Capital, taxes, cash exclusion and goodwill conventions are detailed in [the review](fundamental-methodology-review.md).
- All FMP statement values and stored published results remain intact. APH Q1/Q2 2010 CFO quarter allocation and XOM Q4 2025 interest discrepancies retain flags and filing references. No automatic provider-value correction, absolute-value conversion, imputation or silent revision is authorized. AAPL reported-zero interest remains unverified. PLD retains its REIT warning in both published and comparison views.
- Historical calculations exclude future periods and subsequently known revisions. First snapshots may nevertheless contain provider restatements; original historical vintages remain unverified. Financial-sector composite exclusion and short-history limitations remain.

### Release requirements

Existing migration 0003 is already applied. No new migration, dependency, binding, secret, subscription, CPU setting or Cloudflare Access policy change is required. Git integration deploys the merged main commit; keep production and preview bindings separate. Research reads use stored data only, without FMP calls or D1 writes, as explicitly regression-tested.

Final review checks: full automated suite and Worker dry-run build; exact four-company numerical regression; unchanged default published results for all nine pilot companies; all three ROIC methods, normalization/include/cap controls, historical chart/date controls and calculation tables; calculation and statement audit CSVs; preserved source inputs/flags; public research/anonymous administrative blocking and authorized diagnostics. Live verification must only read existing data, never click provider probes or ingestion actions.

### Outstanding research and data-quality limits

YCharts capital definition and net-income attribution; negative/missing provider interest and original-filing reconstructions; documented APH CFO quarter allocation; effective-tax-rate and goodwill/cash conventions; REIT/financial comparability; short histories; source-vintage/restatement bias; no established out-of-sample investment efficacy. Follow-up work must retain explicit versions and provenance. See the review for primary filing references and reconciliation figures.

Final pre-merge review: 249 automated tests passed, one existing source-deck test skipped, no failures; Worker dry-run build passed. The four-company regression retained 24,000 exact component values/intermediates and 480 composites. A pre-deployment baseline captured all 986 published rows across the nine pilot companies. The REIT warning is retained in comparisons and filing references are included directly in the audit CSV. No migration or configuration change was identified.

## 2026-11-27 — Frozen empirical research v1 (proposed, not deployed)

Freeze A–F exactly as requested, with prior-only normalization and at least four valid components even in the uncapped model. Keep published v1 unchanged. Use monthly executable open-to-open outcomes, all-six matched comparisons, explicit current-member/restatement/price-only limitations and development/holdout periods fixed before inspecting outcomes. The pilot's six-company matched holdout is descriptive; the primary quintile contrast and significance are unavailable. Do not select a winner from the pilot.

Use the deterministic 50-company stratified manifest for a separately approved expansion; no outcome/history filters or silent replacement of short-history companies. Preserve original provider values and existing flags. XOM successor-company continuity is an explicit filing-supported research bridge, not an edit to stored identities. No migration, subscription, Access, production rollout or sample ingestion is authorized by this implementation. See [the empirical report](fundamental-empirical-study.md) for actual results, exact methods, coverage, budget, limits and unresolved issues.

## 2026-11-27 — Authorized PR #52 rollout and bounded expansion freeze

The user authorized PR #52 deployment and the same deterministic 50-company sample, with a non-resetting ceiling of 300 fundamental provider attempts. No model parameters, published defaults, original statement values, subscriptions or Access policies change. No new migrations are required.

Before expanded outcomes are read: retain formation splits 2016–2020, 2021–2025 and 2026 onward. Label all retrospective periods exploratory. In particular, 2021–2025 has already been examined and is not an untouched holdout. Any prospective validation starts after 2026-11-27, with a newly frozen protocol and purged/embargoed training outcomes. No preferred model is selected.

Add formation-date eligible group counts, leave-one-company-out reranking on the same complete matched formation cohorts, and approximate Newey–West monthly-panel inference. Calendar-month panels absorb repeated within-date company observations; HAC lags handle serial dependence/overlap but do not establish point-in-time validity. Apply a conservative 216-test Bonferroni family per period for the six models, four horizons, three bases and three prespecified statistics (sign spread, quintile spread, rank IC). Component/sector analyses remain exploratory. Approximate intervals are not simultaneous familywise intervals.

A separate fixed stock/sector ETF/market ETF adjustment test is limited to three attempts (AAPL, XLK, SPY, December 2019–April 2020), cached and protected by the same diagnostics checks and shared provider rate limit. Probe attempts are counted separately from the 300 fundamental attempts. Do not mix adjusted stocks with price-only benchmarks or silently replace the existing cache. Record observed field support and coverage before deciding whether full consistent total-return-compatible histories are usable.


### Consistent adjusted-return implementation after successful bounded probes

AAPL, XLK and SPY all returned 84 usable adjusted-open/close observations in the fixed window. FMP describes its dividend-adjusted endpoint as a total-return-style series, but this is vendor adjustment rather than an independent reinvestment reconstruction. A separate 183-attempt loader is authorized under the expanded historical-return scope: exactly 50 selected stocks, ten sector ETFs and SPY, with three nonoverlapping windows per series. It retains original caches, requires valid adjusted OHLC and complete coverage of cached sessions, shares the provider limit and stops on incomplete/denied results. Market-relative adjusted returns use SPY, explicitly labeled, rather than combining adjusted stocks with the price-only S&P 500 index.

Require a known quoted observation on the formation date before including a company in the investable cross-section. This eligibility repair handles newer listings and precursor financial histories; it does not use future outcomes, change the frozen sample or tune model parameters. Report the eligibility version. Formation cohorts still require complete aligned forward outcomes once the ex-ante company set is determined. Existing nine-company published rows are unchanged (986 rows verified after PR #52 deployment).


### Authorized expansion completed: actual evidence and delivery

All 50 companies completed exactly 300 fundamental attempts. Three fixed probes and 183 separate adjusted-history attempts succeeded, for 486 study attempts total. All 61 adjusted assets cover their expected cached sessions through 2026-11-20; original histories and provider statements remain intact. The final adjusted run and pilot are published. See [the full results](fundamental-50-study-results.md) and [216-panel CSV](fundamental-50-results.csv).

The 2021-2025 matched panel has only 22 distinct companies and at most 18 per formation. Its quintiles are withheld. All six three-month sector sign spreads are negative and no prespecified result passes the 5% Bonferroni threshold. Removing CNC changes the sign of all six three-month sector spreads. This does not support selecting a winner or changing the production model. Prioritize source-date/input coverage, point-in-time design and cache compaction before proposing a full-universe budget. No such ingestion is authorized or initiated here.

Final delivery exposes missing tax/capital, valid-component counts and restatement flags in coverage CSVs; SPY/adjustment/exploratory-period labels and return percentiles in observations/results; and a company-level eligibility CSV. Public read-only company charts/audit exports are scoped to the original nine plus the same frozen 50 stored names. Existing pilot ingestion/probes remain scoped to their original whitelist; sample ingestion retains its fixed 300-attempt ceiling. These delivery changes do not alter calculations, source values or Access configuration.

## November 27, 2026 — Reusable Fundamental Factor Foundation (Review Only)

Preserve published FuMo and frozen A–F/defaults. Add independently named raw metrics/causal transformations and own/common/pairwise standalone-factor research, with a cache-only company laboratory. Retain reported operating income and original provider values/APH CFO/XOM interest flags. Broader coverage from pretax ROIC or reported-zero interest is an explicit alternative, not an automatic substitute or validation. Historical valuation remains unverified pending dated company market-cap/share, availability, currency and split-basis checks. A nine-call probe and broad-universe budget are proposed only; no ingestion, deployment, subscription or Access change is authorized by this entry. The XOM stored-versus-membership CIK difference must be reconciled before identity reuse. See [foundation findings](financial-factor-foundation.md) and [valuation/universe plan](financial-factor-expansion-plan.md). No preferred factor or model was selected.

## November 27, 2026 — Authorized Factor Lab Rollout Preparation

XOM's original/successor CIK mismatch is explained by the July 1, 2026 one-for-one redomiciliation, and an existing filing-supported empirical identity bridge already handles it. Preserve legal source IDs and original data; do not overwrite or generally ticker-merge. The 59-company audit found six literal-null JAN source identifiers but no other conflicting valid numeric IDs. PR #55 now includes the explicitly authorized nine-slot valuation feasibility operator under the unchanged diagnostics authentication, origin and confirmation guards. Each slot can attempt its fixed provider request at most once; access/quota/response failures stop further probes. New public factor reads remain cache-only. No broad ingestion or model-default change is authorized. See the identity reconciliation and rollout results for verification/outstanding limits.

## November 27, 2026 — Production Verification and Valuation Decision

PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, version `30a4f7a2`, 100% traffic. Thirty metric histories matched saved-data calculations; public research stayed public and anonymous administrative requests remained Access-protected. All nine authorized valuation probes succeeded and were counted once; cache reuse returned zero calls. Native EV arithmetic reconciles but its shares match basic weighted averages in all tested AAPL/CNC quarters. AAPL 2020 daily implied shares match a later quarter's weighted average not available until October 30: do not certify historical market cap or EV as PIT. No valuation factor, universe expansion, cleanup, subscription/authentication or FuMo-default change followed. Physical D1 storage is 1.32 GB; use measured totals and partitioned processing/retention review for future budgets. See [rollout and feasibility results](factor-lab-rollout-results.md).

## First 100-Company Expansion Preparation

The authorized 399-attempt milestone requires a separately reviewed/deployed operator because existing ingestion paths retain their nine/50-company scopes and exhausted prior budgets. Preserve those counters, all raw statements, XOM's filing-backed identity bridge, frozen A–F and calculation defaults. Preparation made zero expansion/valuation provider calls. The storage audit found adequate headroom without cleanup; index overhead and exact physical growth remain separately measured limitations. JAN's six literal-null identifiers do not justify assigning future dates or repairing stub-period comparability. Historical valuation needs dated actual share measurements; weighted-average EPS shares and later-quarter provider reference caps are not silently promoted to PIT data. No preferred factor was selected. See [the milestone plan](fundamental-milestone-100.md) and its linked audits.

## November 30, 2026 — 100-Company Completion and Frozen Research

Official GitHub read/write access recovered; PR #57 deployed the saved operator and PR #58 corrected a moving-monitor-calendar validation error using the existing frozen adjusted SPY reference. The same saved job completed with 399 unique HTTP-200 provider requests (246 financial, 153 price windows), 100 companies, 49,017 source records and 51 new adjusted histories. Original 59 source counts/bytes and 986 original-nine results were preserved. Physical D1 growth was 106,315,776 bytes; no destructive cleanup, security, subscription, valuation or default-calculation change occurred.

Intermittent administrative requests lacked runtime ctx.access, while subsequent authenticated status reads succeeded without renewed login. Session expiry was not established; no security check was weakened. Raw responses and the lifetime counter allowed safe continuation without duplicate calls. The precise intermittent platform/request cause remains unresolved.

All 30 metrics/11 transformations were covered. Retain all frozen A–F definitions and original exploratory periods; use the same dividend-adjusted stock/SPY/sector ETF basis through November 20. Quarterly coverage/correlations exclude later availability, and 78,000 exported observation rows passed date checks. This is still a current-member, potentially restated exploratory study, not original-vintage PIT validation. Expanded matched 2021–2025 formations now permit quintiles/deciles, but no prespecified matched test passes the frozen multiple-comparison threshold. No model or factor winner was selected. Next 250-company estimate is 1,350 additional one-pass attempts, requiring new authorization. See [the complete findings and CSVs](fundamental-100-results.md).
