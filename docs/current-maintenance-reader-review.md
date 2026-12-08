# Current Financial Reader Integration — Separate Review

This change is not merged, deployed or enabled. It is independent of historical registry/journal migrations and needs no new migration for its current financial source-reader path.

Validated live financial source revisions can feed the current published FuMo calculator and current-date Factor Lab. A separately reviewed permanent issuer/security registry is required; no ticker-only identity or provider alias is accepted. Matching baseline/head/observation hashes, completed source job, source-plan CIK, temporal eligibility and unresolved dataset holds are checked. Incompatible inputs fall back explicitly to baseline, with source/freshness disclosure and zero provider calls. No derived A–F artifact is substituted for the current FuMo default. Source/version/cutoff changes alter the dependency key; responses remain no-store.

Explicit older Factor Lab cutoffs, comparison/audit branches in this minimum change, and frozen empirical readers remain baseline. The old three-series compatibility guard remains available; no dividend-adjusted maintenance price is spliced into the raw/full-price Tech Chart. A compatible feed or separately approved basis decision is still needed for that chart path. No production methodology default changes.

Activation requires separate code review and deployment approval, MAINTENANCE_READERS_ENABLED=approved-current-v1 and an independently reviewed MAINTENANCE_READER_IDENTITIES registry. The registry supplies permanent issuer/security IDs, CIK, reviewed evidence hash and dated validity intervals; it is not accepted from public requests. Missing registry/flag keeps baseline behavior. No settings were installed in production. Recurring maintenance remains disabled.

Six new route/reader tests and 28 existing financial/maintenance regressions passed (34 total). They cover compatible source use in actual FuMo and Factor Lab routes; historical cutoff fallback; source-plan issuer mismatch; missing/future/mutated/held versions; and unchanged frozen behavior. Review the source with these limitations explicitly before rollout.
