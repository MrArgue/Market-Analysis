> Updated implementation status: see [Historical Integration Review](historical-integration-review.md). The earlier unwired prototype notes below are retained as preparation history; the new registered review scope is explicitly limited to zero-call retained benchmark staging. Broad acquisition remains blocked.

# Historical Ingestion Preparation and Maintenance Completion

## Verified evidence and preserved boundaries

The 31-slot pilot is complete and disabled: 31 initial attempts, zero retries, 31 settled receipts and 4,313,688 raw bytes. All original response hashes were verified locally. This assignment reuses that evidence without new FMP calls. Production code remains the PR #86 merge until separately verified PR #87 deployment; research PRs #81–83, historical ingestion and reader integration are not included in that rollout.

The retained membership anchor has 503 securities and 500 reported CIK groups. The saved changelog has 1,534 rows. These are provider-record counts, not independently certified historical companies. A local parser wrongly discarded six explicit additions when the company-name field was blank; the corrected replay preserves them. The original and corrected outputs remain separate. No historical issuer alias is approved by a ticker match.

## Supplemental endpoint proposal

FMP documents [`delisted-companies?page=0&limit=100`](https://site.financialmodelingprep.com/developer/docs/stable/delisted-companies), the unfiltered [`symbol-change`](https://site.financialmodelingprep.com/developer/docs/stable/symbol-changes-list) list, and per-symbol [`splits`](https://site.financialmodelingprep.com/developer/docs/stable/splits-company) and [`dividends`](https://site.financialmodelingprep.com/developer/docs/stable/dividends-company). Public examples do not establish earliest available dates or completeness. The symbol-change page supplies no documented pagination contract; do not invent one.

The proposed manifest contains up to 20 delisted pages of 100, one symbol-change request, and eight split/dividend requests for ATVI, CELG, SIVB and SIVBQ: **29 initial, two proposed retries, maximum 31**. This is a new, unapproved allocation, separate from the exhausted pilot. Pages after the first short/empty page are skipped. Repeated bodies, inconsistent ordering, truncation, access failures or ambiguous receipts stop processing. Retain observed oldest/newest dates and report uncovered history rather than declaring complete coverage. Per-response cap is 2 MB; aggregate raw cap 30 MB; reserve 80 MB. Retry only genuine reviewed transient failures; never repeat an empty, uncertain or identity-conflicting call using the reserve.

The earlier small delisting probe tested the first ten entries; reuse its saved evidence but do not mistake it for a complete 100-entry page. The former-symbol pilot already demonstrates use of ordinary statement and dividend-adjusted price endpoints for inactive names. No separate inactive-only financial retrieval path was established. FMP's [FAQ](https://site.financialmodelingprep.com/faqs?code=analyst) warns that a retired symbol's retained history can cease to represent the old issuer when the symbol is reused. Store permanent identities and dated mappings; never use the latest symbol lookup as historical identity proof.

These lists can identify candidate delisting dates and ticker transitions. They cannot by themselves establish S&P membership, merger accounting continuity, share-class equivalence, cash/stock/CVR consideration or economic delisting proceeds. Preserve the [alternative-source assessment](historical-membership-source-assessment.md); FMP plus supplemental evidence is a candidate reconciliation route, not a certified historical universe.

## Actual pilot indicator eligibility

Reusing the production normalizer and frozen model engine gives these **numerically eligible quarterly scores**, before membership/accounting/vintage/return eligibility:

| Symbol | A | B | C | D | E | F |
|---|---:|---:|---:|---:|---:|---:|
| ATVI | 56 | 42 | 41 | 22 | 41 | 41 |
| CELG | 14 | 11 | 11 | 11 | 11 | 11 |
| SIVB | 0 | 0 | 0 | 0 | 0 | 0 |

SIVB is excluded because the frozen Models A–F exclude Financials; no method is changed to manufacture eligibility. SIVBQ has no separately requested financial statements and remains unavailable for those models. Each source kind is matched by fiscal quarter; all matched periods have consistent period-end dates. Filing/accepted-date fields exist on all retained statement rows. Vendor metrics availability is inferred by the existing normalizer from the three statement dates; it is not original-vintage evidence. Earnings forecasts after acquisition/failure are not substitutes for actual filing dates. CELG's empty profile and earnings responses coexist with CIK-consistent statements and prices; the exact provider reason is unresolved, so duplicate requests are not proposed.

**ATVI accounting boundary:** the [2008 company filing](https://www.sec.gov/Archives/edgar/data/718877/000110465909008366/a09-5197_1ex99d1.htm) identifies the July 9, 2008 combination as a reverse acquisition with Vivendi Games as accounting acquirer. A constant CIK does not make the old standalone Activision series comparable to the new accounting history. A separately labeled validation using only periods from the first complete post-combination quarter, December 2008, produces **22 numerically eligible quarters for each of A–F**, March 2018–June 2023. This is source-boundary validation using unchanged models, not a new investment study. The earlier unrestricted counts above are retained as arithmetic diagnostics and must not be called fully accounting-validated history. No pre-2008 statement is deleted or silently restated.

Technical Score retains 50/100; OBOS retains a 200-session ratio reference, prior-only 2,511-observation rank window, minimum 252 prior valid distances and 5/95 thresholds. With existing frozen benchmark inputs only, numerical Technical Score / OBOS counts are ATVI 1,241 / 889, CELG 908 / 556 and SIVB 1,737 / 1,385. No series reaches a full 2,511-prior-distance OBOS window on those aligned inputs. ATVI's XLC proxy starts in 2018; do not fabricate pre-inception prices. Historical sector assignment remains a separate limitation.

SIVB lacks 101 dates observed in both retained peer price series from August 18, 2005 through January 11, 2006. Peer calendars are corroboration, not independent exchange certification. The gap is unrelated in time to the 2023 bank failure; its cause is unresolved. Do not fill it or consume a new request merely to reproduce it.

SIVBQ retains the invalid October 20, 2023 OHLC row and 12 zero-volume carried-price rows before the documented March 28 OTC transition. The full series is not research-validated; no automatic SIVB/SIVBQ splice is accepted. Independently documented common-equity cancellation on November 7, 2024 supports a terminal-event dependency, not a fabricated March 2023 zero. ATVI's $95 cash and CELG's cash/BMY/CVR legs require explicit share/adjustment/payment rules and consistent successor data. Last quotes are never terminal investment returns.

All numerical results are classified partial or unavailable for publication until relevant identity, listing, membership, source-quality and terminal dependencies pass. Evidence retention, structural validation, signal calculation and investable return eligibility are separate states.

## Review implementation and exact release blockers

`historical-ingestion.js` supplies a frozen-plan validator and bounded one-unit engine. It uses the existing queue runtime's lease guard/request-accounting/checkpoint contracts and existing generalized systemic-cluster policy. It validates permanent issuer/security IDs, dated ticker intervals, exact endpoint units and response hashes. Missing endpoints alone request retrieval; saved responses replay without provider work. Recognized issuer/mixed-reporting-entity/quarter-structure/price failures reject only the affected dataset; unknown routing, hash, budget, storage, lease or systemic failures stop. Valid structure stages data with **both research eligibility flags false**. No alias acceptance, filtering around issuer conflicts, source repair or publication occurs.

The protected operator panel and state-based control model are prepared but **not mounted in production**. The proposed registry migration is additive, preserves existing data and is **not applied**. It does not modify current ingestion journals or approve a new scope. The existing journal has fixed CHECK-constrained milestone scopes: executable historical job registration, the durable adapter, raw-byte retention hook and factory wiring require a further reviewed migration/integration patch after the exact historical plan is frozen. The current provider receipt engine stores normalized JSON, so it cannot on its own satisfy exact raw-byte retention. Do not claim this review core is a production-ready autonomous job or route an arbitrary plan through the current numeric milestone selector.

Reuse existing Queues/outbox/repair Cron rather than provision another worker or queue. The eventual adapter must atomically CAS the checkpoint and next outbox intent, use existing persistent split attempt accounting before transmission, forbid replay of uncertain receipts, retain exact bytes before validation and make staging idempotent by source hash. Cron may repair only an authorized saved dispatch, never create a job. A browser session is needed for protected creation/control only. These contracts must pass D1/queue integration fixtures before deployment authorization.

## Fixed next-stage proposals and storage

The supplemental manifest above is separate from a **nine-initial plus one-retry** benchmark-warmup proposal: SPY, XLV and XLF over 2005–2009, 2010–2014 and January 1–November 19, 2015. Existing later benchmark data and all 31 pilot responses are reused. These nine calls are not authorized and require permanent security/adjustment-vintage review; XLC has no pre-inception backfill. No new financial request is proposed for an already answered pilot endpoint.

The prior row-level inventory reproduces 835 missing financial endpoint datasets + 165 profile checks + 498 assumed price windows = 1,498. Reusing the three pilot issuers removes 18 financial/profile and nine old coarse price allocations, leaving **1,471 conditional attempts**. This inventory retains unresolved ticker labels and assumptions; it is not an executable full historical-company manifest. Supplemental evidence and corrected dated membership/security mappings must settle the identities, windows, terminal dependencies and actual reusable vintages first. The two SIVBQ requests were outside that older inventory. No unused budget transfers.

The last pilot audit measured 3,795,435,520 physical bytes, leaving 2,204,564,480 beneath the unchanged 6 GB safeguard. Pilot raw bytes were 4.31 MB; baseline physical growth was 5.86 MB. A broad planning range is roughly 83–148 MB additional raw responses and 180–450 MB retained/version/index growth, not a measured forecast. The manifest caps and storage meter, not those ranges, must gate execution. Financial history depth and response sizes vary; older history/benchmarks/terminal evidence are additional explicit dependencies.

## Maintenance publication readiness

The existing reader inventory remains authoritative. The review-only `maintenance-reader-overlay.js` adds a fail-closed compatibility adapter: frozen mode never reads a live head, held/quarantined heads cannot overlay a baseline, and issuer/security/dataset/methodology/basis/cutoff/version must match. A price bundle requires coherent stock/sector/market basis, cutoff and volume basis. It is not wired into public routes. The deployed heads do not yet expose every required identity/basis field, so an unaugmented head must fall back rather than be guessed compatible.

Next integration requires head metadata/version conversion, dependency-aware cache invalidation and route-level regression tests for the chart, monitor, factors and FuMo. Preserve default FuMo separately from frozen research Models A–F. No new reader integration or recurring maintenance is deployed in this assignment. Corporate-action/revision reconciliation, monthly initial/retry allocation, account-wide bandwidth and measured recurring storage growth remain activation gates; the proposed 60,000/1,200 allocation is still unapproved.

The subsequent stored-only APH/CRM/MSFT canary requires a naturally completed session after December 7, 2026. If unavailable, leave pending; do not alter clocks, reorder companies to evade duplicate protection, wait continuously or issue provider calls.
