# Operational Independence and the Frozen 500-Company Milestone

Review preparation: December 1, 2026 Pacific. **No 500-company job, production deployment, migration or provider call was initiated.** Production remains PR #66, commit `78900a1de6c235741cfa7d624dd65a6b1efd9896`, Cloudflare `f00680ea` at 100%; ingestion is disabled.

## What Runs Without Codex

| Activity | Execution | Codex or an Open Browser Required? |
| --- | --- | --- |
| Authorized job creation and pause/resume/cancel | Protected Diagnostics POST, native Access identity and same-origin checks | Operator authentication is needed for the action; Codex is unnecessary |
| FMP calls, shared rate reservations, receipts and validation | Cloudflare queue consumer | No |
| Original financial records, validated prices and checkpoints | Cloudflare Worker + D1 | No |
| Next-unit queue dispatch and five-minute stalled-dispatch repair | Cloudflare + persistent outbox | No |
| Thirty-metric coverage and six-model signal coverage at completion | Bounded per-company queue units | No |
| Progress and exception inspection | Protected Diagnostics | Operator can return later and read the same job |
| Existing public company charts, Factor Research Lab calculations and stored pilot/50-company research | Cloudflare/browser | No Codex; public navigation does not start ingestion |
| Expanded 864-panel Aâ€“F study, standalone-factor panels, matched cohorts, inference, sensitivity and expanded CSV/report preparation | Existing offline Node research scripts | Local execution and exported prepared data are still needed; Codex itself is optional |

All ingestion requests during the 250-company queue job were transmitted and journaled by Cloudflare. Codex monitored, examined stored exceptions, prepared reviewed fixes, used protected operator controls to resume, and performed supplementary read-only reconciliation and offline research. Safe job-level pauses needed human review; that is distinct from requiring Codex to drive every step. A healthy enabled job continues after closing ChatGPT or exhausting Codex credits. A job paused for an ambiguous request, access failure, identity conflict, storage/integrity issue or exhausted budget remains paused; Cron does not authorize a bypass. Cloudflare account/queue outages or limits can also interrupt execution.

The operator can already create, inspect, pause, resume and cancel the fixed 250-company job through Diagnostics. That completed immutable scope cannot be restarted or refunded. The proposed selector adds the independently budgeted 500-company scope using the same queue, journal, leases, outbox and recovery logic. It does not automate periodic refreshes or the broad research runner. Incremental filing/price refresh scheduling still needs a separate policy, cadence and budget; do not imply that this backfill is a perpetual update service.

## Live Read-Only Verification

The existing job `b1240034-7a55-4ff2-9af8-c8b3fd63d675` remains **ready**, sequence 1,771, coverage 250, **1,345 checked attempts and 1,345 distinct request keys**, zero unsettled receipts, ceiling 1,350 and five unused attempts. Source totals remain **114,183 records / 138,775,304 JSON bytes**. It contains 249 complete financial datasets, 249 validated stock histories, 248 companies with both, and 12 shared references. The frozen manifest hash is `b326d8e9671f9f8d89d2dd1570e31d53f4a076abf50eeec474aaafe088e89f7f`.

PL prices (June 11, 2021, close above high) and PEG financials (September 30, 2026, unverified parent/subsidiary source scope) remain quarantined, unresolved, and unmodified. PL fundamentals and PEG prices remain usable for purposes independent of the affected dataset. AU retains its filing-supported successor bridge. Original receipts, old company sources, calculation defaults, original pilot/50/100/250 study artifacts and security controls are retained. See [the existing exception register](fundamental-250-dataset-quarantines.csv) and [250-company completion](fundamental-250-completion.md).

The current database dashboard reads **1.75 GB**; the last exact engine measurement is **1,753,935,872 bytes**. These are not represented as the same precision. All next 250 symbols have cached calendars through the frozen November 20 cutoff and matching stable company IDs. None has completed financial data, financial source kinds or validated adjusted prices in the read-only audit. The [ordered security plan](ingestion-500-company-plan.csv) records each company ID, representative, share-class symbols and frozen order 251â€“500. CIK identifies the issuer, not a unique security class; the recorded representative ticker remains the security-level price identity. No automatic ticker replacement or successor inference is introduced.

## Exact Budget and Frozen Selection

The target is the unchanged first 500 entries of `factor-universe-20261127-v1`, sourced from October 29 IWB holdings, frozen November 27. The preparation script recomputes cached-first, nonfinancial-first, seeded-SHA256 order and validates unique company IDs and representatives. The new manifest hash is `beb5072329b033f1ca397b19f2196155d39f53a074219048076f397948b925a4`.

- 250 new companies Ã— six fixed financial endpoints = **1,500** attempts.
- 250 new representatives Ã— three fixed dividend-adjusted windows = **750** attempts.
- Existing financials, stocks and shared ETF/SPY references are reused. PL/PEG quarantines are inherited without refetching them.
- Total one-pass requirement and authorized maximum: **2,250 additional attempts**. Planned retry reserve: **zero**. Prior five unused attempts do not transfer.

There is no mathematically necessary extra reserve for a wholly successful one-pass load, but there is no resilience allowance for transmitted failures. An optional 2% reserve would be 45 more attempts (2,295 total) and is **not authorized or enabled**. Fresh retries count within 2,250; any inability to complete within that ceiling must stop for review. Skipped datasets can leave room, but never pre-credit assumed skips. Failed/ambiguous requests are not refunded. HTTP success does not establish data quality. No additional account-validation probes or broad valuation requests are budgeted.

The [machine-readable plan](ingestion-500-plan.json) remains prepared/not created. The November 20 return cutoff and windows are retained to avoid refreshing already stored histories. This is a frozen research backfill, not a claim of December 1 market freshness.

## Capacity, Limits and Marginal Costs

Observed prior growth was 317,603,840 physical bytes for 150 additional company slots. A linear next-250 estimate is **529,339,733 bytes**, giving roughly **2.28 GB** before migration/free-page and other shared-cache effects. The proposed budget-constraint migration temporarily copies operational receipts and may add roughly 0.16â€“0.20 GB of peak/free-page overhead; retain **0.75 GB headroom**, remeasure afterward and before job creation, and retain the unchanged **6 GB** engine stop. No cleanup or vacuum is proposed. Actual source depths, revisions and prices can change growth materially.

The existing Workers Paid plan is sufficient for this bounded design. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) are 10 GB/database, 2 MB/row, 1,000 queries/invocation and 30 seconds/query. [Queue limits](https://developers.cloudflare.com/queues/platform/limits/) include 128 KB messages and 15-minute wall time; default consumer CPU allowance is 30 seconds, configurable up to five minutes. Existing batch/concurrency remain **one**, and repair remains every five minutes. No new queues, bindings, Cron or subscription are needed.

[FMP's current Premium page](https://site.financialmodelingprep.com/pricing-plans) lists 750 calls/minute. Preserve the existing shared **550/minute** limiter, including public quote/history traffic. The previous job peaked at 45 observed reservations/minute. Rate headroom does not prove account-wide remaining bandwidth or endpoint entitlement for every security; those remaining account meters are not independently verified here. Preserve 402/403, quota/429, uncertainty and validation stops. Estimated additional decoded provider payload at prior averages is about **260 MB**, not a provider billing measurement.

At most roughly 3,042 deterministic units (2,500 new-data/publication units, 500 coverage units and bounded preflight) imply **9,126 ordinary queue operations**, before delivery retries/repair duplicates. [Queue pricing](https://developers.cloudflare.com/queues/platform/pricing/) includes one million/month, then $0.40/million: about **$0.0037** if the ordinary workload were entirely above the included allowance. Added 0.529 GB would cost about **$0.40/month** only if above the shared storage allowance; [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) includes 5 GB/account, 25 billion reads and 50 million writes per month. These are marginal forecasts, not a promise of a zero bill. Worker CPU, indexed D1 writes, other account usage and invoice totals require actual measurements. Prior dashboard snapshots showed approximately 1.47-second consumer lag and rounded 5k billable queue operations; these are delayed, account-window observations, not a new 500-company benchmark.

## Review and Rollout Gates

The current application manifest and migration 0004 constrain jobs to 250 companies and exactly 1,350 attempts. Therefore the user's ingestion authorization cannot be exercised safely with the present production code. This review prepares:

1. An allowlist of **250 and 500 only**, scope-specific manifest hashes, the same engine, independent immutable budgets, and a global active-job uniqueness constraint. The completed 250 job remains inspectable.
2. A protected Diagnostics selector with target, approved budget, processed/financial/price/both counts, checkpoint, errors, inherited/current exceptions and pause/resume/cancel controls. Status uses a protected same-origin POST while retaining the read-only GET route; no authentication bypass or Access-policy change occurs. This reduces dependence on the historically intermittent GET path but does not prove the platform context issue resolved.
3. A separate `INGESTION_500_ENABLED` flag defaulting disabled. Existing `INGESTION_ENABLED` and its legacy validation gate are retained. Cron only repairs already approved scopes, never creates jobs.
4. A data-preserving **migration 0005** for the fixed budget constraint. It copies/rebuilds four ingestion-control tables atomically with foreign keys enabled, preserving every job/receipt/unit/outbox column and recreating uniqueness/budget/no-refund/immutability controls. This is **not purely additive DDL**; it must be explicitly reviewed and approved before production execution. Financial, price, model and study tables are untouched.
5. Inherited unresolved quarantine checks, source-conflict stops and unchanged validation; the new job refuses altered prior accounting or missing PL/PEG exceptions.
6. A frozen 500-company research plan and local input-preparation/analysis commands using the existing engine, with no model optimization or new default.

After review, capture a fresh recovery bookmark and original operational/source counts, disable both features, ensure no queued/running/paused job, apply only 0005 in one atomic D1 transaction/batch, and verify all four table rows/counts, foreign keys, triggers, source totals and old status. Never blindly apply all earlier migrations; the production database's historical migration bookkeeping differs. Test atomic failure/rollback on an isolated copy, particularly the receipt-copy duration, before executing on production. Merge/deploy only after separate change approval; verify revision, public pages, anonymous administrative rejection, trusted operator identity, unchanged old research and flags. Enable only the 500 flag after preflight passes; create one fixed job with a unique approval key and a recovery bookmark. Read its saved ID after any interrupted acknowledgement; never recreate/reset a scope.

Pause prevents subsequent units; an already transmitted request may finish and remains counted. Resume reuses the checkpoint and known receipts. Cancellation is terminal and preserves evidence. Ambiguous responses, security/identity/reference, systemic validation, database or budget problems stop the job. Per-security price failures remain isolatable within the unchanged global quarantine limit; unknown financial identity conflicts require filing review rather than an automatic alias. Disable the feature to halt new work, allow in-flight work to checkpoint, then inspect before rollback. Do not restore a whole database over newly accepted data or roll back the migrated schema casually; the previous Worker can read the preserved 250 scope if no new job is running. An isolated migration rehearsal and production permission remain outstanding.

## Research Processing and the Full-Universe Path

Cloudflare's final coverage partitions evaluate all 30 metrics/11 transformations and frozen Aâ€“F historical signal eligibility. These counts do not imply eligible forward returns. The expanded empirical runner still runs locally, using stored/exported inputs; it is not a Queue/Cron research service. Any operator with the repository, Node and authorized exports can run it without Codex:

```text
node scripts/prepare-ingestion-500.mjs PRIVATE_PLAN.json
node scripts/prepare-expansion-research-input.mjs PRIVATE_EXPORT_DIRECTORY PREVIOUS_250_INPUT.json PRIVATE_500_INPUT.json
node scripts/fundamental-expansion-coverage.mjs PRIVATE_500_INPUT.json PRIVATE_RESULTS_DIRECTORY
node --max-old-space-size=8192 scripts/fundamental-expansion-research.mjs PRIVATE_500_INPUT.json docs/fundamental-500-analysis-plan.json PRIVATE_RESULTS_DIRECTORY
```

The private export directory needs `status.json` (completed 500-job status with exceptions), `company-metadata.json`, `sources/TICKER-sources.json` objects containing original D1 `rows`, and `prices/TICKER-adjusted.json` validated cache objects for new names. Reuse the previous 250 input and shared references; do not fetch FMP for these exports. Exporting/preparing these D1 files is still an operator/local step, not an automated Diagnostics one-click research workflow. The script validates frozen order, identities, cutoff, basis and retained quarantines. Keep all private source exports and prepared inputs outside the public repository.

Preserve model-specific/matched coverage, 1/3/6/12-month horizons, quintile/decile formation gates, consistent adjusted open-to-open stock/SPY/current-sector ETF returns, component/CFO, sector/subperiod, overlap/multiplicity and company sensitivity. The prior 2021â€“2025 interval is exploratory, not an untouched holdout. No current-member/restated data is promoted to original-vintage PIT validation. Broader automated research refresh, incremental updates and publication remain future separately reviewed work.

No 1,000-company or valuation ingestion has started. After a successful 500 milestone, 500â†’1,000 is provisionally **4,500 one-pass attempts**, with a separate retry reserve/budget and frozen registration/migration review. The actual frozen IWB proxy has **1,011 companies**, so 1,000 is not its complete universe; the final 11 add at most 99 one-pass attempts. Financial-sector definitions need explicit treatment before applying operating-capital factors to banks/insurers. Historical constituent, delisting, classification and source-vintage limitations remain. Recheck identities, quotas and storage before either future step; neither is authorized here.

## Final Local Validation

Final complete fixture regression: **339 passed, zero failed, one existing skip** (340 tests). The 500-company full queue simulation consumed exactly 2,250 unique fixture requests, reused the original datasets, retained PL/PEG quarantines and preserved old receipts/source rows. Migration tests retained job columns/receipts with foreign keys enabled and verified rejection/rollback for an active job. Authentication, caller-expanded-budget rejection, feature-disabled behavior, duplicate delivery/concurrent creation, pause/resume/cancel, repair and provider-budget exhaustion are covered; original timeout/rate-limit/write-failure tests still pass. Worker dry-run: **700.94 KiB / 172.51 KiB gzip**. Offline input-preparation tests reject unfinished status, removed quarantines and mixed return bases. These are fixture results, not a claim that migration 0005 or a 500-company live job has run.
