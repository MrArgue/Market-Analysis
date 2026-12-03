# Full Frozen Universe — Review Preparation

Prepared December 2, 2026 Pacific. **Not deployed, not authorized to ingest, no job created, no additional provider calls.** This proposal preserves PR #71 and the completed 500-company research snapshot. Separate rollout approval must cover migration 0006 and the proposed budget before the operator initiates anything.

## Verified Baseline

Main `e34f690c7be001196312ddf4d13b4e23703997dc`; production code version `763e5854`, 100% traffic. The protected native Diagnostics status and read-only D1 audit agree: scope `fundamental-milestone-500-queue-v1`, job `fefb8a2b-2eff-4298-bdec-a96bcf9eb4a6`, ready at sequence 3,041, 500 slots, 496 financial datasets, 499 validated stock histories, 495 intersections. All 2,238 attempts are settled; the 12 unused attempts cannot transfer. D1 is 2,292,412,416 bytes, with 223,891 source records / 271,854,517 source JSON bytes. Foreign-key check is clean. See the [machine-readable baseline](ingestion-full-baseline.json), [completion](fundamental-500-completion.md) and [preserved results/25 CSV exports](fundamental-500-results.md).

The five existing exclusions remain: PL dividend-adjusted prices (OHLC integrity); PEG financials (parent/subsidiary scope); SAIL financials (predecessor/successor reporting); VSNT financials (issuer/carve-out/history); VNOM financials (former/current reporting and availability). Financial and price eligibility remain independent. Original observations, receipts, profiles, decision audits and earlier snapshots are retained.

## Universe, Identity and Reuse

The immutable [November 27 manifest](factor-universe-20261127.json) is sourced from cached October 29 iShares IWB holdings. Its metadata counts 1,023 source security rows, including the excluded unidentified `UWMC-R-W`. The retained universe has **1,022 symbols belonging to 1,011 companies**. One lexical representative per company is ingested; alternate share classes stay in the monitor's original security universe and are not double-counted as companies. This is a current-member Russell 1000 proxy, not an official historical constituent database.

The exact remaining **511 companies / 516 retained security symbols** follow the same 59-cached-first, nonfinancial-before-financial, seeded SHA256 ordering. First new representative: BE / CIK 1664703. Remaining multiple-class groups: HEI/HEI-A, NWS/NWSA, LEN/LEN-B, FOX/FOXA and UHAL/UHAL-B. No new alias, company merger or historical identity bridge is inferred from a current profile. Strict receipt-level identity validation still applies; current CIK consistency is not proof of every historical reporting boundary.

| Sector | Existing 500 | Remaining | Full Companies |
| --- | ---: | ---: | ---: |
| Industrials | 116 | 79 | 195 |
| Consumer Discretionary | 63 | 52 | 115 |
| Information Technology | 87 | 64 | 151 |
| Materials | 31 | 22 | 53 |
| Health Care | 58 | 47 | 105 |
| Consumer Staples | 37 | 20 | 57 |
| Communication Services | 25 | 14 | 39 |
| Real Estate | 36 | 25 | 61 |
| Energy | 20 | 15 | 35 |
| Utilities | 26 | 16 | 42 |
| Financials | 1 | 157 | 158 |

The saved audit found **zero complete financial datasets and zero eligible dividend-adjusted caches for the remaining representatives**. All 511 raw calendar caches exist, carry matching current company IDs, contain observations and have requested-through dates covering the November 20 study cutoff. Twelve shared adjusted references already exist and are reused. Raw calendars are not interchangeable with dividend-adjusted histories. DDS's raw cache is requested through November 27 but its last observation is November 3: this is an explicit freshness warning, not evidence of a complete return path. The future adjusted-price validation must determine actual usable coverage.

The [ordered 511-company CSV](ingestion-full-plan.csv) includes company ID, share classes, sector and actual calendar date bounds. The [reproducible plan](ingestion-full-plan.json) pins the manifest hash, baseline, counts and budgets. Generate it offline using `node scripts/prepare-ingestion-full.mjs OUTPUT.json SAVED_CALENDAR_METADATA.json`. No network access occurs. Cache counts and metadata are a dated audit, not a prediction of later state; live bounded preflight rechecks them.

Reporting-date coverage for the remaining financials is **unknown until ingestion**. Cached prices cannot establish filing availability or sufficient normalization history. The existing 500-company component/model coverage remains in the preserved study exports. New datasets retain accepted/provider/first-observed dates separately; missing dates, insufficient history, invalid economic inputs and financial-sector metric limitations can reduce eligibility well below 1,011. No guarantee of full historical scores is made.

Stored depth for the 496 accepted financial datasets ranges from 5–120 income periods (median 119), 3–120 balance/cash periods (median 117), 5–120 metric periods (median 119) and 2–119 earnings periods (median 113). Income source periods span 1989–2026; balance begins in 1986 and cash in 1990. These are provider date fields, not automatically eligible quarterly signals. Missing stored availability remains material: 3,270 income, 2,745 balance and 2,986 cash records, plus metric/earnings endpoints without their own statement availability. Do not synthesize original filing dates from observation counts. Existing adjusted caches also contain series whose last actual date precedes the requested cutoff; future return eligibility requires a complete horizon rather than merely an `until` field.

## Proposed Budget, Capacity and Costs

| Request Class | Calculation | Attempts |
| --- | --- | ---: |
| Financial | 511 × profile, income, balance, cash, key metrics, earnings | 3,066 |
| Dividend-adjusted prices | 511 × three frozen windows | 1,533 |
| One pass | Existing 500 and 12 references reused | **4,599** |
| Separately proposed retry reserve | ceil(2% × 4,599) | **92** |
| Proposed immutable total | Subject to approval | **4,691** |

Migration 0006 and the provider enforce separate first-attempt and retry ceilings; unused first-attempt allocations cannot increase the retry reserve. A replay of a checked saved receipt does not spend another attempt. A timeout or uncertain external request remains charged and blocked for review, never automatically replayed under an exactly-once claim. Only existing reviewed rules permit one explicit retry of a known retryable HTTP failure. Quarantines can skip unfetched steps without refunding already consumed requests. All earlier milestone ledgers remain separate. Missing formerly validated datasets or references stop before provider work rather than silently adding refetches to this allocation.

Premium's published limit is 750/minute and 50 GB trailing 30 days; the shared engine remains capped at **550/minute**, leaving rate headroom for other site activity. Existing successful endpoints were exercised in the 500 run; that does not establish every FMP endpoint's entitlement. The operator confirms a separate commercial/display agreement exists; this task did not inspect its specific redistribution limits or change subscriptions. Current account-wide bandwidth consumption is not verified, so it must be checked in the FMP dashboard before rollout. See [FMP pricing](https://site.financialmodelingprep.com/pricing-plans) and [quota behavior](https://site.financialmodelingprep.com/insights/platform/what-happens-when-you-hit-your-fmp-api-limit).

Observed prior expansion growth is approximately 538.48 MB for 250 slots. Linear scaling suggests **about 1.10 GB additional / 3.39 GB total**, with 1.5 GB required headroom and the existing 6 GB application stop unchanged. Statement revisions, receipt bodies, indexes and exceptions affect actual growth; this is not a guarantee. Paid D1 permits 10 GB/database, with 5 GB included account-wide and $0.75/GB-month above that allowance. Current other-database usage was not audited. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [pricing](https://developers.cloudflare.com/d1/platform/pricing/).

The conservative normal path is approximately 6,204 queue invocations / 18,612 small-message operations, plus exceptional retry/repair. The existing queue uses one-message batches and concurrency one, a DLQ and five-minute repair Cron. Queue pricing includes one million operations/month; 18,612 operations cost about **$0.00745 if the allowance is already exhausted**, excluding Worker/D1 usage. No new queue is needed. At 550/minute the provider floor is 8.36 minutes, but observed prior active throughput was only about 21 attempts/minute: plan for roughly **3–5 active hours**, longer with pauses. This is not a completion SLA. Worker/D1 billing depends on CPU, indexed reads and writes, not wall time alone; exact incremental charges require actual account usage. [Queue pricing](https://developers.cloudflare.com/queues/platform/pricing/), [limits](https://developers.cloudflare.com/queues/platform/limits/).

## Reviewed Changes and Remaining Exception Limits

Proposed feature `INGESTION_FULL_ENABLED=disabled`; target selector 1,011; frozen prior job/hash/sequence/2,238-receipt and five-quarantine fingerprint guards; separate ordinal budgets; no old-dataset refetch; coverage-summary reads grouped in 25-key SQL queries rather than 1,011 individual queries. Existing 250/500 manifest hashes remain unchanged. Quantitative models, all 30 metric definitions and authentication code are untouched.

Generalized financial rejection is a **deny-only** authenticated operator action bound to the paused income response and checkpoint. It cannot accept aliases, edit a statement, release a quarantine, refund attempts or reset the job. Current four financial quarantines leave room for only one more under the existing five-financial systemic guard; further exceptions require review. Price isolation allows up to three affected datasets, currently one. Repeated foreign issuers, malformed/all-wrong identities, previously accepted financial records, unexpected stages, unsettled receipts, security, database and budget failures remain global stops. This proposal does not raise those thresholds to force completion.

Reviewed ticker-specific denial signatures remain for PEG and SAIL; the SAIL current-listing date and VSNT's approved listing boundary remain recorded. AU and XOM have narrowly documented filing-supported reporting-identity bridges. These are retained reviewed facts, not a generic alias bypass. New corporate-history conflicts may still require filing review and an explicitly bounded operator rejection or code review.

## Future Production Rollout Requirements — Not Executed

1. Obtain separate approval for the PR, **migration 0006**, proposed 4,691 split budget and feature enablement. Confirm FMP account bandwidth, D1 headroom, current predecessor/hash/quarantine state and no active or paused job. A changed baseline blocks creation and requires review.
2. Keep the new feature disabled. Record a fresh D1 Time Travel bookmark and validated recovery procedure. Export the four control tables and preserve exact rows/hashes/counts, foreign keys, index/trigger definitions, source/cache counts and quarantine fingerprints. Do not run ad hoc production test-table probes.
3. Rehearse 0006 against a protected representative copy of current records. **It rebuilds four existing control tables, not merely an additive new table.** Execute in one atomic D1 migration/batch with deferred foreign keys, never disable enforcement; refuse queued/running/paused jobs. Validate exact pre/post contents, FK integrity, immutable budgets, no-refund/one-active/scope indexes and source/quarantine preservation. Stop on any mismatch. Local fixtures already exercise these safeguards; rollout needs a fresh production checkpoint and copy rehearsal.
4. Apply only the reviewed migration after authorization, verify the same invariants, then merge/deploy with the feature still disabled. Preserve variables, secrets, existing queues/Cron/Access and preview-build setting. Verify actual Worker revision, public research, protected native operator identity, saved research, unchanged calculations, queue/D1 bindings and no created job.
5. Separately authorized enablement may set only `INGESTION_FULL_ENABLED=approved-v1`. Re-read saved full status without provider calls; verify pinned predecessor and 4,599/92/4,691 fields. Deliver operator instructions and **end the Codex task**. Do not start or monitor the job on the user's behalf.

Recovery: disable the new feature and pause any active job through protected controls; preserve queues, ledgers and source records. Retry only a reviewed known HTTP failure within its reserve. Unsettled/ambiguous requests require reconciliation, not a blind retry. Code rollback must preserve the disabled full scope and receipt accounting; do not drop/reverse migrated tables or reset a started milestone. Database Time Travel recovery affects all intervening writes and requires separate incident review, not an automatic rollback while ingestion runs.

## Operator Instructions After Separate Rollout Approval

Open **https://market-analysis.philargue.workers.dev/diagnostics** and complete Access authentication if prompted. Under **Server-Side Ingestion — Frozen Milestones**, select **Full Frozen Universe — 1,011 Companies (4,599 + 92 Review Ceiling)**. The review wording will remain explicit until a separately reviewed authorization changes it. Press **Read Server Job Status** first; verify no job exists, the ready 500 predecessor is retained, and the approved split ceiling agrees with the rollout decision. Supply the authorized approval reference and recovery bookmark in the existing fields, check the explicit create confirmation and press **Create Approved Job** once. Do not do this during preparation.

Cloudflare performs provider requests, validation, writes, durable checkpoints and subsequent dispatch without a running browser or Codex session. Close ChatGPT if desired. Reopen Diagnostics and use **Read Server Job Status** when you want progress; there is no requirement for a running Codex monitor. **Pause Server Job** stops subsequent guarded work; a request already in flight may settle and remains charged. **Resume Server Job** continues the same checkpoint after review. Use the retry checkbox only for an explicitly reviewed known retryable response. **Cancel Server Job** requires its separate confirmation and is terminal: it retains data/budget and cannot create a fresh same-scope budget.

Successful completion is **State: ready**, **Company Slots Processed: 1,011**, all receipts settled, and financial/price/intersection counts reconciled with the exception register. Counts need not all equal 1,011. A paused job is not success: retain ticker, endpoint, validation rule, current job ID, attempts, checkpoint and exception details and request a separate investigation. Do not restart. When ready, request a separate final-integrity and expanded-research task; no full-universe research is automatically promised by this preparation.

See [maintenance design](incremental-maintenance-design.md) and [research automation assessment](research-automation-assessment.md). No scheduled maintenance or new research architecture is enabled here.
