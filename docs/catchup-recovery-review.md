# Catch-Up Recovery Review — December 6, 2026

Status: proposed recovery only. No production changes, provider requests, retry debits, job resumption or new allocation during investigation. No migration, new infrastructure, feature-flag expansion or subscription change is required. Recurring schedules remain disabled.

## Verified checkpoint and cause

Existing job `c8a2d19adcc51da1141da420ede0151f9a1990b232662d6047709a2718adbdcc` remains blocked at cursor 102 / 7,012, with 103 initial attempts and zero retries consumed. All 103 receipts are checked HTTP 200 with retained bodies. There are no unsettled catch-up requests. The December 4 cutoff, 7,012 initial ceiling and 141 retry reserve are unchanged: 6,909 initial plus 141 retry attempts remain. The separate December validation allocation remains 24 used / 24 initial, zero retries.

Unit 102 (the 103rd request) is BAC, prices, `historical-price-eod/dividend-adjusted`, November 13–December 4. Its saved response hash is `ab386bcdf835a060d7065bbfa3420053cda733ceee22d4506c942920189f0e50`. The response passes OHLC/session/volume checks but differs from six previously validated overlap rows (November 13, 16, 17, 18, 19 and 20). For example November 20 adjusted close is 46.76 versus 47.08 in the frozen vintage. No values were corrected or accepted. The economic cause of the adjustment is not established by this investigation.

`priceDelta` correctly returns `held / historical_adjustment_or_revision`. The failure occurs afterward in the runtime's reuse of historical-ingestion `isolationStop`: three saved exceptions (AES missing-session integrity, AME vintage change, ARMK vintage change) plus BAC become four symbols within 200 units, triggering the cluster threshold. The journal collapses that thrown exception into `maintenance_integrity_or_validation_failure`. BAC's exception was not committed because the threshold runs before publication/checkpoint advancement.

The first 102 units finalized: 99 validated current price heads and three held/quarantined datasets. No head points to held or quarantined values; database foreign keys pass. BAC's prior validated history remains through November 20. Its paid, checked response can replay without fetching again. Production physical storage is 3,420,094,464 bytes; the 6 GB safeguard is unchanged. These checks establish journal/pointer integrity, not a new economic reconciliation of every provider value.

## Proposed finite maintenance rejection policy

Reuse existing typed financial classifiers, strict price validation, immutable receipts, maintenance exception tables, checkpoint engine and publisher. Do not modify the historical-ingestion policy used by PR #74.

Distinguish normal reconciliation holds from malformed-provider evidence. Validated OHLC vintage differences and nonidentity classification changes remain rejected and dated, but do not count as a corruption cluster. This allows multiple dividend-adjustment/revision holds across an ordinary universe update without accepting any changed values. The underlying financial/price dataset rejection standards are unchanged.

Recognized isolated invalid OHLC/session/volume, prior-volume or overlap problems, future financial availability, and finite financial issuer/period/dataset classifications may still quarantine independently. They continue counting toward the existing true-anomaly cluster (four within 200 units), overall anomaly boundary and repeated-foreign-issuer detection. Unknown validation rules fail closed. Wrong-security responses, unsafe identity attribution, shared references, source/pointer/hash corruption, accounting/security/budget/storage failures remain blocking. A shared reference OHLC-vintage hold retains the existing awaiting-reference-repair stop.

Financial rejections hold the financial dataset and prevent dependent current metric/model publication; independently validated prices remain usable unless the existing profile identity rule also holds prices. Original and revised data are retained. Old valid heads remain available with their dates. No filtered financial history, alias, tolerance, rounded price or repaired provider observation is accepted.

Recognized exceptions remain in the existing maintenance exception report and retained plan/receipts. Future skipped units are identifiable through plan units and absent receipts; the unchanged baseline reconciliation CSV is not a full later-maintenance reconciliation export. A richer combined maintenance reconciliation export remains a future usability task, not a reason to issue replacement requests now.

## Recovery safeguards and operator visibility

Read-only recovery assessment verifies a settled checked response and its content hash, immutable plan binding/ceilings, receipt counts, absence of unsettled requests and foreign-key integrity. It must reproduce a recognized rejected/held outcome, not an accepted result. Shared references and new unclassified failures remain ineligible. The old generic BAC failure is eligible only because stored replay proves the recognized isolated hold; no ticker-specific condition is used.

Protected server resume repeats the assessment for a blocked job. The dashboard shows ticker, endpoint, validation rule and required action, enabling Resume only for verified recoverable blocks. Typed future systemic/shared stops retain sanitized context in the existing audit table; unknown exception messages and response bodies are not logged. Resumption clears the obsolete error, preserving all budgets, plan and receipts.

Offline rehearsal using the actual retained BAC, reference and receipt inputs advanced the local copy from cursor 102 to 103 with zero requests, unchanged receipts/validated BAC prices and zero retry debits. BAC's new data was held. This is an offline rehearsal; production remains blocked at 102.

## Deployment and subsequent operator procedure — separate approval required

1. Review the PR and successful checks. Do not merge or deploy under this preparation assignment.
2. After separate rollout approval, deploy only the reviewed patch; no migration is needed. Preserve runtime flags and the existing approved plan hash. Verify public research, protected Data Management, disabled recurring schedules and the original job/accounting.
3. Operator opens `https://market-analysis.philargue.workers.dev/diagnostics/data-management`, clicks Read Saved Status and selects the existing catch-up job above. Confirm 103 initial / zero retry use and the December 4 cutoff.
4. Verify the BAC row shows `historical_adjustment_or_revision` and a stored-response recovery action. Click Resume Selected Job and confirm once. Do not click Start Approved Catch-Up, create a replacement or reset accounting.
5. The queued BAC replay costs zero provider attempts, records its hold and checkpoints to 103. Later unrelated units resume normal approved consumption independently of the browser. Keep the saved job ID; read status at sensible intervals rather than continuously monitoring. If Resume is disabled or critical errors appear, stop and report the displayed details.

No review-only control enables recurring maintenance or increases the 7,153 ceiling. The retry reserve is not used to resolve data-quality holds. Collective post-ingestion reconciliation of retained vintage/identity exceptions may need separately approved provider retrieval; this PR does not do that work.

## Remaining limitations

Internally consistent widespread price-vintage changes cannot be economically attributed to corporate actions versus provider revisions from OHLC alone. They remain held rather than published, with the previous valid vintage visibly dated. Malformed-data clusters and repeated foreign issuer identifiers still block. Some legacy blocked failures have no structured original context and remain ineligible for generic replay. The older price-chain design and historical research's membership/restatement limitations are unchanged. No full-universe empirical study or scheduled maintenance runs during this assignment.
