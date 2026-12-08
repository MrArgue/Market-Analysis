# Environment-Owned Deployment Configuration — Review Only

This correction is not authorized for merge/deployment by its publication. It is independent of the fixed pilot helper. No runtime values, Access policies, secrets, subscriptions, D1 data or schedules are changed by preparing this PR.

Production `wrangler.jsonc` retains existing Worker/D1/queue/repair-Cron bindings and keep_vars, but removes environment-owned operational gate and plan-binding declarations. Existing application checks remain fail-closed when values are absent or do not match the exact approved gate; no production approval value is added to public source. Static bindings remain source-owned. The separate review configuration has every operational gate disabled and no remote resource binding or trigger.

## Proposed reviewed deploy command

After separate rollout approval only, configure Workers Builds to use `node scripts/deploy-reviewed.mjs` for the deploy step. The current dashboard command is not changed by this PR. Cloudflare supplies [WORKERS_CI_BRANCH and commit information](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/). Missing branch means local-review; any non-main branch is preview-review. Both only run a dry build using the resource-free disabled review configuration. They never upload a Worker version, access configuration APIs or create preview infrastructure. This deliberately makes branch builds validation-only until a separately approved safe preview-publication process exists.

Main additionally requires the exact reviewed source SHA in DEPLOYMENT_APPROVAL_SHA, a privately stored sanitized expected-config file path in DEPLOYMENT_EXPECTED_CONFIG_FILE, and its canonical hash in DEPLOYMENT_EXPECTED_SHA256. These are review inputs, not an authorization bypass. Never commit the real approved snapshot or production operational values. Existing deployment credentials must already have permission to read this Worker's settings; if not, stop and report. Do not broaden permissions automatically.

Before deploy, GET the existing Worker settings using the existing deployment token. Snapshot the allowed operational text values, existing D1/queue identities, secret binding names only, and hashes of other text values. Unknown binding types or duplicate names stop verification. No secret contents or clear Diagnostics identity are retained in the snapshot or logs. Compare against the independently captured approved private snapshot. Only matching configuration permits upload. Deploy with the reviewed main config, then read and compare again. Log only pass/fail and snapshot digest. Failed verification does not initiate an automatic retry, restoration or Access edit; inspect the deployed version and report exact sanitized drift first.

This does not claim to audit external Access policies from Worker settings. Their existing configuration must be preserved and separately checked read-only in the rollout runbook. D1 manual-only policy and immutable request allocations remain unchanged; no maintenance schedule or budget approval is encoded by a deployment gate.

## Rollback safeguard

Use the same effectiveSnapshot/assertSame comparison for rollback: capture the currently approved effective snapshot, inspect the proposed rollback version's bindings before activation, and compare both to that snapshot. Stop if the target's operational/resource/security-binding metadata differs. After an approved rollback, capture effective settings again and require equality. Do not blindly roll back an old version that contains disabled defaults or a different catch-up binding. If target-version metadata cannot be inspected with existing permissions, do not roll it back until reviewed. No automatic rollback command is supplied: safe target selection and existing credential capability need explicit verification during rollout.

## Validation and remaining work

Unit tests cover missing settings, operational/security/resource drift, reordered stable metadata, approved production-like fixtures, absent credentials/approval inputs, fresh disabled local/review configuration, main/preview separation, and common deploy/rollback comparisons. A dry build demonstrates bundling only; no live configuration persistence or rollback has been exercised by these fixtures. Runtime variables absent from source plus keep_vars must be confirmed on the actual separately approved rollout. [Cloudflare configuration documentation](https://developers.cloudflare.com/workers/wrangler/configuration/) is supporting guidance, not a substitute for the before/after evidence.

No new infrastructure or migration is required. The configuration PR must remain unmerged and undeployed until approved; current source-deployment defaults remain an operational risk in the meantime. The helper rollout, if separately approved first, must continue using the captured-value temporary override procedure.
