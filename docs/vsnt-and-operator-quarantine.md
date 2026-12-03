# VSNT Review and Reusable Financial Dataset Quarantine

## Verified Production Outcome — December 2, 2026 Pacific

The authorized implementation deployed through PRs #69/#70. The reusable protected workflow rejected VSNT financials at the unchanged 1,915 counter and later rejected VNOM financials at the unchanged 2,199 counter without a second ticker-specific patch. Both approvals retained exact original receipts and clean accepted-source state, used trusted identity, recorded an auditable filing-supported decision and left the same job paused until explicit Resume. Independent VSNT and VNOM adjusted prices passed separately. The same job then completed all 500 slots/coverage partitions at **2,238/2,250 attempts**, with 496 complete financial datasets, 499 validated stock histories and 495 intersections. [Full verified completion](fundamental-500-completion.md) and [VNOM evidence](vnom-operator-quarantine.md) supersede preparation/projection status below.

Recovery commit `34ded7157ae300cb2a201ead9c92905eb1e69058` passed exact-main verification and Workers Build checks. Code version `56df9ebd`, enabled configuration `e4bc4b8e`, was verified Ready at 100% before resumption. The D1 prefix correction passed 31 targeted tests after the 348-pass full regression. No migration, infrastructure, credentials, Access policy or quantitative defaults changed. Earlier PL/PEG/SAIL exclusions and original research snapshots remain intact.

Operational lesson from this rollout: reload the Cloudflare Settings page after the verified build completes before a configuration-only edit, and verify both the resulting code provenance and read-only runtime status. A stale page created a configuration based on the earlier code; this was caught and corrected before Resume or provider calls. Do not assume switching the active deployment also changes the source used by a later settings edit. Never compensate by weakening authentication or bypassing a failed status check.

December 1, 2026 Pacific. This document describes the targeted recovery implementation and its production runbook. Deployment and VSNT disposition require successful final tests and the already authorized rollout; preparation does not itself change production data.

## VSNT Evidence and Disposition

The existing job `fefb8a2b-2eff-4298-bdec-a96bcf9eb4a6` was rechecked paused at sequence 2,172: 463 processed slots, 461 financial datasets, 462 validated stock histories, 460 intersections, 1,915/2,250 attempts and zero unsettled receipts. Last checkpoint: December 1, 16:07:02 Pacific. No new investigation FMP requests were made.

VSNT's frozen identity and accepted profile are CIK **2067876**. Its saved `fmp/stable/income-statement` receipt has nine observations. Three report **831114**, dated June 30, 2024, March 31, 2025 and June 30, 2025. The [SEC filing index for 831114](https://www.sec.gov/Archives/edgar/data/831114/000139834426017601/0001398344-26-017601-index.htm) identifies RBB Fund, Inc.; it does not establish a Versant predecessor or valid issuer alias. Six other rows report the expected identity. Both VSNT profile and income responses remain checked HTTP 200, ordinal one. No VSNT statement/result has been accepted; its inner cursor is one and lease is released.

The [Versant 2025 10-K](https://www.sec.gov/Archives/edgar/data/2067876/000206787626000010/vsnt-20251231.htm), Note 1 and Basis of Presentation, describes the January 2, 2026 separation from Comcast. Pre-separation financials are carve-out accounts derived from Comcast records with allocations, rather than actual historical standalone costs/capital structure. Comcast's historic third-party debt/interest was generally not attributed; new Versant debt materially changes that boundary. This is relevant to ROIC and interest-burden comparability and does not by itself prove every provider dollar value wrong.

The source also has fiscal-end-midnight availability fields and a period date of December 4, 2025 requiring reconciliation. We have not silently relabeled that date or corrected identifiers/amounts. Current evidence is insufficient to accept the entire mixed-attribution series as a reproducible research input. The authorized disposition is **reject/quarantine the entire financial dataset**, preserving its profile and original response/receipts, without a CIK alias or filtered subset.

The same filing identifies December 15, 2025 as the start of when-issued trading in the current Class A security and January 5, 2026 as regular-way trading. The operator's reviewed earliest boundary is December 15, 2025, with that distinction retained. Current-security price identity, OHLC integrity, complete sessions and adjustment consistency must still pass independently. Any earlier history is rejected through the existing price-quarantine mechanism, never trimmed or spliced to Comcast shares. Financial quarantine cannot make prices automatically eligible.

## Generalized Rejection-Only Workflow

No ticker-specific VSNT acceptance or quarantine rule is added. The protected Diagnostics status offers a saved-review candidate only for an isolated **income-statement identity conflict at financial stage one** where:

- The immutable registered milestone, job ID, manifest, engine sequence and cursor agree; the job is paused for engine validation, with no lease or other active job.
- The exact response has a checked HTTP-200 receipt, valid symbol/date/issuer fields, at least one expected issuer and no more than two conflicting issuers. Missing/malformed/all-wrong identifiers and other stages are not covered.
- The profile matches the frozen company. No statement/result has been accepted, and the inner financial cursor remains one with no completion or active lease.
- All provider attempts are settled and counted within the unchanged registered ceiling. The operator cannot refund attempts or change the universe/checkpoint/budget.
- There are fewer than five financial quarantines including legacy cases, and the foreign issuer has not already appeared in another company's financial quarantine. These conservative breadth/repetition limits trigger systemic review, not an override.

The operator reviews projected dates/IDs and the exact receipt fingerprint, supplies a bounded explanation and SEC filing reference, explicitly confirms rejection, and clicks **Approve Financial Quarantine**. An optional reviewed trading boundary can only reject earlier price observations. It cannot repair or accept them.

Native Cloudflare Access identity and existing same-origin JSON POST guards protect `/diagnostics/ingestion-quarantine`. The action is quarantine-only. The authenticated configured operator identity is supplied server-side, never taken from a request body. The new route has a 1,024-character confirmation limit; all existing routes retain their prior limits. Provider URLs, tokens, cookies and raw credential-bearing errors are not logged.

A D1 atomic batch appends an immutable application-level audit record and scope/canonical deny markers using the existing cache table. Conditional writes recheck the exact paused job, engine payload, receipt, source/result absence, inner cursor and profile. Stale responses/checkpoints are rejected. Duplicate approval is idempotent. Partial database-write failures roll back the whole batch. Original provider observations and receipts are never updated. No additional migration or infrastructure is required.

The audit records operator, timestamp, reason, filing reference, job/manifest/sequence/cursor, endpoint, conflicting IDs, affected dates and receipt SHA-256. Diagnostics shows the decision and pending exclusion before Resume. The job **remains paused** after approval; a separate native **Resume Server Job** operation continues the same checkpoint. Known saved work is skipped without another provider request; remaining financial requests for that rejected dataset are not reserved. Existing PL/PEG/SAIL markers are preserved.

The generic deny reader supports future registered-company exclusions without editing a ticker map. Public calculations still use their existing company catalog; this does not expand it. Offline coverage/FuMo/factor engines consume the consolidated financial quarantine register and cannot use those statements. Validated prices remain independent. Previously published research snapshots are preserved rather than silently rewritten.

## Limits

This is not an unrestricted validation override or a source-repair tool. It cannot approve an alias, edit a value, remove a quarantine, reset a budget, override a failed benchmark/security check or quarantine previously accepted financial records. Later-stage conflicts, malformed identities, missing issuer scope, active/unsettled work, conflicting canonical decisions and systemic patterns remain global stops needing separate review. Existing reviewed price-integrity automatic quarantines and legacy exact-case financial rejection rules remain unchanged. Application-level append-only decisions are not a claim of tamper-proof storage against an administrator with direct database privileges.

## Authorized Rollout and Recovery

1. Pass targeted and full fixture regression and a dry-run Worker build; review the exact published diff. Publish with automatic preview builds temporarily paused and restore the original setting immediately, including failure paths.
2. Capture a read-only D1 recovery point and before hashes of VSNT/SAIL receipts, legacy quarantines and prior calculation samples. Deploy with ingestion disabled. Apply no migration, security-policy change or new infrastructure.
3. Verify deployed revision, public research, protected Diagnostics, unchanged defaults/prior results, exact paused 1,915 counter and new saved-review form. Review and approve VSNT financial rejection with the cited filing and December 15, 2025 boundary. Verify original receipts, deny markers, audit identity and unchanged job/budget.
4. Enable the existing 500 flag and select **500 Companies — 2,250 Additional Attempts**. Read status, then **Resume Server Job** for the saved ID only; do not Create Approved Job. Preserve all earlier receipts/checkpoints.
5. With four unfetched VSNT financial endpoints skipped, projected remaining work is 36 ordinary companies × 9 plus three VSNT price windows = **327 fresh attempts**. Projected cumulative consumption is **2,242**, leaving eight unused. These are projections; the ceiling remains 2,250 inclusive of any authorized retry, and no prior milestone allocations transfer.
6. Continue only safely isolated, reviewed cases. Stop for systemic, security, database, uncertain-response or budget failures. On completion, verify all 500 slots and consolidated coverage, export stored inputs read-only, then run the existing frozen coverage and empirical scripts. Do not fetch FMP for research, alter Models A–F/defaults, overwrite historical snapshots or initiate the final universe/valuation expansion.

Rollback: disable new work, retain any in-flight receipt/checkpoint and inspect the saved state. An older Worker can read existing data, but does not understand a new operator's canonical deny pointer; do not roll back to a reader that could expose an excluded company. Never remove an audit/deny marker or restore the full database over accepted later data as a routine rollback. Preserve quarantine exclusions in any recovery release.

## Final Local Validation

Full suite: **348 passed, zero failed, one existing skip** (349 total). Worker dry-run: **727.04 KiB / 178.65 KiB gzip**. Fixtures cover native authentication/origin/confirmation, caller rejection of acceptance/override actions, exact-response fingerprints, clean-source prerequisites, stale checkpoints, unsettled/budget/active-job stops, repeated-issuer/breadth limits, database rollback, duplicate decisions, immutable receipt/budget preservation, source/research exclusion, zero-call continuation and non-trimming price boundaries. Existing pilot read-only fixtures now include the already deployed cache table or its read-only lookup; production does not create it at runtime. No production migration or additional provider call was used for testing.

## D1 Integration Correction

PR #69 deployed commit `c398aeb5353e6bd1a12f94a486192b35ac6a5ea7`, code version `169ec4b3-d2b4-4a57-9f42-49c61e315209`, with ingestion disabled. Public pages and unchanged APH/AAPL/MSFT/XOM calculations passed. The initial status read then exposed D1's [50-byte LIKE/GLOB pattern limit](https://developers.cloudflare.com/d1/platform/limits/), which desktop SQLite does not share. No quarantine decision, provider call or resume occurred. The narrow correction lists audit records with an indexed primary-key prefix range; the replacement read-only production query passed (one row read, zero writes). A regression now emulates the D1 limit and verifies scope isolation. No migration, infrastructure or security change is required for this correction.
