# Technical Reference

## December 2, 2026 — Production Baseline and Review-Only Full Scope

PR #71/main `e34f690c7be001196312ddf4d13b4e23703997dc`, Worker `763e5854`, D1 2,292,412,416 bytes; 223,891 statement rows / 271,854,517 payload bytes. No FK violations. Ready 500 job: sequence 3,041 / 2,238 settled receipts, five preserved quarantines. [Audited baseline](ingestion-full-baseline.json). Earlier dated implementation/capacity snapshots below are historical.

Proposed scope `fundamental-milestone-full-queue-v1` has 1,011 members and 1,023 price assets including 12 references. It pins prior job/hash/sequence/accounting and the five-quarantine fingerprint. Initial/retry ceilings 4,599/92 are separately enforced in provider checks and D1 triggers. Existing 250/500 manifest hashes remain unchanged. Missing old source/reference data pauses before provider work. Final coverage reads use 25-key SQL groups to stay below D1's per-invocation query ceiling.

`INGESTION_FULL_ENABLED=disabled`; existing queue/DLQ, concurrency one and five-minute repair Cron reused. Migration 0006 rebuilds four control tables and requires separate approval, recovery bookmark, copy rehearsal and exact pre/post record/FK verification. Never auto-apply during builds. No production migration/deployment/job creation occurs here. Existing 6 GB application stop, 1.5 GB new-scope headroom, shared 550/minute limit, uncertain-attempt accounting and native Access controls remain. [Rollout and rollback runbook](full-universe-expansion.md).

Daily data maintenance and remote research are not implemented: [maintenance design](incremental-maintenance-design.md), [measured local research requirements](research-automation-assessment.md). Preserve November 20 study cutoff; report actual last observations separately from requested-through dates.

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

Existing Cloudflare Workers Paid + D1 architecture is unchanged; FMP credentials remain server-side. No migration, binding, secret, CPU setting or Access-policy change was required. `/financial-factors`, its self-hosted script and `/api/financial-factor` provide read-only stored-company calculations/CSV. The new endpoint uses SELECT only and cannot ingest. Existing explicit chart/monitor market-data loads retain their own bounded provider behavior.

The new `/diagnostics/valuation-probe` is protected by the existing native identity/authorized-email check before routing, then POST, same-origin JSON and explicit confirmation. It accepts nine fixed slots only, reserves each once atomically in the existing cache, observes shared ≤550/minute reservations, caps responses and stops on access/quota/response failure. Re-reading a completed probe returned zero provider calls. All nine slots consumed exactly nine attempts; no retry or original-study budget reset. Anonymous administrative requests redirected to Access; authenticated operator requests succeeded.

D1 dashboard physical storage: **1.32 GB**. Statement query uses the symbol primary-key index plus a temporary ordering B-tree; inspected EXPLAIN database time 1.07 ms, dashboard statement-query P50/P99 12.2/59.3 ms over the observed day. These are not universe-scale performance promises. Keep per-company/formation partitions, shared immutable source/price references, resumable checkpoints and explicit revision retention. No cleanup/index change was performed. Financial source records remain 28,428 / 34,674,722 payload bytes across 59 companies.

Implementation: metric definitions in `financial-metrics.js`, transforms in `factor-transformations.js`, offline comparisons in `factor-research.js`, pure identity audit in `company-identity-audit.js`, and fixed probes in `valuation-probe.js`. Raw provider data/workbooks remain private; repository documentation contains coverage/identity facts. Validation: 285 passed, one existing source-deck skip; GitHub and dry-run succeeded.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).
