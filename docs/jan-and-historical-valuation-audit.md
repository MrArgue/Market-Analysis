# JAN Identity and Historical Valuation Inputs

## JAN: Six Literal-Null Source Identifiers

“January” refers to ticker JAN, Janus Living, CIK 2100805. The six records are income/cash pairs for 2025-03-31, 2025-06-30 and 2026-03-19. Their raw `cik` value is the literal string `null`; it is not a second company identity. The cached issuer/profile/security/price identity agrees with 2100805. Do not alias JAN to Healthpeak or replace historical identifiers by ticker alone.

The four 2025 records use filing/accepted dates equal to period ends; their usable availability date is already null. Filling CIK would not make those dates valid. March 19 income/cash records have availability 2026-03-23; the balance record has the proper CIK. The provider labels this period fiscal 2025 Q4, but the stub/predecessor scope is unresolved: income shows revenue $322.925M and net income −$57.834M, while cash flow shows net income +$9.617M and OCF $42.791M. Do not assert those values describe the same period, automatically redate them or combine them into a clean recurring-quarter series without reconciliation.

Primary evidence: [JAN March 2026 8-K](https://www.sec.gov/Archives/edgar/data/2100805/000110465926033294/tm2533329d16_8k.htm), [March 19 filing index](https://www.sec.gov/Archives/edgar/data/2100805/000110465926032126/0001104659-26-032126-index.htm), and [Healthpeak June 2026 filing](https://www.sec.gov/Archives/edgar/data/765880/000162828026053373/peak-20260630.htm). These establish the IPO/separation, JAN issuer and Class A/operating-partnership complexity; they do not validate all provider quarter mappings. The IPO closed March 23 and trading began March 20. Cached prices begin March 20 and contain 171 sessions through November 20, consistent with a new trading security, not a null-CIK-induced price offset.

Six fiscal periods are stored, only four with usable dates; frozen A–F composites have no eligible scores because normalization warm-up is insufficient. Preserve raw values, flag stub-period comparability, and withhold affected historical interpretations. The null identifiers themselves do not alter arithmetic or price dates. Future ingestion must distinguish known missing metadata from a conflicting numeric CIK. The filing-backed XOM bridge remains unchanged.

## Existing Financial Fields: Zero Additional Provider Calls

The 59-company stored statement audit found no actual point-in-time `commonStockSharesOutstanding`, `sharesOutstanding` or `numberOfShares` fields in canonical source statements. Basic and diluted weighted-average share fields each have 5,713 finite income observations (three zeros; 451 lack usable availability). These are period averages, not dated actual shares. Common-stock book value is money, not a share count.

Balance fields have 5,666 finite observations each across 59 companies, including debt, cash, preferred stock, minority interest and leases; 412 lack usable availability. Zero/missing semantics still need issuer-level review. Examples requiring flags rather than repair: five negative cash balances (PPLI 2019-03-31; CZR 2013-03-31; APPF 2014-03-31; BSY 2019-03-31; AMCR 2017-09-30), 28 negative minority-interest observations, and 29 negative capital-lease observations. Original provider values remain unchanged.

The earlier nine valuation probes remain reference data. EV share counts matched basic weighted-average shares for AAPL/CNC in all five tested quarters each. AAPL's 2020 historical-cap implied share base matched a later September quarter filed October 30 even for earlier August/September price dates. This is not certified point-in-time history. The unadjusted endpoint used `adj*` field names despite a visible split discontinuity, so field naming alone cannot establish adjustment basis.

## Proposed Transparent Valuation Convention

Security capitalization requires compatible unadjusted formation-date price × actual shares from the latest public share measurement available at formation. Carry-forward is explicitly a dated estimate with reporting lag, not an observed daily share count. Apply only executed splits known by formation; never later-period shares or future split factors. Keep weighted-average basic/diluted alternatives separately named if investigated, not silently substituted. No new valuation calculation is deployed here.

Company capitalization requires summing economic security classes without double-counting cross-listings, voting-only classes or partnership interests. GOOG/GOOGL/nontraded classes and JAN Class A-2/OP units require explicit treatment. Retain class-level identity, ticker history, currency, source and publication dates. Current quotes/share counts cannot backfill earlier valuations.

Research EV may add compatible dated debt, preferred equity and noncontrolling interests and subtract eligible cash. Book preferred/NCI inputs are proxies, separately labeled. Align consolidated debt with the equity scope, avoid adding leases twice if already in debt, distinguish missing from reported zero, and review negative cash/NCI rather than zeroing or taking absolute values. Definitions of restricted cash, investments and operating cash must be explicit. As-known filing availability is required; restated current histories remain potentially vintage-biased.

## Focused Follow-Up Plan, Not Executed

First inventory filing cover-page share measurements, balance definitions and exact publication dates for AAPL's 2020 split, Alphabet's economic classes and JAN's IPO/OP structure. Reconcile these to stored statements and previously tested prices, preserving source references. Then propose a tightly budgeted original/as-reported share-input test, with exact official endpoint parameters and symbol/date windows established before approval. Validate shares, economic units, split continuity and formation-date availability before any broad valuation ingestion. Additional provider calls require separate authorization; none were made for this investigation.
