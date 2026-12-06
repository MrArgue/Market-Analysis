# Data Management Dashboard and Maintenance Validation

## Verified production outcome — December 5, 2026

Production remains PR #75 / `06cf09bd9240f12cb32a5b24afbaac8ebc607cd2`, migration 0007. This review introduces no migration, infrastructure, quantitative model, provider subscription or Access configuration change. The dashboard is **not deployed**.

The operator's December 4-session request did create durable price job `c194eac6052582ac4e90287fffbccf9fca02c9e728f9a1fdc0caf5f4568ca5ac`. Cloudflare completed it independently. All four maintenance jobs are `ready`; 24/24 initial attempts are consumed, 0/0 retries. All 24 receipts are checked, HTTP 200, with no reserved, uncertain or failed receipts. No additional FMP request was made during this investigation. No replacement job or allocation was created.

| Security | Retrieved Through | Published Through | Disposition |
| --- | --- | --- | --- |
| APH | December 4 | December 4 | One new validated observation |
| MSFT | December 4 | December 4 | One new validated observation |
| SPY | December 4 | December 4 | One new validated observation |
| CRM | December 4 | December 3 | Response retained; overlap revision held |

CRM December 3 volume changed from **25,216,583 to 25,216,600** (+17 shares). Adjusted open, high, low and close are identical. The installed `priceDelta` rule compares all five fields and returns `historical_adjustment_or_revision` if any overlap value differs. It held the entire incoming window, including December 4, without overwriting the old series. This is conservative expected validation behavior, not evidence of a split/dividend event. No corporate action or financial restatement was manufactured.

The maintenance policy was explicitly disabled after inspection. `manualOnly=true`, `schedulesEnabled=false`, and no maintenance job is running. Runtime rollout remains installed; that does not enable a disabled policy. Existing monthly ceilings remain immutable at 24 initial / zero retries. Full validation is **complete with an unresolved CRM publication exception**, not an all-pass publication result for four symbols.

Physical database size is **3,418,349,568 bytes**, versus 3,417,198,592 before the canary (+1,150,976). Second-stage growth was 16,384 bytes. Exact saved comparisons passed for original scoped financial statements/results, all four frozen price payloads, frozen research cache inventory, original ingestion jobs and the full ingestion engine/quarantine register. Prior financial verification (90 current metric values and 18 model readings; prior-day values unchanged) was reused without repeating calculations. Raw provider responses and previous vintages remain intact.

## Protected status investigation

The stale open page reproduced `Protected status unavailable; no work started.` A top-level navigation to the **same protected status endpoint** returned authenticated JSON, including the completed new job and 24 consumed attempts. After reopening Diagnostics, its existing GET and Disable controls worked. No Access setting, credential, session lifetime, trusted identity implementation or backend deployment was changed.

The original frontend combines fetch failure, redirect rejection, JSON parsing and rendering into a catch-all and does not check HTTP status before parsing. Its wording incorrectly implies no previous operation occurred. The failed exchange's HTTP/redirect details were not retained, so **session expiration, a policy-path defect or the exact transient routing cause cannot be established**. The successful top-level/read-after-navigation requests show authentication and backend execution currently work; a frontend status-read failure is not a job failure or evidence of zero provider use.

The new dashboard checks HTTP status and JSON shape, distinguishes authentication and unreadable status, locks action buttons after an ambiguous response, offers a protected-page sign-in link and requires a new status read before another mutation. It never automatically resubmits a POST. The legacy catch message is corrected without removing existing diagnostics.

## Targeted CRM recovery proposal — not executed

No budget remains. Do not refetch CRM, click price repair, reset the month, silently change volume, drop its old observation or label its December 4 bar published.

A separately reviewed, explicit **stored-response volume-revision resolution** could verify the checked response hash, exact security/date alignment and unchanged OHLC, retain the old and new volume vintages, audit the decision, publish the new compatible series version and invalidate/recalculate dependent OBV/technical readings. This could use **zero provider attempts**, but the current repair API does not implement that scoped replay resolution. It must also fix the planner's current all-exception exclusion query to consult resolution records before returning a resolved security to ordinary updates. No generic tolerance or validation bypass is proposed. Fixture tests must cover changed OHLC remaining held, budget preservation and research-vintage separation.

The existing full-vintage repair is an alternative requiring a **separate**, bounded budget of at most four partition requests for one recognized adjustment hold. That is unnecessarily expensive for this known volume-only change and is not authorized by the exhausted 24-attempt allocation. No recovery code or production repair was applied in this task.

## Dashboard review scope

Proposed URL: `/diagnostics/data-management`, under the unchanged existing diagnostics Access path. The old `/diagnostics` page and every existing control remain available through Advanced Developer Diagnostics.

- Overview: read-only database availability/physical size, separate financial/stock/reference/both dataset counts, live head counts, policy, checkpoints and exceptions. Dataset coverage is explicitly not historical metric eligibility.
- Maintenance: explicit dataset/company/job selection, fresh-state recheck, confirmation, serialized submission and state/budget-dependent enable/disable/start/pause/resume/cancel controls. Scheduled mode is shown separately; this dashboard cannot approve new policy allocations or convert manual-only to recurring.
- Usage: actual immutable month allocations, separate initial/retry used/remaining. The 60,000/1,200 proposal is collapsed and clearly unapproved. No budget creation occurs when the page loads.
- Jobs: bounded recent history, progress, actual first provider request, last checkpoint/completion proxy, errors and retry timing. No invented job creation timestamps.
- Freshness: latest validated price sessions, financial periods and metric cutoffs, company filter and stale-price labels. Frozen readers remain separate; no claims of 30-metric historical eligibility from a stored-dataset count.
- Exceptions: retained frozen quarantines and maintenance holds, dates, validation rules, resolution status, summary and full dataset reconciliation CSV downloads. Raw financial observations are not returned by the dashboard summary.
- Advanced: existing probes, authentication tests and milestones stay on the legacy page; raw JSON is opt-in.

New status reads use SELECT only. Page and asset GETs perform no database work. Existing native `ctx.access.getIdentity()` verification precedes **all** dashboard pages/assets/status/CSV, and existing confirmed same-origin JSON controls remain the only mutation path. No private provider payload is committed. Rendered strings are escaped, CSV formula prefixes are escaped, errors sanitized and external scripts/frames prohibited.

Status bounds remain 20 recent jobs, 100 live freshness rows (filterable), 100 maintenance exceptions plus the retained frozen register; totals and truncation are explicit. Full reconciliation export includes saved original ingestion gaps. Broader pagination, historical metric eligibility aggregation, detailed per-request wire-byte metering and scheduled-policy approval UX remain future work. The database health card reports a successful read, not a fresh full-database integrity scan.

## Separately bounded catch-up proposal — NOT authorized

Plan from saved, validated coverage: up to **7,017 initial requests**, comprising 1,016 price series, 5 × 1,000 financial endpoint requests, 1,000 profiles and one optional earnings-calendar priority check. Reuse checked current inputs where the frozen catch-up plan can prove they cover its cutoff; this is an envelope, not a promise to spend all 7,017. Preserve all existing identity and dataset exclusions. CRM's ordinary update is currently held, so at most 1,015 of these price series are presently eligible without a separate resolution. Its unused slot is not permission for an unreviewed repair.

Proposed catch-up retry reserve: **141**, independently capped, giving **7,158 maximum attempts**, with original/known-failed retry classes separately persisted. Optional vintage repairs are **excluded** from this ceiling and require a named security/window plan and separate approval. No catch-up job or budget has been created.

Before authorization: freeze exact eligible identities, cutoff and per-dataset last validated dates; explicitly plan from each last validated session rather than assuming the fixed 14-day overlap covers gaps; verify provider bandwidth/headroom; retain unchanged financial receipt reuse, per-job/month immutable allocations, source vintages and 6 GB stop. The current routine scheduler's fixed overlap is not a general long-gap catch-up API. Any required bounded catch-up code must be reviewed separately. Do not piggyback this onto the exhausted December canary allocation.

## Proposed recurring activation — NOT approved or enabled

| Frequency | Operation | Proposed Timing |
| --- | --- | --- |
| Daily | Adjusted stock/reference prices, rolling five-session income cohort, earnings-priority checks; receipt-reusing financial follow-ups and current metric publication | Completed sessions after 18:30 America/New_York |
| Weekly | Freshness, holds, quotas, storage and queue/error review | Operator review; zero provider requests |
| Monthly | Eight-quarter five-endpoint financial reconciliation; profile/identity checks | Existing month-keyed scheduling after separate activation |

Planning estimates remain 35,824 monthly initial requests on average. An illustrative 23-session heavy earnings month uses 46,791 initial plus 936 retry attempts (47,727 total); that is a scenario, not a guaranteed maximum. Proposed enforceable monthly ceiling remains **60,000 initial + 1,200 retries**, with at most 2,000 price repair attempts as a subset, not an extra allocation. Shared application pacing remains 550/minute. These numbers are not currently approved. They must not replace the actual December 24/0 display or reset that ledger; use a new calendar month or a separately reviewed non-resetting allocation mechanism.

Previously documented FMP plan limits (750/minute and bandwidth limits) remain separate from application ceilings; remaining account bandwidth was not queried in this no-provider-request task. Broad activation requires bandwidth review; request counts alone cannot guarantee a bandwidth ceiling. Storage growth estimates (roughly 1.0–2.2 GB/year) remain provisional and sensitive to full-vintage replacements. The 6 GB safeguard is unchanged. Old financial revisions beyond eight quarters and frozen/public-reader integration remain limitations. No empirical refresh or historical constituent development is included.

## Operator controls after a separately authorized dashboard deployment

1. Open `https://market-analysis.philargue.workers.dev/diagnostics/data-management` and **Read Saved Status**. Loading alone starts no work.
2. Review actual month ceilings, initial/retry remaining, manual/scheduled policy mode, exceptions and dataset freshness.
3. For authorized manual work only: choose dataset and one to three frozen company symbols, **Enable Approved Policy** if eligible, then **Refresh Selected Dataset** once and confirm the displayed scope. SPY is automatically included in a price canary. A saved job ID is shown; duplicate engine creation retains its existing durable identity rather than resetting it.
4. Cloudflare executes independently. Read status later instead of repeatedly polling. Select the job for **Pause Selected Job**, **Resume Selected Job** or terminal **Cancel Selected Job**. **Disable Maintenance** disables the policy and pauses running work; it does not erase data or debits.
5. Authentication/unreadable/ambiguous result: reopen the protected page and read saved status before any resubmission. Review held datasets even when the job is Completed.

**Current task conclusion:** all 24 attempts already ran; no further canary action is appropriate. Policy and recurring schedules are disabled. CRM requires reviewed reconciliation before a full four-symbol publication pass. The dashboard remains review-only. No catch-up, recurring activation, research run, Access change or new migration is authorized by publication of this PR.

## Validation

- Full local regression: 418 tests, 417 passed, one pre-existing skip, no failures.
- Seven intercepted desktop/mobile browser tests: authentication/HTML/backend failures, no work or status fetch on page load, disabled controls, actual versus proposed allocation, confirmation, durable-job result and exhausted budget. No production endpoint or provider is called by browser fixtures.
- Existing maintenance runtime fixtures cover duplicate queue/job identity, immutable budgets, provider interruption, publication preservation and adjustment holds; they passed with the dashboard security fixtures (35 focused tests).
- Worker dry-run build passed; no deployment performed. Review desktop/mobile screenshots locally; no public preview build is needed.

Local commands: `node --test test/*.test.js`; `node node_modules/@playwright/test/cli.js test --config playwright.data-management.config.js` (installed Chrome or `PLAYWRIGHT_EXECUTABLE_PATH`); `node node_modules/wrangler/bin/wrangler.js deploy --dry-run --outdir dist-dashboard`.
