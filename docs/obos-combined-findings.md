# OBOS, Technical Score Diagnostics And Combined Signals — December 7, 2026

The complete supported study uses the frozen current-member Russell 1000 proxy and November 20, 2026 cutoff. It is exploratory research, not formal historical-index or point-in-time strategy validation. No production parameters, source observations, security settings or maintenance schedules changed. No FMP requests were made. No preferred signal or threshold was selected.

## Main Findings

None of the six prespecified 63-session sector-relative contrasts is statistically significant, before or after Holm correction. Oversold does not demonstrate a significant advantage over overbought. Neither improving versus deteriorating scores within extremes nor their interaction relative to neutral OBOS establishes incremental return information. Higher gross daily oversold CAGR comes with higher beta, deeper drawdown and turnover; it is not the same holding rule as the fixed-horizon study. Costs materially reduce both daily extreme portfolios.

| Primary Contrast | Paired Dates | Mean Spread (Percentage Points) | HAC p | Holm p | 126-Session Block 95% Interval |
| --- | --- | --- | --- | --- | --- |
| OS minus OB | 2248 | -1.085 | 0.356 | 1.000 | -3.80% to 0.83% |
| OS Entry minus OB Entry | 1257 | 0.491 | 0.588 | 1.000 | -1.28% to 2.00% |
| OS Rising minus OS Falling | 1425 | -0.295 | 0.343 | 1.000 | -0.81% to 0.28% |
| OB Rising minus OB Falling | 756 | -0.628 | 0.170 | 1.000 | -1.65% to 0.39% |
| OS direction incremental over Neutral | 1306 | 0.087 | 0.777 | 1.000 | -0.37% to 0.62% |
| OB direction incremental over Neutral | 715 | -0.007 | 0.988 | 1.000 | -0.86% to 1.04% |

These are paired formation-date averages, not millions of independent stock observations. Each leg requires five companies/date, at least 126 paired dates and 20 distinct companies within the actual paired sample. Actual distinct-company counts were verified separately. HAC uses 62 trading-session lags; moving blocks span 126 sessions with 500 deterministic replicates. All six Holm p-values are 1. Nominal block intervals are not simultaneous family confidence intervals. Missing outcomes invalidate the entire formed leg rather than reweighting survivors.

## Daily Portfolios And Costs

| Matched State | Full-Period Gross CAGR | Sector-Relative CAGR | Volatility | Max Drawdown | Realized Beta | One-Way Turnover/Year | Net CAGR at 25 bp |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OS | 17.98% | 7.54% | 23.96% | -48.52% | 1.14 | 31.51x | 0.82% |
| Neutral | N/A | N/A | 18.47% | -38.26% | 1.00 | N/Ax | N/A |
| OB | 15.89% | 3.64% | 18.82% | -36.68% | 0.89 | 33.60x | -1.90% |

Daily portfolios use completed prior-close information, next-open entry and following-open exit, equal daily weights and zero-return cash when empty. Costs charge each gross stock-traded dollar, including initial funding, at 0/10/25/50 bp. A one-way turnover of 31.5x corresponds to substantially more gross stock trading. These are hypothetical cost sensitivities, not achieved fills. Sector exposure is matched to each portfolio's own stock weights; SPY and eligible equal-weight-universe comparisons are also exported. Relative CAGR compounds paired wealth ratios, not arithmetic spread returns.

Neutral and All have incomplete held-position paths: calendar and cost CAGR are withheld. Their observed-session chains are not complete strategies. Conditional annualization counts invested observations only; full-period CAGR includes cash days. All portfolios begin June 1, 2016, but no OBOS selection is available until September 7, 2017 execution because the original frozen histories begin in November 2015. The approximately 320 initial cash sessions are not hidden or optimized away. Annual/subperiod tables identify no-active-observation years separately.

## Fixed-Horizon And Entry/Exit Events

The following are matched-cohort, date-equal mean sector excess returns. Entry is the next adjusted open; exit is the close of the fifth/tenth/21st/63rd/126th session, including entry day. This preserves the Technical fixed-horizon convention, distinct from the daily following-open strategy.

| State/Event | 5 Sessions | 10 Sessions | 21 Sessions | 63 Sessions | 126 Sessions |
| --- | --- | --- | --- | --- | --- |
| OS | 0.12% | 0.22% | 0.47% | 0.86% | 1.07% |
| OB | 0.08% | 0.19% | 0.44% | 1.95% | 5.26% |
| Entry OS | 0.18% | 0.24% | 0.48% | 0.89% | 1.13% |
| Entry OB | 0.05% | 0.11% | 0.19% | 1.46% | 4.17% |
| Exit OS | 0.04% | 0.19% | 0.30% | 0.72% | 1.51% |
| Exit OB | 0.06% | 0.15% | 0.41% | 1.65% | 3.98% |

Daily oversold strategy CAGR and longer fixed-horizon rankings differ because one repeatedly reclassifies and exits, while the other holds after a reading. Different risk exposures and overlapping samples matter. Longer overbought forward point estimates are stronger in this sample; that does not establish a reliable trading rule. Entry-event primary inference uses paired dates with five entries on both sides, a different sample from descriptive entry means above. No horizon was chosen because it looked attractive.

## Duration, Normalization And Excursions

| Extreme | Episodes | Left-Censored | Right-Censored | Mean Observed Duration | Median Observed Duration | KM Median to Neutral |
| --- | --- | --- | --- | --- | --- | --- |
| OS | 19415 | 117 | 106 | 9.63 | 3 | 3 |
| OB | 17360 | 88 | 101 | 8.90 | 3 | 3 |

The 36,775 episodes distinguish first entry from repeated extreme days. Unknown initial extremes are left-censored and excluded from entry inference. Missing percentile observations censor a run; time-to-neutral is censored at the last known session, not an unknown gap. A direct switch to the opposite extreme ends the original episode but does not count as neutral normalization. Kaplan–Meier normalization summaries exclude left-censored starts and account for right censoring, but their censoring assumptions and dependent companies make them descriptive, not a population hazard estimate. Observed mean/median durations include explicitly marked truncated runs and are not uncensored lifetime estimates.

Individual holding-path MFE/MAE use adjusted high/low relative to next-open entry. For example, at 63 sessions, OS has mean date MFE 17.35% and MAE -12.56%; OB has 18.50% and -11.58%. These average individual extrema, not a portfolio's achievable trade or portfolio drawdown. All five horizons and entry/exit outcomes are exported.

## Combined 3×3 Coverage And Results

| OBOS / Technical | Weak 0–1 CAGR / Mean Holdings | Neutral 2–4 CAGR / Mean Holdings | Strong 5–6 CAGR / Mean Holdings |
| --- | --- | --- | --- |
| OS | 19.65% / 58.29 | 5.13% / 12.49 | N/A / 0.14 (sparse) |
| Neutral | N/A / 189.98 | N/A / 227.86 | N/A / 220.82 |
| OB | N/A / 0.08 (sparse) | 21.53% / 6.85 | 15.29% / 51.65 |

Overbought/weak averages only 0.078 holdings/day; oversold/strong 0.136. Their mostly-cash arithmetic is retained in private checkpoints and advanced diagnostics, but return/risk comparisons are N/A. This is an observed sparse overlap, not a universal mathematical impossibility. The fully interacted nine-cell downside model cannot meet the frozen minimum-cell requirement at any of 125 tested month-ends: 16 lack 200 eligible observed companies and 109 fail the five-company binary-cell rule. No cell was filled, regularized or redefined to manufacture an estimate. Directional extreme contrasts remain separately estimable, but none meets primary significance.

## Six Components, Transitions And Risk Controls

Component contrasts are evaluated on the common six-valid Technical sample. At 63 sessions, true-minus-false sector excess point estimates are approximately +0.47/+0.48/+0.51/+0.57/+0.26/+0.16 percentage points for components 1–6; none is significant after the separate 220-contrast exploratory BH family. Stock/sector joint 11-minus-00 is +0.48 pp and likewise not significant. Paired complete-date coverage is reported; broad component comparisons lose dates to incomplete future paths, so their sample is not silently equated with extreme-state comparisons.

New strong/weak means the first five consecutive sessions in a class; persistent means six or more. Additional ages are 1–5, 6–21 and 22+ sessions. Score direction is current minus five-session-prior score, requiring all six completed observations; unchanged and unavailable are separate. Relative-strength level uses the ratio relative to its existing 100-session mean, while direction is the 21-session ratio change. All definitions precede outcome inspection. The 63-session new-minus-persistent strong estimate is about −0.43 pp sector excess, without corrected significance.

Strong-entry events follow about +4.96% prior 21-session absolute movement and subsequently average about +1.34% over the next 21 sessions on the complete event-date sample. This is compatible with lagged trend classification by construction; smaller post-event returns do not prove exhaustion. Before/after event tables, signal ages, relative-level/direction cells and every component/horizon are saved. There is no conclusive attribution of the original daily score return ordering to mean reversion, trend lag or exhaustion.

Downside controls use only the preceding 126 completed adjusted close returns, sector dummies and subsequent 21-session adverse excursion magnitude. Ex-post realized portfolio beta is descriptive and never used as a historical predictor. In 109 supported monthly regressions, the weak flag adds about +0.16 percentage points of adverse excursion beyond beta/volatility/sector (raw HAC p≈0.013; exploratory BH q≈0.184). After adding OBOS main effects it is about +0.12 pp (q≈0.222). Adding score flags increases in-sample R² by about 0.008; score plus OBOS main effects by about 0.013. These increments are not out-of-sample validation, and none of the incremental coefficients survives its conservative 14-term family. Full interaction adjustment is unsupported as described above. Direction contrasts do not fully isolate score-level ceiling/floor or risk confounding.

## Coverage And Reproduction

The frozen universe has 1,011 companies, with seven inherited price quarantines excluded. All 1,004 retained histories reconstructed exactly the saved score and percentile observations. Thirty-six have no valid percentile by the cutoff because sufficient valid normalization history is unavailable. The earliest valid signal is September 6, 2017; median valid-percentile history is 2,311 observations. Per-company coverage, valid-signal distribution, trade-eligible stock-days, warmup exclusions and paired-company counts are exported. A percentile is a stock's rank against its own past distances, not a cross-sectional allocation rule: the sample need not spend exactly 5% of its time in each extreme.

Technical Score remains the intentionally approved six 50/100-session comparisons with unchanged OBV flat-day subtraction. OBOS remains ratio/SMA200−1, ranked against up to 2,511 prior valid distances, at least 252, excluding the current observation from the reference sample; midrank ties and inclusive ≤5/≥95 boundaries are unchanged. The current completed price enters its trailing SMA, not the prior-rank comparison distribution. Original cached full-EOD signal prices/volume are preserved separately from previously validated split/dividend-adjusted stock, sector ETF and SPY outcomes. No new live provider adjustment certification was attempted. Missing benchmark means are invalidated, never filled.

Current-member survivorship, retrospective sectors, provider/adjustment vintages, unverified terminal returns and the lack of an untouched holdout remain material. Existing dataset-level quarantines are retrospective quality exclusions and can also introduce availability bias. The primary study does not exclude securities on future return completeness. Matched eligibility additionally requires the five prior score observations needed for the frozen direction definition; it is not an ex-post coverage screen. Regression outcomes are observed-case only, with exclusions reported; portfolio missing outcomes are never survivor-reweighted.

Primary six-test correction is separate from exploratory forward means, component contrasts, transitions and risk coefficients. These additional families are hypothesis-generating, not independent confirmatory discoveries. Date aggregation, HAC and date blocks address overlap and common shocks but do not remove sample-selection bias or establish company-universe sampling uncertainty. Annual/subperiod and prior-SPY-200DMA results are exported; noncontiguous regimes never receive calendar CAGR.

Reconstruction peak RSS was approximately 2.38 GiB; portfolio analysis approximately 1.37 GiB. Cached company binaries and cohort checkpoints allow resumption without recalculating indicators or completed paths. See analysis-plan.json, source/definition hashes and the included code/README for reproducibility. No new server execution architecture was implemented.

Independent checks reconciled eight actual portfolio paths (including missing-CAGR withholding and costs), 45 raw forward/MFE/MAE paths and nine trailing-beta/volatility dates. Unit/regression and dry Worker build results are recorded with delivery. Existing FuMo and Technical Score numerical outputs are hash-checked unchanged.

FuMo review is published as PR #82 stacked on PR #81, with all 30 prior CSVs compressed and no recalculation. Its reviewed conclusions and future component/30-metric/breadth/direction/factor-control questions are recorded, not executed. Recurring-maintenance readiness, storage attribution and exception reconciliation remain a separate operational assignment. Nothing in this study authorizes repairs, scheduled updates, new ingestion, production methodology changes, merge or deployment.
