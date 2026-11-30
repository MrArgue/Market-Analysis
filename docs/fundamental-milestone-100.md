# Fundamental Database: First 100 Companies

**Completed November 30, 2026:** PR #57 and the reviewed frozen-calendar correction in PR #58 deployed successfully. The original saved job reached ready with 100 companies, 49,017 source records, all 51 new adjusted histories and exactly 399 unique provider attempts. [Verified results and research](fundamental-100-results.md) supersede the preparation status below; the original runbook is retained for provenance. No milestone restart, budget reset, cleanup or security change occurred.

## Status and Authorization

Documentation PR #56 was reviewed and merged as `9ca669eaa574d02b2ff62e65dfa6c42fcc1caf90`. This change prepares the protected operator required to execute the authorized first milestone. It is not a report of completed ingestion. No expansion provider calls have been made during preparation. Application deployment still requires separate approval under the expansion brief. No migration, subscription, Access-policy or secret change is required.

The existing operators only support the original nine or frozen 50-company sample; their prior budgets must not be reset or repurposed. This operator has its own lifetime 399-attempt counter, not a per-session allowance. Even failed/uncertain attempts consume that allowance. No additional valuation calls are included.

## Frozen Universe and Requests

Use the first 100 entries of `factor-universe-20261127.json`: 59 cached companies and 41 additions, 99 nonfinancial companies and JPM. This is a reproducible operational sample from current IWB holdings, an approximate Russell 1000 proxy, not historical Russell membership. Preserve the documented issuer source, 2026-10-29 holdings date, company IDs, security classes and selection seed. Existing XOM successor/predecessor reconciliation remains in force.

Requests: 41 × 6 financial endpoints = 246; 51 × 3 adjusted-price windows = 153; total 399. The 51 series comprise 41 new names, nine original-pilot names and XLF. Existing 59 financial sources and 61 consistent adjusted series are reused. Freeze the price cutoff at 2026-11-20 to match those references; this operation is not a quote refresh. No mixed stock/benchmark adjustment basis is permitted. Missing volume remains null. Price dates must cover cached stock sessions and belong to the cached market calendar.

The financial endpoints are profile, income-statement, balance-sheet-statement, cash-flow-statement, key-metrics and earnings; quarterly backfill limit remains 120. Existing source persistence, revisions and default composite calculations are reused. Financial-sector operating-capital composites remain excluded, without excluding unrelated valid standalone financial metrics.

The user's subscription cap is 750 calls/minute; the existing shared rolling limiter permits at most 550/minute and respects shared provider holds. This is a known configured allowance, not a new live entitlement test. Previously validated endpoint access supports the plan but does not guarantee every new symbol. A 402, quota problem, incompatible identity or malformed history pauses the build. The exact 399-call happy path leaves no unallocated retry allowance: any failed call can prevent complete coverage, which must be reported rather than silently increasing the ceiling.

## Operator and Recovery

`/diagnostics/milestone-100` retains native diagnostics authentication and trusted identity checks. Writes require same-origin JSON, explicit confirmation, a frozen action and saved job ID. No arbitrary endpoint, company list or budget is accepted. Public reads do not ingest.

Before Start, capture a fresh D1 Time Travel bookmark privately in the existing console. A read-only checkpoint was captured during preparation; do not publish its opaque value. Start requires that operator attestation. Time Travel on Paid retains 30 days; a bookmark is not an independent backup and a whole-database restore would revert unrelated research. Obtain separate authorization before restoring. For independent backup, plan a verified D1 SQL export plus immutable manifest, row counts and hashes in private storage; this preparation has not executed a full export or restore drill.

Start verifies exact physical size from D1 `meta.size_after`, rejects unavailable metadata and pauses above 6 GB. This conservative threshold is below the 10 GB paid database limit. Review the projected raw source, receipts, indexes and adjusted prices at each phase; estimated first-batch incremental logical storage is roughly 60–100 MB, not a measured growth result.

A 120-second lease serializes steps. Each request reserves its budget before transmission and saves a bounded raw receipt. Downstream persistence failures replay a saved receipt without another provider request. An uncertain reserved request stops for reconciliation. Explicit Retry cannot reset the counter; Stop completes only the current bounded step. Successful source records and previously healthy adjusted histories remain stored. Lost browser sessions resume from server-side state. Do not run other bulk builders simultaneously.

Coverage is calculated one company per request after source completion, without provider calls. Protected per-company and aggregate reports cover all 30 metrics, each existing transformation, reporting dates, source-quarter depth, interest limitations, frozen A–F score eligibility and sectors. Transformation coverage uses the stated 40-quarter/20-minimum settings for comparison; it does not select a factor or alter production defaults. Counts distinguish source revisions from distinct fiscal quarters. Historical research remains current-member and potentially restatement-biased.

Verification must record actual reserved attempts, successful HTTP responses, reused assets, database bytes before/after, elapsed time, source records/quarters, missing dates, invalid capital/tax observations and per-metric exclusions. Do not label synthetic tests as production results. Existing APH CFO, XOM interest and filing references remain intact.

## Later Milestones

One-pass cumulative incremental estimates from the current 59-company/61-adjusted-series baseline: 100 companies 399 attempts; 250 companies 1,749; 500 companies 3,999; 1,000 companies 8,499. These include XLF once and no retries, broader valuation or original-vintage acquisition. The prior nine valuation probes are already consumed and separate. These estimates are not authorization to proceed beyond 100.

## Validation and Production Implications

Tests simulate the full fixed 399-attempt build with source reuse, rate and lifetime ceilings, storage/recovery gates, preserved prior records, identity conflict stops, receipt replay and native route protection. Production verification is pending deployment approval. New companies become readable through the shared financial store; existing defaults, frozen studies, public research routes and diagnostics security are preserved. No source histories are copied per research module. Raw receipt retention is deliberate recovery overhead and requires later separately authorized retention review.
