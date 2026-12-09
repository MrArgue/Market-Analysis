# Current State and PR #90 Handoff

Updated December 8, 2026 (Pacific). Production deployment evidence is reused; a narrowly scoped stored-only canary audit is recorded below. No deployment or provider request was performed. The local checkout contains substantial pre-existing changes and is not a clean copy of current main. Do not reset it or publish it wholesale.

## Production baseline

- Last verified deployed main: `9304aafe4266a19bf135bdbfacd3800b6b33d323` (PR #89 helper); active config-only Worker `4c2d51ce`, 100% traffic. Last verification: December 8. Helper execution is disabled; preview builds restored.
- Latest database after canary: **3,799,224,320 bytes**, December 8; unchanged **6,000,000,000-byte safeguard**. The final canary result below supplies the subsequent measurement.
- Frozen universe completion baseline: **1,011 company slots, 1,000 complete financial datasets, 1,004 validated stock histories, 997 with both**. Dataset availability is not historical metric/model eligibility. Subsequent supplemental evidence is private staging, not an expanded eligible research universe.
- Full-universe job is ready: **4,563 initial / 0 retry** of 4,599 / 92. Existing 250/500 jobs and six maintenance jobs were ready in the saved audit; no unsettled original requests. The subsequent three-unit metric canary is also ready, with zero provider attempts. Catch-up: **7,007 initial / 0 retry** against 7,012 / 141. Validation: **24 initial / 0 retry**, separate allocation. Supplemental helper: **29 + 9 initial, zero retries**, separate nontransferable ceilings.
- Recurring schedules remain disabled; saved policy is manual-only. Runtime maintenance and full-ingestion gates are approved but are not authorization for a new job. Catch-up remains bound to its existing approved plan. Legacy ingestion/500 gates and supplemental, membership-validation and former-constituent helper execution gates are disabled. Repair Cron remains configured; it must not create unauthorized work.
- Public research and protected administrative access were verified in the preceding task. No security changes. Only the separately authorized stored-only metric canary was created here. Frozen studies and quarantines remain preserved.

## Outstanding reviews and dependencies

- **PRs #81–83:** preserve completed research and existing review state; unchanged by this assignment. Do not rerun or merge as part of PR #90 work.
- **PR #88**, draft, unmerged/undeployed: head `ca0c717c75a2d09e1a998dced8dc5f19a986e062`. Only registered scope is nine retained benchmark staging units, **zero provider calls**. Proposed migrations 0008/0009 remain unapplied. No arbitrary or broad positive-budget manifest is authorized.
- **PR #90**, draft, unmerged/undeployed: head `a3147033af70e4ee2e91bd9711cf31266efc1ca9`. Independent current-financial-reader change; no dependency on PR #88 registry/journal migrations. Requires separate deployment approval, reviewed permanent identity registry and disabled-by-default reader gate. Neither registry nor activation flag is installed in production.
- Both #88/#90 GitHub validations passed in saved evidence. All 29 historical and nine reader changed files matched published Git blob hashes. Do not repeat this comparison without changes.

## Immediate next assignment: complete PR #90 only

1. Start from the published branch `review/current-maintenance-financial-readers` at the exact head below, not the dirty local checkout. Read [the separate reader review](https://github.com/MrArgue/Market-Analysis/blob/a3147033af70e4ee2e91bd9711cf31266efc1ca9/docs/current-maintenance-reader-review.md), its exact PR head and the saved nine-file overlay at `outputs/historical-integration/reader-review-source` relative to the project workspace (outside this checkout).
2. Review identity registry requirements, temporal eligibility, version/hash checks, held-dataset fallback and source/freshness disclosure. Confirm current default FuMo and current-date Factor Lab use compatible live statements without substituting A–F research artifacts.
3. Resolve explicitly whether baseline-only comparison/audit branches are acceptable for rollout. Older as-of/frozen studies remain baseline. Tech Chart/monitor price integration remains out of scope: raw/full chart prices cannot silently consume dividend-adjusted maintenance legs.
4. Reuse saved **34 financial/maintenance regression checks plus two price/frozen compatibility checks** and dry-build evidence; rerun only checks affected by new changes. Obtain separate rollout/activation authorization before production changes.
5. Deliver a short handoff and stop. Do not modify #81–83/#88, execute research or acquire more data.

## Stored-only canary

At **2026-12-08 23:45:22 UTC**, the unchanged production session function selected **December 8**, later than the prior December 7 canary. Protected Data Management status succeeded. The existing manual-only policy was enabled and recurring schedules disabled. The three stored-only APH/CRM/MSFT units were created once and explicitly resumed through protected controls; no replacement job or provider allocation was created.

**Completed:** saved job `b13a5e6c2e35b736c81cde1378868748f1e419f70cec073896d5282102782282` is ready, **3/3 units, zero initial provider attempts, zero retries**. All three metric payloads and content hashes were reused byte-for-byte, verifying exact equality of stored metrics/model scores. Validation advanced to December 8 at 23:50:27–23:50:33 UTC; semantic content dates remain December 7 because the source content did not change. This is freshness advancement without a fabricated new observation.

Database increased **8,192 bytes**, from **3,799,216,128** to **3,799,224,320**, within the 10 MB cap. Existing source statements, non-metric heads, immutable versions, old jobs, provider receipt counts, policy and allocations matched before/after. Content hashes were independently recomputed. Recurring schedules remain disabled; no canary remains pending. Do not repeat it or infer that administrative metric-head publication activates PR #90 readers. Evidence: project `outputs/final-handoff/canary-results.json`, verification script and private before/after reads.

## Blockers and roadmap decision

- PR #90 identity registry and rollout approval are outstanding; adjustment-vintage compatibility for early benchmarks is unverified because retrieved and later series have no overlapping dates.
- Historical identity/membership register preserves all **93 discrepancies: 32 provisional, 61 unresolved**. Conditional stock inventory is not an executable identity-resolved acquisition manifest. Corporate-action, accounting-boundary and terminal-return dependencies remain recorded.
- **FMP remains the primary provider.** Historical research is not indefinitely blocked on expensive institutional subscriptions or complete independent membership certification. Use three quality levels: **1 current constituents applied historically; 2 FMP-reconstructed dated membership with documented uncertainties; 3 independently reconciled membership**. The next milestone is **Level 2**, with uncertainty disclosure and sensitivity comparisons across all three samples.
- Verified security identity and dataset acquisition eligibility are separate from membership certification. Valid identity-resolved histories may be acquired/staged under a separately approved bounded manifest while membership intervals remain provisional. Never convert provisional membership into certified membership or relax data validation. No acquisition is authorized by this decision.
- Future bounded multi-request retrieval uses the existing autonomous Queue/D1 engine, not one browser confirmation per request. Historical execution, maintenance schedules and further research remain separately authorized work.

## References

Start with [AGENTS.md](../AGENTS.md), [operator guide](data-management-operator-guide.md), [reader inventory](https://github.com/MrArgue/Market-Analysis/blob/a3147033af70e4ee2e91bd9711cf31266efc1ca9/docs/current-reader-integration.md), [maintenance sustainability](maintenance-sustainability-review.md), [server ingestion](server-ingestion.md), [full-universe verification](full-universe-completion-verification.md), [methodology](quantitative-methodology.md), [technical reference](technical-reference.md) and [roadmap](development-roadmap.md).

Authoritative saved evidence outside this checkout: project `outputs/historical-integration/README.md`, `recovery-checkpoint.json`, `after-production-summary.json`, `canary-readiness.json`, `review-publication-verification.json` and the two review-source directories. Reuse these; do not regenerate the comprehensive archive or rerun preparatory generators that overwrite reviewed overlays. Private provider bodies and recovery material must remain private.

Private evidence recovery: on the original Windows machine, the project root is `C:\Users\pargue\OneDrive - SEIA, LLC\Documents\ChatGPT\Research Development Project`. Canary audit inputs/results are under `outputs/final-handoff/private`; earlier exact provider bodies remain under `outputs/historical-integration/private`. These paths identify local evidence only; the files are not committed and are not automatically available in a cloud checkout. Never request or publish credentials or recovery bookmarks to recreate access.
