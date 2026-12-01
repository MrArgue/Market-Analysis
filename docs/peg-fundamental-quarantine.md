# PEG: Parent/Subsidiary Financial-Dataset Quarantine

The saved job paused at sequence 1312, PEG income stage, **1,162/1,350 attempts**. There were **229 completed financial datasets**, 230 profile records and 228 validated stock histories; PL remained price-quarantined. PEG's 120-row income response was checked/saved but not inserted into statement tables. Its September 30, 2026 row reports CIK **81033**, while the frozen company/profile expects **788784**; the other 119 rows report the parent ID. No new FMP request was made during investigation.

[SEC's joint filing index](https://www.sec.gov/Archives/edgar/data/81033/000119312526443789/0001193125-26-443789-index.htm) lists Public Service Electric & Gas Company (81033) and Public Service Enterprise Group Incorporated (788784) as distinct registrants. The [annual-report cover](https://www.sec.gov/Archives/edgar/data/788784/000119312526104312/d114153dars.pdf) identifies the utility's shares as held by the parent. A shared filing and parent/subsidiary relationship are **not** a successor-issuer identity bridge. PEG is therefore not added to the AU/XOM identity registry.

This may be a metadata error caused by the joint filing; it does not by itself prove the reported amounts belong to the subsidiary. Until reporting scope is verified, accepting the record as parent consolidated data would be unjustified. Original amounts and CIKs remain unchanged in the provider receipt.

## Narrow Rejection Policy

The reviewed case can only **reject/quarantine**, never accept or relabel, this source: PEG / parent 788784 / income-statement / conflicting subsidiary 81033 / September 30, 2026. Every response symbol must remain PEG, and every other identifier must match the parent. Any third ID, different conflicting date, different endpoint or different ticker retains the ordinary global identity stop. Profile/lease/origin/security checks remain unchanged. This is a fixed case in the existing 250-company engine, not a public configurable skip list or generic identity waiver.

The entire fundamental dataset is quarantined; no part of the income response is inserted, and remaining financial endpoints/publication are skipped without provider calls. The parent profile remains, and its independent adjusted-price dataset must still pass normal validation. Previously published/stored financial sources cannot be quarantined through this path: their presence triggers global review instead. Existing private checked responses remain available for audit. PL's separate price quarantine is unchanged.

Records use the existing durable cache under `fundamental-milestone-250-queue-v1:quarantine:fundamentals:PEG`; no migration or new resource is required. Marker persistence precedes cursor advancement, identity is checked on replay, and write/checkpoint interruptions reuse checked receipts. Consumed attempts are neither refunded nor reset. With only PL and PEG exceptions, the one-pass forecast becomes **1,345 attempts**, still inside the original 1,350 ceiling; skipped windows/endpoints were never reserved.

Protected Diagnostics distinguishes completed financial datasets from processed company slots and displays the financial quarantine's source, fiscal date, rule, expected/reported IDs, unresolved status and reason. The job may complete the 250 frozen company slots with **249 completed fundamental datasets** and separately counted validated prices; it must not claim 250 healthy fundamental datasets.

## Research Protection and Recovery

Public PEG Fundamental Momentum and factor calculations return an explicit quarantine error, with no ingestion side effect. Both research engines and the 30-metric coverage runner remove quarantined financial inputs even if accidentally supplied in prepared data. PEG remains in the frozen sample and coverage reports with missing metrics/scores and an explicit exclusion reason. Valid parent prices can remain available for price-only uses; they do not make PEG eligible for fundamental-dependent studies. Original pilot/50/100 research and quantitative defaults remain unchanged.

Deploy reviewed code disabled, verify the same paused ledger, then use `validation-27` to replay the checked income receipt, persist the quarantine and skip its remaining financial stages. That mode must stop before requesting PEG prices or another company's new data, keeping consumption at **1,162**. Verify zero inserted PEG source/result rows, unchanged receipt and explicit public calculation block. Restore approved mode and resume the same job only after those checks.

Tests cover exact-case rejection, refusal to alias parent/subsidiary, unknown-ID/date/endpoint global stops, full continued fixture processing, source receipt preservation, no publication of quarantined values, public calculation blocks, research input exclusion, interruption after marker commit, marker-write failure, existing-source conflicts and conservative budget accounting. No live requests are induced to reproduce fixture faults.

Resolution remains pending provider clarification or filing-based value-by-value reconciliation. There is no automatic quarantine-release, source overwrite or generic budget-reset control. Future update jobs must carry forward unresolved quarantines until a reviewed reconciliation explicitly resolves them.
