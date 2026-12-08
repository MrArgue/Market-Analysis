# Isolated Supplemental Helper — Deployment Review

This change is prepared locally, not merged or deployed. Production is unchanged. No new provider requests have been made.

## Why a separate helper is required

The deployed former-constituent helper enforces only its original 31 slots and zero retries. The ordinary ingestion provider serializes parsed JSON and does not retain HTTP failure bodies. Neither can satisfy the new exact-byte, separately bounded manifests without a reviewed change. Old receipts and budgets must not be reused for new allocations.

## Proposed scope

Four production files: new supplemental-helper.js; unchanged reviewed supplemental-request-manifest.json and next-stage-request-manifest.json; a narrowly scoped diagnostics.js route addition. Tests are additional review files. No migration, Queue, Cron, Access policy or existing operational flag changes.

New protected URLs: `/diagnostics/historical-supplement` and its script. Native diagnostics authorization runs before page, script, status, raw downloads or execution. GET never starts provider work or writes state. No public research route calls the helper.

The existing D1 cache privately stores immutable receipts and base64 chunks of original response bytes. Receipt keys incorporate the immutable manifest hash, slot and attempt ordinal. Source bodies never enter public research or historical benchmarks. Initial/retry reservations debit before transmission; uncertain outcomes retain active locks and cannot be automatically retried. A shared cross-proposal lock prevents concurrent helper transmissions. Existing autonomous ingestion/maintenance jobs prevent helper execution.

Supplement ceilings remain 29 initial + 2 retries, 2 MB/body, 30 MB raw aggregate, 80 MB headroom reserve. Benchmark ceilings remain 9 + 1, 2 MB/body, 18 MB raw aggregate, 50 MB reserve. The 6 GB safeguard is unchanged. Delisted pagination stops at short/empty pages, repeated body hashes or inconsistent descending dates. Date-order validation expects the documented delistedDate field (delistingDate accepted as an alternative field name); an unrecognized schema blocks further execution.

Successful empty responses are retained and never retried. Explicit retries are restricted to complete HTTP 429/500/502/503/504 receipts, after Retry-After or a minimum 60-second delay. Only the failed slot can proceed while a known failure awaits review. An exhausted retry blocks the proposal. Timeouts, incomplete bodies and database errors remain blocked, with conservative consumed reservations. No exactly-once network guarantee is claimed.

## Required activation review

1. Review and publish this helper separately from historical ingestion and maintenance reader changes. Confirm previews cannot deploy it without approval.
2. Obtain separate production helper deployment approval; preserve runtime variables, bindings and security. Merge/deploy this helper only, not PR #88.
3. Independently verify account-wide FMP bandwidth, other account usage and reset date. No test API call is used to infer bandwidth.
4. Confirm SPY/XLV/XLF permanent identities, listing periods, adjustment basis and overlap comparison plan before enabling benchmark execution.
5. Set new `HISTORICAL_SUPPLEMENT_ENABLED=approved-fixed-manifests-v1` only after approval. Set `HISTORICAL_SUPPLEMENT_APPROVAL` to a JSON value containing the specific reviewed manifest hash, bandwidthEvidenceHash, expiresAt (UTC epoch milliseconds), and for benchmark also identityBasisEvidenceHash. These are evidence references, not credentials. Approval is manifest-specific and expires; switch only after the preceding proposal has no active/uncertain receipt.
6. Read saved status; execute one fixed slot explicitly. Download/hash exact evidence, inspect pagination state, and preserve receipt summaries. Do not repeat uncertain attempts. No background loop or scheduled job is added.
7. Disable the new flag afterward. Restore any temporary preview setting immediately. Verify original production runtime settings and recurring maintenance remain unchanged.

## Validation actually completed

14 local SQLite/route tests passed. They cover denied authentication before reads/writes, GET no-work behavior, manifest identities, separate budgets, original-byte retention, successful empty responses, duplicate calls, uncertainty, controlled retry waits, concurrent execution, response caps, aggregate ceilings, access denial, pagination stop conditions and benchmark identity gates. Resource-free Worker dry build passed. No live provider, browser-layout or production storage test has been performed.

## Remaining limitations

Account bandwidth and benchmark identity/basis evidence are not yet verified. Exact raw evidence from compatible pre-existing sources still requires an explicit receipt import path; the helper currently prevents duplication of its own receipts but does not automatically import older probes. Existing 10-row delisted probes are not equivalent to requested page-100 responses. The helper must not be described as a completed historical ingestion integration.

Known-failure accounting does not promise exactly-once external requests. An interruption after a durable reservation or transmission can require operator investigation; it deliberately cannot refund or retry an ambiguous attempt. No original provider data is corrected or released from quarantine.
