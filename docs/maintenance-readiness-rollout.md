# Maintenance Readiness and Data Management Rollout

This follows the preserved [24-attempt validation](data-management-validation-and-activation.md). No completed provider request is repeated. PR #77 is the dashboard base; the readiness follow-up adds reviewed versioned volume handling, zero-request stored recovery, bounded gap-aware planning and a separately disabled catch-up workflow. No migration or new infrastructure is required. Production outcomes and deployed revisions are recorded after verification below.

## Volume revisions — `provider-volume-only-v1`

A complete, attributed, checked FMP adjusted-price response is accepted as a **provider-reported vintage**, not a claim of independent exchange verification. Existing security identity and adjusted-basis prerequisites, positive/internally consistent OHLC, unique expected trading dates, overlap and response completeness still apply. Every incoming volume must be a finite nonnegative safe integer. Previous overlapping volume must also be valid.

When all overlapping OHLC values are identical, any changed volume is retained explicitly with date, previous volume, revised volume and unchanged OHLC reference. There is no numeric tolerance, rounding, silent dismissal, issuer alias or predecessor-history combination. The new price version retains its parent hash and checked source receipt, source observation timestamp and publication timestamp. New independently validated sessions can append in the same version. Original source payloads, prior live vintages and frozen research prices remain unchanged.

Live price reconstruction validates each volume revision against its parent before applying it. Current volume-dependent calculation state is explicitly invalidated against the new price version (`OBV`, technical score and volume-derived calculations). Financial metric definitions and Models A–F are unchanged. Public frozen research readers are not silently switched to maintenance heads; invalidation is not a claim that an independent public chart cache was recalculated.

OHLC changes remain `historical_adjustment_or_revision` holds, not automatic corporate-action acceptance. Invalid volume, duplicate/nontrading or missing sessions and invalid OHLC remain quarantined. Wrong-security/unattributable responses, receipt/hash/accounting/storage/database failures and systemic exception boundaries still pause processing. An isolated security hold can advance unrelated work; a held shared reference remains a job-level prerequisite. Extraordinary exchange closures not represented by the reviewed NYSE calendar require explicit review, never invented observations.

### Stored CRM recovery

The checked CRM response changed December 3 volume from 25,216,583 to 25,216,600; OHLC is identical. Its December 4 observation is retained in the same response. A local copy of the actual saved checkpoint passed the new recovery validator and produced a versioned December 4 series, with zero requests and unchanged receipts, budgets and frozen prices.

The confirmed protected `resolve-volume-revision` action replays only an existing checked HTTP-200 receipt belonging to the held completed price job. It verifies its content hash, ticker, endpoint/window, current prior head, independent SPY session alignment and absence of conflicting holds/frozen price quarantine. Processing must be idle. An atomic shared-lock-guarded transaction appends new immutable versions, records the operator decision and resolution, invalidates volume-derived current state and advances the live head. It never edits the old exception/receipt, cursor, job budget or December allocation. Repeated resolution returns the existing result. Invalid data cannot use this as an override; transaction failure rolls back publication. No provider request path is called.

## Gap handling

Ordinary price planning now derives each security's request start from its actual last validated session, with overlap, rather than assuming every series was updated within 14 calendar days. The start is the earlier of target-minus-14-days and last-validated-minus-seven-days, clamped to the verified listing baseline. A gap requiring more than one year is blocked for a separately reviewed partition/budget plan. Each response is compared with the reviewed completed-session calendar (SPY) or the independently validated SPY series (stocks).

This distinguishes missing sessions from weekends/scheduled exchange holidays, including early-close sessions that still require one daily bar. Empty, short, duplicate-date and unexpected-session responses are rejected without filling gaps or accepting a truncated latest date. Resolved exceptions are removed from the planner's exclusion set; unresolved quarantines remain excluded. No full-history refetch is introduced for ordinary maintenance.

## Separately bounded catch-up — not started or approved here

The protected dashboard builds a SELECT-only proposal from the completed frozen universe, eligible dataset sets, current heads, unresolved holds and current last completed price session. Current price series already at the target are reused. Financial requests cover the eight-quarter five-endpoint group for eligible companies; the earlier canary checks preceded the final December 4 cutoff and do not prove that no subsequent filing occurred. Existing full financial histories are reused during publication. Profiles are checked only for eligible financial companies. A calendar-priority call is unnecessary for a full catch-up and is omitted.

Expected after CRM recovery, at a December 4 price cutoff:

| Item | Initial Requests |
| --- | ---: |
| 1,016 validated stock/reference series less four current canaries | 1,012 |
| Five financial endpoints × 1,000 eligible companies | 5,000 |
| Profiles × 1,000 eligible companies | 1,000 |
| Calendar | 0 |
| **Proposed initial requirement** | **7,012** |
| Separately capped controlled retries | **141** |
| **Maximum proposed total** | **7,153** |

This is five initial attempts below the earlier 7,017/141/7,158 envelope. The exact preview is recomputed from stored heads at operator creation; a later completed session can require additional price calls. More than 7,017 initial attempts is blocked, not silently authorized. Optional price-vintage repair requests are excluded and require separate approval. Existing invalid/held datasets are not repeatedly retrieved.

The existing queue/journal/outbox consumer supports this mixed price/financial/profile plan without a browser session. It prioritizes SPY where needed, checkpoints each unit, publishes complete financial groups, shares the 550/minute rate limiter, enforces storage checks, conservatively charges ambiguous attempts and preserves idempotent receipt replay. Synthetic fixtures verify autonomous completion and duplicate creation/delivery. No live catch-up test is authorized.

**Creation requires a separate runtime authorization**, `MAINTENANCE_CATCHUP_ENABLED=approved-7017-141-v1`, plus an enabled manual-only policy, confirmed plan hash and an explicit account-bandwidth review. That flag is not enabled in this rollout. The future job uses an independent immutable allocation named `catch-up:full-universe-maintenance-v1` in the existing budget journal. This is explicitly a one-time allocation, not a calendar month, and is labeled Allocation / Period in the dashboard. It cannot reset or borrow the December 24/0 allowance. The first frozen plan wins; repeated creation returns the original job, including after partial processing. New calendar months cannot reset this catch-up budget. Existing pause/resume/cancel and Cron dispatch repair apply. Disabling the runtime flag prevents catch-up processing/resumption. Recurring scheduling remains off.

## Subscription and bandwidth assessment

FMP currently publishes Premium at **750 calls/minute and 50 GB trailing 30-day bandwidth**. The application shares a **550/minute** limiter across these requests. Previously checked adjusted-price, quarterly financial, earnings and profile endpoints are retained; denied bulk/sector/feed endpoints are not used. The user's separately confirmed licensing agreement remains applicable. No subscription, entitlement or provider request is changed here. [FMP pricing](https://site.financialmodelingprep.com/pricing-plans).

The 7,153-attempt proposal is rate-compatible but does not prove residual account bandwidth. At the successful-response 1.5 MB application cap it represents about 10.73 GB of decoded bodies before unmeasured traffic/transport details; ordinary recent-window bodies are much smaller. The proposed recurring 61,200 maximum attempts could represent 91.8 GB at that cap, exceeding the published 50 GB allowance. Therefore **request ceilings alone cannot guarantee bandwidth compatibility**. Do not claim the recurring allocation is fully capacity-verified.

The engine now records sanitized successful maintenance decoded-response byte counts in the existing audit journal; no tokens, cookies, URLs or secrets are logged. The dashboard labels this as partial maintenance body telemetry, not FMP account wire usage. Earlier unmetered receipts, other research-page traffic, error/cancelled and ambiguous responses are not counted as zero-byte account consumption. Before enabling catch-up, inspect the FMP account's trailing usage and other consumers and confirm remaining headroom. Before recurring activation, compare measured traffic over a representative cycle and reserve bandwidth for the rest of the site. No provider/account usage API request was made during this task.

## Dashboard operator workflow

Production URL after deployment: `https://market-analysis.philargue.workers.dev/diagnostics/data-management`.

1. Authenticate normally, then **Read Saved Status**. Loading the page and all status/CSV reads initiate no provider requests or production data writes. Native Access precedes page, assets, status, export and every operator action.
2. Review actual approved allocation, 24 consumed initial attempts, zero retries, current freshness, resolved/held exceptions, database size and manual/scheduled mode. Proposed recurring budgets remain separately labeled and unapproved. Advanced Developer Diagnostics links to the preserved legacy interface.
3. Review **Full-Universe Catch-Up**. Its start button remains disabled now, even if bandwidth is checked. No job has been created and no budget has been allocated.
4. After separate catch-up approval and runtime enablement only: review the updated frozen plan and account bandwidth; **Enable Approved Policy** in manual-only mode, check the bandwidth confirmation, then **Start Approved Catch-Up** once and confirm the exact scope/ceilings. Save the displayed job ID.
5. Cloudflare executes independently; ChatGPT and the browser may close. Read saved status later. Select that job for pause/resume/cancel. **Disable Maintenance** disables the policy and pauses running work; original data, checkpoints and debits remain.
6. A status/action response failure does not establish that nothing happened. Reopen the protected page and read the existing job before retrying. Never create a replacement allocation or reset consumed requests. Completed processing may include held datasets; always review Exceptions and export reconciliation CSV.

The 6 GB application storage safeguard remains unchanged. No scheduled maintenance, full catch-up, valuation, historical membership ingestion or empirical research is initiated here. The proposed recurring **60,000 initial + 1,200 retry** allocation remains for later review, with unresolved account-wide bandwidth, revision-depth and frozen/public-reader integration limitations.

## Review and validation record

Local full regression: 425 tests, 424 passed and one pre-existing skip; an additional rollback fixture passed afterward. Eight readiness fixtures cover unseen volume revisions, invalid volumes/OHLC, sessions/holidays/gaps, actual stored-response replay, rollback, blocked unauthorized catch-up, independent allocation and autonomous duplicate-safe execution. Nine intercepted desktop/mobile browser checks cover the dashboard, Access/status failure feedback, exhausted actual budgets, separately disabled catch-up and confirmed stored recovery. Worker dry-run build passed (907.56 KiB / gzip 222.24 KiB). GitHub checks and final deployed outcomes are recorded with rollout verification.

Deployment must retain the existing runtime feature values and encrypted secret. The repository's safe defaults disable old ingestion and maintenance flags; if the build reapplies these defaults, restore the captured `INGESTION_FULL_ENABLED` and `MAINTENANCE_ENABLED` runtime values while keeping the saved policy disabled. The new `MAINTENANCE_CATCHUP_ENABLED` remains explicitly disabled. This does not alter Access, existing budgets or schedule authorization.

Rollback: first disable the policy and catch-up flag; preserve every new receipt/version/resolution and provider observation. Do not roll an older price reader over newly versioned volume heads and assume identical current calculations. A reader rollback needs a reviewed compatible-version/pointer plan, retaining all newer evidence. No database rollback, deletion or destructive cleanup is part of this release.
