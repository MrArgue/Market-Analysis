# Fundamental Momentum: data definitions and methodology review

Review date: 2026-11-27. Status: research comparisons approved for production rollout after final review; published defaults preserved. No universe expansion. See [the decision log](methodology-decisions.md).

## Decisions and versioning

Published fumo-experimental-v1 is preserved: native FMP quarterly ROIC, 12 strictly preceding quarters for transformations, up to 80 prior fiscal-quarter slots for normalization (missing transformed values omitted), current excluded, population SD, minimum 20 valid observations, component caps ±2. Published D1 result rows and the default read endpoint are unchanged. A separate read-only fumo-research-v2 response recalculates from stored statements; no FMP requests, writes, migrations or ingestion are required. Comparison settings and actual per-component sample counts/end dates accompany JSON and calculation CSVs. Nothing here establishes investment efficacy.

Rolling windows: 5/10/15/20 years mean 20/40/60/80 fiscal-quarter slots. Including current substitutes the current slot for the oldest slot; it does not add an extra quarter. Expanding legacy normalization includes transformed fiscal periods ending on/after the configurable calendar anchor. Default anchor 2011-09-01 includes September 2011 periods for off-calendar issuers as well as calendar-quarter companies. Using 2011-09-30 instead would exclude Apple's September 24 period. Anchor affects normalization only, not access to preceding quarters needed to transform each observation. Each historical score uses only periods at/before that quarter and revisions available by that signal's date. Including current is not future leakage, but changes self-normalization and tail magnitudes. Provider-restated first snapshots are still not original point-in-time vintages.

## Three separately identified ROIC definitions

1. **provider-quarterly**: existing FMP key-metrics returnOnInvestedCapital, unchanged. FMP's [FAQ](https://site.financialmodelingprep.com/faqs) says quarterly ratios use a single quarter. Its [formula](https://site.financialmodelingprep.com/developer/docs/formula) uses operating profit after tax divided by equity + non-current liabilities + short-term debt + current capital lease obligations. This denominator includes non-debt liabilities, has no cash deduction and is not our internal capital definition. Stored APH September 2026 reconstructs exactly: operating income 3,020.8m × (1 − 774.5m/2,829.2m), divided by 37,684.2m = 5.821668%. Multiplying by four gives 23.286673%, but cannot reconcile different numerator/denominator methods. The [key-metrics-ttm endpoint](https://site.financialmodelingprep.com/developer/docs/stable/key-metrics-ttm) exposes returnOnInvestedCapitalTTM; endpoint availability for this specific call was not newly tested, and its historical denominator/vintage conventions remain unverified. We do not silently substitute that current snapshot for a historical series.
2. **ttm-net-income-proxy-v1**: TTM standardized netIncome / arithmetic mean of five consecutive quarter-end invested-capital balances. This follows the user-supplied YCharts numerator/averaging description. It is explicitly a **proxy**, not an exact YCharts-equivalent series: YCharts' precise capital definition and attributable-income convention remain unconfirmed.
3. **ttm-nopat-v1**: preferred internal research candidate, TTM NOPAT / the same five-quarter capital average. Four sequential quarterly operatingIncome values are summed. Effective tax rate = sum(incomeTaxExpense) / sum(incomeBeforeTax). NOPAT = TTM operating income × (1 − that rate). No quarterly ROIC annualization, no averaging of quarterly tax ratios, no substitution of net income or provider ratios. Missing inputs, nonpositive TTM pretax income, tax rates outside [0,1], missing/mixed currencies or nonpositive average capital make this candidate unavailable; no statutory rate fallback or silent clipping. The five-quarter balance average is q−4 through q, not just beginning/end balances.

For both internal definitions, invested capital at each quarter-end = totalStockholdersEquity + totalDebt − cashAndCashEquivalents. Debt is taken once from totalDebt (do not add leases again); short-term investments are **not** deducted. All cash equivalents are deducted; no estimate of required operating cash is made. Goodwill/intangibles stay in equity/assets and are **not** subtracted: acquisitions remain part of capital deployed. Minority equity is excluded by using totalStockholdersEquity rather than totalEquity; the net-income proxy uses FMP netIncome, so minority numerator alignment is an explicit unresolved issue. No capitalizing R&D, lease-accounting harmonization or acquisition pro forma adjustment. Financial-sector composite exclusion remains. REIT accounting review remains. These are transparent research conventions, not assertions that any provider is superior.

Internal September 2026 comparison values on the stored statements (fractions shown here as percentages):

| Company | Native quarterly | Net-income proxy / 5-quarter capital | NOPAT / 5-quarter capital |
|---|---:|---:|---:|
| APH | 5.8217% | 24.0452% | 26.2060% |
| AAPL | 12.2833% | 89.6260% | 88.9652% |
| MSFT | 5.6955% | 27.5714% | 25.3365% |
| XOM | 3.6737% | 13.9721% | 12.5163% |

APH's proxy does not equal the supplied 19.609% YCharts value. That residual is an explicit capital-definition/attribution question, not a reason to rescale the series. All five quarterly capital balances and numerator/tax intermediates are included in comparison exports.

## Normalization reconciliation

Stored AAPL latest CFO: expanding anchor 2011-09-01, current included, 61 transformed observations, September 24 2011 through September 26 2026 yields z = **−0.061543991875665456**, matching the supplied reconciliation. Published v1 remains approximately −0.45539. APH September 2011 through September 2026 likewise contains 61 slots before component-specific validity filters. Neither the chart display range nor its date-axis selector changes the normalization window.

## Interest burden

Workbook baseline is direct TTM interest expense / TTM EBIT; transformed value is the preceding 12 burdens' mean minus current burden. This is already the production raw/z calculation. The earlier reciprocal-of-average coverage calculation is retained only in explicitly relabeled reciprocal comparison columns; it is not the workbook baseline.

Stored latest AAPL: all four income statements report interestExpense=0; verifiedInterestExpense is null because zeros have not been corroborated against filings. EBIT is positive. Cause: **provider-reported zero, unverified**, plus unavailable comparison window, not zero economic financing cost. Stored latest XOM: December 2025 interestExpense=−80m; March/June/September 2026 are +295m/+227m/+183m. The negative value is not silently absolutized or treated as zero, so TTM burden is unavailable. Other cases are separately flagged: missing expense, missing quarter, missing EBIT, nonpositive TTM EBIT, incomplete 12-quarter comparison, short normalization history, zero SD and verified-zero neutral. Original-filing check: [ExxonMobil's fourth-quarter 2025 release](https://corporate.exxonmobil.com/news/news-releases/2026/0130-exxonmobil-announces-2025-results) reports positive interest expense **163m** for the quarter (603m full year), contradicting stored FMP −80m. This is a confirmed provider-versus-filing discrepancy, flagged separately; no value is overwritten. [Apple's FY2026 10-K](https://s2.q4cdn.com/470004039/files/doc_financials/2026/_10-K-2026-As-Filed.pdf) aggregates other income/expense and discusses term-debt interest exposure; its face statement does not establish zero interest expense. We retain unknown rather than infer expense from net other income or cash interest payments.

## APH operating margin: reported versus adjusted

Stored income statement inputs (USD millions):

| Quarter | Revenue | Reported operating income |
|---|---:|---:|
| Dec 2025 | 6,439.0 | 1,770.1 |
| Mar 2026 | 7,620.1 | 1,831.8 |
| Jun 2026 | 8,758.1 | 2,584.6 |
| Sep 2026 | 10,229.7 | 3,020.8 |

TTM totals: revenue 33,046.9m, operating income 9,207.3m, margin **27.861312%**. The company's [Q1](https://investors.amphenol.com/news-and-events/news-details/2026/Amphenol-Reports-Record-First-Quarter-2026-Results/default.aspx), [Q2](https://investor.amphenol.com/news-and-events/news-details/2026/Amphenol-Reports-Record-Second-Quarter-2026-Results/default.aspx), [Q3](https://investors.amphenol.com/news-and-events/news-details/2026/Amphenol-Reports-Record-Third-Quarter-2026-Results-and-Announces-Dividend-Increase-and-New-Stock-Repurchase-Program/default.aspx) and [Q4 2025](https://investors.amphenol.com/news-and-events/news-details/2026/Amphenol-Reports-Record-Fourth-Quarter-and-Full-Year-2025-Results/default.aspx) reconciliations support a distinct adjusted-income series. Q3's adjusted nine-month income is 7,725.1m; adding adjusted Q4 2025 income of 1,770.1m gives 9,495.2m, or **28.732498%** on the same revenue, matching the supplied 28.7325% to rounding. The 287.9m gap equals the 2026 nine-month GAAP/non-GAAP adjustments. This is strong numerical evidence for an adjusted-versus-reported distinction, not proof of YCharts' internal definition. Earlier stored GAAP TTM margins are 26.000046% (March) and 27.191882% (June); their supplied YCharts numerical values were not provided for an exact comparison. Retain reported operating income in production; no adjusted series is imputed.

## APH CFO: quarter allocation and accounting transition

The original [March 2010 10-Q](https://www.sec.gov/Archives/edgar/data/820313/000110465910026341/a10-5737_110q.htm) reports Q1 CFO **31.843m**, including an **−82m** receivables securitization adjustment associated with ASU 2009-16. The original [June 2010 10-Q](https://s21.q4cdn.com/564806605/files/doc_financials/2010/q2/10Q-2010-Q2.pdf) reports six-month cumulative CFO **135.871m**, so standalone Q2 is **104.028m**.

Stored FMP standardized quarters instead show Q1 **113.843m** and Q2 **22.028m**. Their sum is still 135.871m: the 82m adjustment is effectively shifted between the two quarters. This explains both rolling TTM discrepancies: March 2010 FMP 553.375m is 82m high relative to filing-based 471.375m; March 2011 FMP 418.788m is 82m low relative to filing-based 500.788m as Q1 exits but Q2 remains in the rolling window. This is not a blanket quarterly-versus-YTD sum bug in our code. Whether FMP's shift arose from revision extraction or standardization cannot be determined from its single stored snapshot. The two source quarters and affected comparison metrics receive a filing-discrepancy flag. Stored values remain unchanged; a future correction requires explicit provenance/versioning rather than a hard-coded numeric replacement.

## Statement audit and security

format=audit-csv exports a whitelist of underlying numeric inputs per quarter and stored revision: revenue, operating income, EBIT, pretax income, tax expense, net income, interest, CFO, equity, debt, cash, goodwill/intangibles and provider capital fields. Currency amounts are full currency units, ratios are fractions; balance sheets are instant, statements are provider-standardized quarter amounts. Original endpoint path, exact field name, fiscal period, filing/acceptance/effective availability/observation dates, revision hash, provider availability and inferred-availability indicator are retained. An EBIT field may have been derived from pretax + verified positive interest at ingestion, and this ambiguity is labeled. Hashes identify observed payload changes, not SEC amendment numbers or original filing vintages. Missing and zero remain distinct. Existing intermediate CSV calculations remain available; comparison CSVs include settings, candidate ROIC inputs and actual normalization sample dates.

No new administrative routes, Access policy changes, credential changes, raw unfiltered provider payload exposure, full-universe calls or schema changes. Public comparison GETs read pilot data only; diagnostics authentication and write guards are untouched. The original APH workbook is private and absent from this branch. The workbook-derived numbers in this report are the reconciliation figures supplied by the user, not a claim of renewed inspection of the private file.

## Validation and open decisions

Automated tests cover rolling/expanding windows, current inclusion, off-calendar fiscal anchors, sample endpoints, population SD, no future observations/revisions, three ROIC definitions, tax/currency/capital exclusions, caps, source audits, API validation, export and unchanged default responses. A regression reconciliation verified exactly unchanged values for 24,000 component metrics/intermediates plus all 480 published robust composites. Local reconciliation uses the existing 1,920 stored statement snapshots for four pilot companies; no FMP calls were made. Review before deployment and universe expansion: confirm the desired internal capital conventions, net-income attribution, YCharts capital definition only if exact replication is useful, and empirical performance of NOPAT-based signals. Provider TTM endpoint comparison and reconstruction of complete quarterly interest histories remain additional bounded investigations, not prerequisites silently assumed passed.

Validation outcome: full suite 248 passed, 1 skipped, 0 failures; local Worker dry-run build passed. All 12 company/method combinations and 8 local CSV exports passed actual stored-data checks. Browser checks confirmed the anchored CFO result, ROIC choices, sample ranges, historical-table columns and no JavaScript errors. Production read-only checks reconfirmed HTTP 200 for the four research pages and Access redirects for diagnostics. No deployment or FMP requests occurred.

