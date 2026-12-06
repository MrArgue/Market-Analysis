# Data Management Operator Guide

## Start Here

Open [Data Management](/diagnostics/data-management). It is protected by the existing Cloudflare Access application and authorized operator identity. Research pages remain public. This guide describes the deployed controls, not permission to run every available operation.

The page does not fetch FMP data, write production data or start work when opened. **Read Saved Status** performs database reads only. Authorizing a budget, enabling execution and creating a job are different steps. A checkbox or confirmation cannot increase a server-enforced ceiling.

For this one-time catch-up, the maximum is **1,012 initial price requests, 5,000 financial endpoint requests, 1,000 profiles, 7,012 initial attempts overall, 141 controlled retries and 7,153 total attempts**. Repairs are excluded. The completed 24-initial/zero-retry validation allocation is separate and must never be reset or transferred. Recurring 60,000/1,200 remains an unapproved proposal.

## Data Layers: What Is Being Updated?

- **Original observations and provider receipts:** retained evidence of what FMP returned and when it was observed. Do not correct or delete these to make validation pass.
- **Frozen research datasets and snapshots:** fixed source vintages, price histories, study inputs, results and exports. Maintenance does not silently replace these or rerun empirical research. Their historical cutoff can remain November 20 even when current heads are newer.
- **Current maintenance heads:** separately versioned validated financial observations, adjusted-price vintages and current metric/model readings. A head advances only after validation. New revisions retain their parents and source receipt. Financial availability uses observed/reporting-date safeguards; a current source is not proof of original historical point-in-time data.
- **Other application caches:** Tech Chart history/quotes, sector-monitor prepared inputs and public research caches have their own readers and refresh rules. A maintenance price-head update does not promise that every public chart or published study has been refreshed. Volume revisions invalidate current volume-derived state; that is not an empirical rerun or automatic switch of frozen readers.

Dataset availability, current freshness and valid historical research observations are different measures. A company can have financial data but too little valid comparison history for a metric, or independently valid prices while financial statements are quarantined.

## Read Saved Status

Purpose: verify current authenticated access, policy, allocations, jobs, coverage, heads and exceptions. Input: none; optionally use the separate company filter for freshness. Prerequisite: an authorized Access session and available D1 database. Expected result: a readable verified-status message, not the start of a job. FMP consumption: **zero**. Database effects: **SELECT only**.

Use this first, after an action, when returning to an existing job, or whenever a response is uncertain. A previously displayed result may be stale. If authentication fails, reopen the protected page and sign in normally; do not change Access policies. If status retrieval fails, the previous action may still have completed. No automatic POST retry is performed.

## Overview

Database Health means a successful database read, not a new exhaustive integrity scan. Storage is physical D1 allocation against the unchanged **6 GB application safeguard**, not the provider bandwidth allowance. A zero change in allocated bytes does not mean no records were appended; writes can fit existing pages.

Coverage distinguishes complete financial datasets, individual stock histories, shared references and companies with both datasets. These are frozen-ingestion coverage counts, not counts of up-to-date current heads or historically eligible scores. The last checkpoint belongs to the latest recorded job; it is not automatically the latest market observation. Outstanding exceptions retain original evidence and can coexist with completed jobs.

Inputs: none beyond Read Saved Status. FMP: zero. Effects: reads only. Do not treat a coverage count as a guarantee that every stock has every metric, correct historical sector classifications or complete forward returns.

## Maintenance And Updates

Choose a dataset and **one to three distinct frozen company representative symbols**, separated by commas. Share classes are not separate financial-company votes. A price canary also includes SPY automatically. The Selected Job field is for managing an existing job; choosing it does not run it.

The saved policy controls permitted kinds and manual/recurring mode. The runtime rollout flag, immutable budget, active-job ownership, source prerequisites and storage checks are additional server gates. Buttons may be disabled even though the software is deployed. Read status before diagnosing a disabled button; do not repeatedly click or modify proposed budget fields in Advanced Diagnostics.

### Adjusted Prices

Purpose: retrieve current split-and-dividend-adjusted OHLC/volume windows and validate session coverage. Inputs: one to three company symbols. Prerequisites: an enabled approved prices policy, verified baseline/identity, sufficient allocation and no blocking reference/system condition. Estimated initial consumption: **one per selected stock plus one SPY request**, subject to saved-job reuse and existing holds.

Effects: checked response receipt and budget debit; original body retained; validated new sessions and explicit volume-only revisions advance a separate live price version. Unchanged OHLC plus valid volume changes are preserved without a tolerance, rounding or erasure. Changed OHLC remains a vintage hold. Frozen price studies remain intact.

Use for an approved small current-data update. Do not use it for an unapproved universe refresh, full-vintage repair or release of a quarantine. The request start derives from the last validated session with overlap; gaps over one year need separate reviewed partition/budget planning. Missing/duplicate/unexpected sessions are rejected, not invented. Scheduled exchange holidays are excluded; unusual closures need review.

### Financial Reporting Check

Purpose: detect changed income statements for selected companies. Initial consumption: **up to one income-statement request per company**, eight quarterly rows. Inputs and policy prerequisites are the same company selection plus the financial-detection capability.

Effects: immutable receipts and comparison evidence; an income-only candidate does not partially replace the validated financial group. If a change is detected and the approved policy permits it, the server can create a receipt-reusing follow-up for the other four endpoints, costing **up to four additional requests per changed company** within existing approved budgets. A browser session is not required for that follow-up.

Use after a company's reporting event, recognizing FMP may update later than the issuer. An unchanged result does not prove no filing occurred after the check. Same-session deduplication can return the previous saved job instead of checking again; do not force a new event or budget without approval. Earnings-calendar coverage is incomplete and does not replace the rolling safety cohort or source eligibility rules.

### Five-Endpoint Financial Reconciliation

Purpose: compare recent income, balance sheet, cash flow, key metrics and earnings metadata. Consumption: **up to five initial requests per selected company**, with eight recent quarterly observations per endpoint; a recognized saved income receipt may be reused. No old full history is downloaded by this operation.

Effects: raw responses and source revisions retained; complete validated financial groups publish new current financial/30-metric/Models A–F heads. Provider filing/acceptance timestamps and observed availability are preserved. Missing or incompatible counterpart endpoints cannot publish a partial group. Scheduled future earnings events are not treated as reported quarterly fundamentals.

Use for approved reporting/revision reconciliation. It does not comprehensively detect revisions older than eight quarters, establish original-vintage historical statements, resolve issuer aliases or select a new methodology. Known APH CFO/XOM interest differences remain provider observations with flags, not automatic corrections.

### Recalculate Stored Metrics (No FMP)

Purpose: recompute the existing 30 financial metrics and frozen A–F current readings from stored validated financial data. Inputs: selected companies. Prerequisites: approved metrics kind, enabled manual policy and usable sources with no blocking financial quarantine. Provider consumption: **zero**.

Effects: new versioned current calculation heads and cutoffs; raw statements and frozen studies remain unchanged. Use after validated source changes or to check a stored-data calculation refresh. It cannot fetch a missing quarter, remove a data-quality exclusion, change normalization/ROIC defaults or rerun portfolio efficacy research. Invalid/insufficient inputs still yield missing results.

### Company Profiles

Purpose: check the representative's issuer identity and sector/industry classification against the frozen mapping. Consumption: **up to one profile request per company**. Prerequisites: approved profile capability, company selection and budget.

Effects: retained comparison receipts; identity or classification differences are held for review. No unverified alias is accepted and the frozen universe is not silently rewritten. A profile identity conflict can also hold unvalidated dependent prices. Use for approved identity checks, not ticker-substitution experiments or universe changes.

### Refresh Selected Dataset

Purpose: create or reuse one bounded manual job for the chosen dataset/companies. Read status first and review the confirmation's scope and maximum initial request count. Press once. Creation itself makes **zero synchronous FMP requests**; the queue subsequently consumes the authorized job allocation.

Expected result: a durable job ID and state, followed by independent Cloudflare processing. The same dataset, selected target list and completed-session event can reuse a saved job, including a completed job, rather than duplicate retrieval. A reused job is not evidence that FMP was contacted again.

Effects: job plan, audit and dispatch checkpoint are saved; later provider attempts are charged before transmission. Do not use this button as a force-refresh, retry unknown outcomes or get around an exhausted allocation. New scopes/cutoffs can require new approval.

### Enable Approved Policy

Purpose: enable the **already saved** policy; it does not approve a new allocation. Inputs: verified server status and explicit confirmation. Expected result: policy Enabled with its existing manual/scheduled mode. Provider consumption by the click: **zero**, but existing authorized pending work can subsequently dispatch.

Manual-only mode does not activate recurring schedules. Never enable it merely to experiment when unresolved jobs or unapproved kinds exist. The completed validation month is exhausted; enabling a separate catch-up authorization must not refill that month. If a bound plan has expired or changed, developer/operator review is required before a new authorization is installed.

### Disable Maintenance

Purpose: disable the policy and pause running maintenance work. Confirm before submission. Provider consumption by the control: zero; an already transmitted request may remain charged and retain its response. Expected result: policy Disabled, running work paused. It disables manual work as well as scheduling.

Effects: retained jobs, checkpoints, data, receipts and consumed budgets; no deletion/refund. Use when stopping authorized processing or investigating an issue. Cancellation is different. Reenable only after reviewing saved state and the original authorization.

### Pause, Resume And Cancel

Choose the existing job in Selected Job. **Pause Selected Job** asks a running job to stop at a safe persisted boundary. In-flight attempts remain charged; publication/checkpoint guards prevent an unsafe state advance. **Resume Selected Job** continues the same paused plan, receipts and remaining budget; it needs enabled runtime/policy, available ownership and the same catch-up authorization for a catch-up job. No budget is reset.

**Cancel Selected Job** is terminal for that job. It retains data and debits. It is not a way to obtain another allocation or recreate the same catch-up. A replacement after cancellation needs developer review and separate approval.

These control submissions make zero direct FMP requests; resume can cause subsequent authorized queue activity. Running/paused/completed/blocked states determine which buttons are available. A blocked security/accounting/database/uncertain-request failure is not an ordinary pause: do not repeatedly resume it through legacy controls. Read the error and request review.

## Full-Universe Catch-Up

This is a separate frozen one-time plan, not the small company selector and not recurring maintenance. Read status to see the target completed session, financial company count, price reuse, dataset request counts, initial/retry totals and plan hash. Current authorization caps are 1,012/5,000/1,000 initial requests by dataset, 7,012 overall, 141 retries and 7,153 total. Calendar and repair requests are excluded.

The server counts the actual immutable endpoint units, enforces every cap and binds the approved plan hash. A changed cutoff, freshness scope, unit list or approval binding cannot silently increase the plan. An existing job continues using its saved plan even though current heads change as it runs. Duplicate creation returns its original ID. Never create a replacement budget.

Before initiation: confirm the plan is approved and bound, the saved policy is manual-only, the catch-up runtime is enabled, all dataset/aggregate counts fit, database headroom is adequate, no conflicting job is active and account bandwidth remains sufficient. The bandwidth checkbox is an attestation of review, not additional approval or quota enforcement. A disabled start button means one or more prerequisites have not passed; do not alter Access or proposed monthly budgets.

To start after authorization: **Read Saved Status → Enable Approved Policy → review Full-Universe Catch-Up → confirm bandwidth → Start Approved Catch-Up once → confirm → save job ID**. Do not use Refresh Selected Dataset for this universe job. The catch-up allocation is created separately from the historical 24/0 validation row. Cloudflare's existing queue and five-minute dispatch-repair Cron run it independently of ChatGPT and a continuously open browser.

Expected sequence: saved/paused awaiting server dispatch, running with checkpointed unit progress, then Completed. A completed job may contain quarantines or skipped datasets; it does not promise every company is research-eligible. Total attempts may be below the ceiling due to reuse or isolation. Initial and retry debits remain separate and never exceed the approved plan. The job is bounded by requests and the 6 GB stop, not a guaranteed wall-clock completion time. Provider throttles, retries and database work can extend duration.

## Scheduled Operations

The page explicitly reports manual-only versus recurring policy mode. This catch-up authorization leaves recurring schedules disabled. The five-minute Cron that repairs dispatches is not permission to generate new unapproved ingestion jobs.

The dashboard cannot approve the proposed 60,000-initial/1,200-retry recurring allocation or convert a manual-only policy into recurring maintenance. Daily prices, earnings/rolling financial checks and monthly reconciliation/profile scheduling require separate policy approval, source freshness and bandwidth review. Weekly operator quality review can be read-only. Do not activate schedules from Advanced Diagnostics under this catch-up authorization.

## Provider Usage, Budgets And Bandwidth

Read the **Allocation / Period** rows as actual saved immutable allocations. Initial requests are first transmissions for planned endpoint units; retries are separately charged controlled repeat attempts. Zero retries remaining means none may be transmitted. A timeout or lost response is conservatively charged; it is not free because the UI lacks a result. Known transient HTTP failures can retry only under the saved allowance and retry timing, never an identity/quarantine conflict.

The December validation 24/0 row and one-time catch-up row are separate. Old unused budgets do not transfer. Creating a new event/job cannot reset a month. A creation confirmation is not an allocation increase. The collapsed recurring proposal must not be interpreted as approved available requests.

FMP account bandwidth is separate from attempt counts and D1 storage. Review trailing 30-day account usage, other clients and expected response sizes. The observed Premium allowance was 50 GB with 2.08 GB used at authorization; account traffic can change. Application pacing is shared at 550/minute, below the reported 750/minute account limit. Successful maintenance decoded-body telemetry is partial; older calls, other site traffic, errors/ambiguous transmissions and transport accounting are not included as zero-byte account use. Request caps alone do not enforce account-wide bandwidth.

## Job History And States

Recent jobs show kind, durable ID, cursor/total progress, initial/retry use, first provider request, last checkpoint/completion proxy, sanitized error and retry timing. Exact job creation time is not independently stored. A no-provider metrics job may have no first-request timestamp.

- **Paused:** saved work awaits first dispatch, an operator pause or a scheduled known-failure retry. Check retry time and operator decision before resuming.
- **Running:** server-side processing owns the job; the page need not remain open.
- **Ready / Completed:** all planned processing steps finalized. Review Exceptions and actual dataset coverage.
- **Blocked:** validation, identity, accounting, storage or another prerequisite requires review. A count of processed slots is not a successful-dataset count.
- **Cancelled:** terminal; evidence and debits retained.

The view is bounded to 20 recent jobs. Status reads do not poll automatically. Check at reasonable intervals rather than continuously. Preserve the saved job ID if a completed job leaves the recent list.

### Saved-Response Recovery Of A Blocked Job

A reviewed recovery may make **Resume Selected Job** available for a blocked job only after a read-only server assessment verifies the immutable plan, settled receipt, response hash, request accounting and database relationships, and reproduces a recognized isolated rejection. The job row identifies the security, endpoint, rule and operator action. Unknown failures, shared reference failures, unsettled receipts, integrity or budget conflicts remain blocked for developer review. Merely opening the page or reading status never resumes work.

After an approved deployment, select the existing blocked job and Resume Selected Job only when that assessment permits it. The server repeats the assessment before resuming. The next processing step replays the checked response without another provider request, holds the affected new data and continues unrelated units. Existing receipts, budgets and cutoff are unchanged. This is not an override or acceptance of the held observations. Normal subsequent units still consume the original approved allocation. Existing last validated data remains available with its historical date; no current head is fabricated.

## Data Freshness And Coverage

The table shows current maintenance heads: latest validated price session, financial period, metric cutoff and validation time. Filter By Frozen Security plus **Read Company Freshness** performs a read only, with zero FMP requests and no writes. A head absent from the list does not prove the frozen dataset is absent. The default view is capped at 100 heads; use the filter.

Prices are marked against the latest completed session, not intraday quotes. Financial period dates are not trading-session dates and may legitimately lag daily prices. Validation time is not the issuer's publication time. A valid source can still lack enough observations for a metric/model. The dashboard does not calculate a new full-universe historical eligibility or efficacy report on each visit.

## Exceptions And Exports

Read the ticker, dataset, source/endpoint, validation rule, affected dates and resolution status. Independently validated datasets for the same security remain usable where safe; quarantine does not accept aliases, combine predecessor/parent histories or repair values. Shared-reference/systemic/security/database/budget failures can block the job.

**Download Exceptions CSV** reads the retained frozen exception register and latest maintenance exceptions/resolutions; no provider requests or writes. It is a summary and can be bounded to the latest 100 maintenance exceptions. **Download Full Dataset Reconciliation CSV** reuses the original frozen ingestion reconciliation, including retained responses, intentionally skipped/unfetched endpoints and retrieval gaps. It does not automatically reconcile every later maintenance exception; retain both exports when reviewing maintenance plus baseline coverage.

Original exceptions remain in the audit trail after resolution; a resolved flag is an appended record, not deletion. Do not interpret the presence of an old resolved row as an active quarantine. Unknown identities, insufficient source evidence or missing data generally need developer/data review and potentially a separately approved retrieval budget.

### Stored Volume Revision Recovery

Choose a recognized stored price hold from Stored Price Revision Hold and press **Validate And Resolve Stored Volume Revision (No FMP)** only with authorization. All processing must be idle. Prerequisites include a completed source job, checked HTTP-200 receipt and content hash, verified ticker/window/baseline, unchanged overlapping OHLC, valid complete sessions and nonnegative safe-integer volumes, plus no conflicting active hold.

Expected result: Resolved with zero provider attempts; original/raw and previous live vintages remain, volume changes are explicitly versioned, new validated sessions append and current volume-dependent state is invalidated. The transaction appends an operator audit and resolution without changing original budgets, source receipts or frozen studies. Repeating a completed resolution returns its existing outcome.

Do not use for OHLC adjustments, invalid volume, missing sessions, issuer conflicts, other dataset failures or full-history replacement. A failed or uncertain response requires a saved-state read before any retry. A separately approved full-vintage repair is a different advanced operation with its own request budget.

## Practical Workflows

### Update One Stock

Read status. Confirm a separate approved manual allowance remains; the exhausted validation row is not refillable. Select Adjusted Prices and the representative ticker. Enable the approved manual policy if eligible. Refresh once and confirm the stock-plus-SPY scope. Save the job ID, return later, read status, review current price dates and Exceptions. Same-session duplicate creation can reuse an old job; it is not a force-refresh. No ongoing Codex chat is needed.

### Check Financial Freshness Around Earnings

First read the company's stored financial period, validation time and metric cutoff. Use an approved Financial Reporting Check if an income update is sufficient; account for up to four automatic follow-up requests on change. Use Five-Endpoint Financial Reconciliation for an explicitly budgeted complete recent group. Review reported periods, source availability and missing components, not just the job's Completed label. If FMP has not updated or same-session event reuse prevents a genuinely new check, request bounded developer review instead of restarting a budget.

### Recalculate Metrics Without Downloading Data

Select Recalculate Stored Metrics and the company, verify policy and source eligibility, then create the zero-provider job. Read its completed state and new cutoff. Missing fields or insufficient history remain missing; changing methodology settings or running efficacy studies is a separate research operation, not this refresh.

### Monitor And Control Maintenance

Read saved status at sensible intervals. Inspect the original job, counts, retry timing, exceptions and storage. Pause it for review, resume the same authorized checkpoint when safe, or disable the policy to stop maintenance generally. Cancel only when terminal cancellation is intended. Do not ask Codex to poll a healthy autonomous job continuously.

### Investigate An Exception

Read current status and filter the affected security. Determine which dataset is held and whether the issue is isolated or a shared/systemic stop. Export both exception and baseline reconciliation reports where relevant. Preserve ticker, endpoint, rule, dates, job ID and error text. Use the authorized stored-volume validator only for its narrow class. Send unrecognized identity/accounting/system failures for review without issuing exploratory provider calls.

### Recover From An Uncertain Browser Response

Stop clicking. A request may have committed even if status failed. Reopen the protected page and authenticate normally. Read Saved Status, locate the original job by ID/kind/time and compare debits/checkpoints. If the job exists, use it; do not create a replacement. If receipts are unsettled/ambiguous, a critical error persists or status cannot be read, request developer review. Never assume session expiration, reset accounting or blindly repeat a provider operation.

## Advanced Developer Diagnostics And Approval Boundaries

Advanced Developer Diagnostics links to the preserved Infrastructure Checks page. It includes trusted-identity GET/POST tests, legacy raw JSON, historical ingestion milestones, endpoint/entitlement probes, source/research build controls and policy configuration. A read-only authentication test differs from a D1 test-record write or FMP probe. Several legacy buttons consume separate historical budgets or write data and are not authorized merely because they are visible. Old fixed probe slots must not be rerun casually.

Developer or renewed operator approval is needed for new/larger allocations, a changed bound catch-up plan, cancelled-job replacement, recurring schedules, release of identity/OHLC/quarantine conflicts outside the narrow recovery rule, new endpoints, older-history reconciliation, long-gap partitions, public-reader integration, changed quantitative methodology, research regeneration, infrastructure/migrations or source/security settings. Use existing Access; do not widen it to solve a status failure.

No operator should enter API keys into this guide or job inputs. Credentials remain server-side. Never copy tokens, cookies or secrets into a support report. Include sanitized error, ticker, endpoint, job/checkpoint and remaining budget instead.

## Version And Scope

This guide is version-controlled with the dashboard, with a generated protected Help page checked against this Markdown source. It describes the implementation and operational limits, not a standing authorization for additional provider consumption. Preserve current production definitions, original provider data, dataset exclusions and frozen research. No historical S&P membership reconstruction, valuation ingestion or new empirical study is initiated by these controls.
