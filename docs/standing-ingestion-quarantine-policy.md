# Standing Ingestion Quarantine Policy

December 3, 2026 Pacific. This supersedes the narrow PR #73 rejection boundary for the existing full-universe server job. It extends the current engine and atomic D1-cache audit/deny markers; no migration, new infrastructure, request budget, identity alias or quantitative-methodology change is required. The job must remain paused until the operator resumes it.

## Current VYLR Failure and PR #73 Boundary

The saved job is `b7235ce1-8967-4af9-a6e0-f44c6768755e`, paused at sequence **2,172**, work cursor **2,090**, financial stage **0** (`fmp/stable/profile`, key `financial:VYLR:profile`). The exact-symbol HTTP-200 checked profile reports **CIK 2128626**, Vylor Inc., while the frozen universe expects **2012866**. No company profile, financial statements or published results were accepted for VYLR. Its inner cursor is zero with no active lease.

[Vylor's SEC cover](https://www.sec.gov/Archives/edgar/data/2128626/000119312526417085/R1.htm) and [prospectus](https://www.sec.gov/Archives/edgar/data/2128626/000119312526458647/d182384ds3asr.htm) identify CIK 2128626, the October 2026 separation from Corteva and the VYLR listing. This supports the reported current identity; it does **not** establish why the frozen record contains 2012866 or authorize treating those identifiers as aliases. Preserve both and reconcile the frozen identity collectively later. Do not silently correct the manifest, sector or provider response.

PR #73 automated only a mixed-issuer **income** response after an already matching profile, with no accepted financial rows. It required the frozen ID to appear in that response, bounded foreign IDs, and a clean stage-1 checkpoint. It also retained strict price rejection, systemic ceilings, atomic audits and the protected reconciliation CSV. Profile mismatches, wholly foreign responses and later-stage conflicts fell outside its automatic rule and paused globally. VYLR is therefore an implementation-boundary stop, not evidence of an accounting, security or budget failure. Since no VYLR dataset was accepted, both financial admission and unvalidated prices can be rejected safely without mapping the conflicting identity.

## Saved Accounting

Verified: **709 slots, 704 complete financial datasets, 708 stock histories, 703 intersections; 1,878 initial attempts, zero retries; six retained quarantines** (including CAI financials). All receipts are checked, with no unsettled requests. The prior 500 and 250 ledgers remain separate.

208 newly completed ordinary companies × nine requests = 1,872; CAI used five after its four financial skips; VYLR used one profile request: **1,878**. There are **2,721 initial + 92 retry = 2,813 total attempts remaining**, under unchanged 4,599/92/4,691 ceilings. VYLR has five unfetched financial endpoints and three unrequested price windows. These eight requests are intentionally skipped/held, not charged or consumed from the retry reserve. Conditional on no further exceptions/reuse, 301 untouched companies require 2,709 first-pass requests; existing skipped work remains unspent, never transferred into another budget.

Deployment makes no provider request and does not resume or mutate the saved checkpoint. On operator Resume, the same checked profile replays without transmission. It commits a financial denial and linked price hold atomically, then skips the corresponding work. Existing data, including prior quarantines, remains unchanged.

## Finite Rejection Matrix

| Recognized Failure | Automatic Disposition | Admission Safeguards |
| --- | --- | --- |
| Exact-symbol profile has a valid but conflicting issuer ID | Quarantine financial dataset; hold unvalidated adjusted prices | One profile record; no accepted company/source/results/adjusted history; exact checked receipt, stage zero and live lease |
| Mixed current/foreign or wholly foreign financial issuer IDs | Reject entire financial dataset at income, balance, cash, metrics or earnings stage | Matching checked profile, supported fixed endpoint, bounded rows and foreign IDs; preserve original and partial rows; no alias or subset acceptance |
| Predecessor/successor or parent/subsidiary shapes with unresolved issuer scope | Same whole-financial-dataset rejection | No assumption about economic/accounting continuity; unresolved scope, not automatic relationship recognition |
| Empty required financial history, malformed records, invalid quarterly period/date, or unverifiable required income issuer evidence | Reject financial dataset | Same source/receipt/lease gates; optional absent issuer fields on other endpoints and legitimate metric gaps retain established behavior |
| Existing recognized OHLC, session, listing-scope or empty adjusted-history failures | Quarantine price dataset, retaining validated financial data | Strict existing price rules; shared references and already validated histories cannot be silently replaced |

For financial-stage rejections, earlier source rows may exist **only** as incomplete current-job inputs: no completed ingestion marker or published results, checked earlier-stage receipts, valid source endpoint/stage provenance, and observation times within this job. They are not deleted or altered. Their count and SHA-256 fingerprint are recorded and verified on replay. Canonical denial blocks public metric/FuMo access; coverage receives no quarantined financial rows; offline eligibility removes all statements for the affected company. This is not permission to exclude previously published validated datasets automatically.

Profile conflicts hold prices because current issuer attribution has not been established under the frozen identity. An unrequested price dataset is explicitly labelled `not-retrieved-held`; it is not called a retrieved bad price series. For statement-only conflicts after a matching profile, prices may validate independently and retain the extra current-calendar check introduced in PR #73.

No new issuer bridge is introduced. Existing explicitly filing-supported bridges remain unchanged. No rule corrects financial values, filters a mixed response into an accepted series, resets a budget or releases a quarantine. The runtime rules contain no new ticker-specific recovery cases.

## Critical Stops Retained

- Wrong security symbols, malformed/unattributable profile identities, unsupported stages or oversized responses.
- More than two unverified foreign financial issuers in a response, repeated foreign issuers across companies, or other unclassified scope failures.
- Previously completed/published financial data, pre-existing validated price conflicts, changed retained-source fingerprints or unsupported source provenance.
- Missing/changed receipts, active or changed leases/checkpoints, reserved/uncertain provider outcomes, accounting inconsistencies, database failures, security failures and budget violations.
- Combined ceiling **21 affected datasets including inherited cases and linked holds**, checked before a two-dataset profile rejection; a fourth **distinct affected company** within 200 work units pauses for cluster review. Related financial/price holds for one company do not falsely count as separate corrupted companies.

Known failed HTTP attempts followed by a checked, explicitly authorized retry remain charged and replayable. They are distinguished from reserved/uncertain outcomes. Initial/retry ceilings and the one-retry authorization remain unchanged; identity reconciliation is never a reason to consume repeated retries.

These rules cannot infer every same-identifier accounting change, unknown corporate action or semantic provider error. Unknown failures still require intervention. Quarantining is operational isolation, not a finding that all provider values are erroneous or that research eligibility is established.

## Evidence and Reconciliation

One atomic existing-cache batch binds the frozen job/scope/hash/sequence, current lease, exact checked response, balanced receipt ledger, current inner stage, profile/source boundaries and absence of published results. It writes an immutable policy audit, scoped marker and canonical financial deny marker; profile conflicts also write the linked price hold in the same batch. Interrupted processing recovers from these markers rather than issuing a duplicate provider call. The original receipts and source rows remain intact.

Markers and protected CSV identify source/endpoint/stage, expected/reported IDs, affected periods, exact invalid-record indexes/dates, original receipt hash, retained-source fingerprint/count, retrieval and resolution status, checked versus missing request keys and minimum further retrieval. Price date lists may be bounded samples; original responses retain complete evidence. Additional corrected-provider requests remain undetermined until reconciliation. No skipped request is falsely marked retrieved or debited. All markers remain unresolved until a separately reviewed reconciliation/release; no unrestricted release control is added.

## Verification

Fixtures use unseen synthetic symbols and multiple real manifest representatives without adding any runtime ticker registry entry. They cover a new profile mismatch, mixed predecessor/successor histories, wholly foreign parent/subsidiary balance rows, later cash/metrics failures after partial sources, invalid prices, multiple isolated companies plus unaffected completion, saved-response duplicate replay, known failed/checked retry accounting, source tampering and critical security/published-data/uncertain outcomes. They assert wrong profiles are never inserted, source/receipt originals remain intact, counterpart datasets remain independent, excluded financial rows cannot enter coverage, and published results are absent. The existing PR #73 atomic-write and post-marker interruption tests remain.

## Resume Once After Verified Deployment

Open https://market-analysis.philargue.workers.dev/diagnostics, select **Full Frozen Universe — 1,011 Companies (4,599 + 92 Review Ceiling)**, then **Read Server Job Status**. Confirm the same job, paused state, checkpoint 2,172, 1,878 initial attempts, zero retries and 2,813 remaining. Leave the HTTP-retry checkbox **unchecked**. Click **Resume Server Job** once; do not create a replacement, reset accounting or enter a new Creation Key/bookmark. The checked VYLR profile will be rejected without another provider request, and its unrequested dependent work held.

Download the reconciliation CSV when desired. Cloudflare continues independently; Codex will end after recovery delivery and will not poll ingestion. A later critical stop or completion starts a separate user-requested task. No empirical research, valuation, maintenance schedule or historical S&P 500 development is part of this recovery.
