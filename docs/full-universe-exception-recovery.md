# Full-Universe Recovery and Nonblocking Dataset Rejection

**Historical PR #73 boundary:** its income-only, pre-acceptance rule is superseded for subsequent full-universe processing by the [standing quarantine policy](standing-ingestion-quarantine-policy.md). The CAI evidence, original accounting and published recovery below remain unchanged.

December 2, 2026 Pacific (checkpoint December 3 UTC). No migration, new infrastructure, provider-budget increase, identity alias or quantitative-methodology change is required. The existing job must remain paused until the operator chooses Resume.

## CAI Investigation

Job `b7235ce1-8967-4af9-a6e0-f44c6768755e`, scope `fundamental-milestone-full-queue-v1`, sequence 303, engine cursor 221: CAI financial stage 1, `fmp/stable/income-statement`, key `financial:CAI:income-statement`. The HTTP-200 checked response has 13 observations: 11 dated March 2024–September 2026 identify CIK 2019410; June/September 2021 identify CIK 1388430. The profile matches frozen Caris CIK 2019410. No CAI statements or calculated results have been accepted; its inner cursor is 1, incomplete, with no lease. The original response remains in the checked receipt.

The entities are different issuers sharing a reused ticker, not an approved predecessor/successor bridge. [Caris' 2026 10-Q](https://www.sec.gov/Archives/edgar/data/2019410/000201941026000069/cai-20260930.htm) identifies Caris and CAI; [its 2025 10-K](https://www.sec.gov/Archives/edgar/data/2019410/000201941026000016/cai-20251231.htm) describes the 2025 IPO. [CAI International's termination filing](https://www.sec.gov/Archives/edgar/data/1388430/000114036121040190/brhc10031371_1512b.htm) identifies the old container-leasing issuer and November 2021 acquisition. FMP's mixed response is a provider attribution problem. Reject the entire financial dataset; do not filter the two records and publish the rest as a reconciled series. No source value is corrected, rounded or overwritten.

## Accounting and Recovery Boundary

Verified saved progress: 522 slots, 518 financial datasets, 521 validated stock histories, 517 intersections. Twenty-two new complete companies × nine attempts = 198; CAI profile plus income = two; total **200 initial attempts**, all checked and distinct, **zero retries / zero unsettled receipts**. Initial ceiling remains 4,599, leaving **4,399 initial** plus **92 retry** attempts, **4,491 total remaining** under the immutable 4,691 ceiling. Prior 250/500 ledgers stay separate.

CAI's balance, cash, metrics and earnings requests are unfetched and will be intentionally skipped after rejection. They are recorded as at least four additional retrievals for a later separately approved reconciliation, not charged now or taken from the temporary-failure reserve. Its three adjusted-price windows remain independently pending. Nominal remaining first-pass work is 4,395 requests if no other dataset is excluded. Exact future consumption can be lower through reuse or exclusions; no budget reset or replacement job is permitted.

Deployment itself does not resume, consume the receipt, quarantine CAI or dispatch work. On the user's Resume, the same saved stage replays the checked income response without another provider request, then commits the automatic rejection and skips the four unfetched financial endpoints. Independent price validation and unrelated companies continue. The existing five quarantines remain intact.

## Targeted Existing-Engine Changes

Automatic rejection is enabled only for the existing full-universe server scope, without changing its frozen manifest hash or old milestone behavior. Recognized financial isolation requires:

- Income stage 1, a verified current profile, no accepted source/result rows and an incomplete inner cursor at 1.
- A nonempty bounded response, exact security symbol, valid dates and issuer IDs, the frozen issuer present, and one or two foreign identifiers.
- An exact checked HTTP-200 saved receipt, matching live job/scope/hash/sequence/lease, settled receipt ledger equal to consumed attempts, and existing immutable budgets.
- No repeated foreign issuer across affected companies, no failure cluster, no prior marker conflict and no systemic exception ceiling breach.

This rejects all financial observations for that security. It never maps aliases, accepts a filtered series, releases an exclusion or ignores validation. One atomic D1 batch writes an immutable policy audit, scoped marker and canonical research deny marker. Source responses and request receipts are untouched. Failure before commit globally pauses; interruption after commit recovers from the marker before any refetch. Public research cannot invoke this mechanism. The existing Access/same-origin controls and operator rejection workflow remain.

Recognized price failures continue using existing OHLC, session, empty-history and listing-scope rejection rules. References and existing validated histories cannot be automatically replaced/quarantined. For a new mixed-issuer financial rejection, adjusted observations must additionally belong to that security's saved current calendar; uncertain extra history is quarantined rather than accepted as a verified listing lineage. This is conservative technical validation, not a claim that the cached calendar is an authoritative corporate-history source. Volume warnings retain their existing observation-level treatment.

Full-scope isolation replaces the old fixed small-pilot thresholds with a reviewed combined ceiling of **ceil(2% × 1,011) = 21 datasets, including the five inherited exclusions**. A fourth failure within the preceding 200 work units (approximately 20 company slots) pauses for cluster review. Repeated foreign issuers across companies pause immediately. These are operational corruption alarms, not optimized research parameters. Other scopes retain their existing thresholds. No automatic mechanism promises uninterrupted completion for unclassified failures.

All-wrong, absent/malformed income identities, unsupported financial stages, already accepted financial rows, changed receipts, missing leases, unsettled/ambiguous requests, accounting discrepancies, budget failures, database failures and unexpected security/reference failures remain job-level stops. No unrestricted override or additional retry permission is introduced.

## Consolidated Reconciliation Report

Protected Read Server Job Status returns `datasetReconciliation`; **Download Dataset Reconciliation CSV** exports the saved response locally, without any provider request. It includes every retained quarantine and the current blocked failure, with company/dataset/source/rule/IDs/dates/status, checked response keys, other receipt states, retrieved-but-excluded responses, unfetched/skipped keys, minimum additional retrievals, independently validated counterpart dataset and evidence hash/policy. The current blocked response is labelled pending recovery, not falsely reported already quarantined.

Profile retrieval is distinguished from rejected financial statements. A checked provider response means successfully retained, not validated research data. An unfetched endpoint is not falsely reported retrieved. Additional corrected-provider retrieval is explicitly undetermined until stored-data reconciliation; the minimum counts only missing endpoints/windows. Historical cohorts lacking receipt-level evidence remain labelled by their existing source job and metadata rather than invented source values. Financial/price counterparts remain independently usable only after their own validation. Current data-quality/metric/history requirements still determine actual research eligibility.

The report intentionally covers affected datasets, not a new full-universe empirical study. CAI cannot contribute fundamental metrics or dependent return studies while its canonical financial deny marker is active. Future reconciliation needs explicit source/identity review; it cannot silently release the marker or overwrite originals. Any additional requests require a separately approved budget and may not repeatedly consume the temporary-failure retry reserve.

## Operator Resumption

Open https://market-analysis.philargue.workers.dev/diagnostics, select **Full Frozen Universe — 1,011 Companies (4,599 + 92 Review Ceiling)** and click **Read Server Job Status**. Verify the same job ID, paused state, 200 initial / zero retry attempts, 4,491 total remaining and original 4,691 ceiling. Download the reconciliation CSV if desired. Leave **Authorize one retry of a known failed HTTP request** unchecked: CAI's saved response is checked, not a temporary HTTP failure. Click **Resume Server Job** once. No new Creation Key, bookmark or replacement job is needed.

If the acknowledgement is interrupted, read saved status before another action. Cloudflare continues independently. A later critical failure should be reported in a separate task with ticker, endpoint, rule, checkpoint and attempt counts. Completion is ready with 1,011 processed slots and settled accounting, with financial/price/research eligibility reported separately; unresolved quarantines may remain. Codex will not monitor ingestion after delivery. No new research, valuation, historical membership ingestion or maintenance schedule is part of this recovery.
