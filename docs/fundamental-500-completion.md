# 500-Company Expansion: Verified Completion

Verified December 2, 2026 Pacific. The original job `fefb8a2b-2eff-4298-bdec-a96bcf9eb4a6` completed all 500 frozen company slots and coverage partitions at sequence 3,041. Final checkpoint: **2026-12-02T16:11:05.047Z / 08:11:05 Pacific**. Manifest SHA-256: `beb5072329b033f1ca397b19f2196155d39f53a074219048076f397948b925a4`. No replacement job, budget reset, source correction or universe expansion occurred.

## Verified Dataset Coverage

| Measure | Count |
| --- | ---: |
| Processed company slots / saved profiles | 500 |
| Complete financial datasets | 496 |
| Validated individual stock adjusted-price histories | 499 |
| Companies with both datasets | 495 |
| Shared reference histories | 12 |
| Coverage partitions | 500 |
| Quarantined financial datasets | 4: PEG, SAIL, VSNT, VNOM |
| Quarantined price datasets | 1: PL |

These measures are distinct from metric eligibility, sufficient normalization history or eligible forward outcomes. The milestone added 247 complete financial datasets and 250 validated stock histories while reusing the original 250-company checkpoint. The financial-sector company remains subject to the existing operating-capital research exclusion. Historical eligibility and model-specific/matched cohorts are reported separately in the research exports.

## Provider and Database Reconciliation

Actual attempts: **1,488 financial + 750 adjusted-price windows = 2,238**, within the original **2,250** ceiling. All 2,238 request keys are distinct, ordinal one, checked and settled. There are no unfinished outbox rows. Four unfetched financial endpoints were skipped for each of SAIL, VSNT and VNOM, accounting for the 12 unused attempts. No consumed attempt was refunded and no earlier allocation transferred. Investigation, quarantine approval and research export made no FMP requests.

This observed ledger does not establish exactly-once external provider execution. An interruption between an external response and its durable receipt can still be ambiguous; the unchanged engine conservatively consumes the reserved attempt and pauses rather than automatically replaying it.

Receipt-recorded response volume was **262,512,638 bytes** (about 0.263 GB of decoded payload). This is not an assertion about FMP's billed/compressed bandwidth metric or account-wide monthly consumption.

| Stored Measure | Before | After | Growth |
| --- | ---: | ---: | ---: |
| Financial source rows | 114,183 | 223,891 | 109,708 |
| Financial source JSON bytes | 138,775,304 | 271,854,517 | 133,079,213 |
| Physical database bytes, post-migration baseline/final check | 1,753,939,968 | 2,292,412,416 | 538,472,448 |

The engine's later preflight baseline was 1,753,997,312 physical bytes; growth from that baseline is 538,415,104 bytes. Both measurements include indexes, receipts, prices, results, coverage and shared-cache effects rather than only raw statements. The database remains below its unchanged 6 GB ingestion safety stop and Paid D1's 10 GB database limit.

The original 250-company totals remain **114,183 source rows / 138,775,304 source bytes** and **23,037 result rows / 88,278,495 result bytes**. These are aggregate preservation checks, not cryptographic proof of every preexisting row. The separately checked APH/AAPL/MSFT/XOM histories were numerically unchanged. Original SAIL/VSNT/VNOM responses and earlier quarantine payloads were preserved. The final foreign-key check returned zero violations.

## Recovery Releases and Exceptions

The targeted SAIL recovery was deployed in [PR #68](https://github.com/MrArgue/Market-Analysis/pull/68). The reusable rejection-only operator workflow was deployed through [PR #69](https://github.com/MrArgue/Market-Analysis/pull/69) and the narrow D1 indexed-prefix correction in [PR #70](https://github.com/MrArgue/Market-Analysis/pull/70). Recovery source commit: `34ded7157ae300cb2a201ead9c92905eb1e69058`; code build `56df9ebd`; enabled production configuration `e4bc4b8e`, 100% Ready. Exact-main verification and Workers Build checks succeeded. The final prefix regression passed 31 tests; the preceding full suite passed 348 with one existing skip. No migration, infrastructure or Access-policy change was required for these recovery releases.

| Security | Rejected Dataset | Unresolved Reason | Independent Dataset |
| --- | --- | --- | --- |
| PL | Adjusted prices | June 11, 2021 adjusted close 9.96 exceeds high 9.95 | Financial data retained |
| PEG | Financial statements | Parent/subsidiary issuer reporting scope | Validated prices retained |
| SAIL | Financial statements | Unreconciled predecessor/successor history and availability | 446 validated price observations, February 13, 2025 onward |
| VSNT | Financial statements | Unrelated RBB Fund issuer identifiers, carve-out scope and availability | 236 validated observations from December 15, 2025 when-issued trading |
| VNOM | Financial statements | Unreconciled former/current issuer scope and inconsistent dates | 2,766 validated observations from November 20, 2015 |

All listed price series end November 20, 2026. Prices passing structural checks do not make rejected financial statements eligible. Original values remain available for later reconciliation, not silently repaired. See [VSNT/operator safeguards](vsnt-and-operator-quarantine.md), [VNOM review](vnom-operator-quarantine.md) and the consolidated dataset-exception export accompanying the research results.

## Operational Independence and Cost

Cloudflare performed provider requests, validation, source writes, budget accounting, checkpointing and subsequent queue dispatches. Healthy ingestion continued independently of the browser and Codex; the stops were explicit data-quality reviews. Trusted operator actions are still required to create/manage a job or approve a supported exclusion. Public research requests cannot initiate ingestion. The original intermittent native Access-context limitation is not claimed resolved by this recovery; no policy was weakened.

The journal records 3,041 completed work units and four inter-checkpoint gaps exceeding one minute. Summing shorter gaps gives about **106.7 minutes** of processing intervals, an operational approximation rather than CPU billing. The overall elapsed period includes long review/usage interruptions. The queue dashboard's displayed 24-hour snapshot showed about 1.8 seconds consumer lag, one in-flight message and zero retries; those period-wide metrics are not an exact job-only invoice. Maximum observed attempts in a fixed calendar minute was 37, well below the unchanged application allowance of 550/minute and the user's stated FMP cap of 750/minute.

Approximately 9,123 ordinary queue operations would correspond to three operations per completed unit; duplicate deliveries, repairs and surrounding traffic can change billing. [Queues pricing](https://developers.cloudflare.com/queues/platform/pricing/) includes one million monthly operations on Workers Paid, then $0.40/million: this workload would be roughly $0.0037 if entirely above the allowance. The two existing queues incur no new resource provisioning. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) includes 5 GB shared storage and 50 million monthly writes; incremental 0.538 GB would cost about $0.40/month only if above the shared storage allowance. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) includes monthly requests/CPU within the existing $5 plan. Actual account-wide overage and invoice amounts were not inferred from these estimates. No subscription changed.

Broader empirical calculations and versioned publication still run locally using the established Node research engine and read-only exported inputs. Codex is not mathematically required to run those commands, but this is not yet a scheduled Cloudflare research-refresh service. Earlier pilot/50/100/250 studies and frozen A–F/defaults remain preserved.

## Requirements for the Final Proxy Universe — Not Initiated

The frozen IWB proxy contains **1,011 economic companies**, not exactly 1,000. After 500, the remaining 511 representatives require at most **3,066 financial + 1,533 price = 4,599 one-pass attempts**, before reuse, new exceptions, maintenance or a separately approved retry reserve. The 12 unused attempts here do not transfer. A 1,000-company intermediate stop would require 4,500; the final eleven add 99. No new scope, plan file, ingestion job or provider request was created for that future stage.

Measured physical growth suggests about another 1.10 GB, or roughly 3.39 GB total, if per-company storage remained similar. History depth, revisions, cache duplication and financial-sector records can differ; recheck headroom and retain a recovery checkpoint before approval. Budget, immutable manifest, registered feature controls and the ingestion-table ceiling constraints require a separately reviewed rollout, likely another data-preserving control-table migration. Review the generalized quarantine's existing breadth/stage limits rather than silently bypassing them. Retain sector-appropriate exclusions for banks/insurers; larger membership does not validate industrial ROIC for financial firms.

The generalized financial-rejection control requires systemic review once five financial exclusions already exist, including legacy cases, or when foreign issuers recur across different companies. There are currently four financial exclusions; PL is a separate price exclusion. Review how these safeguards apply to the expanded cohort before authorizing another milestone. This completion does not raise the cap, accept aliases or authorize an unrestricted override.

The private 500-company research input is 475,036,340 bytes. Full-universe offline research should use partitioned/streamed inputs and outputs rather than assuming a larger monolithic JSON file fits Node/V8's string and memory limits. The 500 run already uses incremental output serialization for large standalone reports; its scientific calculations and parameters are unchanged. This is a separate requirement from Cloudflare's bounded per-company ingestion and does not justify rebuilding the source retrieval engine.

Historical membership, delistings, classifications, original financial vintages, publication-date quality and source discrepancies remain limitations. This is a current-member exploratory database, not formal point-in-time validation. No winning methodology, broad valuation ingestion, subscription change or final-universe ingestion is selected or initiated.
