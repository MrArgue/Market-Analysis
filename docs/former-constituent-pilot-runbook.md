# Fixed Former-Constituent Feasibility Helper — Review Only

The user authorized the exact 31-request manifest, but explicitly requires separate approval for a new helper deployment. This PR does not authorize merge, deployment or flag activation. No pilot provider requests have occurred. The independent deployment-configuration correction must not be bundled into this rollout.

## Frozen scope

Original manifest SHA-256: `ec0b8f85d8e8705b15b6dac1da235c38a0a2a25aa7882d27fe3db2ac4f1fe35c`. The original file is retained byte-for-byte. ATVI 10, CELG 9, SIVB 10, SIVBQ 2; 31 lifetime initial reservations, zero retries, no pagination or alternative tickers/endpoints. Compatible AAL/META/BMY inputs are reused offline. Expected CIKs constrain evidence review; matching an identifier never certifies accounting scope.

The page, script, status and evidence downloads route through the existing trusted Diagnostics Access guard. No page-load operation starts work. One explicit same-origin JSON confirmation reserves one fixed slot. Endpoint, symbol and dates are server-owned; extra fields and wrong manifest hashes are rejected. No raw source values, provider URLs containing keys, tokens or cookies are logged. The credential stays in the existing server-side secret binding.

## Durable evidence and limits

Existing D1 cache tables hold a lifetime control record, one receipt per slot, and immutable 64 KB raw-body chunks. This avoids D1's row-size limitation when base64 expands a two-megabyte response. No migration, new queue, scheduled job or resource is required. Request reservation precedes fetch and uses compare-and-swap; concurrent/duplicate submissions cannot repeat a provider request. An interruption leaves a charged active reservation and blocks further work; there is no automatic lease theft or retry/reset control. Requests with ambiguous transmission count conservatively toward the ceiling.

Two-megabyte response and 50 MB aggregate raw limits apply. Eighty MB of headroom is reserved beneath the unchanged 6 GB safeguard. Oversized responses retain an explicitly incomplete prefix and its hash, remain ineligible and stop the pilot. Complete responses retain exact original bytes/hash, timestamp, sanitized request, HTTP/application result and reported identity evidence. Invalid/denied/empty results are evidence, not valid source datasets. Every retained response is marked researchEligible=false. No financial, price, metric, universe, quarantine-release or research-publication table is written.

Recognized issuer conflicts quarantine the evidence and block further slots for that expected issuer while permitting unrelated fixed issuers. Three distinct issuer conflicts, repeated malformed HTTP-200 results, rate limiting, ambiguous storage/provider outcomes, budget/integrity/security or retention limits stop the helper. It honors the existing shared 550/minute bucket and provider hold and refuses execution while another ingestion/maintenance job owns processing. No retry reserve is created or transferred. A rate hold before reservation sends nothing. An unsuccessful reservation/rate claim after charging remains charged conservatively; never reset receipts to recoup it.

## Separately authorized rollout procedure

1. Review final code/checks and compare main/PR isolation. Keep research PRs #81–83 and the configuration correction undeployed.
2. Capture effective runtime settings, resource/security bindings, inactive jobs and storage. The current repository still declares conflicting runtime defaults: preserve the exact approved existing values with the previously verified one-deployment override procedure, then restore the original deployment command. Stop on any unexpected drift. Do not copy production approvals into public configuration files.
3. After separate helper deployment approval, merge/deploy only this helper, initially with execution flag absent/disabled. Check active source/Worker revision, authenticated status and anonymous Access redirects. Verify public pages without loading data endpoints. Preserve recurring schedules disabled.
4. Only after protection/budget verification, set `FORMER_CONSTITUENT_PILOT_ENABLED=approved-31-v1`. Open `https://market-analysis.philargue.workers.dev/diagnostics/pilot-feasibility`. Read saved status first. If receipts already exist, reuse them; never execute an occupied slot again.
5. Execute each allowed fixed slot once. Save protected evidence locally, decode chunks independently and verify byte counts/hashes. No hidden provider calls, fallback symbols, pagination or retries. Unfetched issuer-blocked slots remain explicitly not retrieved.
6. Disable the flag after settlement, uncertainty or a stop rule. Verify durable consumption and no active reservation. Do not publish pilot datasets or release quarantines. An ambiguous response requires read-only inspection of the control, slot and chunk records; absence of a browser result is not authorization to repeat.

The helper is a bounded manual feasibility operator, not a redesigned autonomous ingestion engine. Its narrow flag can remain disabled indefinitely. The original 31-slot allocation remains separate from all prior monthly/catch-up allocations.

## Validation and acceptance

Fixtures cover exact manifest hashes/parameters, 31-only ceiling, Access rejection before reads/writes/fetches, read-only status, extra-input rejection, duplicate/concurrent submission, timeouts, denied/empty results, exact chunk recovery, oversized/aggregate caps, database write interruption, isolated identity conflicts and rate-limit stops. A Worker dry build is required. These tests use fixture responses, not live provider entitlement evidence.

Actual dataset review must record observations/date coverage, reporting availability, comparable quarter/issuer scope, OHLCV/session checks, total-return basis, warmup and benchmark alignment, and frozen-model compatibility. Terminal values come from independently reconciled consideration/cancellation records, never merely the last quote. No second provider request is implied by a failed validation.
