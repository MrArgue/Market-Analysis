# Server-Side Fundamental Ingestion — Review and Runbook

**Current verified status:** PR #61 and authorized recovery PR #62 are deployed. The three-company/27-attempt validation passed; the same job then expanded to 116 financial companies and paused on an inconsistent PL OHLC row at 143/1,350 attempts. [Production validation, preservation evidence and the data-quality stop](server-ingestion-validation-stop-20261130.md) supersede earlier preparation-only statements below. Do not resume the unresolved data exception or reset the job/budget.

## Authorized Staged Rollout

The user has authorized infrastructure, additive migration 0004 and an initially disabled deployment, followed by a bounded validation and conditional expansion. Final review added a hard `validation-27` execution mode: only ELV, ENPH and CRWD may make fresh provider requests, and the same persistent job cannot reserve its 28th attempt in that mode. Checked receipts can still replay without another attempt. Work is ordered per company so all three financial datasets and adjusted histories can finish before the gate stops the fourth name. The mode transition to `approved-v1` is an explicit Cloudflare administrative change only after verification; public HTTP inputs cannot change it. `disabled` remains the initial rollout setting. All requests remain within the single 1,350 additional-attempt ledger, including validation and any retry. No budget reset or new company universe is introduced. The updated local regression is 314 passed, zero failed, one existing skip; staged-gate and same-ledger resume tests pass. Deployment/provisioning/results below must be updated from observed production evidence before completion is claimed.

Preparation baseline, November 30, 2026: the implementation originally awaited separate resource/deployment authorization. That authorization has since been received and infrastructure/disabled rollout are verified in the linked status report. The validation stop must be resolved before further processing; the 250-company job has not started.

## PR #60 Production Verification

PR #60 merged at `6f72bbcadb7616ad839271431f44a25995ffd97b`. Cloudflare version **65044bb8** is Ready at 100% production traffic. GitHub tests and dry-run build passed before merging. Existing public page routes `/`, `/sectors`, `/fundamental-momentum`, `/fundamental-research`, and `/financial-factors` returned anonymous HTTP 200. Anonymous `/diagnostics/auth-check` returned an Access login redirect. The current signed-in browser's protected GET and POST probes both returned 200/PASS/trusted identity, with zero database and provider operations. No tokens/cookies/identity objects were inspected or logged.

The production variable list still contains only the existing authorized email and encrypted provider key; the optional telemetry flag is absent. `access.js` is unchanged. Automatic preview builds were verified enabled. The 100-company checkpoint remains ready at 399 attempts. Its completion source totals are 49,017 records / 59,659,920 payload bytes. A fresh read-only status measured **1,436,246,016 physical database bytes**, versus the earlier completed-build snapshot of 1,433,796,608; shared database size may change with unrelated normal application traffic. This work initiated no provider requests or database writes. Source/result preservation is also covered by regression fixtures; no new live full-table audit was necessary.

The historical missing-context cause is still unresolved: previous Worker Logs/Traces were disabled. Today's successful probes establish current behavior, not a retrospective explanation or proof that every invocation is reliable. No Access policy, session duration, authentication bypass or source-calculation default was changed.

## Architecture and Trust Boundary

```mermaid
flowchart LR
    A[Access-Protected Diagnostics] --> J[D1 Approved Frozen Job]
    J --> O[D1 Dispatch Outbox]
    O --> Q[Queue: Job ID / Sequence / Manifest Hash]
    Q --> W[Worker Queue Handler: One Bounded Unit]
    W --> E[Existing Financial and Adjusted-Price Engine]
    E --> S[Shared Source and Research Stores]
    W --> C[D1 Unit / Provider Receipt / Checkpoint]
    C --> O
    R[Five-Minute Cron Repair] --> O
    P[Public Research] --> S
```

`src/ingestion-jobs.js` handles authenticated create/status/pause/resume/cancel after the existing diagnostics identity, origin, JSON and explicit-confirmation guards. Public requests cannot enter this controller. Queue and scheduled events are separate trusted runtime entry points and do not carry or need a browser Access session. They do not make HTTP requests to diagnostics or forward browser credentials. Engine work uses the existing Worker secret; messages contain only IDs, sequence and manifest hash.

The existing retrieval, normalization, fiscal/identity checks, financial publication, adjusted OHLC validation and coverage engine is now a factory. Its original 100-company export retains its original manifest, namespace, journal and behavior. The new driver injects durable request accounting and bounded preflight. Per-stage financial units carry an explicit stage index so an outer-checkpoint failure cannot accidentally execute the next endpoint on replay. Research read eligibility is extended to the fixed 250 symbols; public reads still do not ingest or change models/defaults.

### Durable State and Budget

Additive migration **0004_ingestion_jobs.sql** creates four tables and indexes/triggers; it does not alter or delete existing data:

- `ingestion_jobs`: immutable manifest/hash, creation key, fixed scope, lifetime 1,350-attempt ceiling, consumed counter, sequence, desired state, lease/fence, checkpoint and fixed error codes. A frozen scope cannot be recreated even after cancellation. A unique active-job index also prevents simultaneous active jobs.
- `ingestion_units`: ordered, stable job/sequence identifiers. Engine sequence and driver sequence distinguish already-committed work after interruption.
- `ingestion_attempts`: per-endpoint/window reservation, response receipt, status and optional one explicit retry. A SQLite trigger debits the budget atomically with reservation; consumed attempts cannot be refunded. Original response values are retained, not edited to reconcile providers.
- `ingestion_outbox`: durable next-dispatch intent. Dispatch claims prevent simultaneous sends; a lost send acknowledgement can still cause a duplicate delivery. D1 unit/lease checks make that delivery harmless.

No exactly-once provider guarantee is claimed. A reserved request without a saved usable response remains consumed and blocks replay into another external request. This includes timeouts, partial/oversized/malformed responses and interrupted receipt persistence. Operators cannot clear uncertainty, increase the budget or restart the frozen scope through the interface. Such cases require separate evidence-based reconciliation and authorization; this PR intentionally includes no generic receipt-edit or budget-reset endpoint.

Known checked receipts replay without FMP even if downstream source persistence failed. Known HTTP 429/500/502/503/504 responses may receive **one explicitly confirmed retry**, using the existing ceiling. Broker retries are not provider retries. The exact 1,350-request forecast has **zero spare retry reserve**: a consumed failed attempt may prevent completing all planned inputs. Report that shortfall rather than silently increasing the allowance. HTTP 402/403 pauses require access review; redirects are rejected. Numeric and HTTP-date Retry-After values are respected without shortening the provider's delay.

The shared provider limiter remains 550 attempts per rolling minute, below the user's 750/minute Premium cap. Reservations can conservatively spend a rate slot without transmission. Provider calls have 15-second timeout bounds; raw responses are capped at 1.7 MB and durable receipts at 1.5 MB, below D1's 2 MB row limit. Budget accounting remains consumed when a response cannot safely be saved.

### Processing and Recovery

Initial queue batch size/concurrency are both **1**. A consumer claims a 180-second fenced job lease and runs one stable unit. Preflight processes 25 financial companies or price assets per invocation; it validates identities, source completeness, adjusted basis, calendars and the planned request ceiling before any provider fetch. The source engine retains its 120-second inner lease. Replacement consumers reject stale fences; source writes use existing revision/idempotency and native financial lease checks. An in-flight response may finish after pause/cancel, preserving its receipt and source checkpoint; no subsequent unit starts.

The engine checkpoint is saved before the driver's completion/next-outbox transaction. A crash between those commits is recovered by comparing the engine sequence: the unit is marked complete without executing another engine step. Future/stale/out-of-order messages cannot advance a different cursor. Concurrent delivery of the same unit does not grant a second lease. Checkpoints and raw response receipts remain durable if browser authentication expires.

Cron runs the same bounded outbox repair function every five minutes, dispatching at most one approved current unit. It does not create jobs, refill budgets, select a new universe or call FMP. A crashed worker's lease expires; a checked receipt or already-advanced engine checkpoint is reused. Queue send failures leave the outbox intact. Acknowledgement loss can produce a duplicate after its dispatch timeout. Business/data failures pause the job instead of creating retry storms. Infrastructure deliveries have bounded retries and a dead-letter queue; Cron can reconstruct a lost wakeup from D1.

Pause/resume/cancel/status controls are exposed in protected Diagnostics with provider consumption/remaining, target, completed companies/units, checkpoint, error and retry state. There is no automatic browser ingestion loop or automatic job creation. Status and stopping controls remain available with the feature disabled; creation/resume and server processing require both the explicit feature flag and queue binding. Existing recovery controls are preserved and protected bulk writes are blocked while a new server job owns processing. Operationally avoid starting an older bulk operator before creating the new job; already-active inner leases and shared rate reservations remain enforced.

## Required Production Resources — Not Yet Provisioned

Use the existing Workers Paid subscription, Worker and D1 database; retain secrets and Access. Separately approve:

1. Apply migration 0004 to an isolated local/staging database first (fixture tests already exercise its real SQLite semantics), then obtain approval before production application. Record a fresh private Time Travel bookmark and verify an export/recovery strategy. Do not commit bookmarks.
2. Create `market-analysis-ingestion` and `market-analysis-ingestion-dlq`. Bind only the first as `INGESTION_QUEUE` on the existing Worker. Configure consumer batch 1, timeout 1 second, concurrency 1, three infrastructure retries with 180-second retry delay, and the named DLQ.
3. Merge the reviewed fragment [ingestion-config.example.jsonc](ingestion-config.example.jsonc) into production Wrangler only after authorization. Add the five-minute Cron trigger. Keep `INGESTION_ENABLED=disabled` initially. This example is documentation, not an independently deployable Worker configuration.
4. Deploy the reviewed idle engine and verify protected/public routes, disabled no-op event behavior and resource bindings. No provider key is added to preview builds. Real queue delivery, resource permissions, D1 production CPU and Cron propagation remain post-approval validation requirements; local fixtures cannot prove them.
5. Separately authorize enabling the engine and creating the frozen job. Job creation enqueues a zero-call preflight and then provider work automatically; do not click Create as a test before ingestion authorization. Read Status has no provider side effects.

This PR deliberately leaves **wrangler.jsonc unchanged** and contains no provisioning script or automatic production migration. A normal build is dry-run only. GitHub preview publication must be handled without deploying this unapproved engine: temporarily pause preview builds with explicit authorization, publish the PR and restore the prior setting after its events are processed.

## Prepared 250-Company Plan

[The generated plan](ingestion-250-plan.json) records all 250 company IDs, security symbols, representatives and current issuer sectors, source/rule/selection date, source version, manifest hash, adjusted windows and budgets. `node scripts/prepare-ingestion-250.mjs docs/ingestion-250-plan.json` regenerates it offline. It **does not create a live D1 job**.

The first 250 frozen entries remain selected exactly as documented in PR #56: the cached 59 first, then nonfinancial firms before financial firms, ordered by the recorded company-ID hash rule. They comprise 249 nonfinancial companies plus existing JPM; 150 additions to the completed 100. All 250 normalized IDs and representative/security membership relationships passed offline checks. Original reported identity conflicts still require filing-supported evidence; manifest membership is not a substitute for checking new provider identities. Holdings remain October 29, 2026 IWB current members, not historical Russell membership.

Expected reuse: 100 financial companies and 112 stock/ETF/SPY adjusted histories. Additional budget is 150 × 6 financial endpoints + 150 × 3 price windows = **1,350 attempts**. All 12 shared references are reused. The frozen price cutoff stays November 20, 2026, with consistent dividend-adjusted stock/SPY/sector ETF series. No valuation, updated membership or new cutoff is included. Preflight may find more reuse or missing/incompatible inputs; it pauses if required requests exceed the ceiling.

At most 21 preflight units + 1,050 financial stage/publication units + 450 price-window units + 250 coverage units = **1,771 units**. The exact fixed fixture build completed with 1,350 unique simulated requests and 250 coverage reports, preserving the original 100 source rows and old 399 counter. These are **synthetic results**, not production ingestion.

Current physical D1 size is 1.436 GB; projected total is about **1.736–1.886 GB**, versus the conservative **6 GB stop** and 10 GB Paid limit. Every engine step rechecks actual size metadata and pauses if it is unavailable or above the stop. Revisions, receipts, indexes and unrelated caches can change growth. No cleanup is proposed. Current source values, all 30 metrics, frozen A–F, APH/XOM discrepancies, original research results and calculation defaults are retained.

## Automated and Interface Verification

The final local regression suite passed **313 tests**, with **zero failures** and one existing skipped test (314 total). Fourteen queue-focused tests cover the full 1,350-attempt fixture build, concurrent creation/dispatch, duplicate messages, persistent budgets, checked-response replay, both source/outer-checkpoint interruption boundaries, unsaved/uncertain responses, numeric/date rate holds, budget exhaustion, pause/cancel during a response, disabled-mode stopping controls, stalled dispatch repair, expired-worker fencing and authentication/CSRF/public-route protection. These use an isolated real SQLite schema and synthetic providers; no FMP network call occurs. The pre-existing 399-attempt recovery tests still pass unchanged.

The final Worker dry-run package is 676.12 KiB / 166.96 KiB gzip and still reports only the existing DB binding. A loopback-only browser fixture verified required create/cancel confirmations, job/budget display, status, pause, resume and terminal cancellation with zero consumed provider attempts. The fixture used an in-memory database and simulated trusted test identity, not a production authentication bypass. Production Queues, Cron, migration and engine integration remain untested until separately approved.

## Limits, Costs and Remaining Risks

Checked November 30 against official [Queue limits](https://developers.cloudflare.com/queues/platform/limits/), [batch/retry configuration](https://developers.cloudflare.com/queues/configuration/batching-retries/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) and [Cron documentation](https://developers.cloudflare.com/workers/configuration/cron-triggers/). Workers have 128 MB memory, normally 30 seconds CPU (configurable up to five minutes); queue wall duration is 15 minutes. Messages are at most 128 KB; ours contain only small identifiers. D1 allows 1,000 queries/invocation, 100 bound parameters and 30-second SQL duration. The fixture asserts each consumer's D1-call count stays below 1,000. Cron changes can take up to 15 minutes to propagate. No limit increase or plan upgrade is proposed.

[Queues pricing](https://developers.cloudflare.com/queues/platform/pricing/) includes one million monthly operations on Paid, then $0.40/million. 1,771 normally delivered units imply about **5,313 operations**, or **$0.0021** if included operations were already exhausted, before retries. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) includes 10 million requests and 30 million CPU-ms; then $0.30/million requests and $0.02/million CPU-ms. A 0.1–1-second CPU/unit planning assumption adds about $0.0035–$0.035 at overage, but CPU is not yet measured. Five-minute Cron is 8,640–8,928 lightweight invocations per 30–31-day month, even when idle; its D1 scans/CPU count. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) includes 25 billion reads, 50 million writes and 5 GB storage; added 0.3–0.45 GB would cost $0.225–$0.338/month if entirely above the shared allowance. Indexes and receipt/checkpoint writes add billable rows.

Expected orchestration cost is small and usually within existing allowances, not a zero-invoice guarantee. Account-wide remaining usage, actual queue delivery behavior, CPU/memory, database row charges and provider billed bandwidth remain unmeasured. Published Premium quota is 750 calls/minute / 50 GB trailing 30 days; account-specific remaining allowance was not probed. The earlier measured-response forecast of ~0.178 GB for this milestone is decoded payload, not FMP's billing meter. Server timing needs production profiling; 550/minute is a ceiling, not a throughput promise.

## Recovery and Rollback

Use Read Status before repeating any control. Reuse the same creation key after lost HTTP acknowledgement; never create another scope to bypass spent attempts. Resume only paused jobs after inspecting the sanitized error and private receipt state. A known failed HTTP response needs the retry checkbox; an uncertain result is blocked. Manual reconciliation must distinguish a saved response from an unobserved transmission and requires separate authorization. Never decrement consumed, delete receipts or retry ambiguity blindly.

For controlled rollback, Pause, wait for the current bounded response/checkpoint to settle, record the saved status, then set the feature disabled and stop consumer/Cron dispatch under authorization. Roll back application code to the verified PR #60 revision if necessary. Keep migration 0004 tables, sources, receipts and the original 100 namespace; do not drop or restore the entire shared database. A whole-database Time Travel restore would revert unrelated work and requires separate authorization. Cancellation is terminal and retains data/budget. An emergency feature disable during an in-flight response can leave an uncertain consumed attempt, which must be reviewed rather than retried.

Do not remove the legacy recovery paths until an approved live queue run has passed interruption/replay tests. Authentication diagnostics remain unresolved at the historical-cause level. Larger samples still have current-member/classification, restatement-vintage, missing reporting dates, provider statement-depth, APH CFO and XOM interest limitations; automation and more companies do not make those data point-in-time. No preferred model, subscription change or quantitative default change is part of this work.
