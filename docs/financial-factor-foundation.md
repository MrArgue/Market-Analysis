# Fundamental Factor Research Foundation

**Rollout update (November 27, 2026):** PR #55 is now deployed. The existing filing-backed XOM bridge was verified, and all nine separately authorized valuation probes completed. See [verified production/valuation results](factor-lab-rollout-results.md) and the [current milestone plan](factor-universe-milestones.md). The original review/planning snapshot below is retained for provenance; its no-deployment/proposed-probe/unresolved-XOM statements describe that earlier stage. Broad ingestion remains unapproved.

Review snapshot: November 27, 2026. This change adds research alternatives, not a replacement FuMo model. Published FuMo, frozen A–F definitions, prepared study results, price histories and production defaults are unchanged. No migrations, new bindings, provider requests, subscription changes or Access-policy changes are required. This PR is **not deployed** and does not authorize additional ingestion.

## Delivered functionality

- Thirty independently named metrics in five economic categories: [executable formula registry](financial-factor-definitions.md).
- Prior-only quarterly transformation chains (maximum three stages), separately configured ranking and direction. No parameter grid search.
- An offline research adapter reusing the existing forward-return and statistical routines. It provides factor-specific, all-factor-common and pairwise matched samples, quintiles/deciles, information coefficients, correlations, persistence, turnover, sectors, yearly IC and company sensitivity across 1/3/6/12 months and absolute/market/sector returns.
- A read-only **Financial Factor Laboratory** at `/financial-factors`, linked from Fundamental Research: company/metric/transformation/window/minimum/cutoff controls, snapshot line history, sample counts/date ranges, flags, latest source provenance and CSV. It reads only stored statements for the 59 existing research companies. Cross-sectional comparisons run offline; they are not a new public full-universe calculation endpoint.
- [Detailed metric coverage](financial-factor-coverage.csv), [summary](financial-factor-coverage-summary.csv) and [capital/interest investigation](financial-factor-capital-interest-audit.csv). These contain eligibility/counts/flags, not raw statement dumps or the private APH workbook.

## Sources, formulas and economic interpretation

Inputs are existing `fundamental_statements` records from FMP stable `income-statement`, `balance-sheet-statement`, `cash-flow-statement` and `key-metrics`, with their original payloads, observed/revision identifiers and publication-date handling retained. The data library consumes prepared records via the existing `prepareStatements`; it never overwrites provider values. `earnings` supports existing availability evidence but is not a new financial numerator. Monetary values are reported currency units, not millions; ratios are fractions, margin expansions are fraction differences. No FX conversion is implied. Mixed/missing currencies invalidate multi-statement calculations.

TTM means four **consecutive fiscal quarters**; five-quarter averages mean five consecutive quarter-end balances. Missing quarters, missing fields and unavailable statements are distinct flags and never zero-filled. Growth requires a positive prior base; a negative current flow remains valid and flagged. Ratios requiring positive denominators reject zero and negative denominators. Net cash (negative net debt), negative operating/cash margins and valid reported zero numerators remain representable. Incremental margin retains a signed revenue change, flags contraction and rejects an almost-zero revenue change. This can be unstable near turning points and is not a sustainable-margin estimate.

ROIC alternatives remain separate:

- `roic_provider_quarterly`: FMP native quarterly value, without annualizing.
- `roic_nopat`: reported TTM operating income × (1 − TTM income-tax expense / TTM pretax income), divided by average invested capital. Positive pretax income and effective tax rate in [0,1] required; no clipping, statutory-tax substitution or tax-loss imputation.
- `roic_pretax`: reported TTM operating income / the same average capital; no tax assumption. This measures pretax capital efficiency, not after-tax ROIC.

Invested capital = stockholders' equity + total debt − cash and equivalents. All reported cash is excluded, goodwill remains in equity, no extra goodwill subtraction, no separate NCI/preferred-stock or operating-lease adjustment beyond provider classifications. Averaging can remain positive when individual quarter-end capital is negative; interpretation warrants review. `return_on_assets` and turnover use five-quarter average total assets. `cash_return_on_capital` is CFO/capital, not an IRR or inflation-adjusted CFROI. These alternatives test economic categories; they do not certify comparability across business models. Financials are excluded from the offline research cohort; REIT metrics remain visible with existing accounting caveats. The existing YCharts-equivalent net-income proxy in FuMo comparison remains available and unchanged.

Operating margin continues to use **reported** operating income. Stored EBIT may be derived by the existing normalizer from pretax income and verified interest; the library discloses this rather than relabeling it as pure reported operating income. Reported EBITDA has provider classification limitations. Internally calculated FCF = CFO + signed capital expenditure; capex must be nonpositive. Positive capex is flagged rather than silently negated. Provider `freeCashFlow` is retained and discrepancies flagged. CFO is used as stored quarterly data: this iteration does not correct possible cumulative-YTD handling or revisions.

Interest alternatives are deliberately different: verified-interest burden uses stored `verifiedInterestExpense` / positive stored EBIT; reported-interest burden uses nonnegative raw interest / (pretax income + raw interest). Any negative quarterly expense invalidates the reported variant even when its TTM sum would be positive. Zero reported interest remains numerically valid **and explicitly unverified**; it is not evidence of an interest-free company. The APH CFO and XOM interest discrepancies/filing references from prior reviews remain untouched. No new filing reconciliation or provider correction was inferred here.

## Actual existing-data coverage

Audit cutoff November 27, 2026: **59 companies, 28,428 stored source records**, 30 metric definitions. This includes the original nine-company pilot and frozen 50-company sample, including JPM in the descriptive audit (but not nonfinancial research). Counts describe each metric's latest eligible anchor quarter; anchor dates vary and the table is not synchronized to a common fiscal quarter. See CSV first/last valid dates and dated-quarter counts. An eligible value is not an assertion of original-vintage accuracy or absence of data-quality flags.

| Metric | Latest raw eligible / 59 | Latest z-score eligible / 59* | Valid historical quarters |
|---|---:|---:|---:|
| Native quarterly ROIC | 59 | 57 | 5,249 |
| NOPAT ROIC | 47 | 36 | 3,971 |
| Pretax operating ROIC | 55 | 51 | 4,909 |
| Cash return on capital | 55 | 51 | 4,905 |
| Asset turnover | 55 | 53 | 4,938 |
| Verified interest burden | 45 | 40 | 3,070 |
| Reported interest burden | 51 | 45 | 4,540 |
| Operating margin | 57 | 53 | 5,016 |
| FCF growth | 44 | 34 | 3,572 |

*Diagnostic transformation: prior 40-quarter window, minimum 20 valid prior observations, population SD, current excluded. This is a coverage diagnostic, not a chosen model or changed FuMo default.

Pretax ROIC recovers latest observations for CZR, BFAM, VICR, MOS, WLK, REXR, RYN and AES where the NOPAT tax condition fails. SPOT has a currency mismatch; PPLI, JAN and SO have missing/currency/capital/history issues. A tax-free alternative raises raw coverage from 47 to 55; it does not establish superior predictive usefulness. Reported interest newly supplies AAPL, PLTR, DRI, CART, TPL, VICR and APPF relative to verified interest, while MOS can pass verified interest and fail the different reported formula. Net coverage is 51 versus 45, not seven uniformly repaired companies. XOM, CDE and WLK have negative reported interest in the latest four quarters; do not reinterpret that as a financing benefit. AAPL's zeros remain unverified. Complete per-company reasons, including missing/zero/negative counts, are in the audit CSV.

Alternative metrics can improve category coverage (pretax ROIC, turnover, CFO/capital, net debt), but are economically distinct. They must retain their names and be compared on matched samples. No automatic metric substitution inside FuMo is introduced.

## Transformation and availability protocol

- Raw, QoQ/YoY absolute change, QoQ/YoY percentage growth, YoY-growth acceleration, difference/percentage difference from prior mean, rolling slope, z-score and percentile are explicit operations. Percentage change is a fraction; percentiles/ranks are 0–100. Windows span fiscal-quarter slots (2–80), not the last N nonmissing records; minimum valid prior observations is explicit. At most three stages. Defaults for an unspecified operation window/minimum are 40/20 and are research settings only.
- Mean/SD/percentile/slope windows **exclude current**. SD is population SD; constant SD gives missing, not zero. Percentile uses midpoint ties. Slope is an OLS slope of prior metric observations against actual fiscal-quarter indices, so gaps retain spacing; it estimates the prior trend, not a regression including the latest quarter.
- Missing exact comparison quarters invalidate QoQ/YoY and acceleration; no interpolation or carrying across missing comparison quarters. Transformation availability is the latest date among all used inputs.
- Snapshot preview recalculates history using one selected knowledge cutoff. That visual is **not** a historical trading-signal vintage series. Offline research separately reconstructs each monthly formation snapshot; records available on the formation day are conservatively withheld until later formations. No future-quarter or later-dated stored revision is incorporated. The latest metric anchor can differ from the latest quarter of other statement types; unavailable latest values are not replaced by an older valid value. Optional `maxAgeDays` measures age from period end, not freshness of a revision.
- First stored snapshots can contain later restatements despite historical filing timestamps. Stored publication timestamps are not proof that the financial values are original vintage. This remains exploratory research, not formal PIT validation.
- Universe/sector ranks are computed independently at each formation with tied midranks, a configurable minimum company count and unique company votes. Direction can reverse a metric explicitly. Raw currency metrics embed company size/currency effects; rank/z-score is not an automatic economic adjustment. Positive/negative splits of inherently positive levels or 0–100 ranks are often uninformative; quantile spreads/IC and explicitly centered economic transformations are more suitable. No implicit rank centering is performed.

## Offline research use and statistical scope

Reproduce the descriptive audit with `node scripts/financial-factor-coverage.js INPUT.json OUTPUT_DIRECTORY 2026-11-27`.

Run research with `node scripts/financial-factor-research.js INPUT.json CONFIG.json OUTPUT_DIRECTORY`. Input contains prepared companies/statements, normalized OHLC histories, `asOf`, explicit consistent `priceBasis`, per-series adjustment metadata for verified adjusted data, and the market reference. See `docs/financial-factor-smoke-config.json` for a declared two-factor configuration. The runner makes no network calls. Keep raw input/output files outside the public repository.

Own samples use each factor's eligible company/date rows. Common samples intersect all configured factors; pairwise samples intersect just the two compared factors. Coverage reports eligible, common, unmatched, missing outcomes and complete formation-date groups. As in the frozen engine, a formation date with an incomplete candidate-group outcome is withheld for that horizon/basis; available-case counts are separately reported. Existing next-session-open to anniversary-open outcomes, consistent stock/benchmark adjustments, ETF proxies, equal-company/equal-formation weighting, tied-rank handling and conservative missing-path rules are reused.

Quintiles require at least 20 companies per formation; deciles require 40, and tied/incomplete buckets can still withhold results. Mean/median, hit rates, pooled return percentiles, IC, sectors, yearly IC, top-bucket turnover and leave-one-company-out sensitivity are inherited. Persistence uses the first eligible monthly reading per consecutive fiscal-quarter pair; it is pooled descriptive persistence, not an independent observation count or a trading turnover estimate.

Newey-West HAC operates on formation-date portfolio series with horizon-aware lags; repeated company months are not treated as independent stock observations. Small sample/short-date inference is withheld using existing thresholds. The custom-factor multiplicity family per period is `(2N + N(N−1)) × 4 horizons × 3 return bases × 3 tests` (sign spread, tail spread, IC across own/common/pairwise panels). P-values are approximate and adjusted for this declared family only. Marginal HAC intervals are not simultaneous confidence bands. Sector/component/correlation/sensitivity/turnover outputs are descriptive, not separate corrected significance claims. Repeated exploratory specification changes, dependent outcomes, small sample and unmodeled factor exposures preclude causal or investment-performance claims.

The functional smoke run froze two raw capital-efficiency definitions (NOPAT and pretax, 180-day max age; no optimization) and reused the same adjusted 50-company histories through **November 20, 2026**, SPY market proxy, current sector ETFs. It produced 144 own/common panels plus 72 pairwise panels with 4,349 common company/dates. In the previously examined 2021–2025 period, 3-month sector outcomes contain 2,214 common stock-months across 48 companies and 60 dates for both metrics; pretax's own cohort has 2,746. This is verification of sample accounting, not a new model-selection result. Financial coverage uses the later November 27 knowledge snapshot and must not be confused with the November 20 research cutoff. Development 2016–2020, exploratory 2021–2025 and monitoring 2026+ labels remain inherited; no fresh untouched holdout is claimed.

## Future combined-factor architecture

Keep a long observation relation keyed by company ID, formation date, factor-definition hash/version, input revision identities, transformation settings and availability. Factor calculations and return outcomes remain separate; share classes map to one company before ranks. Persist shared statements/returns once, not once per factor. Compare marginal coverage before joining factors, then use explicit common/pairwise joins, never zero-fill missing factors.

Next separately reviewed stages can add conditional sorts and two-dimensional bins, FuMo×valuation and FuMo×technical interactions, incremental information after beta/size/style/sector controls, and portfolio comparisons with execution costs, exposure constraints and turnover. Train/holdout protocols must be fixed before outcomes are inspected. This PR implements independent-factor calculation/comparison, not combined-factor strategies, optimized weights, risk models or portfolio construction. Valuation inputs and broad-universe budget are assessed in [the expansion plan](financial-factor-expansion-plan.md).

## Verification and operational requirements

Automated checks cover metric arithmetic, valid zero/missing/negative distinctions, tax/capital/currency exclusions, signed capex, exact-quarter gaps, prior-only transformations, calendar-spaced regression, tied ranks/company votes, future-revision/same-day filing exclusion, matched cohorts, insufficient deciles, adjustment-basis validation, read-only preview/CSV and unchanged default study behavior. Final local regression: **280 passed, 0 failed, 1 existing source-deck test skipped** (281 total). Worker dry-run succeeded: 482.46 KiB uncompressed / 135.15 KiB gzip. Ten dedicated factor tests passed. Local browser checks used actual stored APH history (120 quarters; latest 40-quarter normalization sample 2016-09-30–2026-06-30) and missing XOM reported interest; no production requests or provider access were needed.

No schema migration or production configuration change is required. The new page/API use the existing D1 binding read-only; no diagnostic route or identity/security check changes. Deployment remains a separate review decision.
