# Controlled Price-Dataset Quarantine

## PL Investigation — November 30, 2026 Pacific

The existing job was read through authenticated Diagnostics and remains paused at sequence 179, PL price window 1: **116 financial companies, 143/1,350 attempts, 1,207 remaining**. Investigation used saved responses, the existing monitor cache and company filings; it made no new FMP request.

The saved dividend-adjusted response contains 1,150 observations. Only June 11, 2021 fails OHLC integrity: open/high/low 9.95, close 9.96, volume 459. The separately stored monitor series has open/high/low/close **9.9546** and the same volume for that date. These are distinct cached datasets and are not assumed to have identical adjustment definitions or vintages.

This suggests a precision, field-construction or source-vintage discrepancy, but does not establish which value is correct. Applying the same monotonic rounding or positive adjustment factor to a valid OHLC tuple preserves close ≤ high; therefore ordinary common rounding/adjustment alone cannot justify accepting this tuple. The saved adjusted response contains no per-field adjustment factors or revision explanation. No same-day corporate action was established from the inspected evidence. It would be unjustified to invent an adjustment, replace high with close, round the values together, or silently substitute the monitor series.

The [2022 Planet 10-K](https://www.sec.gov/Archives/edgar/data/1836833/000183683322000018/pl-20220131.htm) describes the December 7, 2021 dMY IV business combination and the [issuer's transaction announcement](https://www.dmytechnology.com/dmy-technology-group-inc-iv/) identifies PL trading from December 8. June 2021 therefore belongs to the predecessor/SPAC trading period, not the subsequently listed operating company's PL period. The filing distinguishes the operating accounting predecessor from the registrant. This is an additional historical-series suitability concern, not proof of the cause of the one-cent OHLC inconsistency. The precise provider error mechanism remains unresolved. Entire PL adjusted-price history remains quarantined pending evidence-based review; its successfully stored operating financial statements remain usable where metric prerequisites are met.

## Failure Taxonomy

| Class | Examples | Action |
| --- | --- | --- |
| Job-critical | Identity/symbol conflicts, authorization/fencing failure, unavailable shared benchmark/calendar, malformed/uncertain provider receipt, database failure, storage/rate/budget limits | Pause/recover through existing guarded controls; no dataset skip |
| Company price dataset | Invalid numeric/date/OHLC observation, duplicate/out-of-calendar/missing sessions, empty assembled adjusted history | Preserve receipts; quarantine full stock price dataset; skip its remaining windows; continue other companies |
| Observation warning | Missing/negative price volume, existing source-quality/classification warnings | Retain original receipt and show warning; missing volume stays null, without relaxing OHLC or financial eligibility |

Quarantine is enabled only for the reviewed server-side queue engine. The legacy 100-company operator remains fail-closed and retains its existing namespace/budget. Shared references are never silently quarantined. A fourth company price-dataset failure pauses the entire job for systemic review; the first three isolated exceptions cannot silently grow into an unrestricted exclusion policy. Critical identity rules are evaluated before isolation.

## Persistence and Research Eligibility

No new migration or infrastructure is required. Records use the existing durable `market_history_cache`, under the immutable milestone prefix `quarantine:SYMBOL`; the engine checkpoint also includes their metadata. Records contain job/company identity, source endpoint, dataset, rule, dates (first 20 with total exception count), receipt request key/window, timestamp, severity, unresolved status and resolution text. Original full observations remain in `ingestion_attempts`; no correction or deletion occurs. Markers are not added to the published validated-price namespace.

The marker is saved before advancing the engine cursor. Failure to persist it pauses processing. If it commits but the engine/driver checkpoint is interrupted, replay verifies marker identity and skips that exact dataset without another provider request. Fencing/guards and existing checkpoint reconciliation still apply. An unexpected marker identity or conflict with an existing published history pauses the job. No budget is refunded or reset. PL's already checked 143rd request replays without FMP; its remaining unused window will not be requested.

Protected status shows fundamental companies, validated stock histories separately from total price series (including references), quarantines and warnings. Text-only rendering includes ticker, endpoint, affected dates, rule, dataset and resolution status. There is no public skip, reset, quarantine-release or ingestion endpoint.

Both frozen FuMo and standalone-factor offline research engines remove explicitly quarantined stock prices even if an input mistakenly includes the series, while retaining the company's financial data/metric coverage. Outcomes requiring those prices remain missing and are excluded by existing eligibility gates. Reports retain quarantine metadata and identify unpriced companies. Public price-independent factor calculations and existing pilot/50/100 outputs remain unchanged. The 250-company input must carry the checkpoint's `priceQuarantines`; do not synthesize prices for a quarantined company or classify it as a missing financial company.

## Reviewed Recovery Procedure

1. Verify exact PR checks, build, unchanged frozen manifest and paused job/budget. Publish with preview builds temporarily paused, restoring their original setting immediately afterward.
2. Merge/deploy only the reviewed recovery. Configuration keeps ingestion disabled initially; no migration or resource provisioning runs.
3. Verify deployed revision, public research/protected Diagnostics, unchanged original data, and the same saved job/143-attempt ledger.
4. Restore approved execution mode and Resume the existing job. It reuses the checked PL receipt, saves the quarantine and advances past PL's remaining price windows. It must not recreate the job or increment consumption for those skips.
5. Monitor exceptions, consumption, storage and checkpoints. Pause globally for critical faults or repeated dataset failures. Stay within 1,350 total additional attempts and 250 frozen financial companies.
6. Export completed sources, validated prices and quarantine metadata from storage only. Compute all 30 metric coverage, six frozen models and prespecified standalone studies. Distinguish financial, price, metric and forward-return coverage. Preserve prior snapshots and default calculations.

Rollback: pause, preserve receipts/markers/checkpoints and disable ingestion before rolling code back. Earlier code cannot advance this new quarantine policy and must not resume the unresolved PL unit. Never delete markers, rewrite receipts, reset spent attempts or restore the entire shared database as an automatic rollback.

## Verification

Fixture tests cover complete 250-company processing with one isolated dataset (1,349 attempts, no refunded spend), raw receipt/fundamental preservation, unused-window avoidance, duplicate deliveries, marker-write failure, interruption after marker commit, continued research exclusion even with accidentally supplied prices, identity/shared-reference global stops, fourth-dataset escalation and noncritical volume warnings. Existing authentication, rate, timeout, budget, pause/cancel, database-failure and checkpoint tests remain required. No live calls are made to deliberately reproduce fixture failures. Production results will be recorded separately after authorized deployment/resume.
