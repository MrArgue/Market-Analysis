# 250-Company Expansion: Verified Completion and Recovery

Verified November 30, 2026 Pacific. The **same saved job completed** all 250 frozen company slots and coverage partitions, with **1,345 of 1,350 additional provider attempts**. No 500-company expansion, valuation ingestion, subscription change, security-policy change or quantitative-default change occurred.

## Production Recovery

- [PR #63](https://github.com/MrArgue/Market-Analysis/pull/63), merge `d2a8f4a74fc7013ab861e65d06322ec889f4d7fe`: strict company-price quarantine, source/checkpoint preservation and research exclusions. PL's live recovery consumed **zero** new attempts at the saved 143 counter.
- [PR #64](https://github.com/MrArgue/Market-Analysis/pull/64), merge `899f19d1b5d063e82e31306b45f0ce4ea98d77db`: exact filing-supported AU predecessor/successor identity, retaining source CIKs. Its saved income receipt replayed at **730** consumed, without another provider request. Unknown identities still stop globally.
- [PR #65](https://github.com/MrArgue/Market-Analysis/pull/65), merge `e6ed88aee13493cb64101705f128d3d0f7fe05dd`: reject/quarantine PEG's unverified financial reporting scope; no parent/subsidiary identity alias. Its recovery stayed at **1,162** consumed and inserted zero PEG statements/results.

Every recovery passed exact-head GitHub checks, local regression and Worker dry-run build, deployed disabled first, and used the existing no-fresh-request gate before approved-mode continuation. Final recovery regression: **329 passed, zero failed, one existing skip**; package 690.03 KiB / 170.38 KiB gzip. Existing queues, D1 migration 0004 and five-minute repair Cron were reused. These recoveries required **no new migration or infrastructure**. Automatic preview-build settings were restored after each review publication. Access, secrets and optional telemetry defaults remain unchanged.

The immutable job is `b1240034-7a55-4ff2-9af8-c8b3fd63d675`; frozen manifest hash `b326d8e9671f9f8d89d2dd1570e31d53f4a076abf50eeec474aaafe088e89f7f`. It finished **ready**, sequence **1,771**, at **2026-12-01T05:41:12.887Z** (November 30, 21:41 Pacific). No replacement job or budget reset was used. Original raw receipts remain retained. No exactly-once provider guarantee is inferred from this successful run; ambiguous responses still consume budget and stop processing under the existing policy.

## Coverage Means Different Things

| Measure | Verified Count |
| --- | ---: |
| Frozen company slots processed / profiles | 250 |
| Complete financial datasets | **249** |
| Validated stock adjusted-price histories | **249** |
| Companies with both complete data types | **248** |
| Shared validated SPY/sector ETF references | 12 |
| Companies with any valid latest metric at November 20 cutoff | 249 |
| Companies with any scored, available forward outcome across A–F/horizons/periods, before panel cohort gates | 189 |
| Financial datasets quarantined | 1: PEG |
| Price datasets quarantined | 1: PL |

The two sets of 249 are different. PL retains usable financial inputs but no validated adjusted history. PEG retains its parent profile and validated prices but no accepted financial statements. Public PEG fundamental/factor requests explicitly return quarantine status; PL's stored 22-quarter cash-flow calculation and 9,905-byte CSV export worked with zero provider calls. Prior 100-company sources and 112 reference/stock histories were reused; 149 new complete financial datasets and 149 new validated stock histories were added.

The universe remains the first 250 entries of `factor-universe-20261127-v1`, sourced from October 29, 2026 IWB holdings under the original deterministic selection. Sector counts: Industrials 56, Information Technology 45, Health Care 29, Consumer Staples 23, Consumer Discretionary 22, Real Estate 18, Materials 18, Utilities 15, Communication Services 12, Energy 11 and Financials 1. The financial company remains excluded from operating-capital FuMo composites. Current membership/classification is not historical Russell membership.

## Preserved Sources and Provider Accounting

| Measure | Before | After |
| --- | ---: | ---: |
| Total stored financial source records | 49,017 | 114,183 |
| Source JSON bytes | 59,659,920 | 138,775,304 |
| Physical database bytes, recorded engine baseline/final | 1,436,332,032 | 1,753,935,872 |

Growth: **65,166 source records**, **79,115,384 source bytes**, and **317,603,840 physical bytes** (about 0.318 GB). The physical measurement includes receipts, published calculations, compact prices, coverage, indexes and shared-cache effects; it is not a raw-source-only measure. It fits the prior 0.30–0.45 GB planning range and remains below the 6 GB safety stop.

Original 100-company totals remain **49,017 source rows / 59,659,920 bytes** and **9,887 published result rows / 37,339,205 bytes**. These are aggregate preservation checks, not a cryptographic comparison of every shared database row. APH/AAPL/MSFT/XOM published 120-row histories matched their saved baselines exactly. The retained 50-company research response also matched its full prior fingerprint (`a528d3944712ed02eddeab1a605c3b62f448b4f3f87e213afd54af5cc6cd9b0d`). Original pilot/50/100 studies were not replaced.

Actual attempts: **896 financial + 449 adjusted-price windows = 1,345**, with 1,345 unique request keys, one ordinal each, all saved HTTP 200 responses, and zero failed/uncertain/retry receipts. HTTP success is transport access, not research-data validation: PL and PEG still failed separate quality checks. Four PEG financial endpoints and one PL price window were skipped before reservation; no consumed request was refunded. Five allowed attempts remain unused. The old completed 100-company counter remains 399.

Peak observed rolling-minute reservations were **45**, below the shared 550/minute guard and the user's stated 750/minute FMP cap. Decoded provider-response bytes totaled **155,840,173**; this is not FMP's billed bandwidth meter. Last provider receipt finished **05:27:42.305Z**, followed by cache-only coverage through 05:41:12.887Z. The full saved job's wall interval includes the earlier interruption, deployments and manual filing review; it must not be presented as continuous processing time.

## Quality Exceptions and Metric Eligibility

PL's June 11, 2021 adjusted close 9.96 exceeds high 9.95. Its original response and separate 9.9546 monitor observation remain unchanged. Common rounding/adjustment does not justify silently repairing the tuple, and the date belongs to the predecessor/SPAC period. [PL investigation and quarantine policy](price-dataset-quarantine.md).

PEG's September 30, 2026 income row reports subsidiary CIK 81033 rather than parent 788784. The jointly filed report may explain metadata confusion, but parent consolidated scope is not established. No alias was created and no financial observation accepted. [PEG investigation and rejection policy](peg-fundamental-quarantine.md).

AU's separate successor issue is resolved by original 2023 filings through the exact existing identity-bridge mechanism, retaining both provider CIKs. [AU review](au-successor-identity-review.md). APH CFO, XOM interest, JAN predecessor/stub/null-ID issues remain unchanged; SNDK's two invalid/null cash-flow identifiers are retained and flagged. Ninety raw-provider/issuer sector differences are recorded, including naming synonyms and real classification disagreements; frozen issuer sectors govern research proxies.

Nonempty stored histories span **6–123 fiscal periods**. All **30 metrics and 11 transformations** were evaluated. Latest native/NOPAT/pretax raw ROIC eligibility is **249 / 185 / 237** companies, with **21,194 / 15,685 / 19,674** historical raw observations. The separate strict coverage-only composite comparison contains **11,607 / 7,504 / 11,450** native/NOPAT/pretax quarters. These alternatives are not selected production models.

Stored source reporting dates remain incomplete: income **1,721/22,976**, balance **1,483/22,729**, and cash flow **1,594/22,830** lack usable availability. All 23,034 native metric records lack their own direct publication timestamp; prepared ratios retain the existing linkage to the latest dated income/balance/cash inputs, with inferred-vintage limitations. Earnings dates are not substituted as proof of statement availability. Stored income observations contain **2 missing, 7,587 zero and 100 negative interest-expense values**; these remain distinct flags, not automatic numeric corrections. Tax, capital, EBIT and normalization exclusions remain in detailed company/metric exports.

Frozen model coverage at November 20:

| Model | Companies With Any Score | Quarterly Scores |
| --- | ---: | ---: |
| A | 190 | 11,607 |
| B | 157 | 7,504 |
| C | 156 | 7,163 |
| D | 155 | 6,603 |
| E | 156 | 7,163 |
| F | 156 | 7,163 |

There are **6,597** all-six matched quarterly observations. Financial data presence does not imply sufficient components, normalization, reporting dates or mature forward outcomes. Detailed [company coverage](fundamental-250-company-coverage.csv), [metric coverage](fundamental-250-metric-coverage.csv) and [dataset exceptions](fundamental-250-dataset-quarantines.csv) retain exclusions instead of zero-filling them.

The date/exclusion audit checked **195,000 formation rows and 90,532 scored monthly signals**, finding zero stored-availability/execution-date violations, zero quarantined-price outcomes and no quarantined-fundamental signals. This checks causal use of supplied date fields, not original-vintage point-in-time authenticity. Complete formation-group and sample-size gates apply separately.

## Research, Costs and Next Milestone

[Expanded research findings and all-model CSVs](fundamental-250-results.md) retain six frozen models, 1/3/6/12-month absolute/market/sector returns, model-specific and matched coverage, eligible quintile/decile sorts, component/leave-one-out analysis, sector/subperiod results, correlations, persistence and company sensitivity. The production research page links these expanded findings while retaining the original pilot/50-company interactive datasets. No winning methodology, new holdout or production-default change is selected.

Workers Paid remains $5/month plus usage. About 5,313 ordinary message operations are implied by 1,771 units, before operational duplicates/retries; Paid includes one million operations, then $0.40/million (about $0.0021 for that ordinary workload if allowance were exhausted). Dashboard measurements showed approximately 1–2-second consumer lag and zero reported retries; counters are delayed. Actual queue totals, CPU, D1 rows and account-wide invoice effects must not be inferred from forecast alone. Added storage would be about $0.238/month if entirely above the shared included allowance. No subscription was upgraded; no zero-invoice guarantee is made.

Remaining limits include current-member/sector survivorship, missing or inferred publication dates, statement restatements, ETF inception/history gaps, predecessor economic continuity, provider-value discrepancies and overlapping/repeated observations. The previously examined 2021–2025 period remains exploratory. Conditional returns are not a complete stock-selection strategy or implementable portfolio backtest; FuMo remains one input to broader fundamental research.

The future 250→500 proposal remains **2,250 one-pass additional requests** (250×6 financial + 250×3 price windows), excluding retries, refreshed references, quarantine reconciliation and valuation. Current growth extrapolates to roughly **0.53 GB more**, about **2.28 GB total** before other cache/vintage effects; remeasure and retain a conservative margin. A separately reviewed manifest, immutable budget/schema handling and explicit retry reserve are needed before authorization. Carry unresolved quarantines forward; do not reset this completed job. **No 500-company ingestion has started.**
