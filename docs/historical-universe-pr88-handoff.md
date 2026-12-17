# PR #88 Historical Universe handoff

December 11, 2026 (Pacific). The local development branch replays published PR #88 at ca0c717c on verified GitHub main 785417d1, the PR #92 merge. The live reader pilot and Worker 81ccec8a were reported complete. December's immutable allocation is exhausted and recurring maintenance is deferred to January. No live production verification was performed.

## Fixed scope prepared offline

The protected historical operator can select the existing nine-unit, zero-request retained staging scope or a separate historical-security-acquisition-v1 scope. The latter requires the historical enable flag plus the exact HISTORICAL_SECURITY_APPROVED_MANIFEST_HASH. The Queue/D1 lease, receipt, retry-class budget, immutable bytes, quarantine, storage safeguard and checkpoint/outbox controls apply. Review SQL permits only the four named first attempts. The manifest hash is:

    bbc9ea458824a54a80debf2455aeee77a73dcf26b83124864aff74a175409dee

| Exact request | Dividend-adjusted window | Initial |
| --- | --- | ---: |
| LUMN common stock, CUSIP 550241103, NYSE | 2021-01-22 through 2024-12-31 | 1 |
| SPY, XLV, XLF (one request each) | 2015-08-01 through 2016-03-01 | 3 |

Four initial attempts, zero retries, 2 MB per response, 8 MB aggregate raw response cap, 50 MB storage reserve under the existing 6 GB stop. This stock window comes from the LUMN row's three conditional price slots. Its earlier CTL/CUSIP interval, the September 2020 ticker transition, and unbounded financial endpoints remain outside this release. The SEC CUSIP change notice, the 2024 10-K and the SEC 13F list are carried in the manifest. The earlier membership audit contradictions remain provisional and no index interval is approved by this mapping. Valid structure in staging does not grant technical, fundamental or investment-return eligibility.

## Benchmark and budget reconciliation

The December 8 supplement and former-constituent results are already retained. The nine early ETF bodies remain reusable. ATVI's accounting boundary, CELG's empty responses and the SIVB/SIVBQ action and coverage conflicts remain recorded and do not generate replay requests.

The earlier 1,471 figure is a conditional inventory across 721 labels (982 financial/profile and 489 stock-price requests). This release fixes one bounded stock-price request from that inventory and adds three ETF bridge requests outside it. The full stock request requirement remains unpriced until exact dates, validated retained coverage and verified security/accounting scopes are reconciled. There is no transfer from the prior pilot, December maintenance or supplemental allocations.

Use the offline scripts/check-historical-benchmark-overlap.mjs command with the symbol and a local JSON bundle containing verified early, late and bridge sources. Each source envelope contains securityId, endpoint, sha256 of its verified bytes, and rows with date and adjOpen/adjHigh/adjLow/adjClose. Bridge rows must reproduce the original date set and adjusted OHLC exactly on each side of November 20, 2015, with at least 20 common sessions per side. The comparison records source hashes and never authorizes rescaling or publication. The real comparison awaits all three bridge receipts. A failed comparison holds the join pending a reviewed consistent vintage, including XLF's 2016 distribution basis.

## Verification and approval

78 targeted historical, current-reader, maintenance and frozen-research fixtures passed, including the review SQL in local SQLite. No FMP, production access, production migration, merge, deployment, PR publication or schedule activation occurred.

Next, review the four-request manifest and approve a separate provider allocation before any transmission. Production migration and deployment require their own approval, a fresh recovery checkpoint, exclusive job ownership, available physical headroom and a preservation rehearsal. Later releases should freeze more verified security scopes against the retained inventory. FMP-reconstructed membership may remain provisional at Level 2. Source vintages, accounting cutoffs, date availability and terminal outcomes gate only research that actually depends on them.

## December 16, 2026 — Controlled rollout

Cloudflare Support confirmed that the December 12 D1 ingest request failed at the API layer before any underlying import started. No partial import, active operation, rollback or operation bookmark exists. D1 metrics showed no matching bulk writes. Support cleared the revised additive migration and recommended `wrangler d1 migrations list --remote`. The prior import-status hold is resolved.

The operator approved the unchanged additive SQL via the isolated standard migration runner and the four-request pilot after disabled-gate deployment verification and fresh bandwidth confirmation. See the [additive rollout runbook](historical-additive-rollout-runbook.md). The December 14 sector job remains suspended.
