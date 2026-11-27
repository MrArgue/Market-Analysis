# All 30 Financial Metrics: Consolidated Coverage

Knowledge cutoff: November 27, 2026. 59 companies including JPM in descriptive metric coverage; 58 nonfinancial companies in the separate composite experiment. Exact required inputs and principal exclusion flags are in the [complete CSV](financial-metric-consolidated-coverage.csv); formulas and units remain in the [registry](financial-factor-definitions.md). Monetary amounts use reported currency units and ratios are fractions. Latest means each metric’s own latest dated anchor, not a common synchronized quarter.

Historical transformed coverage below uses a raw-metric z-score against prior 40 quarter slots, minimum 20 valid prior values, current excluded, population SD. It reconstructs each quarter at the latest known availability of that quarter’s available inputs, using only records dated no later than that cutoff. This is not proof of original vintages; initial stored statements can be restated. Snapshot counts at the common November 27 cutoff are separately exported and differ by one observation for revenue/gross profit. These coverage diagnostics are not FuMo’s 12-quarter transform or a model-selection exercise.

| Metric | Latest Raw / 59 | Latest Z / 59 | Historical Raw | Historical Availability-Bounded Z |
|---|---:|---:|---:|---:|
| revenue | 59 | 57 | 5262 | 4101 |
| revenue_yoy | 58 | 55 | 4982 | 3836 |
| revenue_acceleration | 57 | 52 | 4883 | 3746 |
| gross_profit | 59 | 57 | 5262 | 4074 |
| gross_profit_yoy | 58 | 55 | 4857 | 3711 |
| gross_margin | 57 | 53 | 5016 | 3842 |
| gross_margin_expansion | 56 | 50 | 4734 | 3593 |
| operating_margin | 57 | 53 | 5016 | 3872 |
| operating_margin_expansion | 56 | 50 | 4734 | 3611 |
| ebit_ttm | 57 | 53 | 5021 | 3877 |
| ebit_growth | 52 | 45 | 4299 | 3183 |
| incremental_operating_margin | 56 | 50 | 4740 | 3617 |
| roic_provider_quarterly | 59 | 57 | 5249 | 4090 |
| roic_nopat | 47 | 36 | 3971 | 2773 |
| roic_pretax | 55 | 51 | 4909 | 3776 |
| return_on_assets | 55 | 53 | 4938 | 3800 |
| asset_turnover | 55 | 53 | 4938 | 3800 |
| ocf_ttm | 57 | 53 | 5013 | 3868 |
| ocf_growth | 55 | 49 | 4555 | 3414 |
| ocf_margin | 57 | 53 | 5007 | 3863 |
| fcf_ttm | 53 | 49 | 4915 | 3774 |
| fcf_growth | 44 | 34 | 3572 | 2354 |
| fcf_margin | 53 | 49 | 4910 | 3770 |
| cash_return_on_capital | 55 | 51 | 4905 | 3772 |
| cash_conversion | 51 | 44 | 4348 | 3167 |
| interest_verified | 45 | 40 | 3070 | 1988 |
| interest_reported | 51 | 45 | 4540 | 3019 |
| net_debt | 59 | 57 | 5254 | 4093 |
| net_debt_ebitda | 55 | 49 | 4785 | 3646 |
| change_net_debt | 56 | 54 | 4985 | 3840 |

## ROIC and Composite Coverage

Native / NOPAT / pretax latest raw coverage is **59 / 47 / 55**; historical raw **5,249 / 3,971 / 4,909**; standalone prior-40 z-score coverage **4,090 / 2,773 / 3,776**. Pretax therefore improves historical signal coverage relative to NOPAT, while remaining a different economic measure.

For a separately labeled coverage-only experiment, apply the same strict prior-12-quarter mean-difference transform and prior-80-quarter normalization (20 valid minimum, current excluded) to each ROIC definition; keep the other four FuMo components unchanged and require four valid components. On the same 58 nonfinancial stored companies: native / NOPAT / pretax ROIC component signals = **3,189 / 1,486 / 2,938** company-quarters; eligible composites = **2,861 / 1,763 / 2,814**. Pretax recovers **1,051** composite company-quarters versus NOPAT, but has 47 fewer than native. Per-company counts are in [the coverage CSV](roic-composite-coverage.csv). No composite values, defaults or published results were replaced, and no forward-return optimization was performed.

Reproduce the availability-bounded calculation with `node scripts/factor-rollout-coverage.js INPUT.json OUTPUT.json 2026-11-27` using prepared existing statements. Inputs remain private/outside the repository. No provider calls or database writes are made. Principal limitations include mixed/missing currencies, invalid effective taxes, nonpositive capital/denominators, nonpositive growth bases, missing comparison windows and unverified zero/negative interest. APH CFO and XOM filing flags remain unchanged. Financials/REITs and JAN stub periods require distinct economic interpretation.
