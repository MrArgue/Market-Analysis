# Technical Reference

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

Existing Cloudflare Workers Paid + D1 architecture is unchanged; FMP credentials remain server-side. No migration, binding, secret, CPU setting or Access-policy change was required. `/financial-factors`, its self-hosted script and `/api/financial-factor` provide read-only stored-company calculations/CSV. The new endpoint uses SELECT only and cannot ingest. Existing explicit chart/monitor market-data loads retain their own bounded provider behavior.

The new `/diagnostics/valuation-probe` is protected by the existing native identity/authorized-email check before routing, then POST, same-origin JSON and explicit confirmation. It accepts nine fixed slots only, reserves each once atomically in the existing cache, observes shared ≤550/minute reservations, caps responses and stops on access/quota/response failure. Re-reading a completed probe returned zero provider calls. All nine slots consumed exactly nine attempts; no retry or original-study budget reset. Anonymous administrative requests redirected to Access; authenticated operator requests succeeded.

D1 dashboard physical storage: **1.32 GB**. Statement query uses the symbol primary-key index plus a temporary ordering B-tree; inspected EXPLAIN database time 1.07 ms, dashboard statement-query P50/P99 12.2/59.3 ms over the observed day. These are not universe-scale performance promises. Keep per-company/formation partitions, shared immutable source/price references, resumable checkpoints and explicit revision retention. No cleanup/index change was performed. Financial source records remain 28,428 / 34,674,722 payload bytes across 59 companies.

Implementation: metric definitions in `financial-metrics.js`, transforms in `factor-transformations.js`, offline comparisons in `factor-research.js`, pure identity audit in `company-identity-audit.js`, and fixed probes in `valuation-probe.js`. Raw provider data/workbooks remain private; repository documentation contains coverage/identity facts. Validation: 285 passed, one existing source-deck skip; GitHub and dry-run succeeded.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).
