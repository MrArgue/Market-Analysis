> Superseded implementation/status: see [Maintenance Validation and Completion](maintenance-validation-and-completion.md). The following preparation text is retained as the original staged proposal; its unimplemented/probe-pending descriptions no longer describe the completed review branch. Maintenance remains undeployed.

# Automated Incremental Maintenance — Review Preparation

December 3, 2026 Pacific. **No deployment, provider probe, production migration, schedule, new ingestion or research run is authorized by this document.** The completed 1,011-company job, 18 exceptions and frozen research remain untouched. Main is `2739bb71212ece81d160b0472063a94885501b13`; Worker code `f17f06e9`, approved configuration `68d37bad`.

## Verified Baseline and Existing Capabilities

[Final completion verification](full-universe-completion-verification.md) records 1,011 company slots / 1,022 retained symbols, 1,000 financial datasets, 1,004 representative price series, 997 intersections, 452,881 source rows, 2,525,091 adjusted observations including references, and 3,415,289,856 physical D1 bytes. The ready final job consumed 4,563 initial attempts and zero retries; 128 attempts remain unused and cannot finance maintenance. Eighteen quarantined datasets across 14 companies and all earlier research/25 public CSVs remain. The prior assessment and saved outputs are reused rather than repeating the database scan or empirical research.

Current components already provide protected native Access authorization, durable queue jobs/outboxes, receipts, shared 550/minute reservation, conservative ambiguous-call accounting, bounded source retrieval, strict validations, quarantine and repair Cron. Historical source tables are revision-keyed, but their published result rows and adjusted-history caches are not a general revision-aware live maintenance service. Existing monitor updates have monthly constituent/history caching, recent price requests and 40-symbol quote batches; these split-adjusted monitor histories are a different basis from the frozen dividend-adjusted research series. Do not substitute quote/batch-price data into the research baseline.

## Implementation Delivered Versus Deferred

| Component | Review Implementation | Production Status |
| --- | --- | --- |
| Fixed-universe planner | Deterministic bounded plans, dataset-specific exclusions, fixed endpoint/parameter descriptors and separate initial/retry forecasts | No requests or scheduled dispatch |
| Incremental reconciliation | New/no-change/revised financial observations, conservative first-seen eligibility, overlap/session/volume checks, whole-dataset rejection and adjustment-vintage holds | Fixture-tested, not connected to live source/result tables |
| Durable execution kernel | D1 run/lease/checkpoint journal, atomic budget debits, replayable checked evidence, explicit known-HTTP retry, shared rate hold, concurrent/duplicate protection, pause/cancel and append-only versions | Injectable transport only; not wired to Worker Queue/Cron or an execution route |
| Evidence deduplication | Content-addressed JSON response bodies with per-request receipts; immutable payloads and versions | Proposed additive migration 0007, unapplied |
| Protected Diagnostics | Read-only frozen-company status and plan preview; last actual baseline dates, prior exceptions and any future installed journal status | Review source only; manual refresh/pause/disable controls visibly disabled |
| Recurring execution | Proposed policy, schedules, monthly budgets, outbox protocol and canary gates below | **Not implemented/enabled** |
| Live publication/recalculation | Proposed validated live pointers and changed-company recomputation using existing 30-metric/A–F math | **Not implemented**; never overwrite frozen research |

This is deliberately a staged, reviewable foundation, not a claim that production maintenance is ready to switch on. The kernel takes an injected request and reconciliation callback; no default network transport exists. Its output versions may contain quarantined/held evidence, so a future publisher must accept only explicitly validated `changed`/`no-change` outcomes, carry dataset identity and basis, and reject held/quarantined evidence. No public page reads this journal.

Before execution wiring, implement and test: approved policy persistence and atomic monthly budget reservations across all jobs; a global processing lock shared with ingestion; durable outbox creation/dispatch/repair for the existing Queue; explicit queue message type/version routing; a stream/size/timeout-bounded FMP transport; source-to-version lineage and validated live pointers; metrics publication and timestamped freshness; policy pause/disable and audited operator actions. The existing execution kernel checks ingestion ownership and allows only one running maintenance run, but that is **not** a substitute for the future cross-engine atomic lock or monthly policy. The proposed migration is a kernel journal, not a complete scheduler schema. These gates are why no execution API or schedule is supplied in this review.

## Endpoint and Entitlement Assessment

Historical success proves the specific earlier requests, not every parameter shape, endpoint or current account-wide quota. The operator has confirmed a separate commercial/display agreement. We did not inspect its terms or make new provider calls.

| Capability | Existing Evidence | Assessment / Required Verification |
| --- | --- | --- |
| `historical-price-eod/dividend-adjusted` | Validated multi-year stock/ETF requests and fixed date windows | Same endpoint is documented to return adjusted OHLCV; verify short inclusive windows, volume availability, finalization lag and stable overlap before daily use |
| `historical-price-eod/full` | Existing monitor recent-history/quote updates | Existing basis differs; inspect raw/split/adjusted fields and never mix with adjusted study paths |
| `income-statement`, `balance-sheet-statement`, `cash-flow-statement`, `key-metrics`, `earnings` | Completed bounded 120-record histories | Verify `limit=8` recent shapes and latest-report coverage; eight records is not a guaranteed detection window for every issuer |
| `profile` | Frozen identity/classification work and quarantine evidence | Audit changes; never change CIK, share-class representative or historical classification silently; ordinary sector aliases may be normalized for comparison only |
| `latest-financial-statements?page=0&limit=250` | Public documentation, no confirmed account result in saved validation | Potential market-wide change detector; entitlement, pagination order/completeness, revisions and cursor stability unverified. Cannot be sole source of revision detection |
| `earnings-calendar` | Documented; per-company earnings history success is a different endpoint | Useful prioritization, not proof a full statement is available, nor a replacement for filing/revision checks |
| `splits-calendar`, `dividends-calendar` | Documented; this account's exact calendar requests unverified | Triggers for review, not sufficient proof of adjusted-price continuity or spin-off accounting |
| `eod-bulk?date=...` | Documented bulk OHLC/volume/adjusted-close feed | Entitlement and adjusted OHLC semantics unverified; bulk/batch delivery is advertised under Ultimate, so do not assume Premium access |
| Historical financial bulk feeds / profile bulk | Documented optional optimizations | No entitlement assumption, no implementation dependency and no subscription upgrade proposed |

FMP documents [date-bounded full history](https://site.financialmodelingprep.com/developer/docs/stable/historical-price-eod-full), [dividend-adjusted OHLCV](https://site.financialmodelingprep.com/developer/docs/stable/historical-price-eod-dividend-adjusted), [latest statements](https://site.financialmodelingprep.com/developer/docs/stable/latest-financial-statements), [bulk EOD](https://site.financialmodelingprep.com/developer/docs/stable/eod-bulk), [earnings](https://site.financialmodelingprep.com/developer/docs/stable/earnings-calendar), [splits](https://site.financialmodelingprep.com/developer/docs/stable/splits-calendar), [dividends](https://site.financialmodelingprep.com/developer/docs/stable/dividends-calendar) and [refresh cycles](https://site.financialmodelingprep.com/developer/docs/cycle-times). These describe capabilities, not tested account entitlement or a final-data SLA. The December 3 [plan page](https://site.financialmodelingprep.com/pricing-plans) advertises Premium 750/minute and 50 GB trailing-30-day bandwidth; actual remaining bandwidth and agreement-specific rights were not queried.

## Proposed Probe Plan — Maximum 18 Attempts, Not Executed

Use server-side existing credentials only after separate authorization; no raw keys or provider URLs with keys enter logs. Early-stop on material access/identity/systemic failures. No automatic retry; each attempted transmission, including ambiguous outcomes, counts. Read/filter/store bounded evidence privately; do not write frozen datasets.

1. APH, SPY and XLK: seven-day `full` and `dividend-adjusted` requests, six attempts.
2. Repeat APH adjusted overlap at an explicit second observation time, one attempt (seven cumulative). Same-day repetition tests reproducibility, not dividend-event continuity.
3. APH recent income/balance/cash/metrics/earnings, five attempts (12 cumulative).
4. One page of latest statements, one bounded earnings calendar, split calendar and dividend calendar, four attempts (16 cumulative).
5. APH profile and one past-session EOD bulk response, two attempts (18 total).

Cap each normal response at 1.5 MB; cap the optional bulk probe at 8 MB streamed in bounded chunks outside a single D1 row. A truncated response proves at most HTTP access, not usable data or universe coverage. Maximum aggregate body allowance about 33.5 MB. Denied bulk is recorded and the per-symbol design retained. Validate dates, symbols, OHLC basis, volumes, units, exact sessions, raw factor consistency, filing/acceptance timestamps and payload hashes. A successful 18-call canary does not establish full feed completeness, long-term revision detection or all corporate-action types. Those require observations over time, fixtures and a separately budgeted production canary.

## Recommended Recurring Design

Reuse the current Worker, Queue, DLQ and five-minute repair tick. Cron remains a lightweight dispatcher/repairer, not a loop over 1,000 companies. After future rollout approval, it may create a run only from a previously approved, enabled, versioned policy with frozen universe, endpoint allowlist, run/month ceilings, retry reserve and calendar. Dispatch only small IDs/checkpoint sequences, never source bodies. Budget reservation precedes every transmission; interruptions between reservation and a verified response stay charged and blocked. Do not claim exactly-once provider requests.

| Job | Proposed Schedule | Scope / Initial Cap |
| --- | --- | --- |
| Daily prices | 18:30 America/New_York on exchange sessions, after provider-finalization canary | 1,004 eligible stocks + 12 references = 1,016 recent-overlap requests; 21 separate retries |
| Financial detection | After prices on exchange sessions | Up to 1,000 recent income requests; 20 retries. An entitled, complete latest-filings feed could reduce this later |
| Reported-period follow-up | Triggered by persisted new/revised income evidence | Four other endpoint requests per changed company; reuse checked income; coalesce overlapping weekly work |
| Financial reconciliation | Weekly, staged over weekend rather than all companies in one invocation | Five endpoints × 1,000 = 5,000 initial, 100 retries; protects against cash/balance-only revisions missed by income detection |
| Profiles / identity | Monthly staged audit | 1,011 initial, 21 retries; changed identities/classifications held for review |
| Corporate-action checks | Three bounded calendars per exchange session if entitled | Split/dividend/earnings signals prioritized; no automatic blind full-history replacement |
| Deep revision review | Annual, separately budgeted | Five endpoints × 1,000 = 5,000 initial; retain old revisions, never expand universe |
| Metric recalculation | After a company's complete validated source group settles | Stored data only, per-company 30 metrics and unchanged methodologies; new live versions, no historical research rebuild |
| Freshness / exceptions | After checkpoints; lightweight daily report | No FMP. Show actual last observations, requested-through dates, validation times, stale/missing/held status, consumption and repair backlog |

Use a time-zone-aware session planner, not a fixed UTC hour across DST. Existing expectedMarketSession includes the current intraday session and cannot by itself certify a final EOD close. The future planner must explicitly handle completed sessions, holidays, early closes, unexpected closures and provider lag. Missed sessions get bounded catch-up windows; gaps beyond 35 calendar days require a reviewed catch-up allocation. Disable a policy to prevent new runs, pause in-flight publication at the next checkpoint, and retain receipts after cancellation.

## Revisions, Price Vintages and Research Separation

Preserve source fields and values. Hash new source observations; equal bodies can share content-addressed storage while each request retains its own receipt/first-seen time. A revised historical financial period gets a new version with first-observed/filing/acceptance fields; its conservative eligible-from time cannot precede first observation. Missing release timestamps stay ineligible. Existing provider revisions cannot reconstruct original vintages that were never observed. Do not infer a company's accounting continuity merely from a ticker or one matching CIK.

Prices require exact overlapping adjusted OHLCV plus the shared completed-session calendar. Any changed overlap (price or volume) holds publication and opens a vintage-repair exception; do not guess rounding tolerances, infer split-adjusted volume or append across factors. Future repair retrieves/revalidates affected partitions under its own finite budget and atomically advances a **live** vintage pointer, preserving earlier partitions and frozen study pointers. Calendars do not cover every spin-off, correction or predecessor event; periodic deep sentinels are needed for changes outside the overlap. Existing 18 quarantines remain denied and are never automatically retried/released by maintenance.

## Provider, Storage and Cost Planning

Run `node scripts/estimate-maintenance.mjs` for reproducible assumptions. With 252 exchange sessions, 52 weekly reconciliations, 1,000 financial companies, 1,016 eligible price assets, four filings/company, monthly profile checks, annual deep checks, three daily calendars and an illustrative 600 dividend payers × four actions × three repair windows:

| Work | Annual Attempts | Monthly Average |
| --- | ---: | ---: |
| Prices | 256,032 | 21,336 |
| Income detection | 252,000 | 21,000 |
| Weekly five-endpoint reconciliation | 260,000 | 21,667 |
| Profiles | 12,132 | 1,011 |
| Four follow-up endpoints per quarterly filing | 16,000 | 1,333 |
| Annual deep reconciliation | 5,000 | 417 |
| Three calendars | 756 | 63 |
| Illustrative adjustment repairs | 7,200 | 600 |
| **Total before retries** | **809,120** | **67,427** |

Average per exchange day is about 3,211 requests; roughly six minutes is only the shared 550/minute rate floor. Queue, network, writes and recalculation make actual wall time longer; benchmark before promising an SLA. Suggested policy envelope for later approval: **80,000 initial + 1,600 retry attempts per calendar month**, with immutable per-run allocations and no transfer from the completed backfill. Maximum 979,200 per year under that policy, versus the 809,120 illustrative workload. This is **not authorized or enforced by the unwired kernel yet**. Genuine bursts/catch-up and other chart/monitor calls share the account's 750/minute and bandwidth limits. No hard daily provider allowance or unlimited bulk entitlement is assumed. Deduplicated scheduling may reduce this intentionally conservative overlapping budget.

At 10–30 KB average response, 80,000 monthly attempts imply roughly 0.8–2.4 GB transferred; larger bodies, bulk responses, corporate-action repairs and existing site use can raise this. Content deduplication reduces storage, not bandwidth. Check remaining trailing bandwidth before a canary; no account telemetry was queried here.

Planning storage (not a measured maintenance benchmark): about 256,000 new normalized price rows/year, approximately 20,000 new financial endpoint-quarter records/year plus revisions, receipt metadata/indexes, response bodies, new price vintages and deep-review bodies. With content-addressed no-change deduplication and bounded windows, assume **0.9–1.8 GB/year** physical growth; repeated full-body retention without deduplication could be several GB/year higher.

| Horizon | Projected D1 Size, GB |
| --- | ---: |
| One year | 4.32–5.22 |
| Three years | 6.12–8.82 |
| Five years | 7.92–12.42 |

The existing 6 GB application stop can be reached in roughly 1.4–2.9 years; the high five-year case exceeds D1's 10 GB/database maximum. Long-term maintenance therefore requires an explicitly reviewed retention/cold-archive/partition plan before those boundaries, without deleting original data or historical research. No R2 resource, database split, archive or cleanup is provisioned now. Annual full-history snapshots are a significant part of this range and should be staggered, deduplicated and measured.

Published [Workers prices](https://developers.cloudflare.com/workers/platform/pricing/) currently include 10 million requests and 30 million CPU-ms/month in the existing $5 plan, with $0.30/million requests and $0.02/million CPU-ms overage. [Queues](https://developers.cloudflare.com/queues/platform/pricing/) include one million operations/month, then $0.40/million; small messages ordinarily need three operations. Roughly 80,000 request units plus metric checkpoints could stay below that inclusion. [D1](https://developers.cloudflare.com/d1/platform/pricing/) includes 25 billion reads, 50 million writes and 5 GB account-wide storage, then $0.001/million reads, $1/million writes and $0.75/GB-month. Estimated 0.3–1.6 million journal writes/month before indexes/source/metric work should fit included capacity, subject to measurement and other account use. At current size isolated storage overage is zero; a 6.12–8.82 GB database would cost about $0.84–$2.87/month above the included 5 GB, if no other databases consume that allocation. No exact invoice or guarantee is possible from these workload assumptions. A small canary should target an incremental $0–$2/month compute envelope before storage overages, with explicit stop alerts.

Relevant [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) are 2 MB per row, 100 bound parameters, 1,000 queries/invocation, 30-second SQL duration, 10 GB/database and 30-day paid Time Travel. Keep response/plan/version rows bounded. [Queue limits](https://developers.cloudflare.com/queues/platform/limits/) include 128 KB messages, 15-minute consumer wall time, default 30-second CPU with paid configurable 5-minute maximum, and default four-day retention up to 14 days. Workers have 128 MB/isolate; process one bounded unit, not the full universe or empirical study. The existing five-minute Cron falls under the under-one-hour CPU category; it should only dispatch/repair. Existing accounts/subscriptions/resources remain unchanged.

## Production Review, Recovery and Operator Controls

Migration 0007 creates four maintenance-only tables (runs, content-addressed payloads, receipts, versions), indexes and integrity/budget triggers. It does not rebuild or alter ingestion-control, original financial, price or research tables. It is **not applied**. Before any later rollout: establish a recovery checkpoint, rehearse against prior records and verify exact old journals/source/snapshot hashes, then review the completed policy/dispatcher/publication adapter and any extra schema it needs. Do not automatically apply this draft migration in a build.

Suggested canary order after approval: bounded endpoint tests → review entitlement/data findings → apply reviewed additive schema and deploy disabled → verify Access/public research/frozen snapshots → operator-authorized few-company maintenance run → inspect request/writes/bytes/replay and adjustment handling → separately approve recurring policy. No cron change, queue resource or subscription upgrade is currently required. Existing five-minute repair behavior remains unchanged.

Protected Diagnostics preview shows baseline dates and installed-journal status with a ticker selector and budget preview. It distinguishes last frozen-baseline validation from successful live maintenance, which is currently absent. Refresh, pause and disable controls remain visibly disabled; no POST may start work. Future controls require native Access, same-origin JSON, explicit confirmation, audited policy identity and finite budgets. A browser session is needed only for authorization/management once the future dispatcher is enabled, not for continued server execution.

Recovery must read the durable checked receipt before retrying; unknown/uncertain outcomes stay charged and blocked. A paused/cancelled run may retain a provider response but must not publish or advance its checkpoint. Held data remains in immutable evidence; it cannot enter a live pointer. A previous validated live version remains readable and explicitly stale after failed updates. Disable scheduling, retain journals and stop dispatch on rollback; never roll back by deleting originals or overwriting frozen baseline data. Time Travel alone is not a five-year source retention strategy; private recoverable exports and tested restoration remain necessary.

## Historical S&P 500 Planning

Inspection found a fixed `historical-sp500-constituent` validation slot in sector-validation.js and a pilot probe kind in fundamental-data.js, plus current S&P constituent retrieval and current-IWB historical technical analysis. It did **not** find a completed dated-membership interval reconstruction, historical former-constituent ingestion or delisting-return engine. Existing historical-research pages analyze a current-member proxy and should not be mislabelled historical constituent reconstruction. Saved endpoint evidence, if present, must be checked for entitlement/depth before future development; no probe was run here. Preserve the roadmap priority to reconstruct a separate dated S&P 500 validation universe before a new comprehensive efficacy study.

## Validation Scope

Fixture tests cover bounded plans, no-change/deduplicated responses, new financial periods, revised statements and first-seen eligibility, identity quarantines, price gaps/volume failures, corporate-action/adjustment holds, multiple deliveries/concurrency, interruption after receipt persistence, database write failure, timeout ambiguity, known HTTP retries/rate holds, budget exhaustion, pause/cancel, immutable evidence and exact frozen-cache preservation. Access tests verify authentication precedes storage reads and execution methods are rejected. They do not establish live entitlement, recurring SLA, monthly enforcement or a production-ready publisher; these remain explicit rollout gates.
