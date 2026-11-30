# Ingestion Reliability and Automation Review

Investigation: November 30, 2026. **Review only: no deployment, provider calls, queue creation, schedule, migration, subscription or security change.** The completed 100-company job remains ready at 399 attempts; research sources/results are preserved. Production baseline is commit `cfc45238d9c035c05dd14041f319df1095e585ef` (runtime recovery in `49af5752ef94900b46c73fd62d41a7ec4de3e0aa`).

## Findings and What Remains Unproved

The exact error, `Cloudflare Access authentication required.`, is emitted by `access.js` when `ctx.access` or its identity method is unavailable, before identity retrieval. It does **not** establish that a session expired. The distinct identity-verification failure and unauthorized-email branches have different messages. This guard precedes diagnostics routing, database operations and provider work.

The live dashboard shows Workers Logs **Disabled** and Workers Traces **Disabled**. There is no retained Worker request trace containing the failed invocation's Ray ID/context. The old receipt journal covers provider attempts, not rejected administrative requests. It cannot identify why Access context was absent before the engine ran. A definitive historical root cause cannot be reconstructed from these records; calling it an expired session or a confirmed Cloudflare bug would overstate the evidence.

The live Access application still lists `/diagnostics` and `/diagnostics/*`, one authorized-email policy, and a **24-hour** application session duration. No competing application appeared in the application list. This setting does not establish the age or validity of any particular request credential. Tokens/cookies were not inspected.

| Hypothesis | Evidence | Assessment |
| --- | --- | --- |
| Browser session/context | The document remained usable; subsequent guarded status reads succeeded without renewed sign-in | Per-request browser/edge behavior remains possible; expiry unproved |
| Internal Worker HTTP requests | Browser uses relative same-origin fetch; engine calls provider directly and invokes financial functions directly | No application self-HTTP, Service Binding, RPC or Static Assets path found in current source/config |
| Path matching | Both exact page path and wildcard subpaths are configured in the same application | No persistent scope gap observed; this does not prove every historical edge decision |
| Redirects | Milestone fetch currently follows redirects by default; native 401 JSON is a separate response from a login redirect | Login HTML/network failure could be obscured, but redirect alone does not explain the specific native-context message |
| Session expiration | No request-level expiration evidence; configured duration is 24 hours | Not established; individual missing credentials also cannot be ruled out |
| Platform/other routing | Documented runtime-context restrictions exist for downstream invocations; none are configured by this application | Needs failed-request correlation, not an assumed cause |

[Cloudflare's Access documentation](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) says the context is supplied for the authenticated direct invocation and is not forwarded through Service Binding/RPC or a Static Assets router. The production application does not implement those paths. The remaining distinction is an edge authentication decision versus missing context on a request that did pass Access; we currently lack the failed-request trace to decide between them.

### Bounded Read-Only Verification

Three recorded document checks and three direct status navigations passed. Two fresh same-origin status-fetch responses were confirmed successful. Two earlier UI response reads were inconclusive because of the automation's response-inspection step, not recorded authentication failures. No missing-context failure was reproduced in the confirmed checks. The provider counter remained **399**, and the job remained **ready**. No authenticated POST operation was exercised live: the proposed read-only POST probe is not deployed. Production data was not modified by these checks.

## Proposed Diagnostic Change in This PR

Keep `access.js` and its native authorized-email decision unchanged. Add an Access-protected `/diagnostics/auth-check` with GET and same-origin/confirmed POST controls. It performs **zero database/provider operations** and returns only the authorization outcome and method. This permits comparing document, fetch GET and fetch POST without starting ingestion. The probe refuses redirects in the browser, making a redirect/network interruption distinguishable from native JSON rejection.

Optional telemetry is **off by default**, enabled only by the explicit `DIAGNOSTICS_AUTH_TELEMETRY=enabled` variable after deployment approval. Its allowlisted fields are route category, method, status, fixed reason code, validated Ray identifier and assertion-header **presence**. Presence is untrusted diagnostic metadata, never authorization evidence. No tokens, cookie contents, authorization-header values, emails, bodies, query strings, raw exceptions or identity objects are logged. Logging failures cannot change the authorization result.

For a later approved capture, use custom structured logs with invocation logs disabled; audit platform-enriched fields before retaining/exporting them. Do not turn on unrestricted request logging. Capture a small bounded GET/POST series in the same browser session and one manual click comparison, using the read-only probe. A failure with missing assertion and missing context suggests an edge/session/request delivery path; an assertion present but no native context merits Cloudflare trace/support correlation. Neither boolean alone proves authentication. Keep the sample small and disable the optional capture afterward. No log configuration is enabled by this PR.

## Recommended Architecture: Queues, D1 and a Small Dispatch Repair Schedule

Reuse the existing financial retrieval/normalization, raw receipts, company identity bridges, publication and price validation. Extract their bounded unit execution from the browser controller; do not rebuild financial definitions. The current `milestone100Operator` is intentionally fixed to 100/399 and is not a generic 250-company engine. The completed job/namespace must remain sealed.

```mermaid
flowchart LR
  A[Access Protected Operator] --> B[Approve Immutable Job in D1]
  B --> O[D1 Dispatch Outbox]
  O --> Q[Queue of Job and Unit IDs]
  Q --> C[Trusted Queue Event: One Unit]
  C --> E[Existing Retrieval Engine]
  E --> D[Shared D1 Sources and Receipts]
  C --> O
  R[Scheduled Repair: Approved Jobs Only] --> O
  P[Public Research] --> V[Read Stored Results]
```

Add a `queue` handler to the **existing Worker** initially, retaining its server-side secret and D1 binding. Queue events invoke an internal engine function, not an HTTP request to `/diagnostics`, and do not expect browser `ctx.access`. All HTTP job creation/control routes retain Access and origin/confirmation checks. This is a separate trusted runtime entry point, **not** an unauthenticated HTTP exception. Public research routes receive no job-creation or dispatch capability. Existing explicit chart/quote cache behavior is unaffected.

Use one queue message per deterministic unit, initial consumer batch size **1** and maximum consumer concurrency **1**. A message contains IDs/version references, never raw statements, credentials or an arbitrary provider URL. D1 remains the source of truth. A later separate ingestion Worker could improve isolation, but would require an approved secret/binding provisioning design; it is unnecessary for the initial implementation.

| Option | Fit with Existing Engine | Main Tradeoff |
| --- | --- | --- |
| Cron only | Can resume saved D1 cursor in bounded slices | Custom scheduling/backoff/control; coarse wakeups; each invocation has a finite duration |
| Queues + D1 | Best reuse: existing D1 journal already supplies durable business state | At-least-once delivery requires explicit unit deduplication, outbox repair and DLQ handling |
| Workflows | Durable steps, sleeps and controls are useful for more complex pipelines | Adds state alongside D1, stable step IDs and step/subrequest/payload limits; automatic retries must not duplicate provider calls |

[Queues can redeliver messages](https://developers.cloudflare.com/queues/reference/delivery-guarantees/). No design can promise exactly one external provider request after an uncertain network outcome without provider-supported idempotency. The correct promise is durable request accounting, replay of known receipts, idempotent publication and a review pause for uncertain outcomes.

### Implementation Requirements

1. **Authorization and manifest:** authenticated creation selects a server-approved immutable manifest, cutoff/basis, source versions, attempt ceiling and retry allowance. Do not accept arbitrary symbols, URLs or caller-supplied budget increases. Client creation keys return the same job after a lost acknowledgement. The completed 399 budget never resets.
2. **Additive D1 state:** indexed jobs, units, attempts and dispatch-outbox tables; unique active scope and stable unit keys. Preserve all current tables/source revisions and historical results. Page preflight by company/asset rather than issuing thousands of queries or storing an entire universe in one JSON row. No migration is applied here.
3. **Atomic claims:** reserve the unit, job attempt and shared rolling-rate slot with transactional/CAS safeguards before transmission; use lease ownership and fencing at publication. No duplicate consumer may claim an already checked unit or spend a second reservation on receipt replay. Do not hold a lease during a long wait.
4. **Dispatch outbox:** commit durable next-unit intent with job progress before acknowledging the message. Send from that outbox using deterministic unit IDs. A lost send acknowledgement may produce a duplicate delivery, which must be a no-op. A bounded scheduled repair reconciles overdue pending intents for already approved jobs only; it never creates a new universe or refills a budget.
5. **Retries and rate limits:** retain the shared <=550/minute limiter below the published 750/minute Premium cap. Parse both numeric and HTTP-date Retry-After forms; do not retry sooner than requested. A broker redelivery is not permission for a new FMP attempt. Fresh attempts require an explicit remaining retry allowance. An exact one-pass budget has no spare retry capacity. HTTP 402/403, identity/coverage errors and uncertain reserved outcomes pause for review. A 429 consumes a provider attempt if sent; waiting before transmission does not.
6. **Crash recovery:** test failure before send, after response, after receipt write, after source publication and after outbox commit. A durable checked receipt must replay without FMP. If transmission may have happened but no response is durable, mark uncertain and stop; do not claim the reservation can be refunded safely.
7. **Pause/cancel:** commit desired state before control acknowledgement. Check it before claiming/sending every unit. Already in-flight work may finish and preserve its receipt; no further units dispatch. Pause is resumable with the same budget. Cancellation is terminal, retains evidence and does not refund used attempts. Stale queued messages acknowledge without work.
8. **Reporting:** protected progress exposes completed/total units, reserved/successful/failed/uncertain attempts, rate hold/next wake time, and fixed error categories. Sanitize telemetry. Use a DLQ for exhausted infrastructure delivery, while business failures pause the D1 job and acknowledge the message to avoid delivery storms.
9. **Incremental updates:** enqueue known changed filings with recent-quarter overlap and stable revision hashes; unchanged revisions reuse stored data. Keep profile/membership refresh separate from financial backfill and quotes. Incremental dividend-adjusted prices require corporate-action/adjustment-anchor compatibility—do not append newly adjusted bars onto an incompatible old price basis. Preserve frozen return snapshots. Recurring jobs require a separately authorized period budget/policy, not an automatic monthly counter reset.

The existing normalizer already hashes source payload revisions independently of observation time; keep that behavior. Keep original provider values and all current methodology/defaults. A queue driver must execute a **specific planned unit ID**, rather than reusing a replayed callback that blindly executes whichever cursor happens to be next.

## Applicable Limits and Costs

The existing $5 Workers Paid subscription supports the proposed mechanism; no plan change is proposed. Published [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) includes 10 million requests and 30 million CPU-ms/month, then $0.30/million requests and $0.02/million CPU-ms. The current configuration has no explicit CPU override; the dashboard field is unset. Use the published Paid default (30 seconds CPU), not an assumed measured utilization.

[Workers limits](https://developers.cloudflare.com/workers/platform/limits/): 128 MB memory; HTTP `waitUntil` extends work only up to 30 seconds after response/disconnection, so it is not a durable job runner. Cron/queue invocations have a 15-minute wall limit; bounded queue units fit without giving one invocation the whole backfill. Keep large cross-sectional research offline/partitioned.

[Queue pricing](https://developers.cloudflare.com/queues/platform/pricing/) includes 1 million operations/month, then $0.40/million; a small message normally costs write/read/delete operations. [Queue limits](https://developers.cloudflare.com/queues/platform/limits/) include 128 KB messages, at most 100 messages/batch and Paid retention of 4 days by default (up to 14). These ceilings are not recommended batch sizes.

[Workflows pricing](https://developers.cloudflare.com/workflows/reference/pricing/) includes 500,000 steps/month and 1 GB-month state, then $0.80/100,000 steps and $0.20/GB-month, sharing Workers CPU/request allowances. Steps do not each count as a new invocation. Waiting uses no CPU. Explicitly configure retention; new Paid instances default to 7 days. [Limits](https://developers.cloudflare.com/workflows/reference/limits/) include 1 MiB non-stream results, 1 GB persisted state, 10,000 default steps (configurable to 25,000) and subrequest limits. The existing raw receipt allowance can exceed 1 MiB: return small references, never receipts, from Workflow steps. A conservative 1,000-company plan needs **10,002** unit/control steps before extra orchestration; it cannot simply use the default step count. If Workflows is chosen, bound child scopes and audit subrequests as well as steps; do not forward browser identity to them.

[D1 limits](https://developers.cloudflare.com/d1/platform/limits/) remain 10 GB/database, 2,000,000 bytes/row, 1,000 queries/invocation and 30 seconds/query. A database processes queries serially. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) includes 25 billion reads, 50 million writes and 5 GB account storage/month; overage is $0.001/million reads, $1/million writes and $0.75/GB-month. Source rows alone underestimate billing: indexes, receipts, leases and results add writes. Account-wide remaining allowances and actual CPU/read/write totals have not been isolated by this audit.

As of this review, [FMP Premium's published limits](https://site.financialmodelingprep.com/pricing-plans) are 750 calls/minute and 50 GB trailing-30-day bandwidth. These match the user's stated plan; account-specific remaining bandwidth/contract exceptions are not independently visible. No account/API entitlement probe was made. Prior 399 HTTP-200 responses establish only the tested endpoints/symbols/windows, not unrestricted access.

Workers Logs pricing changes on **December 1, 2026**. [The announced Observability pricing](https://developers.cloudflare.com/observability/pricing/) includes Paid ingestion of 50 GB/cycle and 10 GB-month storage; extra ingestion is $0.25/GB and storage $0.10/GB-month. A small sanitized diagnostic capture should be tiny, but platform enrichment and other account workloads count. Do not cost future logging using the superseded per-event tariff or enable it without approval.

## Capacity from the Completed Build

Measured baseline: 41 added financial companies, 51 added adjusted assets, 399 unique attempts, 53,096,316 decoded response bytes, 6,560,975 compact-price JSON bytes, 24,985,198 added source payload bytes and 106,315,776 observed physical D1 growth. The job's 540 units plus start included 440 financial/price work units and 100 coverage units. Its 30.1-minute wall duration includes authentication/deployment/review pauses. Sum of recorded per-attempt elapsed time is 141.6 seconds (reservation-to-response parsing, **not** pure network or CPU); median start-to-start gap is 1.117 seconds, and the busiest rolling minute had 57 calls.

Forecasts are **additional from the completed 100**, same cutoff/endpoint policy, no retries, valuation or reference refresh:

| Target | New Companies | Financial Calls | Price Calls | Total Calls | Projected Total D1 GB | Decoded Payload GB |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| 250 | 150 | 900 | 450 | 1,350 | 1.73–1.88 | 0.178 |
| 500 | 400 | 2,400 | 1,200 | 3,600 | 2.23–2.63 | 0.474 |
| 1,000 | 900 | 5,400 | 2,700 | 8,100 | 3.23–4.13 | 1.067 |

XLF and all shared references are already stored. Stage-to-stage estimates after 250 are 2,250 attempts to 500 and 4,500 to 1,000. The physical range budgets 2–3 MB/new company from the measured batch, including receipt/result overhead; it is not an index measurement or a billing guarantee. Revision retention, new snapshots and changing histories can exceed it. Keep the reviewed 6 GB ingestion stop below the database cap. Financial-sector source ingestion at larger milestones is distinct from approving industrial FuMo metrics for financial firms.

At the shared 550/minute ceiling the rate-only lower bounds are 2.45/6.55/14.73 minutes. They are **not runtime predictions**. A preliminary 20–60 provider attempts/minute envelope gives 23–68 / 60–180 / 135–405 provider-processing minutes, plus zero-call publication/coverage and recovery. Profile the server driver before promising a duration; do not extrapolate the 30-minute browser run as CPU time.

| Target | Conservative Units incl. Coverage | Queue Operations | Queue Cost if Included Ops Used | Workflow Steps | Workflow Step Cost if Included Steps Used |
| --- | ---: | ---: | ---: | ---: | ---: |
| 250 | 1,750 | 5,250 | $0.0021 | 1,752 | $0.0140 |
| 500 | 4,500 | 13,500 | $0.0054 | 4,502 | $0.0360 |
| 1,000 | 10,000 | 30,000 | $0.0120 | 10,002 | $0.0800 |

These are marginal orchestration charges, not full invoices. A planning assumption of 0.1–1 second CPU/unit adds $0.0035–$0.035 / $0.009–$0.09 / $0.02–$0.20 at overage rates; CPU was not measured. Queue invocations add $0.000525/$0.00135/$0.003 if request allowances are exhausted. Added D1 storage alone, if entirely above the shared allowance, would cost about $0.23–$0.34 / $0.60–$0.90 / $1.35–$2.03 monthly. Include measured row writes, reads, retries and logs separately. With unused shared allowances, expected incremental platform charges at these scales are often $0, while the existing $5 minimum continues. No subscription-price increase or zero-bill guarantee is implied.

The [machine-readable forecasts](ingestion-capacity-20261130.json) and offline `scripts/ingestion-capacity.mjs` reproduce the arithmetic from private saved measurement files, without networking. Source-history retention and duplicated research representations dominate storage cost; changing the execution mechanism does not eliminate them.

## Approval and Verification Gates

The dashboard has automatic preview builds enabled. Publishing this review branch must temporarily pause those builds, then restore the original setting after GitHub processes the branch/PR events; otherwise opening a PR would itself deploy a preview. Production builds, Access, bindings and runtime settings must remain untouched. Do not rely on Pages-only commit skip markers for Workers Builds.

This PR contains safe diagnostics preparation, capacity arithmetic/tests and this design, **not an activated queue runner**. It leaves `access.js`, production Wrangler configuration, bindings and source calculations unchanged. Do not merge/deploy it under this investigation-only authorization.

After review, separate implementation should extract stable unit execution, add indexed job/outbox state, and prove crash/duplicate/lease/cancel behavior with synthetic providers and real SQLite/local queue tests. Then request deployment/resource approval for an idle runner and bounded read-only authentication capture. Only after verifying those controls should an explicitly approved 250-company manifest/budget be created. No HTTP-triggered background loop, default Workflow retry or unrestricted schedule should substitute for those gates. The remaining authentication root cause, unmeasured account usage/CPU and source/PIT data limitations remain open.
