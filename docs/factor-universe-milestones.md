# Frozen Universe Expansion: Milestones and Operational Gates

Preparation snapshot November 27, 2026. **No broad ingestion is authorized or initiated.** The [frozen manifest](factor-universe-20261127.json) contains 1,011 identified economic companies from the existing October 29 IWB holdings snapshot (1,023 security rows). One unidentified `UWMC-R-W` row is excluded; the issuer parser's separate MSGR issue remains in the original cache. IWB is an investable Russell 1000 proxy, not exact historical index membership. Existing S&P functionality remains available but overlapping companies must share financial/price storage.

Selection is reproducible: reuse 59 cached economic companies, then nonfinancial companies before financial firms, then SHA-256(`factor-universe-20261127-v1|companyId`) within those groups. The manifest records all share-class symbols and a lexical representative. Existing cached companies are not an unbiased random sample; early milestone outcomes are not a new untouched holdout. The full target, rather than pilot outcome success, drives eventual selection. No performance/history sufficiency filters remove manifest members; individual factor eligibility is disclosed separately.

## Incremental budget from the present cache

Six financial stages per new company, three eleven-year dividend-adjusted price-window requests per additional representative stock, existing 11 benchmark/sector histories reused. Those cover the ten nonfinancial sectors plus SPY; reserve **three additional XLF window requests once** for financial-sector return coverage. XLF was not fetched in this rollout. Fifty stock adjusted histories and 59 company financial datasets are reusable after the XOM bridge. Attempts count every request; no retries are included. Nine approved valuation feasibility attempts are a separate **maximum**, not repeated at each milestone. Broad valuation ingestion is deliberately not budgeted before feasibility is established.

| Company milestone | Additional financial companies | Financial attempts | Additional adjusted stocks | Price attempts | Cumulative attempts incl. max 9 probes | Attempts since previous milestone* |
|---|---:|---:|---:|---:|---:|---:|
| 100 | 41 | 246 | 50 | 150 + 3 XLF | 408 | 399 |
| 250 | 191 | 1,146 | 200 | 600 + 3 XLF | 1,758 | 1,350 |
| 500 | 441 | 2,646 | 450 | 1,350 + 3 XLF | 4,008 | 2,250 |
| 1,000 | 941 | 5,646 | 950 | 2,850 + 3 XLF | 8,508 | 4,500 |

*Excludes the once-only feasibility probes; first milestone includes the once-only XLF reserve. If financial-sector returns remain disabled, defer those three XLF attempts and use the prior base budgets. The final 11 companies to the full 1,011-company manifest would add at most 99 one-pass attempts under these assumptions. Other share classes can add price requests if separate security-level research is approved; the company-level plan does not pretend one price represents every class's shareholder return. Membership refresh, revised/failed records, security changes, extra history pagination and more valuation requests require separately counted budgets.

A useful **nonfinancial gate** is all 853 eligible nonfinancial entities: 795 new financial datasets × 6 = 4,770; 803 new adjusted stocks × 3 = 2,409, plus max 9 probes = **7,188** attempts. Generic operating-capital metrics are inappropriate for banks/insurers. The ordered manifest reaches all nonfinancial companies at total 854 including the already stored JPM; review a sector-appropriate financial metric/eligibility design before the remaining financial expansion. The 1,000-company row is a capacity scenario, not authorization to apply industrial ROIC to financial firms.

Use the existing shared rolling allowance of at most 550 FMP requests/minute beneath the user's stated 750/minute subscription cap, with reserved capacity for normal quote/history traffic. Access entitlement, bandwidth limits and endpoint depth are separate constraints; request-rate headroom does not establish access. No plan upgrade. Start/stop at checkpoints, count actual attempts and stop on material quota/access/storage errors. Theoretical rate-only time is not a runtime promise.

## Storage planning (logical payloads, not billed database size)

Existing financial payloads: 34.67 MB / 59 companies; retained research namespace: 428.23 MB, including redundant baseline/adjusted/window copies. The existing 61 merged adjusted histories use 7.36 MB. These figures come from stored-data audits, not a fresh assertion about physical billed D1 size.

| Milestone | Additional financial payload estimate | Additional compact prices | Proposed new derived-data allowance | Approx. logical peak incl. existing source/research payloads |
|---|---:|---:|---:|---:|
| 100 | 24 MB | 6 MB | 30 MB | 523 MB |
| 250 | 112 MB | 24 MB | 75 MB | 674 MB |
| 500 | 259 MB | 54 MB | 150 MB | 926 MB |
| 1,000 | 553 MB | 115 MB | 300 MB | 1,431 MB |

Estimates scale current per-company/per-series averages; statement depth/response size/revisions vary materially. Add index/row overhead, observed vintages, safe temporary publication space and backups; measure actual physical bytes/CPU/query counts at each milestone. Do not reserve the full derived-data allowance blindly or extrapolate current duplicated study caches linearly. Valuation storage is unknown until probes/response-depth tests succeed. Paid D1's 10 GB database limit does not remove Workers' 128 MB memory or per-query/per-row limits.

## Gates at every milestone

1. **Manifest and identity:** checksum the frozen target; preserve issuer source/date, company/security IDs, original reported registrants and dated successor evidence. Reject unexplained numeric conflicts/ticker reuse. Keep multiple classes separate and deduplicate company votes. Verify current versus historical classification; do not fill sector histories backward with asserted PIT labels.
2. **Fundamentals:** retain original values, source endpoint, observation/filing/availability dates and revisions. Keep missing/zero/negative expense, stub periods, invalid capital/tax/currency and insufficient comparison/normalization history distinct. Preserve all manifest members and expose per-component eligibility. Never substitute a current share count or future statement into a historical signal.
3. **Returns:** only one consistent verified split/dividend adjustment basis for stocks and sector ETF/SPY references. Preserve open-to-open execution convention, benchmark inception gaps, complete-path requirements and current-classification limitations. Do not mix old split-adjusted price-return caches with dividend-adjusted benchmarks. Missing/dead/renamed securities need dated evidence rather than silent replacement.
4. **Resumable ingestion:** immutable manifest, cursor per endpoint/company/window, shared rate reservation, bounded concurrency, atomic leases and publication after validation. Persist successful partitions and errors; resume failures without repeating healthy history. A failed/canceled response still consumes its reserved attempt. Exhausted budgets do not automatically reset.
5. **D1/performance:** indexed symbol/company/date/revision reads and cache-key ranges; verify query plans for representative scans, track latency/rows-read/CPU/peak-memory, bound page and row sizes. Process per-company/formation partitions, not a universe-sized JSON object or all model arrays in one Worker request. Current broad research runner remains offline. Set measured batch acceptance budgets before scheduling automation.
6. **Retention/recovery:** keep original/revision source facts and published study manifests/results; reference shared prices/returns once. Remove redundant transient windows/buffers only after reference audit, recoverable snapshot/restore plan and explicit cleanup review. No cleanup was run here. Test interrupted jobs, failed publication and restore in an isolated database. Proposed alerts at 60% and ingestion pause at 75% of database quota remain planning settings, not changed production configuration.
7. **Refresh:** monthly membership; incremental statement updates around filings with a bounded recent-quarter overlap and revision capture, periodic deeper reconciliation, and bounded backfill for additions. Quotes/recent price append independently of fundamental membership and long histories. Navigation reads do not trigger broad ingestion. Freeze update cadence and measured call/byte budgets before any scheduled process.
8. **Research:** current-member/restated exploratory data remains separate from formal point-in-time research. Historical constituents, delistings, sector transitions, original financial vintages and availability evidence are additional datasets, not magically supplied by a larger current-member panel. Freeze an untouched prospective evaluation before factor selection; publish matched/unmatched coverage, sector/size/style exposures and sensitivity. No winning factor or optimized FuMo model is selected.

## Provider-independent research contract

The financial metric layer consumes normalized statement-kind/field/date/currency records; new providers require an explicit adapter and field/units reconciliation. Keep factors and transformations separately versioned and source values immutable. A long observation relation keyed by economic company, formation, definition hash, availability and source revision identities supports standalone fundamentals/valuation and historical/cross-sectional standardization. Explicit joins can later support conditional sorts, FuMo×valuation rankings, technical interactions, incremental predictive controls and portfolio exposure analysis. Combined strategies, optimized weights, risk attribution and portfolio construction are future separately reviewed work; this rollout does not implement or validate them.
