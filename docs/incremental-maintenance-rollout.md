# Incremental Maintenance Production Rollout

December 4, 2026 Pacific. Migration 0007 is installed and verified. PR #75 contains the approved maintenance runtime; its exact merge commit and final Cloudflare version are recorded in the PR's production verification record. Recurring schedules, manual maintenance execution and the proposed live canary remain disabled pending separate authorization. No additional FMP requests, financial/price updates, quarantine releases or empirical recalculations were made during this rollout.

## Deployment Provenance Resolved

The complete Cloudflare build log for ebf6c691-6988-4405-96c1-5dca9c9d3e6e identifies commit735515827bad2d205310a93e7da9bd0e655b53e2. It built successfully and uploaded a774.28KiB/gzip189.95KiB Worker at22:54:59UTC, then failed a subsequent network request at22:55:13UTC. This explains the failed build record and separately listed Wrangler-attributed helper versioncfb04946. It was not a source compilation failure. The later4d523b3b version changed only the full-ingestion flag.

A bounded retry of the same source through the existing GitHub/Cloudflare build connection completed all upload and trigger stages on December4. Build60b91dcf-6dae-4f59-a69e-d41e2490d6ba produced b27c4cb3-610d-4e58-9810-f14406d161fd,100%Ready, with the same774.28KiB bundle. No token, security-policy, subscription or infrastructure change was needed. The native protected identity check returnedPASS/verified with zero provider/database operations.

The validation-only helper remains as guarded code and18 immutable fixed slot records/private response chunks. All18 slots are consumed, zero retries; repeats return saved results. Do not run a new probe or delete evidence during cleanup. It created no extra queue or schedule.

## Migration and Preservation

A fresh D1 Time Travel recovery bookmark is saved privately in outputs/maintenance-rollout/recovery-checkpoint-0007-private.json. The reviewed SQL blob35048164ad63c3a516fb7c1e03f8ddac992cb71d matched the local file before execution. The additive migration creates13 tables and20 supporting objects; it rebuilds or deletes no existing source/journal table. It was applied explicitly as0007 only. Earlier migrations were installed by explicit SQL; Wrangler's unapplied-list is not an authoritative record of installed schema. Never use bulk migrations-apply without reconciling that legacy ledger.

The saved representative rehearsal was reused. Fresh production audits compared original schema, all8146receipt metadata rows, checkpoint units/outboxes, jobs/budgets,18quarantines, company rows, frozen cache inventory and sampled APH/CRM/MSFT statement contents. Source count452881/549676464payload bytes and published result count91380/353141602bytes remained unchanged. All three jobs remainready with lifetime attempts1345/2238/4563 and ceilings1350/2250/4691. There are no unsettled receipts. Foreign-key check and quick-check passed. This is not a claim that every source payload was downloaded and rehashed; no original source DML is present in0007.

Physical size moved from3417071616 to3417198592bytes (+126976bytes of additive schema). The6GB application stop and8MB conservative per-step headroom remain. Successful source/fixture tests were reused:412tests,411passed,one existing skip;37focused fixtures; approved-head GitHubValidation47227001926passed tests/build. Documentation updates do not change calculation code.

## Disabled Production Controls

Keep MAINTENANCE_ENABLED=disabled. No maintenance policy is approved/enabled and no maintenance job or receipt may be created in this assignment. The existing five-minute Cron may repair old ingestion dispatches, but the maintenance adapter exits at its disabled flag. Public research requests cannot authorize maintenance. Native ctx.access identity checks and diagnostics-only Access remain unchanged. Preserve the existing ingestion flags/secrets/bindings when deploying; source defaults must not silently replace the prior full-ingestion approved-v1 configuration.

Public research readers remain on preserved frozen sources. Separate mutable maintenance heads are a foundation for current-data publication, not an assertion that every research page has been switched to them. Full dashboards/coverage aggregates, byte metering and future reader integration require further reviewed work.

## Recurring Provider Budget

These are explicit planning assumptions, not measured recurring account usage. Counts apply to the existing 1,000 eligible financial representatives and 1,016 validated stock/reference series; quarantined datasets remain excluded.

| Operation | Monthly Average | Annual |
|---|---:|---:|
| Daily stock/reference price windows | 21,336 | 256,032 |
| Five-session rotating income checks | 4,200 | 50,400 |
| Earnings-priority additional income checks | 2,333.33 | 28,000 |
| Four remaining endpoints after changed income | 1,333.33 | 16,000 |
| Monthly eight-quarter revision reconciliation | 5,000 | 60,000 |
| Monthly profile/identity checks | 1,000 | 12,000 |
| Earnings calendar prioritization | 21 | 252 |
| Illustrative full adjusted-vintage repairs | 600 | 7,200 |
| **Total before retries** | **35,823.67** | **429,884** |

Corporate-action checking is principally included in daily overlap validation. The 600/month repair allowance is an uncertain scenario, not routine calendar polling or permission to enable automatic repair. Dividend and split calendar calls are not scheduled dependencies. Actual report timing, revision frequency and duplicate evidence reuse affect consumption.

Normal base session: 1,217 requests before reporting priorities. Conservative coincident peak: 12,017, spread over the existing shared 550/minute limiter. Default monthly allocations are 60,000 initial / 1,200 retry; approved configuration maxima 80,000 / 1,600; repairs additionally limited to a 2,000/month subset. No budgets are created or enabled during this task. Prior milestone leftovers never transfer.

FMP's [published Premium limits](https://site.financialmodelingprep.com/pricing-plans) are 750 calls/minute and 50 GB trailing-30-day bandwidth. The operator previously confirmed a separate display/commercial agreement. Current residual account bandwidth and contract-specific exceptions remain unverified; no account/API call was made to obtain them. Preserve the three HTTP 402 results for bulk prices, bulk financials and latest statements. The dividend calendar's 4,000-row truncation warning remains.

Typical small-body assumptions suggest roughly 0.3–0.5 GB/month of new provider response traffic, including the illustrative repairs, but this is not an account meter. Calendar payloads and complete adjusted-vintage windows are much larger than daily rows. Request budgets do **not** themselves guarantee bandwidth compliance: 61,200 attempts at the 1.5 MB response cap could theoretically transfer 91.8 GB. Existing account traffic also consumes the allowance. Production byte metering and actual FMP account usage must be reviewed during a separately authorized canary; do not claim a monthly bandwidth guarantee.

## Initial Catch-Up Is Separate

The saved frozen price baseline ends November 20. A December 3 completed-session request beginning November 19 still overlaps it. Once that overlap falls outside the runtime's fixed fourteen-calendar-day window, updates safely hold rather than inventing missing prices. Delayed activation can require a separately reviewed bounded catch-up path; do not assume a later daily run can bridge the gap.

A conservative one-time whole-universe catch-up envelope before optional repairs is 7,017 initial attempts: 1,016 price windows, 5,000 financial endpoint requests, 1,000 profiles and one earnings calendar. Reused income evidence and unchanged statements may reduce this. Changed adjustment vintages require separate bounded validation/repair allocations; do not draw from the old ingestion budgets. This catch-up is **not authorized to run now** and is excluded from the 35,824 recurring average.

## Proposed Live Canary — Separate Approval Required

Propose APH, CRM and MSFT, with SPY as the shared price reference, maximum **24 initial attempts, zero retries**, manual-only and automatic repairs off:

1. One incremental adjusted-price request each for APH, CRM, MSFT and SPY: four.
2. One complete recent financial group per company: income, balance sheet, cash flow, key metrics and earnings, limit eight: fifteen. Reuse any already checked income evidence and avoid starting a manual group if an automatic follow-up already covers it.
3. A later unchanged-income check for APH: one.
4. On the next completed session, one further adjusted-price window per series: four. Replaying an identical queue delivery or same-session creation key must consume zero extra requests.

Maximum is 24 including any ambiguous attempts; stop on failures, do not retry. The user can initiate each manual stage and return with exceptions; no continuous Codex monitoring is required. Create the narrowly budgeted policy only after separate authorization, with explicit immutable monthly/run allocations.

Existing saved data already includes CRM's October 31 quarter, even though the stored earnings calendar lists a December 2 report. CRM must **not** be represented as a guaranteed new-report case. Actual new-statement validation remains pending until one of the fixed companies genuinely reports or an alternative company is separately reviewed before execution. Local fixtures demonstrate new quarters, unchanged data and revisions without manufacturing changes in production. Historical revisions and corporate actions may likewise be inconclusive live; do not generate extra requests to force such an event.

Expected writes: separate policy/month/run/receipt/evidence/version/head records; only newly observed normalized financial versions and incremental price observations. A financial group has at most 120 recent endpoint observations across three companies before deduplication. Current metric heads reuse unchanged 30-metric/Models A–F functions. Original statement rows, frozen prices, research snapshots and existing quarantines remain intact. Any real overlap adjustment is held; a full-vintage replacement needs a separately authorized repair budget. Data freshness, budget debits and duplicate suppression are verified from saved checkpoints, not a second provider request.

## Storage, Dashboard and Remaining Activation

Retain the 6 GB application safeguard and fail-closed 8 MB step headroom. Verified post-migration physical size is approximately 3.417 GB. Earlier growth forecast remains approximately 1.0–2.2 GB/year including uncertain replacement vintages. Do not delete old versions, source responses, receipts or research to create room. Any future archive needs explicit authorization and restoration tests.

Protected Data Management remains a roadmap item under the existing diagnostics path, using compact research-site styling. Required views: database health/storage and forecasts; last source/validated dates; schedules and manual refresh; initial/retry/byte budgets; dataset/metric coverage; exceptions and reconciliation CSV; history/progress/recovery; configuration. Keep advanced Infrastructure Checks separate. Existing bounded status API provides policy/jobs/budgets/live heads and exception rules; full coverage aggregates, pagination, byte metering and richer resolution display remain explicit UI/API work, not delivered redesign claims.

