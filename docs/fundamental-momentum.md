# Fundamental Momentum

For the completed pilot reconciliation, proposed read-only comparison controls and current data-quality findings, see [Methodology review](fundamental-methodology-review.md). The initial implementation/coverage notes below describe the pre-deployment state; the nine-company pilot has since been ingested.

The pilot adds a public, read-only research tab and Access-protected operator tools. It uses the existing `market-analysis` Worker, `market-research-db` D1 binding and server-side `FMP_API_KEY`.

## Data access and coverage

FMP’s public developer catalog documents the stable paths below. Documentation access establishes path names. The development workspace had no FMP secret, authenticated Worker session or Cloudflare credentials, so live subscription access, response metadata and pilot coverage remain unverified. No production records were written.

| Probe | Stable API path |
| --- | --- |
| Quarterly standardized statements | `income-statement`, `balance-sheet-statement`, `cash-flow-statement` |
| Quarterly ratios | `key-metrics` |
| Company earnings dates | `earnings` |
| As-reported statements | `income-statement-as-reported`, `balance-sheet-statement-as-reported`, `cash-flow-statement-as-reported` |
| Historical membership | `historical-sp500-constituent` |
| Adjusted and sample delisted history | `historical-price-eod/dividend-adjusted` (bounded to January 2020, using ATVI for the delisted sample) |
| Delisting records | `delisted-companies` (first 10 records) |
| Company identifiers and classification | `profile` |

[Financial Modeling Prep stable API catalog](https://site.financialmodelingprep.com/developer/docs/stable)

Each probe issues one request and reports HTTP status, successful response bytes, row count, first and last dates, identifiable quarter gaps, duplicate fiscal quarter rows, filing and acceptance timestamps, and numeric interest and ROIC evidence where present. Diagnostics omit response bodies, credential-bearing URLs and provider exceptions. The probe for each dataset is independent of ingestion.

| Pilot | Live coverage |
| --- | --- |
| AAPL | Pending. Investigate reported zeros against original filings before treating them as zero borrowing cost. |
| APH | Pending. Workbook comparison requires the full workbook. |
| MSFT | Pending |
| CAT | Pending |
| XOM | Pending |
| AMZN | Pending |
| JPM | Pending. Statement data and component inspection only. |
| PLD | Pending. REIT comparability warning. |
| PLTR | Pending. Short history may leave some scores unavailable. |

A standardized snapshot can repeat restated values under an original filing date. Duplicate rows and comparisons to as-reported records may identify changes but do not establish complete historical vintages. Validate the provider's quarterly ROIC definition, quarter labels, currency consistency and expense signs on authenticated responses before relying on the scores. Positive standardized interest expense is used provisionally. Zero or negative provider values are retained as reported and excluded from scoring until corroborated. EBIT uses the provider value when present, otherwise pretax income plus positive interest expense. The math supports neutral scores for a series of independently verified zero expenses. The pilot does not certify any zeros automatically.

## Methodology

| Component | Underlying metric | Transformation |
| --- | --- | --- |
| ROIC | Provider quarterly ROIC | Current minus preceding 12-quarter average |
| Interest | Four-quarter interest expense divided by four-quarter EBIT | Prior average minus current burden; EBIT must be positive |
| Revenue | Fiscal quarter revenue divided by same quarter last year's revenue, minus one | Current growth minus prior average |
| Cash from operations | Four-quarter CFO | Current divided by prior average, minus one |
| Operating margin | Four-quarter operating income divided by four-quarter revenue | Current margin minus prior average |

Fiscal quarter identities determine comparison windows and TTM spans. Missing quarters create gaps. The experimental CFO calculation excludes baselines at or below the larger of one reporting-currency unit and one basis point of current TTM sales. The legacy comparison preserves mathematically defined CFO values and applies the reciprocal of average coverage for interest. The legacy comparison uses the same complete-window and historical normalization rules. Exact workbook parity, including its available-observation and normalization conventions, requires the original workbook.

Historical normalization uses population standard deviation, excludes the current quarter and requires at least 20 valid transformations in the preceding 80 fiscal quarters. Zero variance yields no score, except for verified constant-zero interest burden. Each component is capped at ±2 before averaging. The robust composite requires four components. The uncapped and legacy composites use available components. Breadth displays positive scores and positive transformations with separate coverage counts. Financials are excluded from composite scoring.

The first archived statement version uses the later of the dated filing and acceptance dates when known. Undated filings contribute no values. A provider ratio without its own timing can inherit the latest of the income, balance and cash-flow filing dates for the same fiscal quarter as an estimate. Earnings dates are matched to recent period ends for context and never used to date statement fields. Availability for the score is bounded by its current inputs. The earliest eligible session is the next scheduled US equity session after the availability date. Extraordinary historical closures require a fuller exchange calendar before backtesting. Later captured revisions are eligible no earlier than their observation date. Results remain labeled as potentially restatement-biased and must not be treated as a fully point-in-time backtest dataset.

## Storage and API

Migration `0003_fundamental_momentum.sql` adds these tables to the existing D1 database.

- `fundamental_companies` stores identifiers and observed sector and industry classifications.
- `fundamental_ticker_history` records observed CIK and ticker associations. It does not infer historical listing dates.
- `fundamental_statements` stores quarterly source payloads, reporting dates and content-addressed revisions by statement type.
- `fundamental_results` stores inspectable metrics, transformations, normalization results, composite scores and flags by fiscal quarter and methodology version.
- `fundamental_ingestion` stores a per-ticker cursor, completion timestamp and short lease.

Public `GET /api/fundamental-momentum?symbol=AAPL` reads the published D1 results. Add `format=csv` for the complete quarterly result and component export. Public reads never request FMP or initiate ingestion.

The existing `/diagnostics` page exposes authenticated same-origin POST actions `/diagnostics/fundamentals/probe` and `/diagnostics/fundamentals/step`. Each takes `{"confirm":true,"symbol":"AAPL"}`; probes also require a `kind`. Each ingestion step requests at most one endpoint and persists a checkpoint. Publication is a separate transactional step. Initial pulls request up to 120 observations per dataset. Refreshes request the latest eight and are suppressed for 24 hours after completed ingestion. Exact duplicate revisions are ignored. Corrections to periods outside the refresh window require a deliberate future backfill. A provider refusal or malformed response leaves the failed step resumable. Pause after a rate limit and honor any reported retry delay.

After review and production authorization, apply migration 0003 to the existing database through the established D1 migration workflow, deploy the reviewed Worker, and sign in to Access. Probe authenticated coverage before proceeding through the pilot tickers. Record endpoint and ticker results from the diagnostics, including any entitlement limits. Complete one ticker before repeating the sequence for the remaining eight. Verify the published scores and CSV against the captured inputs. No dependency or plan upgrade is required by the code.

## Existing research integration

- Historical Research reuses cached monitor prices for descriptive, calendar-month technical studies. Its aggregation and benchmark alignment can support a later fundamental study after joining on eligible session dates.
- Forward Returns provides outcome summaries and block uncertainty. Its entry logic assumes a daily technical signal and price-only paths. A quarterly fundamental study needs an eligibility-aware input adapter and a verified adjusted return source before using these calculations.
- Monitor owns current price histories, benchmarks and classifies members. The pilot shares its identity and sector normalization through Exclusion Audit's profile evidence and shares the exchange-session calendar. Financial statement revisions use dedicated tables in the same database.
- IWB Universe parses current ETF holdings. Monitor also supports a current S&P 500 feed. Both are suitable for exploratory contemporary universes. Neither reconstructs historical membership.
- Exclusion Audit supplies reusable diagnostic evidence for identifiers and classification. Universe Check supplies a bounded technical-access probe pattern. Fundamental probes use existing Access-protected diagnostics because they can consume the subscription and ingestion writes durable research data.

The next research step is to establish historical membership, delisted price coverage, original filing vintages and adjustment quality, then join quarterly signals to trade-eligible sessions. Use those inputs before testing forward horizons, deciles, sector-relative breadth or interactions with technical scores.
