# Financial Metric Registry v1

Generated from `src/financial-metrics.js`. Ratios are fractions (0.10 = 10%), not percentage points unless explicitly a ratio change. Monetary fields use provider-reported currency units, not millions. All observations are quarterly; TTM is exactly four consecutive fiscal quarters. Missing quarters are not bridged.

| Identifier | Category | Unit | Anchor statement | Exact formula |
|---|---|---|---|---|
| revenue | Demand | currency | income | Reported quarterly revenue |
| revenue_yoy | Demand | ratio | income | Revenue(q)/Revenue(q-4)-1; prior revenue >0 |
| revenue_acceleration | Demand | ratio change | income | Quarterly change in year-over-year revenue growth |
| gross_profit | Profitability | currency | income | Reported quarterly gross profit |
| gross_profit_yoy | Profitability | ratio | income | GrossProfit(q)/GrossProfit(q-4)-1; positive prior base |
| gross_margin | Profitability | ratio | income | TTM gross profit / TTM revenue |
| gross_margin_expansion | Profitability | ratio change | income | TTM gross margin(q) minus TTM gross margin(q-4) |
| operating_margin | Profitability | ratio | income | TTM reported operating income / TTM revenue |
| operating_margin_expansion | Profitability | ratio change | income | TTM reported operating margin(q) minus value(q-4) |
| ebit_ttm | Profitability | currency | income | TTM stored EBIT; stored normalizer may derive EBIT from pretax income plus verified interest |
| ebit_growth | Profitability | ratio | income | TTM stored EBIT(q)/TTM EBIT(q-4)-1; positive prior base |
| incremental_operating_margin | Profitability | ratio | income | YoY change in TTM operating income / YoY change in TTM revenue; signed denominator; exclude \|change\| <=1e-6*max(1,\|prior revenue\|) |
| roic_provider_quarterly | Capital Efficiency | ratio | metrics | FMP native quarterly returnOnInvestedCapital; not annualized |
| roic_nopat | Capital Efficiency | ratio | income | TTM reported operating income*(1-TTM tax/TTM pretax income) / five-quarter average(equity+debt-cash); tax rate 0..1, pretax income >0 |
| roic_pretax | Capital Efficiency | ratio | income | TTM reported operating income / five-quarter average(equity+debt-cash); no tax assumption |
| return_on_assets | Capital Efficiency | ratio | income | TTM net income / five-quarter average total assets |
| asset_turnover | Capital Efficiency | turns | income | TTM revenue / five-quarter average total assets |
| ocf_ttm | Cash Generation | currency | cash | Sum of four reported quarterly operatingCashFlow observations; no cumulative-YTD conversion assumed |
| ocf_growth | Cash Generation | ratio | cash | TTM OCF(q)/TTM OCF(q-4)-1; positive prior base |
| ocf_margin | Cash Generation | ratio | cash | TTM OCF / TTM revenue; negative numerator retained |
| fcf_ttm | Cash Generation | currency | cash | Sum over four quarters of OCF + signed capex; capex must be <=0 |
| fcf_growth | Cash Generation | ratio | cash | TTM FCF(q)/TTM FCF(q-4)-1; positive prior base |
| fcf_margin | Cash Generation | ratio | cash | TTM internally calculated FCF / TTM revenue |
| cash_return_on_capital | Cash Generation | ratio | cash | TTM OCF / five-quarter average(equity+debt-cash); no tax assumption |
| cash_conversion | Cash Generation | ratio | cash | TTM OCF / TTM net income; net income must be positive |
| interest_verified | Financial Strength | ratio | income | TTM verifiedInterestExpense / TTM stored EBIT; positive EBIT, negative expense invalid |
| interest_reported | Financial Strength | ratio | income | TTM nonnegative reported interest expense / TTM(pretax income + reported interest); zero retained but unverified |
| net_debt | Financial Strength | currency | balance | Reported total debt minus cash and cash equivalents; negative = net cash |
| net_debt_ebitda | Financial Strength | turns | balance | Current total debt minus cash / TTM reported EBITDA; EBITDA >0, net cash retained |
| change_net_debt | Financial Strength | currency change | balance | Net debt(q) minus net debt(q-4), in reported currency units |
