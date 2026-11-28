# Platform Overview

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

The platform now includes the Tech Chart, S&P/IWB sector-industry Returns and Technicals monitor, technical historical research, Fundamental Momentum company charts and the frozen 50-company empirical study, plus the [Financial Factor Laboratory](https://market-analysis.philargue.workers.dev/financial-factors). The laboratory provides 30 separately named metrics, configurable transformations, actual normalization samples/history and CSVs using existing stored statements. Cross-sectional standalone-factor comparisons are available through the offline runner; combined stock selection and portfolio construction remain future work.

Research pages remain public; administrative/diagnostics paths retain native Cloudflare Access. All 30 live APH histories matched local stored-data calculations. Source counts/bytes and original-nine 986 published results remain unchanged. Exactly nine authorized valuation probes were made, all HTTP 200; this proves tested access, not point-in-time valuation validity. XOM predecessor/successor identity is reconciled through an existing filing-supported bridge without rewriting histories; JAN has flagged null identifiers/stub periods.

Published FuMo defaults and frozen A–F were not changed or selected for preference. No broad ingestion, cleanup, subscription or security change occurred. The frozen expansion target is 1,011 identified IWB-proxy companies, with reviewed proposals at 100/250/500/1,000; execution still requires budget approval. See [identity findings](https://github.com/MrArgue/Market-Analysis/blob/main/docs/company-identity-reconciliation.md), [coverage](https://github.com/MrArgue/Market-Analysis/blob/main/docs/financial-metric-consolidated-coverage.md) and the rollout report in this project.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).
