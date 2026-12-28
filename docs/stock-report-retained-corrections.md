# Stock Report retained-data corrections

Review base: `75887aef8c7a4c451ee4ed23bd408806e3a4da6d`. The December 27, 2026 five-company Warehouse audit and archived extracts were the retained-data inputs. No source observations were modified.

## Display mapping

- **Investing cash flow:** Accept `netCashProvidedByInvestingActivities` alongside the existing aliases. Retain its sign, including a true zero. Disagreement among numeric aliases still makes the observation unavailable. The APH September 2026 standalone value of −$1,275.6 million reconciles to the difference between the nine- and six-month figures. The existing signed dividends mapping is unchanged. [September filing](https://www.sec.gov/Archives/edgar/data/820313/000110465926120646/aph-20260930x10q.htm) · [June filing](https://www.sec.gov/Archives/edgar/data/820313/000110465926089194/aph-20260630x10q.htm)
- **Description and beta:** APH uses the scoped December 3 profile receipt. The reader checks the recorded slot, outcome, endpoint, issuer, currency, observation date and body fingerprint. The response contains a short business description based on public issuer information and the dated numeric beta. The private vendor description and the rest of the profile payload are excluded from the response. A missing or changed receipt leaves the fallback unavailable. Existing reviewed values take precedence. [Issuer business description](https://www.amphenol.com/about)
- **Market cap:** Use the latest eligible retained USD key-metrics observation when a reviewed cap is unavailable. Keep separate quarter-end and observed-on dates. The overview labels the value as quarter-end. No current quote, yield, or valuation evidence is inferred from it. The field and profile fallbacks require the report to pass its existing quarantine and issuer gates. XOM remains held.

## APH GAAP basis

The narrower review covers eight exact retained income-statement revisions from FY2024 Q4 to FY2026 Q3. Each must still match APH’s issuer, USD reporting, the calendar fiscal quarter, the revision and recorded observation timestamp, and the verified EPS value. A changed or omitted observation makes any dependent period unavailable. The evidence authorizes compatibility across these exact GAAP observations only. It does not set the existing security-wide review flag, change the underlying observations, or adjust an earnings-event EPS value.

| Fiscal quarter | Retained diluted EPS | Reconciliation on the September 2026 split basis |
| --- | ---: | --- |
| 2024 Q4 | $0.295 | Published $0.59 ÷ 2 |
| 2025 Q1 | $0.29 | Published $0.58 ÷ 2 |
| 2025 Q2 | $0.43 | Published $0.86 ÷ 2 |
| 2025 Q3 | $0.485 | Published $0.97 ÷ 2 |
| 2025 Q4 | $0.465 | Published $0.93 ÷ 2 |
| 2026 Q1 | $0.36 | Published $0.72 ÷ 2 |
| 2026 Q2 | $0.69 | Issuer-reported $1,769.2M ÷ (1,289.2M diluted shares × 2) ≈ $0.686, rounded to the retained cents value |
| 2026 Q3 | $0.79 | Published $0.79 on the post-split basis |

Sources: [2024/2025 Q4 results](https://investors.amphenol.com/news-and-events/news-details/2026/Amphenol-Reports-Record-Fourth-Quarter-and-Full-Year-2025-Results/default.aspx), [2025/2026 Q1 results](https://www.sec.gov/Archives/edgar/data/820313/000110465926050984/aph-20260429xex99d1.htm), [2025 Q3 filing](https://www.sec.gov/Archives/edgar/data/820313/000110465925102142/aph-20250930x10q.htm), [2025/2026 Q2 filing](https://www.sec.gov/Archives/edgar/data/820313/000110465926089194/aph-20260630x10q.htm), [2026 split](https://investor.amphenol.com/news-and-events/news-details/2026/Amphenol-Announces-Two-for-One-Stock-Split-and-Third-Quarter-2026-Dividend/default.aspx), and [2026 Q3 results](https://www.sec.gov/Archives/edgar/data/820313/000110465926119421/aph-ex99d1.htm).

The archived replay produces APH trailing GAAP EPS of $2.305 versus $1.500 for the prior four-quarter period, or **53.7% growth**. FY2025 derived GAAP EPS is $1.67. It is labeled as a sum of compatible quarterly amounts. There is no new separately reported annual EPS series. The five- and ten-year growth comparators lack enough reviewed windows. Adjusted EPS is independent and remains unavailable without reviewed adjusted data.

## Dated trailing GAAP P/E

The September 2026 two-for-one split establishes the listed-share basis for the eight verified GAAP observations. The retained December 7 close of **$76.15** matches Amphenol’s NYSE history; the same session is separately corroborated by independent historical pricing. The four relevant GAAP quarters were available and observed before that session. The overview therefore shows **33.04× trailing GAAP P/E** ($76.15 ÷ $2.305), labeled with the December 7 close date. [Corporate action](https://investor.amphenol.com/news-and-events/news-details/2026/Amphenol-Announces-Two-for-One-Stock-Split-and-Third-Quarter-2026-Dividend/default.aspx) · [Issuer stock history](https://investor.amphenol.com/stock-information/) · [Independent price history](https://www.morningstar.com/stocks/xnys/aph/historical-data)

The December 14 retained close of $73.64 disagrees with the independently reported $72.75. It is excluded from valuation. The stored-close card still identifies its date and source, and the Warehouse observation is preserved. No value has been imputed for an unmatched close. Historical valuation charts, forward P/E and analyst fields require separate evidence and retain their existing availability rules. [Issuer stock history](https://investor.amphenol.com/stock-information/) · [Independent December 14 data](https://www.morningstar.com/stocks/xnys/aph/historical-data)

The share-evidence registry is keyed by issuer, listing symbol and currency. Extend it only after reconciling the listed-share basis, the exact statement versions and their observation timestamps, and one or more exact retained closes against independent historical evidence. The valuation reader also requires the latest four-quarter GAAP window and strict availability before the close. A different issuer, revised EPS, or missing matching close fails closed. A scoped GAAP close cannot authorize adjusted earnings, forecasts or an entire price history. The registry contains public evidence and reviewed identifiers, with no private provider payloads.
