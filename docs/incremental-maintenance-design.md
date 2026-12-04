> Superseded implementation/status: see [Maintenance Validation and Completion](maintenance-validation-and-completion.md). The following preparation text is retained as the original staged proposal; its unimplemented/probe-pending descriptions no longer describe the completed review branch. Maintenance remains undeployed.

# Incremental Maintenance — Design and Feasibility Only

**December 3 review update:** the completed full-universe baseline and current staged implementation, endpoint matrix, 18-attempt probe proposal, revised budgets and storage risks are documented in [Automated Maintenance Preparation](automated-maintenance-preparation.md). A fixture-tested journal/reconciliation kernel and protected read-only preview are prepared for review; recurring execution, monthly policy enforcement and live publication remain unwired. Nothing is deployed or scheduled. Earlier estimates below are historical design assumptions.

December 2, 2026. **Proposed, not implemented or scheduled.** Existing Cron repairs dispatches for already authorized jobs; it is not permission to create daily update jobs. Preserve the 500-company snapshot and the future backfill's fixed November 20 cutoff. This design needs separate review, bounded endpoint validation and budgets before enabling production.

## Reuse the Existing Operator

Use the existing Queues + D1 engine with a frozen membership/version, job-specific request classes, immutable budgets, atomic reservations, bounded units, sanitized exceptions, same active-job lock, pause/cancel/recovery and protected creation. A future scheduler may dispatch only a previously approved maintenance policy with finite per-run and monthly ceilings; public research never creates work. Do not introduce a new financial retrieval engine. Price/financial stages need incremental parameters and revision-aware storage; current full-history ingestion is not yet an incremental service.

Suggested processing:

| Dataset | Proposed Frequency and Scope | Validation / Recovery |
| --- | --- | --- |
| Price, volume, stock + 12 references | After official US close, exchange calendar, recent overlapping sessions | Distinguish final/provisional session; validate dates, OHLC, volume units, identity, consistent dividend basis; retain missing observations as missing |
| Financial filing detection | One recent income query per company per trading day | Compare fiscal period, accepted date and payload hash; same-period revisions are changes too; do not infer availability from the fiscal date |
| Other statement/revision checks | Four recent endpoints weekly, overlapping eight quarters | Balance, cash, key metrics, earnings; avoid missing a cash/balance revision just because latest income did not change |
| Newly reported quarter | Reuse detected income; fetch other four endpoints | Validate reporting entity/cumulative cash flows; publish only complete validated components; retain every original revision |
| Profiles / universe | Monthly versioned audit | Current identifiers, symbols, membership changes require explicit review and a new manifest; never rewrite old study membership |
| Deep financial reconciliation | Annual bounded full histories | Detect older revisions missed by overlap, preserve both observations and provider values; separately budget and flag restatement exposure |

Daily price requests must include usable volume if that endpoint supplies it. Do not infer split-adjusted volume from price adjustment factors or silently substitute zero. The exact incremental endpoint's field entitlement, inclusive date behavior and adjustment vintage need a small separately approved canary; current full-history success is insufficient proof. Batch/bulk endpoints are an optional future optimization, not assumed available under Premium.

## Revisions and Corporate Actions

Financial statement storage already retains revision-keyed source rows. Preserve original endpoint/field/unit, fiscal period, provider accepted/filing dates, first observed time, hashes and known revision metadata. A new observation must not overwrite an earlier one. Calculated metrics should reference source revision IDs plus methodology hash. Current provider-history revisions still cannot reconstruct genuine contemporaneous knowledge: label restatement and availability limitations rather than claiming point-in-time validation.

Adjusted price caches currently protect completed builds; they are not a complete daily revision archive. Future maintenance needs versioned price partitions/source hashes and validated latest pointers, with immutable study references. An ex-dividend, split, spin-off or provider adjustment change can alter every earlier adjusted value. Comparing an overlapping factor window detects many such changes; the repair must retrieve/revalidate the affected historical partitions under a separate bounded budget. Simply appending today's adjusted price onto yesterday's adjustment vintage can corrupt returns. Do not create a full immutable eleven-year cache for every ordinary daily update: store stable partitions plus changed revisions. Never automatically release PL or another quarantined dataset.

Member additions need identity/listing/history validation and a separately authorized backfill allocation, roughly nine calls per representative absent reusable data. Removals remain in historical storage; do not erase delisted companies or assign invented exit returns. Company-level research uses one representative; security-level maintenance and share classes need explicit lineage and economic-vote rules. Preserve the existing frozen universe for earlier studies.

Metrics can update per affected company after sources settle; cross-sectional coverage/report caches update only after a validated batch. Publish freshness fields for latest actual observation, requested-through date, accepted financial date, last successful validation and stale/error/quarantine status. DDS demonstrates why requested-through alone is misleading. Failed updates leave the previous validated version visibly stale. No live quote is a substitute for a final close.

## Consumption and Storage Estimates

Conservative per-security calls, before any validated batch optimization, at 1,011 representatives + 12 reference price series:

| Monthly Work | Approximate Attempts |
| --- | ---: |
| Daily recent prices, 21–22 trading days × 1,023 | 21,483–22,506 |
| Daily income detection, 21–22 × 1,011 | 21,231–22,242 |
| Four weekly overlapping endpoints, 52/12 × 1,011 | 17,524 |
| Four other endpoints per quarterly filing | 1,348 |
| Monthly profiles | 1,011 |
| Annual five-endpoint deep reconciliation, monthly equivalent | 421 |
| Illustrative 600 dividend payers × four actions × three windows / 12 | 600 |
| **Illustrative total** | **63,618–65,652** |

These intentionally overlap some checks for revision detection; deduplicating a known identical run can save calls. Actual filing/corporate-action counts vary. Each run would retain the shared 550/minute limiter, immutable monthly and per-job budgets and conservative ambiguous-attempt charges. Recurring retry reserves must be separately approved; no backfill reserve is borrowed. Daily price plus income work alone has a provider-rate floor of about four minutes; database processing is slower and must be measured in a capped canary. No account subscription change is proposed.

FMP has a separate trailing bandwidth quota. The 500 run's financial/price receipts total roughly 262.5 MB across 2,238 attempts; recent-window maintenance bodies should be smaller, but extrapolating their size from full histories would be unreliable. Measure returned bytes, retries and all other site traffic before claiming the 50 GB account allowance is sufficient. Contract display/retention rights remain governed by the separately confirmed agreement. [Published plan limits](https://site.financialmodelingprep.com/pricing-plans).

About 258,000 new daily price rows and 20,000 quarterly endpoint records per year are modest by themselves: roughly 30–100 MB for normalized price/index data and 25–50 MB for new financial records, depending on payloads. **This is not total growth.** Immutable request receipts, repeated overlapping responses and corporate-action vintages could add 1–3 GB/year or more. Copying complete histories daily could add tens of GB/year. The existing 6 GB application stop may arrive within roughly one to three years at the projected 3.39 GB post-backfill baseline, depending on actual retention and revision volume. Measure before adopting a maintenance SLA.

Future content-hash deduplication and lossless private cold archiving could preserve every source response without retaining duplicate large bodies in D1. That requires separate design, retrieval/retention tests and authorization; no cleanup, deletion, archive provisioning or subscription change occurs now. Use D1's account-wide included storage and overage rules, not just this database's size, for costs. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

Before implementation: validate recent-date endpoints/volume and revision semantics; approve finite maintenance policies and retry budgets; benchmark per-company writes and account bandwidth; design immutable price revisions and audit exports; test corporate-action repair, overlapping jobs, failed publication and recovery. Research recalculation is a distinct workload described in the [automation assessment](research-automation-assessment.md).
