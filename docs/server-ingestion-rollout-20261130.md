# Server-Side Ingestion Rollout — November 30, 2026

**Historical initial-rollout report:** the confirmation-size issue below was subsequently fixed by authorized PR #62. Bounded validation passed and expansion reached 116 financial companies before a PL price-data validation stop at 143/1,350 attempts. See [the current verified production report](server-ingestion-validation-stop-20261130.md). The remainder records the earlier deployment phase and does not describe the current job state.

## Reviewed and Deployed

PR #61 merged at `48cdef9dc6ee01289dd8a49f2fa54ee0d6a239b4` after GitHub checks succeeded on exact head `444c5dc92253003d69e4fb81f6ea45941417d436`. Final local regression: 314 passed, zero failed, one existing skip. A new test proves the `validation-27` mode completes only ELV, ENPH and CRWD, stops before a 28th fresh request, and resumes the same persistent ledger only after explicit full-mode promotion. The company universe, all 30 metrics, frozen A–F and production quantitative defaults were not changed.

The initial disabled Worker deployment was **1ef5020a**, Ready at 100% traffic. Changing only the feature flag produced validation configuration version **b3797bce**, then stopped/disabled version **046069c3**, at 100%. The code source remains the PR #61 commit. Automatic preview builds were briefly paused during the final PR update and restored enabled; no Access policy, secret or subscription changed.

## Provisioning and Recovery

- Existing **Workers Paid, $5/month plus usage**, confirmed in the account dashboard; no upgrade.
- Created `market-analysis-ingestion` and `market-analysis-ingestion-dlq`.
- Producer and consumer connect to the existing `market-analysis` Worker. Reviewed configuration sets batch/concurrency one, three infrastructure retries, 180-second retry delay and the DLQ.
- Five-minute repair Cron is configured. It cannot create jobs; with the feature disabled it does no processing.
- Recorded a fresh private D1 Time Travel bookmark before applying migration **0004_ingestion_jobs.sql**. The opaque checkpoint and execution evidence are kept privately in the workspace, never in GitHub.
- Applied all 11 additive statements: four new tables, three indexes and four triggers. Existing tables/data were not altered or deleted. This database has no `d1_migrations` tracking table; schema application was verified directly. Do not run an unbaselined all-migrations command against the existing database.

A small JSON connectivity message was accepted by the Queue control plane without provider work. Producer/consumer bindings are verified, but end-to-end ingestion/checkpoint validation remains incomplete. Do not treat message submission alone as proof that a real ingestion unit has finished. The full 250-company fixture and failure/replay tests are synthetic, not production expansion results.

## Production Verification

Anonymous `/`, `/sectors`, `/fundamental-momentum`, `/fundamental-research` and `/financial-factors` returned HTTP 200. Anonymous diagnostics redirected to Access. Authorized protected status returned HTTP 200 with `executionMode: disabled`, `job: null` and zero provider requests. Authentication guards and optional telemetry default remain unchanged.

The stored APH, AAPL, MSFT and XOM histories each contain 120 rows and match their saved production baselines exactly. An initial verification attempt incorrectly compared the published v1 shape with the richer current research-calculator output; that comparison was replaced with the actual saved published baselines. No data or production formulas were changed to force a match. Factor Lab returned APH's 120-quarter stored history with zero provider requests.

Read-only pre/post D1 aggregates matched:

| Dataset | Rows | Payload Bytes |
| --- | ---: | ---: |
| Financial companies | 100 | — |
| Original statements | 49,017 | 59,659,920 |
| Published calculation rows | 9,887 | 37,339,205 |

The nine-company and 50-company report payloads remain present at 60,913 and 277,742 bytes; a complete 50-company A/3-month/sector-relative exploratory response was privately fingerprinted before validation. Existing 100-company files/results were not overwritten. The audit compares bounded table/byte totals and representative exact histories, not a byte-for-byte checksum of the entire shared database.

## Validation Stop and Recovery Fix

The real job-creation body includes a creation key and the private recovery checkpoint. It exceeded the generic 128-byte diagnostic confirmation limit and received **HTTP 400 `Invalid confirmation.` before reaching `ingestionOperator`**. The route's own allowed fields are bounded, but the outer limit had not been extended for this new operation. Earlier operator fixtures and the short browser fixture did not cover maximum-length metadata through the complete HTTP route.

No job exists. New `ingestion_jobs`, `ingestion_attempts` and pending-dispatch counts are zero. Additional FMP attempts are **0 of 1,350**, including validation; the earlier completed 100-company counter remains **399**. There was no need to reconcile or refund a provider request.

The proposed recovery changes only the ingestion route's outer confirmation limit to **512 bytes**, matching the existing milestone route. All other diagnostic limits remain unchanged. Native identity/email authorization, same-origin JSON, explicit confirmation, fixed-universe field validation, feature flags and provider caps remain intact. New full-route tests cover maximum valid key/bookmark lengths with and without Content-Length, and reject overflow before any database/provider operation.

After reviewed deployment, repeat disabled/public/admin checks, enable `validation-27`, and create the single fixed job with the recorded approval key. Test pause/resume and harmless duplicate delivery without deliberately inducing new provider failures. Require up to three complete financial/adjusted-price datasets and at most 27 attempts before considering `approved-v1`. All validation/retry consumption stays in the same 1,350 ceiling. Stop on material issues as authorized; do not restart the old 100-company milestone or create a replacement scope to bypass counters.

## Costs, Coverage and Next Milestones

Published Paid allowances remain one million monthly Queue operations, 10 million Worker requests, 30 million CPU-ms, 25 billion D1 rows read, 50 million writes and 5 GB account storage. Queue overage is $0.40/million operations. The planned 1,771 units imply about 5,313 ordinary message operations, comfortably below the unused Queue allowance observed before provisioning. CPU, retry, Cron, database and account-wide usage still need measurement; no zero-bill guarantee or subscription increase is implied. Account dashboard limits differ from some published generic product ceilings (for example Cron count); only one trigger is required, below either ceiling.

No new historical coverage or empirical expansion result can be reported yet. All 30-metric coverage, frozen-model matched/model-specific panels, standalone factors, eligible quintiles/deciles, 1/3/6/12-month sector-relative returns, and new CSVs remain pending successful ingestion. Earlier results and current-member/restatement, reporting-date, historical-classification, APH CFO and XOM interest limitations are retained. No model winner or new untouched holdout is asserted.

The original planning estimate from 250 to 500 remains **2,250 additional one-pass attempts**, conditional on actually reaching 250 and reusing stored references. From the still-current 100-company state, reaching 500 would instead require an estimated 3,600 further attempts. Neither figure authorizes a 500-company expansion. See [the runbook](server-ingestion.md) for limits, recovery and rollback; preserve the new tables and original sources if rolling code back.
