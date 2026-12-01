# Queue Ingestion: Verified Rollout and PL Data-Quality Stop

Verified November 30, 2026 Pacific (December 1 UTC). The server-side architecture is deployed and its bounded validation passed. **The 250-company expansion is paused at 116 stored financial companies, not complete.** No 500-company expansion has started.

## Deployment and Infrastructure

- PR #61 merged as `48cdef9dc6ee01289dd8a49f2fa54ee0d6a239b4`; recovery PR #62 merged as `91a21503cdbe4256fed82297248254547e6e71ec` after the user's separate authorization. GitHub validation/build passed on the reviewed heads. PR #62 regression: 316 passed, zero failed, one existing skip.
- PR #62 code version `2d89bf24` was verified with ingestion disabled before enabling the validation mode. The approved full-mode configuration is **`9ed7832e`, Ready at 100% traffic**. Only `INGESTION_ENABLED` changed between code and mode versions.
- Production ingestion queue, dead-letter queue, existing Worker producer/consumer bindings, five-minute repair Cron and additive migration 0004 are present. All eleven schema objects were verified. A private D1 recovery bookmark was recorded before migration; it is not committed or printed here.
- Workers Paid remains the existing $5/month plus usage subscription. Access, authorized email, encrypted provider secret and quantitative defaults were not changed. Automatic preview builds were restored enabled.

## Actual Validation

The same persistent job `b1240034-7a55-4ff2-9af8-c8b3fd63d675` retains frozen manifest hash `b326d8e9671f9f8d89d2dd1570e31d53f4a076abf50eeec474aaafe088e89f7f` and a lifetime 1,350-attempt ceiling. It was not recreated after pause or promotion.

ELV, ENPH and CRWD completed all six financial endpoints and three adjusted-price windows: **27 attempts, all checked HTTP 200**. They published financial data and consistent dividend/split-adjusted histories (2,766 / 2,766 / 1,873 sessions). The hard validation gate paused before attempt 28. Promotion to `approved-v1` and authenticated resume continued the same ledger at 27 consumed / 1,323 remaining.

Protected pause/resume preserved the preflight checkpoint. A delayed pending dispatch resumed through the repair path without a browser ingestion loop; natural outbox timing can delay resume until the next five-minute Cron. A manually delivered duplicate of already completed sequence zero did not grant another unit lease or create an additional provider request. Queue metrics showed acknowledgements, an approximately two-second observed consumer lag and zero reported retries at the validation measurement; dashboard counters are delayed. Failure/ambiguity/cancellation scenarios remained fixture tests; no live provider failures were deliberately induced.

The public Factor Research Lab calculated ELV's 100-quarter cash-flow z-score history at the frozen cutoff and displayed **zero provider calls**. Its chart, history and existing CSV link were present. Earlier disabled-mode checks confirmed anonymous public pages, protected diagnostics, unchanged four representative published histories and existing research snapshots. No broader 250-company empirical result is asserted by this interface check.

## Automatic Stop

At driver sequence 179 / engine cursor 158, PL's second adjusted-price window returned HTTP 200 but failed the existing OHLC integrity rule:

| Symbol | Fiscal/Trading Date | Adjusted Open | High | Low | Close | Volume |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| PL | 2021-06-11 | 9.95 | 9.95 | 9.95 | 9.96 | 459 |

The close exceeds the high. One of 1,150 observations in this response fails validation. This is a provider-data inconsistency, not an Access error or failed HTTP call. The original full response remains in the checked receipt. No value was corrected, rounded, removed or redownloaded. The invalid window was not published as a validated adjusted history.

The driver is **paused**, with `engine_validation_failed`; the saved engine specifies `Adjusted OHLC validation failed for PL`. Cron cannot resume a paused job. Do not repeatedly click Resume: the checked receipt would reproduce the same failure, without resolving its data definition. No additional provider requests should run before the exception-handling decision is reviewed.

Recommended recovery for discussion: retain PL's financial data and original price receipt; quarantine its unvalidated return history and exclude affected research outcomes rather than invent an OHLC repair. A reviewed, explicit checkpoint-preserving exclusion path would be needed to continue the other companies. The current code does not provide a generic skip/receipt-edit/budget-reset control. No such recovery was implemented or deployed in response to this stop.

## Consumption and Preservation

| Measure | Verified Value |
| --- | ---: |
| Existing companies reused | 100 |
| Newly completed financial companies | 16 |
| Total stored financial companies | 116 |
| New complete validated adjusted histories | 15 |
| Financial endpoint attempts | 96 |
| Adjusted-price window attempts | 47 |
| Cumulative additional attempts | **143 / 1,350** |
| Remaining authorized ceiling | **1,207** |
| Unique request keys / checked HTTP 200 | **143 / 143** |
| Retries, failed or uncertain receipts | **0** |
| Highest observed rolling-minute reservations | 40 |
| Decoded provider response bytes | 15,707,646 |

Provider activity spanned 01:27:06.192–01:32:46.294 UTC, including the three-company gate and its verification/promotion pause; this is not a sustained-throughput benchmark. The provider limiter remains 550/minute versus the user's stated 750/minute cap.

Original 100-company source totals remain exactly **49,017 rows / 59,659,920 payload bytes**, and their published results remain **9,887 rows / 37,339,205 payload bytes**. These are aggregate preservation checks, not a whole-database cryptographic comparison. Current total sources are **55,391 rows / 67,416,886 bytes**, an increase of 6,374 rows / 7,756,966 bytes. The legacy 399-attempt milestone was not restarted or charged through the new ledger.

Last engine-measured physical database size was **1,467,191,296 bytes**, versus the post-migration 1,436,303,360-byte baseline: **30,887,936 bytes growth at that measurement**. This includes receipts, financial sources/results and cache overhead; ordinary shared-cache activity is not separately attributed. It is the last bounded engine metadata reading, not an exact final disk snapshot. D1 disallows SQLite PRAGMA-based page-size introspection. Storage remains well below the 6 GB stop and current plan limit. No cleanup or restore occurred.

The 16 financial additions are ELV, ENPH, CRWD, OGE, UI, VNT, HALO, CRS, IPGP, TDG, OMC, SNDK, AAL, FTNT, JNJ and PL. All except PL have complete validated adjusted-price histories. Short history remains missing for long-horizon normalization rather than being fabricated. SNDK's two invalid/null cash-flow source identifiers remain preserved and flagged. Raw provider sector differences, including ENPH Energy versus frozen issuer Information Technology, remain recorded; frozen issuer sectors govern research classification.

## Costs, Research and Remaining Work

No subscription changed. Published Paid Queue allowances cover one million monthly operations, then $0.40/million; the completed units imply only hundreds of ordinary operations before retries and account-wide usage. Dashboard billing is delayed and actual incremental invoice cost is not yet established. The earlier 1,771-unit full-run forecast remains an estimate; no full-run throughput or CPU-cost measurement is claimed.

All 30 metrics, frozen A–F, native/NOPAT/pretax ROIC alternatives, original provider data and prior research outputs remain intact. A separate 250-company analysis plan was frozen before expanded outcomes, retaining the November 20 cutoff, previous periods, transformations, return basis and group-size/inference gates. Completed inputs were exported privately from D1 without new FMP requests. **Full 250-company coverage, six-model/standalone research, updated quintile/decile results, company sensitivity and final study CSVs remain pending recovery and successful ingestion.** The 116-company partial dataset is not mislabeled as the authorized 250-company study.

Current-member/sector survivorship, missing reporting dates, restatement vintages, short listing histories, APH CFO and XOM interest discrepancies remain unresolved. Original values and filing references are retained. The earlier examined 2021–2025 interval remains exploratory, not a new untouched holdout; no model winner or production-default change is selected.

The provisional next 250→500 milestone remains **2,250 additional one-pass attempts**, only after completing/reconciling this milestone and reviewing actual reuse and retry reserves. It has not begun and is not authorized by this report.
