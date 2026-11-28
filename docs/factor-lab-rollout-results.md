# Factor Research Lab: Production Rollout and Valuation Feasibility

Verified November 27, 2026. [PR #55](https://github.com/MrArgue/Market-Analysis/pull/55) merged after final review and successful GitHub Validation. Deployed commit **`92151abaf4203591a89841b8e6ae8a3d13aee818`**; Cloudflare production version **`30a4f7a2`**, Ready, **100%** traffic. [Open the Financial Factor Laboratory](https://market-analysis.philargue.workers.dev/financial-factors). No migration, new binding/secret, subscription, Access-policy or published-model default changes were required.

## Verification completed

- Local full regression: **285 passed, zero failed, one existing source-deck test skipped**; 15 targeted factor/identity/probe tests passed. GitHub Validation passed for final source head `0f34e8371c6013a5b10d8f4d5a2fe1f90791a551`. Worker dry-run: 489.64 KiB / 136.68 KiB gzip; Cloudflare build/deployment succeeded.
- Anonymous GETs to Tech Chart, Sectors/Industries, Historical Research, Fundamental Momentum, Fundamental Research and the new laboratory returned 200. Anonymous GET `/diagnostics` and POST `/diagnostics/valuation-probe` returned 302 to Access authentication. The existing authenticated diagnostics session successfully executed the guarded operator; native identity checks remain unchanged. No interactive login was needed.
- All **30** APH metric histories (including base values, transformed values and units) matched local calculations from the previously saved production statements exactly. Methodology changes used cached statements with `providerRequests:0`.
- Live APH NOPAT ROIC: z-score 2.0421 with 40 prior samples, 2016-09-30–2026-06-30. Changing the independent laboratory to percentile/window 20/minimum 10 produced 90.0000 with 20 actual samples, 2021-09-30–2026-06-30. History table, chart calculation path, sample dates/units and CSV links worked. These are research settings, not changed FuMo defaults.
- APH and missing-interest XOM snapshot CSVs returned actual CSV, 120 and 119 history rows, with definition/cutoff metadata. The frozen expanded A study remains ready, cutoff 2026-11-20, verified dividend-adjusted basis, 1,018 matched 3-month sector stock-months and sign spread −0.26816645132068645 percentage points, matching the prior report. Complete three-month sector panels for **each of A–F** were also deep-compared with saved pre-rollout panels and were identical.
- Read-only D1 integrity query: **59 companies, 28,428 source records, 34,674,722 source payload bytes, 986 original-nine published results**. These match pre-rollout counts/bytes. Source values and financial results were not overwritten. Nine new feasibility cache slots contain exactly nine provider-attempt reservations; repeat of the completed CNC price probe returned `calls:0`.

## Identity and metric coverage

[XOM reconciliation and the 59-company audit](company-identity-reconciliation.md) confirm the existing filing-backed predecessor/successor bridge. Legal reported IDs remain untouched. Six JAN literal-null source IDs and stub-period comparability remain flagged, with no other conflicting valid numeric IDs found among the other 58 companies. Saved pricing-cache IDs were also checked for all 59 companies: all were present and reconciled after XOM, with no other conflicts. XOM’s 2,767-row old-ID price history remains unchanged. An audit match does not establish a complete historical security master.

[The consolidated 30-metric table and exact input/quality CSV](financial-metric-consolidated-coverage.md) report latest, historical raw and availability-bounded transformed counts. Native/NOPAT/pretax latest coverage is 59/47/55. Historical standalone prior-40 z-score readings are 4,090/2,773/3,776. On the same 58 nonfinancial companies, the separate strict prior-12 transform / prior-80 normalization coverage experiment gives native/NOPAT/pretax eligible composites **2,861/1,763/2,814**. Pretax adds 1,051 composite quarters versus NOPAT; it is economically different and is not selected as a preferred model. No future observations are admitted by the availability cutoffs, but original-vintage/restatement bias remains.

## Actual bounded valuation test: nine attempts, all HTTP 200

| Symbol | Enterprise values | Historical market cap | Non-split-adjusted prices |
|---|---|---|---|
| AAPL | 5 quarters, 2025-09-27–2026-09-26 | 10 sessions, 2020-08-24–2020-09-04 | Same 10 sessions |
| GOOG | 5 quarters, 2025-09-30–2026-09-30 | 10 sessions, 2020-09-21–2020-10-02 | Same 10 sessions |
| CNC | 5 quarters, 2025-09-30–2026-09-30 | 10 sessions, 2020-09-21–2020-10-02 | Same 10 sessions |

Exactly one attempt per fixed slot; **9/9** used, 75 response rows in total, no denial/quota error/retry or subscription change. Re-reading a saved slot does not consume another provider attempt. The original fundamental study's 300-call budget and prior 486 total attempts were not reset; these nine belong to a separate authorized feasibility test. No broad valuation/fundamental/price ingestion was initiated.

### What the data actually establishes

1. **Access and bounded depth:** this account can access the three tested endpoints/symbols/windows. EV was requested at `period=quarter&limit=5`, so only five recent quarters were verified. Daily market caps and unadjusted prices work in the fixed 2020 windows. Neither response proves earliest available history, eleven-year EV/share depth, other-symbol coverage or broad subscription entitlement.
2. **Arithmetic:** all 15 native EV records satisfy EV = market cap + debt − cash exactly in returned numbers; market cap ≈ stock price × number of shares, with maximum residual about one currency unit from rounding. This validates the arithmetic, not the economic definition, quote date or information vintage.
3. **Shares are not certified point-date shares:** for all five AAPL and all five CNC quarters, native EV `numberOfShares` exactly equals stored `weightedAverageShsOut` (basic weighted-average shares). It is not established as quarter-end or formation-date shares outstanding. Do not repurpose these values as verified historical shares.
4. **AAPL split test:** the non-split-adjusted endpoint returns fields named `adjOpen`, `adjHigh`, `adjLow`, `adjClose` even though its observed prices retain the 2020 four-for-one split discontinuity. Its Aug 28 close is 499.24 and Aug 31 close 129.04. The historical market-cap/close implied shares change from 4,264,405,500 to about 17,057,622,000, exactly fourfold within floating-point rounding. Do not infer adjustment conventions from field names or multiply dividend-adjusted return prices by these shares.
5. **Potential historical look-ahead:** the split-aligned implied AAPL share base of 17,057,622,000 matches the stored **September 26, 2020** quarter's basic weighted-average shares, whose stored availability is **October 30, 2020**, although the tested daily market caps are dated August/early September. This cross-field match is strong evidence against treating the vendor market-cap series as proven point-in-time. It does not independently establish the provider's internal construction; retain the series as unverified/modelled until original share disclosures and provider methodology are reconciled.
6. **Dates and classes:** EV `date` is a fiscal-period date (AAPL examples are Saturdays), without a separate trading-price timestamp or availability/accepted date in these responses. Daily market-cap/price `date` is an observation date, not proof of when all underlying shares were known. GOOG cap equals one class's price × the supplied share base; no GOOG/GOOGL/other-class reconciliation was possible within the fixed nine calls. Company/class aggregation and unquoted class treatment remain unverified.
7. **Currency and revisions:** these responses contain no currency, filing/accepted timestamp, revision or original-vintage fields. Stored AAPL/CNC statement currencies are available separately, but broad cross-currency consistency is not certified by three US-listed examples. Price histories can also be revised. A successful response is not PIT validation.

### Valuation readiness decision

| Input/measure | Result |
|---|---|
| Historical market capitalization | Access confirmed in tested windows; possible weighted-share/vintage contamination; not validated PIT |
| Historical shares outstanding | No certified point-date series established; recent native EV shares match basic weighted averages |
| Historical EV | Recent native data accessible and algebra reconciles; date/availability, class and balance-sheet timing unresolved |
| Earnings yield / FCF yield / book-to-market | Stored earnings, CFO/capex and equity inputs exist, but equity-value denominator is not validated at formation |
| EBIT/EV, EBITDA/EV, revenue/EV | Stored numerators and cash/debt exist; a consistent as-known EV denominator remains unresolved |

Book-to-market = latest **available** common equity / formation market cap; this is the reciprocal direction of the earlier P/B assessment, with positive book/cap eligibility specified. No historical valuation ratios were published or constructed using current shares or current cap. Native provider fields may support a separately labeled exploratory comparison later; do not mix them into a supposedly PIT study.

Before valuation ingestion, obtain an explicitly dated, class-aware share/equity-value protocol (potentially original filings/SEC share facts), verify availability and split conventions, and define as-known cash/debt/preferred/NCI/lease scope. Lagging financial numerators alone does not cure an equity-value series with future share inputs. Further access/depth tests require a new reviewed budget; do not repeat or expand the nine-call test automatically.

## Measured database size, performance and expansion recommendation

The Cloudflare D1 dashboard now reports **1.32 GB physical storage**. This is larger than the 34.67 MB source plus 428.23 MB logical research namespace subtotal because the full database also includes the large existing monitor/cache workload, indexes and storage overhead. Earlier logical payload estimates must not be mistaken for total billed storage.

The inspected statement query uses the primary-key index on `symbol`, plus a temporary B-tree for ordering by `observed_at, revision`. Read-only EXPLAIN took 1.07 ms database time. Dashboard's last-24-hour statement-query sample showed P50 12.2 ms / P99 59.3 ms; these are query-level observations during build/audit activity, not guaranteed website response latency or a universe-scale benchmark. Per-symbol reads remain bounded; broad cross-sectional calculation must remain partitioned/offline. No index or schema was changed.

[The frozen milestone plan](factor-universe-milestones.md) specifies 100/250/500/1,000 companies and reuse/call budgets. At current assumptions, cumulative new financial+adjusted-price attempts are **399/1,749/3,999/8,499**, including a once-only three-call XLF reserve, plus the nine feasibility calls now actually consumed. The existing adjusted references cover only ten nonfinancial sectors plus SPY; XLF was not fetched in this rollout. If financial-sector returns stay disabled, defer those three requests and retain base budgets 396/1,746/3,996/8,496. Historical valuation backfill is not included or authorized. All 853 nonfinancial companies would require up to 7,179 financial+price attempts, plus the nine probes = 7,188. Financial firms need a separate metric protocol; 1,000 is a capacity milestone, not permission to apply industrial ROIC to banks.

With the measured 1.32 GB starting database and an illustrative **1.25–2× physical overhead on new logical payload allowances**, proposed planning ranges are approximately:

| Milestone | Additional logical allowance (financials/prices/derived) | Illustrative total physical range |
|---|---:|---:|
| 100 | 60 MB | 1.40–1.44 GB |
| 250 | 211 MB | 1.58–1.74 GB |
| 500 | 463 MB | 1.90–2.25 GB |
| 1,000 | 968 MB | 2.53–3.26 GB |

These are **planning assumptions**, not measured growth rates; original-vintage retention, revisions, indexes and temporary double-buffer publication can increase them. Calibrate at the first approved milestone, including request latency/rows-read/CPU/bytes. Paid limits remain [10 GB/database and 2 MB/row](https://developers.cloudflare.com/d1/platform/limits/) and [128 MB Worker memory](https://developers.cloudflare.com/workers/platform/limits/). No plan upgrade is needed merely to finish this rollout, and no fixed future cost guarantee is made.

Prioritize shared immutable price/statement series and references instead of repeated copies per model/sample/window. Retain original sources, observed revisions, frozen manifests and published results. Propose audited removal of redundant temporary windows only after reference and recovery checks; **no compaction/deletion/restore was performed**. Preserve resumable endpoint/window checkpoints, leases, shared ≤550/minute provider reservation, explicit retry accounting and stop thresholds. Review physical-byte/query/CPU budgets, identity/security-master gaps and the financial-sector metric design before broad ingestion.

Outstanding issues remain original-vintage/restatement and current-member/classification bias, historical membership/delisting gaps, JAN identifier/stub-period quality, original APH CFO and XOM interest discrepancies, unverified zero/negative interest, tax/capital exclusions, sector-ETF/SPY proxy limitations, and the historical valuation timing/class issues above. The larger database does not itself solve these research limitations. No preferred factor or winning model was selected.
