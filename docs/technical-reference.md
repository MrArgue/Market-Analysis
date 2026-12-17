# Technical Reference

## IWB holdings weights and membership validation

`src/iwb-universe.js` validates the issuer CSV and preserves the source holdings date and reported fields. It accepts `Weight (%)` and `Market Weight` as display columns. It sums signed market values for the ETF denominator and sums positive eligible-equity positions for the equity denominator. The parser retains a missing display weight with its original marker, computes both weight fields, and fails closed on numeric discrepancies beyond display rounding or invalid denominators. The offline correction adds a bounded 0.00005 percentage-point reconciliation allowance only for two-decimal `Weight (%)` values. The calculation uses full-precision position market values. The monthly IWB monitor cache stores `impliedEtfWeight` and `equityNormalizedWeight` with the per-security fields, plus `holdingsWeights` with the two denominators and coverage totals.

The sector monitor’s `start` request supports `membershipOnly: true` for IWB. A single request performs at most the normal membership step and returns before quotes. The guard rejects a request that would advance an existing same-day job past membership. The IWB saved GET includes `X-IWB-Holdings-Weights: market-value-v1` for deployment verification. Monitor histories remain on their existing full EOD basis. The Warehouse dividend-adjusted price heads require a separate compatible-source review before they can feed this monitor.
Future shared Warehouse readers must consume distinct, versioned full EOD OHLCV and dividend-adjusted price datasets. The reader contract must verify stock, sector ETF and exact benchmark identities, compatible adjustment and volume vintage, date coverage, and corporate-action reconciliation across overlapping observations. The S&P 500 index and SPY are distinct benchmarks. Reusable company profiles must carry verified issuer and share-class identity, observed classification and freshness, provenance, and quarantine status. Incompatible or held observations cannot feed monitor calculations. This change adds no Warehouse reader.


## December 7, 2026 — Sustainable Maintenance Review (Not Deployed)

The isolated membership helper is a separate rollout. This PR prepares compact current metric artifacts, eligibility-aware reuse, separate freshness metadata and dataset-scoped classification exclusions. Original source records, immutable versions, frozen Models A–F, Technical Score and OBOS definitions, research snapshots, the6GBsafeguard and request allocations remain unchanged. Recurring maintenance remains off;60,000/1,200monthly is not approved.

[Architecture, measured21-session fixtures, compatibility/recovery and production canary requirements](maintenance-sustainability-review.md). Fixture reductions do not delete the existing291.5MBand are not a physical-capacity guarantee. No new infrastructure/migration is required. Deployment and the bounded stored-only canary need separate approval. Research PR81→82→83remain separate/unmerged.

## Offline Full-Universe FuMo Research

Per-company financial shards avoid Node's single-string limit. prepare-full-fumo.mjs reuses saved inputs without database/provider access once frozen; full-fumo-research.mjs checkpoints company scores and12model/cohort result partitions. A definition/input digest blocks mismatched checkpoint reuse. full-fumo-descriptive.mjs generates level/change rank IC and joint-state duration; finalize-full-fumo.mjs applies coverage safeguards and removes noncontiguous calendar/cost CAGR. verify-full-fumo-freeze.mjs verifies1,016adjusted histories,1,011financial shards and42unchanged Technical Score result files. check-full-fumo.ps1 independently reconciles12actual paths including costs when observable. Main run peakRSS~3.57GiB, CPU~628seconds; not a128MiBWorker workload. No new server research architecture. [Protocol](full-universe-fumo-protocol.md); [findings](full-universe-fumo-findings.md).


**December 3 maintenance review:** maintenance-core.js, maintenance-journal.js and maintenance-controls.js implement the staged contract in [Automated Maintenance Preparation](automated-maintenance-preparation.md). Diagnostics preview is SELECT-only behind the existing native guard; execution methods reject requests. Proposed additive 0007 creates maintenance runs/payloads/receipts/versions without altering existing tables. Kernel is not imported by index.js Queue/Cron handlers; policy/month-budget/global-lock/outbox/transport/publisher integration remains a rollout prerequisite. No production migration or schedule was applied.

## December 3, 2026 — Verified Full-Universe Completion

Ready full-scope job sequence 6,203: cursor 5,110/5,110, coverage 1,011/1,011. Engine finished 2026-12-03T21:05:19.181Z; outer checkpoint 21:05:33.540Z. D1 quick_check ok, no FK violations; 452,881 source rows, 1,016 adjusted series including 12 references, 2,525,091 daily observations. Receipts 4,563 checked, no unsettled requests, separately preserved 4,599/92 ceilings. Eighteen quarantines retain evidence and skipped work; no release or data correction. Code f17f06e9/configuration 68d37bad (PR #74) remains production.

[Completion audit, coverage and limitations](full-universe-completion-verification.md). This verified update supersedes the earlier preparation-only status below; earlier dated snapshots remain historical.

## December 2, 2026 — Production Baseline and Review-Only Full Scope

PR #71/main `e34f690c7be001196312ddf4d13b4e23703997dc`, Worker `763e5854`, D1 2,292,412,416 bytes; 223,891 statement rows / 271,854,517 payload bytes. No FK violations. Ready 500 job: sequence 3,041 / 2,238 settled receipts, five preserved quarantines. [Audited baseline](ingestion-full-baseline.json). Earlier dated implementation/capacity snapshots below are historical.

Proposed scope `fundamental-milestone-full-queue-v1` has 1,011 members and 1,023 price assets including 12 references. It pins prior job/hash/sequence/accounting and the five-quarantine fingerprint. Initial/retry ceilings 4,599/92 are separately enforced in provider checks and D1 triggers. Existing 250/500 manifest hashes remain unchanged. Missing old source/reference data pauses before provider work. Final coverage reads use 25-key SQL groups to stay below D1's per-invocation query ceiling.

`INGESTION_FULL_ENABLED=disabled`; existing queue/DLQ, concurrency one and five-minute repair Cron reused. Migration 0006 rebuilds four control tables and requires separate approval, recovery bookmark, copy rehearsal and exact pre/post record/FK verification. Never auto-apply during builds. No production migration/deployment/job creation occurs here. Existing 6 GB application stop, 1.5 GB new-scope headroom, shared 550/minute limit, uncertain-attempt accounting and native Access controls remain. [Rollout and rollback runbook](full-universe-expansion.md).

Daily data maintenance and remote research are not implemented: [maintenance design](incremental-maintenance-design.md), [measured local research requirements](research-automation-assessment.md). Preserve November 20 study cutoff; report actual last observations separately from requested-through dates.

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

Existing Cloudflare Workers Paid + D1 architecture is unchanged; FMP credentials remain server-side. No migration, binding, secret, CPU setting or Access-policy change was required. `/financial-factors`, its self-hosted script and `/api/financial-factor` provide read-only stored-company calculations/CSV. The new endpoint uses SELECT only and cannot ingest. Existing explicit chart/monitor market-data loads retain their own bounded provider behavior.

The new `/diagnostics/valuation-probe` is protected by the existing native identity/authorized-email check before routing, then POST, same-origin JSON and explicit confirmation. It accepts nine fixed slots only, reserves each once atomically in the existing cache, observes shared ≤550/minute reservations, caps responses and stops on access/quota/response failure. Re-reading a completed probe returned zero provider calls. All nine slots consumed exactly nine attempts; no retry or original-study budget reset. Anonymous administrative requests redirected to Access; authenticated operator requests succeeded.

D1 dashboard physical storage: **1.32 GB**. Statement query uses the symbol primary-key index plus a temporary ordering B-tree; inspected EXPLAIN database time 1.07 ms, dashboard statement-query P50/P99 12.2/59.3 ms over the observed day. These are not universe-scale performance promises. Keep per-company/formation partitions, shared immutable source/price references, resumable checkpoints and explicit revision retention. No cleanup/index change was performed. Financial source records remain 28,428 / 34,674,722 payload bytes across 59 companies.

Implementation: metric definitions in `financial-metrics.js`, transforms in `factor-transformations.js`, offline comparisons in `factor-research.js`, pure identity audit in `company-identity-audit.js`, and fixed probes in `valuation-probe.js`. Raw provider data/workbooks remain private; repository documentation contains coverage/identity facts. Validation: 285 passed, one existing source-deck skip; GitHub and dry-run succeeded.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).


## December 3: Incremental Maintenance Validation and Review

See [Maintenance Validation and Completion](maintenance-validation-and-completion.md) for the completed Queue/Cron adapter, additive draft 0007, durable monthly budgets, separate validated live heads, actual 18-attempt entitlement evidence, API/storage forecasts and protected Data Management Dashboard requirements. PR #76 is the separately approved validation helper; maintenance PR #75 remains unmerged/undeployed. No schedules, new research, migration or broad ingestion was initiated. Frozen source data, 30 metrics, Models A–F and the completed full-universe snapshot remain unchanged. Bulk/latest feeds returned 402; dividend calendar was potentially capped. Earnings prioritization is backed by a five-session safety cohort. Full-vintage repair is bounded and opt-in; older financial revisions, month rollover disposition and deployment provenance remain explicit operational limits.


## December 4: Disabled Maintenance Production Rollout

[Rollout record and live-validation plan](incremental-maintenance-rollout.md) documents the resolved helper deployment provenance, successful additive 0007 preservation checks, recurring/catch-up provider budgets, unchanged 6 GB safeguard and the separately proposed 24-attempt APH/CRM/MSFT/SPY canary. The exact merged revision and active Worker version are recorded in PR #75 verification. Maintenance remains globally disabled, with no approved policy, recurring schedule or canary execution. No new provider requests, empirical runs or quarantine releases are authorized here. The protected Data Management Dashboard remains a roadmap requirement; no substantial visual redesign was undertaken.


## Fixed Feasibility and Deployment Review Boundaries

The proposed 31-slot helper uses native protected Diagnostics, fixed server-side requests, lifetime CAS reservations, chunked private raw retention and zero retries; it never publishes research inputs. It requires separate deployment approval. The configuration correction proposes environment-owned gates, resource-free disabled review builds and private effective-config checks before and after deploy/rollback. It is not active. See the dedicated runbooks and current-reader-integration.md for the existing publication paths.

## Offline Technical Portfolio Research

`src/portfolio-research.js` provides reusable daily portfolio compounding, paired benchmarks, turnover and dependence-aware statistics. `scripts/technical-portfolio-study.mjs`, `finalize-technical-study.mjs` and `package-technical-study.mjs` reuse private frozen intermediates; `check-technical-study.ps1` independently reconciles actual paths. [Commands, resource measurements and definitions](technical-score-portfolio-research.md). Proposed GET/HEAD-only `/technical-research`, `.js`, `-data.json` and `.csv` routes serve derived static results, never provider/DB jobs. No new migration or infrastructure. Source histories remain private. Live Data Management/Access remains unchanged.


## December 7, 2026 — Completed OBOS and Combined Technical Review

The frozen 50/100 Technical Score and independent 200-session OBOS reference were verified without changing production defaults. Prior-valid percentile normalization retains 2,511 observations, minimum 252, midrank ties and inclusive 5th/95th boundaries. The completed review uses five-session score direction and 5/10/21/63/126-session forward outcomes. None of six prespecified 63-session sector-relative contrasts is significant (all Holm p=1). Sparse overbought/weak and oversold/strong cells are suppressed; the fully interacted downside model is unsupported under frozen minimum-cell rules. Gross daily extreme performance is sensitive to beta, drawdown and turnover; no signal or threshold was selected. See [complete findings](obos-combined-findings.md).

This is current-member exploratory research, not point-in-time validation. Existing Technical Score/FuMo numerical outputs and provider observations remain unchanged. No provider requests, production deployment, maintenance activation or operational repairs were performed. Future historical-member validation, accumulated adjustment/classification exceptions, storage attribution and maintenance readiness remain separately scoped work.

## Latest Verified State — December 7, 2026 Historical Preparation

PR #86 completed the fixed 31-request former-constituent pilot and its execution flag is disabled. PR #87 is now merged and deployed: commit 2046d389fcef1a4ce1de5ce46ba31eff374ed9c4, Worker 98c25b6f. Effective runtime values and resource bindings were unchanged; the bounded pre/post journal, policy and checkpoint result hashes matched. No provider request, new job, migration or recurring schedule was initiated in this assignment. See [Historical Ingestion Preparation](historical-ingestion-preparation.md) for actual eligibility, supplemental manifests and release blockers.
The source-owned production config omits environment-owned operational approvals and retains keep_vars. Actual default-command deployment preserved settings without temporary overrides. The optional reviewed-deploy wrapper and resource-free review config are shipped, but the Cloudflare build commands remain unchanged; automatic API-backed preflight comparison/rollback is not yet activated. Historical registry migration 0008_historical_registry.REVIEW.sql is proposed only. Existing fixed journal scopes prevent executable historical job creation without another reviewed registration/integration change.


## December 8 Supplemental Evidence and Integration Review

PR #89 is deployed at 9304aafe4266a19bf135bdbfacd3800b6b33d323. The separately approved supplemental/benchmark allocations consumed 29/9 initial attempts, zero retries, and retained 1,730,431 exact bytes. All 38 private response hashes verified; the new execution gate is disabled. Existing journals, budgets, policies and checkpoints matched the six saved result-set hashes; all original jobs remain ready. Recurring maintenance remains disabled.

See [the integration review](historical-integration-review.md) for actual endpoint depth, the 93-row identity/membership register, benchmark vintage limitations and exact release requirements. The historical queue/route integration remains REVIEW ONLY. Its sole compiled scope validates nine retained benchmark sources at zero new provider attempts; proposed migrations 0008/0009 are unapplied. This is not a ready or authorized broad stock-acquisition manifest: the conditional 1,471-attempt inventory still contains unresolved permanent identities. No arbitrary runtime manifest or positive historical budget is registered.

A separate current-financial reader change is prepared for independent review, not deployment. Current published FuMo uses its unchanged default calculator; frozen Models A–F and published empirical readers remain untouched. Raw Tech Chart and dividend-adjusted maintenance price bases must not be silently mixed.

The subsequent APH/CRM/MSFT zero-call canary remains pending until a naturally later completed calculation session. A future financial-sector-specific FuMo initiative is recorded after historical membership reconciliation and frozen-methodology retesting; current models are not redesigned. Technical Score 50/100 and OBOS 200/2,511, minimum 252 prior valid distances and inclusive 5/95 thresholds remain unchanged.
