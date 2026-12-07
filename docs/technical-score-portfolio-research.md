# Technical Score Daily Portfolio Research — December 6, 2026

This executed study is exploratory research on the frozen current-member Russell 1000 proxy. It is not a reconstructed historical index, an untouched holdout or validation of an implementable investment strategy. No production calculation defaults changed and no winning model was selected.

## Findings

The prespecified proposition that strong scores outperform weak scores was not supported. Weak scores identified higher downside risk, while strong-score portfolios generally had lower volatility and drawdowns. Daily rebalancing created material turnover. Fixed-horizon means and daily portfolio CAGR answer different questions and must not be interchanged.

The primary unrestricted cohort contains 1,004 validated frozen price histories. Missing held-position outcomes prevent a valid full-calendar CAGR: these are withheld, not imputed or reweighted. An explicitly post-outcome, date-coverage-only sensitivity removes six incomplete securities, leaving 998. This additional screen can introduce availability, survivorship and missing-terminal-return bias. Its attractive weak-score returns are not evidence of an investable reversal strategy.

### Following-Open Sensitivity: Coverage-Screened 998 Companies

June 1, 2016–November 20, 2026; 2,634 open-to-following-open holding intervals. All percentages below are annual unless stated otherwise. Gross returns exclude costs; 25 bp is charged per gross stock-traded dollar, including initial funding.

| Portfolio | Gross CAGR | Sector-relative CAGR | Maximum drawdown | Volatility | One-way turnover/year | Net CAGR at 25 bp |
|---|---:|---:|---:|---:|---:|---:|
| Weak 0–1 | 22.16% | 7.10% | −46.64% | 22.45% | 34.43x | 2.88% |
| Neutral 2–4 | 16.20% | 2.50% | −36.86% | 18.43% | 55.02x | −11.70% |
| Strong 5–6 | 16.76% | 3.76% | −31.53% | 17.83% | 29.02x | 1.03% |
| All Eligible | 18.98% | 4.89% | −39.21% | 19.38% | 1.83x | 17.93% |

Individual-score gross CAGR for 0/1/2/3/4/5/6 is 23.22% / 19.53% / 15.75% / 15.42% / 17.53% / 17.11% / 16.72%. This is not a monotonic return ranking. Individual-score switching produces still higher turnover. Complete score-by-benchmark risks, capture, information ratios, monthly outperformance, constituent counts, durations and 0/10/25/50 bp sensitivities are in the summary CSVs.

The prior-close diagnostic gives Weak/Neutral/Strong/All CAGR of 21.65% / 15.25% / 16.43% / 18.45%. A fill at the close after observing that completed closing signal is not implementable. The following-open study is a timing sensitivity using adjusted vendor opens, not verified achievable fills; spreads, slippage, liquidity, taxes and cash interest are omitted.

### Hypotheses And Dependence

Following-open strong-minus-weak mean is −2.165 basis points/day, or −5.456 percentage points/year by arithmetic scaling. Geometric strong/weak relative CAGR is −4.42%, distinct from that arithmetic spread; sector-neutral relative CAGR is −3.11%. HAC(21) two-sided p=0.12195; conservative three-test Holm p=0.24390. A 63-session moving-block interval with 500 deterministic replicates is [−4.978, +0.276] bp/day. The interval crosses zero: weak superiority is not established.

Weak-minus-all downside semivariance is positive (1.9586e−5 daily squared-return units), HAC p=0.0001655, three-test Holm p=0.0004964. A broader twelve-slot cohort/timing Holm family is exported separately; it retains a positive downside finding, while strong-minus-weak is not significant. The third primary question—incremental usefulness versus fixed horizons—is descriptive, not promoted into a fabricated significance test. Score-versus-universe HAC comparisons use a separate BH family. These corrections do not resolve retrospective selection, omitted terminal returns or universe bias.

The unrestricted cohort gives the same unfavorable strong-minus-weak direction on matched valid dates, but incomplete dates remain missing in their original calendar positions for inference. Conditional/observed-session annualizations in that cohort use different valid-day sets and are not comparable full-period strategies. The interface defaults to that unrestricted view and explicitly withholds CAGR.

### Fixed-Horizon Comparison

Matched next-open-to-horizon-close total-return observations, 998-company sensitivity:

| Horizon | Weak mean absolute | Strong mean absolute | Weak mean sector excess | Strong mean sector excess |
|---|---:|---:|---:|---:|
| 21 sessions | 1.96% | 1.25% | 0.58% | 0.32% |
| 63 sessions | 5.52% | 4.41% | 1.61% | 1.29% |
| 126 sessions | 10.37% | 9.73% | 2.98% | 2.89% |

Overlapping stock-date observations are not independent trades. Inference is on formation-date aggregate returns with horizon-minus-one HAC lags, not millions of independent observations. Matched formation-period daily comparisons are exported. The pre-existing nine-box price-return matrix is reproduced separately for episodes and all days; its original price basis is not silently changed to total return. Six actual company histories were cross-checked against the existing forward-return engine.

Following-open Weak/Strong/All subperiod CAGR is 25.41/18.02/20.60% (2016–2019), 19.87/10.53/15.30% (2020–2022), and 20.98/20.61/20.40% (2023–2026). In 2023–2026 the sector-relative ordering slightly favors Strong over Weak; the result is not uniform across subperiods. Annual results and prior-SPY-200DMA regimes are exported. Noncontiguous regimes report conditional annualization, not calendar CAGR.

## Frozen Definitions And Coverage

- 1,011 frozen companies; 1,023 signal histories; 1,016 validated adjusted return series (1,004 stocks plus 12 references). Cutoff November 20, 2026, independent of newer maintenance heads.
- Source freeze: `0959f9885b13f728e56c4a204ee7555ccadc03bec8c11b8773c50b1d67a6b993`. The private manifest records all 2,039 file hashes, source keys and versions. The frozen plan and later coverage-screen amendment are retained with outputs.
- Existing score engine unchanged: six stock/sector, stock/^GSPC and OBV components; existing 50/100-session averages, including flat-close OBV subtraction. The separate extension percentile uses its existing 200-session ratio average, 2,511 prior observations and 252 minimum. No future observations enter scores.
- Signal prices/volume retain the original full-history basis. Outcomes consistently use stored split/dividend-adjusted stock, SPY and sector-ETF histories. ^GSPC remains the score reference; SPY is explicitly the outcome proxy. Do not infer that signal-series adjustments are economically identical to outcome adjustments.
- Seven existing price quarantines excluded: PL, VYLR, URI, DDS, HHH, CFR, PNFP. No quarantine was resolved for this study.
- Missing formed-position outcomes: BMNR (238 close intervals, 393 open intervals), GLXY (10/20), HOLX (1/2), KVUE (1/2), ROKU (1/2), GH (1/2). Sparse/truncated histories are not assigned assumed corporate-action or delisting explanations. Provider terminal returns remain unresolved. The six-name sensitivity excludes all missing outcomes under the same coverage rule, never a return threshold.
- IPOs enter only after sufficient valid historical scores. Historical classification uses current sectors and ETF proxies; ETF inception limits, including later sector ETFs, affect early sector eligibility. No historical membership or sector reconstruction is claimed.

## Portfolio Accounting

Use the previous completed score, equal weights within each classification and one aggregate return per session. Simultaneous company returns are averaged before time compounding. Empty groups hold zero-return cash. Missing any formed holding or required sector outcome makes the entire bucket-day unknown; no zero fill, survivor reweighting or silent deletion. Full-period CAGR and full-period cost CAGR are withheld if a required session is unknown. Following-day turnover is unknown when prior drift cannot be established.

CAGR uses actual entry/exit endpoints; conditional annualization uses qualifying sessions and 252 sessions/year. Geometric relative wealth is compounded portfolio wealth divided by a paired benchmark, not compounding arithmetic return differences. Sector returns match each day's stock weights. Market/universe comparisons, downside/upside capture and monthly outperformance use paired observed dates. Unrestricted observed-session chains omit both sides on the same missing date and are not full-calendar strategies. Sector allocations cannot be relabeled selection alpha.

## Reproduction And Verification

Run from the repository with Node 22+ and the privately retained `outputs/technical-cagr` snapshot:

```powershell
node --max-old-space-size=6144 scripts/technical-portfolio-study.mjs ../../outputs/technical-cagr
node --max-old-space-size=6144 scripts/technical-portfolio-study.mjs ../../outputs/technical-cagr --screened
node scripts/finalize-technical-study.mjs ../../outputs/technical-cagr
node scripts/package-technical-study.mjs ../../outputs/technical-cagr
powershell -File scripts/check-technical-study.ps1
node --test test/*.test.js
node node_modules/wrangler/bin/wrangler.js deploy --dry-run --outdir dist-technical-research
node node_modules/@playwright/test/cli.js test --config playwright.technical-research.config.js --output dist-technical-research/browser-reviewed
```

Company score/forward intermediates are hash-keyed and reusable. The finalizer consumes saved daily returns and does not retrieve providers or recalculate signals. Independent PowerShell checks reconciled twelve actual wealth paths, CAGR, relative compounding, drawdown, costs and missing-CAGR withholding. Local peak memory was approximately 4.69 GiB and CPU time approximately 116 seconds for the first full pass. This offline workload cannot run inside a standard 128 MiB Worker. No new execution architecture was implemented.

The proposed public research page serves saved derived results only, without D1/provider access, recalculation or job creation. Research changes are review-only; no production merge/deployment is authorized. Original private histories are not committed. Financial Momentum A–F, thirty financial metrics, quarterly direction, four quadrants, transitions and daily/CAGR research remain the next assignment; none was rerun here.
## Review Validation

Repository regression:441 passed,0 failed,1 pre-existing skipped (442 total). Nine focused portfolio/read-only-route tests passed. Compiled Worker desktop and390px mobile browser tests passed, including controls, missing-CAGR warnings and zero DB/provider access. Offline preview loaded and downloaded CSV without script errors. Independent PowerShell reconciled twelve actual paths. Dry Worker build passed: approximately2,186KiB uncompressed/471KiB gzip. Public page HTML checks returned200; anonymous administrative requests redirected302 to Access. Runtime d213b4fe and main01d31d4 remain unchanged. Research PR is not merged/deployed. Recurringoff. No provider requests during assignment.
