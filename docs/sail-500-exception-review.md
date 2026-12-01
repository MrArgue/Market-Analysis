# SAIL: 500-Company Exception Review and Proposed Recovery

Read-only investigation, December 1, 2026 Pacific. **No FMP request, production write, deployment, restart, reset or resume occurred.** The existing job remains paused at 1,235/2,250 attempts. The recovery below is prepared for review; no SAIL quarantine has been applied.

## Exact Failure and Saved State

Job `fefb8a2b-2eff-4298-bdec-a96bcf9eb4a6`, scope `fundamental-milestone-500-queue-v1`, remains at outer/engine sequence **1,412**, work cursor **1,371**. The current unit is **SAIL**, financial stage **1** (zero-based: second provider request), **FMP stable/income-statement**. SAIL is frozen selection position **388**.

Both saved engine error fields say:

```text
Conflicting company identifiers for SAIL; expected 2030781; reported 1627857
```

The identity guard correctly stopped an unreviewed issuer mismatch. The coordinator mapped the failure to `engine_validation_failed`; Diagnostics omitted the saved detailed reason. This is a reporting/observability defect, not evidence that the validation rule itself failed.

The profile receipt completed at **21:03:57.565 UTC**, contains one row with CIK 2030781, and its accepted profile is retained. The income receipt completed at **21:03:59.354 UTC**, HTTP 200, ordinal one, with **38 rows**. Seventeen carry CIK 2030781 (March 2022 through July 2026); 21 carry predecessor CIK 1627857 (December 2016 through December 2021). Original zero-padded identifiers and values remain untouched.

The last successful checkpoint is **2026-12-01T21:03:58.041Z**, before the income request. Its receipt is durable and counted even though validation did not advance the unit. This is expected receipt/checkpoint ordering; it does not call for another provider request. SAIL's inner cursor is one, incomplete, with its lease released. There are **zero accepted SAIL statement rows, zero published SAIL fundamental results, and zero validated SAIL adjusted histories**.

## Provider and Filing Findings

The observed stop is isolated to SAIL's predecessor/successor history. All 1,235 requests have saved HTTP-200 receipts and unique keys, with no failed, uncertain, reserved or second-ordinal attempts. There is no evidence here of a quota, network, storage or systemic processing failure. This does not certify every provider field or every remaining company.

The [2025 prospectus](https://www.sec.gov/Archives/edgar/data/2030781/000119312525026566/d906470d424b4.htm) identifies the August 16, 2022 acquisition and explicitly distinguishes non-comparable predecessor/successor accounting. A business relationship is insufficient to validate an uninterrupted history of invested capital, goodwill, amortization, interest burden and normalized changes.

The old issuer's [March 2022 exhibit](https://www.sec.gov/Archives/edgar/data/1627857/000162785722000072/sail-20220331xerxexhibit991.htm) reports $115.420 million of revenue; its [June 2022 10-Q](https://www.sec.gov/Archives/edgar/data/1627857/000162785722000082/sail-20220630.htm) reports $134.283 million. These match FMP's March/June 2022 rows, which nevertheless carry the newer CIK 2030781 and FY2023 labels. Filtering only on current CIK would therefore retain predecessor-basis observations. Do not silently change their IDs, fiscal labels, dates or dollar values.

Several private-period rows also report filing/accepted dates equal to their period end at midnight. Those fields do not establish public availability then and need reconciliation. This is a suitability concern, not a finding that every reported amount is wrong.

The [2025 10-K](https://www.sec.gov/Archives/edgar/data/2030781/000203078125000011/spparent-20250131x10k.htm) states that current shares began trading on **February 13, 2025**. The saved monitor history begins that day and has 450 observations through November 27, 2026, with no predecessor bars. This establishes only the cached monitor series: no dividend-adjusted SAIL request has yet been made. Future adjusted history must not splice the separately cashed-out predecessor security into current shares.

## Coverage Reconciliation

| Measure | Calculation | Count |
| --- | --- | ---: |
| Company slots processed | 250 prior + 137 newly completed | 387 |
| Complete financial datasets | 249 prior + 137 new | 386 |
| Validated stock histories | 249 prior + 137 new | 386 |
| Companies with both | 248 prior + 137 new | 385 |
| Shared references | SPY plus 11 sector ETFs | 12 |
| Total validated price series | 386 stocks + 12 references | **398** |

SAIL is partially processed and is not included in the 387 completed slots. The two existing quarantines remain PL prices and PEG fundamentals. There is no extra 12-company ingestion: the discrepancy is the interface's ambiguous total-series label.

## Request and Remaining-Budget Reconciliation

| Measure | Calculation | Attempts |
| --- | --- | ---: |
| Financial requests | 137 x 6 + SAIL profile/income | 824 |
| Price-window requests | 137 x 3 | 411 |
| Consumed | 824 + 411 | **1,235** |
| Remaining approved budget | 2,250 - 1,235 | **1,015** |

There are 113 remaining slots: partial SAIL plus 112 untouched companies. The remaining work list has 677 financial request-stage units, 339 price units and 113 no-provider publication units. One of those financial units already has SAIL's checked income receipt. Thus **676 unfetched financial + 339 price requests = 1,015 new attempts**, plus zero-call replay of the current income unit. There is no retry reserve.

SAIL's unfetched requests are balance, cash flow, metrics, earnings and three price windows. Do not refund or repeat its two received requests. If its financial quarantine is approved, four unfetched financial endpoints can skip before reservation: **672 financial + 339 price = 1,011 projected new attempts**, for a projected final total **2,246**, leaving four unused. This projection is conditional on later data/access checks and is not permission for additional probes or retries. Prior milestone allocations remain separate.

`checked` means a provider response was saved; it does not mean that the financial dataset passed identity or research validation.

## Proposed Recovery for Review

The existing durable quarantine machinery can isolate this dataset safely because SAIL has no accepted statement rows. Its current reviewed-case detector recognizes PEG only, so a targeted code change is needed; Resume alone would reproduce the same failure. No migration, new infrastructure, cleanup or identity alias is proposed.

1. Recognize only the reviewed SAIL income response's exact date/issuer signature: 38 rows, known IDs/dates, correct symbol, endpoint and frozen identity. Changed signatures, unknown IDs, other endpoints and other securities retain the global stop. Reject the dataset rather than accepting a filtered subset.
2. Reuse the durable financial quarantine marker, persisted before cursor advancement. Retain the profile, raw receipts, original identifiers, budget and checkpoints. Exclude SAIL financials from dependent metrics/research until accounting periods and availability have been reconciled. Preserve PL/PEG unchanged.
3. Validate current-listing SAIL prices independently. In addition to current strict identity/OHLC/session/adjustment checks, reject pre-February-13-2025 observations through the existing isolated price-quarantine path. Preserve rather than trim or repair the raw response. No adjusted history has been tested live in this investigation.
4. Following explicit deployment/recovery approval, capture a fresh recovery point, deploy with processing disabled and verify the saved state before approved continuation. Resume the **same job ID**, never Create Approved Job. The existing income receipt replays without FMP, then the four unfetched financial endpoints skip without debit. Continued processing would make only the approved remaining requests.
5. Retain global stops for security/unknown identity, reference/systemic validation, database integrity, uncertain responses and exhausted budgets. Do not automatically release the quarantine later or normalize across the acquisition boundary.

The public company-chart catalog remains in its existing company scope; this change does not expand its menus to every newly ingested company. Offline 500-company research consumes the consolidated quarantine register. The quarantine reader recognizes the SAIL marker for future/catalog-supported use without publishing new source data.

## Diagnostics Improvements Prepared

Read-only status now projects a sanitized **Ingestion Needs Review** panel: company, dataset, endpoint, step, identity rule, expected/reported issuer IDs, saved receipt state/HTTP/row count, and checkpoint. Known identity messages use a strict bounded pattern; arbitrary raw error strings, provider URLs, stacks and credentials are not echoed. Unsupported failures retain a sanitized review-required fallback.

Coverage labels explicitly distinguish **Validated Stock Histories**, **Shared Reference Histories**, and **Total Validated Series**. This incident would show 386 / 12 / 398. The coordinator error remains visible alongside actionable detail. Status inspection does not reserve attempts or mutate state; all authentication and origin guards remain unchanged.

## Verification and Limits

Local only: **343 tests passed, zero failed, one existing skip** (344 total). Worker dry-run: **709.82 KiB / 174.74 KiB gzip**. New fixtures verify exact-signature denial, rejection of unknown identities/changed responses, preserved receipt/profile/source rows, unchanged counter on saved-response replay, skipped unrequested financial stages, continued work, research exclusions, current-listing boundaries, count distinctions and credential-safe diagnostics. Existing budget, concurrency, authentication and recovery tests still pass.

Final read-only inspection confirms paused sequence 1,412; consumed 1,235; ceiling 2,250; 824 financial/411 price requests; 1,235 unique keys; maximum ordinal one; no unsettled attempts; and no accepted SAIL statements/results/adjusted history. Database metadata reports 2,052,706,304 bytes. **Production remains unchanged and paused. All investigation FMP calls: zero.**
