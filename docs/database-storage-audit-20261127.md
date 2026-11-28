# D1 Storage Audit and Retention Plan

## Read-Only Findings

The dashboard reports approximately 1.32 GB. Indexed metadata paging inventoried all 8,591 cache rows; table payload sizes below are UTF-8 JSON bytes, not physical billed bytes. No data was deleted, compacted or rewritten. `dbstat` is unavailable and `PRAGMA page_count` is denied in the console, so exact index/free-page overhead cannot be separately measured through this interface. The operator will record D1 physical `size_after` before and after ingestion. Do not subtract logical payloads from rounded dashboard GB and claim an exact index size.

| Table | Rows | Measured payload bytes |
| --- | ---: | ---: |
| market_history_cache | 8,591 | 1,238,237,030 |
| fundamental_statements | 28,428 | 34,674,722 |
| fundamental_results | 5,736 | 21,230,132 |
| fundamental_companies | 59 | 3,972 partial text bytes |
| fundamental_ingestion | 59 | Metadata not measured |

The sum of measured fields is 1,294,145,856 bytes. It excludes keys, row headers, indexes and other small tables/metadata. The private audit inventory preserves all cache-key sizes/timestamps without publishing source data or account identifiers.

## Largest Cache Families

| Family | Rows | Payload bytes | Meaning |
| --- | ---: | ---: | --- |
| historical-research-v1:stock | 1,021 | 412,955,913 | Derived technical research histories |
| FuMo price-baseline study | 616 | 185,932,600 | Frozen model/panel snapshots |
| FuMo adjusted-return study | 616 | 185,763,612 | Separate frozen return-basis snapshots |
| FuMo original pilot study | 288 | 41,431,660 | Frozen pilot snapshots |
| fmp-eod-ohlc-v2 | 366 | 141,739,332 | Chart OHLC/volume response cache |
| monitor-v1:history | 1,039 | 122,291,659 | Shared monitor price histories |
| monitor-v1:prepared, old format | 1,055 | 48,479,397 | Older derived monitor representation |
| monitor-v1:prepared-50-100-extreme200 | 1,022 | 46,988,498 | Current derived monitor representation |
| constituent-history-v1 | 981 | 9,392,478 | Older constituent histories |
| adjusted-return window buffers | 183 | 7,378,605 | Build intermediates |
| canonical adjusted histories | 61 | 7,362,572 | Shared total-return-compatible inputs |
| constituent-series-chunk-v1 | 11 | 5,418,837 | Partitioned historical data |
| constituent-history-month-v1 | 500 | 5,380,869 | Monthly constituent cache |
| fmp-eod-v1 | 24 | 5,366,097 | Earlier price response cache |

The remaining families include group/partition caches, quote/metadata/member caches, reports, checkpoints and probes. Categories overlap semantically; do not add a separate “cached API responses” total to these same families. Derived financial metrics are calculated from shared statements on demand, not persisted as 30 independent copies. Published FuMo results are the separate 21.23 MB table; frozen empirical snapshots occupy approximately 413.13 MB in cache.

## Duplication and Expiry

The old 48.48 MB prepared family is no longer the current monitor read format. Chart and monitor histories overlap economically but have different windows/representations; byte identity was not established. Adjusted build-window arrays repeat canonical series structurally. Distinct frozen price/adjusted studies intentionally differ and must not be deduplicated solely by ticker/date. Within the adjusted study, 300 company-model snapshots occupy 176,936,935 bytes; future versions could share base calculations and return facts instead of repeating them for six models, while preserving existing published results.

Age alone does not make a historical snapshot expired. The chart response cache has a six-hour freshness policy; older constituent long caches have 45-day freshness and jobs 30-minute expiry. Expired freshness does not mean automatic deletion is authorized. Require owner/reference inventory, exact hash comparison and restore evidence before cleanup. All sizes here describe candidates, not approved savings.

## Limits and Headroom

[D1 Paid limits](https://developers.cloudflare.com/d1/platform/limits/): 10 GB per database, 2,000,000-byte row/value bound, 1,000 Worker queries per invocation, 100 bound parameters and 30-second query execution limit. A database is single-threaded. Paid Time Travel retains 30 days. [Pricing](https://developers.cloudflare.com/d1/platform/pricing/) includes 25 billion rows read/month, 50 million rows written/month and 5 GB account storage; overages are $0.001 per million reads, $1 per million writes and $0.75 per GB-month. Included allowances are not daily hard limits. Actual month-to-date account read/write utilization has not been audited here.

[Workers Paid](https://developers.cloudflare.com/workers/platform/limits/) still has 128 MB memory; default CPU allowance is 30 seconds and can be configured up to 300 seconds. This change does not alter that configuration. Large scans/aggregations can fail independently of storage quota; one broad cache grouping did, so the successful inventory used indexed keyset paging. Avoid repeating full-cache JSON scans on page visits.

The rounded dashboard measurement leaves roughly 8.7 GB below the database cap. The first 100-company batch fits without cleanup, subject to a fresh exact-size check and conservative 6 GB operator stop. New raw receipts add recovery duplication; estimate 60–100 MB logical first-batch growth and measure it rather than extrapolating the duplicated old studies.

## Retention, Backup and Recovery Proposal

1. Preserve raw provider statements, observed revisions, metadata, frozen manifests/results and filing references. Keep one canonical price series per security/basis/cutoff policy, reused across modules.
2. Retain active checkpoints and raw attempt receipts through acceptance and a proposed 30-day recovery window. No automatic purge is introduced. Before any future purge, export metadata/hashes and verify references, counters and completed sources.
3. Capture private pre-build Time Travel bookmarks and exact counts/physical bytes. Plan an independent private SQL export with checksum and a test restore into a separate database. Neither a full export nor restore drill has been performed by this audit. Never restore production over unrelated writes without a separate recovery decision.
4. Future compaction should target obsolete prepared formats and proven identical intermediates, through a separately approved bounded PR/runbook. D1 indexes/free pages are managed storage; do not issue unsupported VACUUM operations or promise immediate billed-size reductions.
5. Record phase-boundary database bytes, attempts, elapsed time, read/write metadata and maximum row size. Pause on material provider/storage issues. Review growth before 250/500/1,000-company approval; do not expand merely because physical headroom remains.
