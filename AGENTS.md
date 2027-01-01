# Standing Development Requirements

Read `docs/CURRENT-STATE.md` first. It is a dated handoff, not proof that production has remained unchanged. Follow the current assignment and applicable instructions; historical documentation does not authorize execution.

## Security and approvals

- Keep research pages, data APIs and exports owner-only through the research Cloudflare Access boundary. Preserve separate human diagnostics and Warehouse/FMP service boundaries. Research reads must not create ingestion or maintenance jobs.
- Preserve Access policies, secrets, environment-owned runtime settings and bindings. Never log or commit credentials, cookies, tokens, recovery bookmarks, private workbooks or private provider bodies. Use the official authenticated GitHub connection; do not bypass authentication failures.
- Obtain explicit authorization for production deployments, migrations, infrastructure, provider allocations and schedule activation. Review approval does not imply deployment approval. Inspect actual runtime settings before and after an approved rollout; do not reset them to repository defaults.
- PR publication may trigger Cloudflare preview deployment. Do not publish an unapproved deployment; use only an explicitly authorized temporary preview pause and restore the original setting immediately, including on failure.

## Data, methodology and budgets

- Preserve original provider observations, revisions, request receipts, checkpoints, quarantines and published research snapshots. Never silently repair, splice or overwrite questionable observations.
- Preserve deployed methodology defaults, frozen Models A–F and the 30-metric definitions. The approved Technical Score **research** specification is 50/100 sessions; verify actual deployed parameters separately rather than assuming research settings are production defaults. Never silently change production methodology or the independent OBOS reference/normalization. See `docs/quantitative-methodology.md` and `docs/methodology-decisions.md`; version and review alternatives explicitly.
- FMP is the primary provider. The next historical milestone is Level 2 FMP-reconstructed membership with documented uncertainties, not indefinite deferral pending institutional subscriptions or complete independent certification. Keep security identity/acquisition eligibility separate from membership certification; see `docs/development-roadmap.md`.
- Preserve modular separation between the Data Warehouse (sources, identity, validation, versions), Market Intelligence Layer (metrics and research) and user interface. Favor reusable, configurable, deterministic research engines over one-off AI-executed backtests. Refer to `docs/platform-overview.md` and `docs/technical-reference.md` rather than duplicating architecture here.
- Historical signals must respect availability dates and exclude future information. Keep current, historical-as-of and frozen research publications distinct. Verify compatible stock/sector/benchmark adjustment bases and disclose survivorship, revisions, membership uncertainty and missing terminal outcomes.
- Provider requests require a specific approved universe, manifest and durable budget. Count attempts before transmission; preserve initial/retry allocations separately across interruptions. Do not reset ceilings, transfer unused budgets, retry ambiguous transmissions or repeat completed requests. Reuse compatible stored responses.
- Quarantine recognized safely isolated dataset failures; retain independently validated datasets and continue unrelated work only under reviewed rules. Exclude quarantined data from dependent research. Record identifiers, endpoint, rule, dates, source evidence, skipped endpoints and resolution status. Never accept unverified aliases or combine predecessor/successor or parent/subsidiary accounting histories.
- Pause for security, integrity, accounting or budget failures, systemic corruption and unclassified failures that cannot safely be isolated. There is no generic validation override. Preserve the 6 GB storage safeguard.
- Use the existing autonomous server-side Queue/D1 engine for future bounded multi-request acquisition workflows, not individual browser confirmations or browser request loops. Preserve checkpoint recovery, conservative request accounting, rate controls and operator pause/resume/cancel.

## Verification and efficient execution

- Reuse verified checkpoints, saved outputs, hashes and existing evidence. Inspect only files relevant to the assigned task. Preserve dirty worktrees and unrelated changes; identify the authoritative PR head before editing.
- Do not repeat completed calculations, provider requests or successful checks without a changed input, failure or specific unresolved risk.
- Use deterministic scripts for repetitive checks and processing. Prefer concise outputs and summaries over raw payloads or broad scans.
- Match verification to risk. Documentation changes need focused content/link checks, not a full numerical suite. Preserve mandatory security, numerical, migration and budget checks for changes affecting those guarantees.
- Migration approval requires a fresh D1 recovery checkpoint, no conflicting active jobs, representative preservation rehearsal, exact before/after records and budget checks, constraints/indexes/foreign-key verification and sufficient physical headroom. Stop on discrepancy.
- Numerical changes require independent reconciliation and frozen regression checks. Operational changes require fixtures covering duplicate delivery, interruption, ambiguous requests, database failures, budget exhaustion, quarantine exclusion and protected controls as applicable.
- Avoid continuous status polling and monitoring an autonomous job solely through Codex. Deliver operator instructions and stop; investigate exceptions in a separate assignment.
- Save a concise handoff after each assignment: changed files/PR heads, evidence dates, completed checks, pending steps, exact budgets, blockers and next objective. Never claim a pending check succeeded.
- Stop when the assigned objective is complete. Do not expand scope into research, maintenance, acquisition or deployment merely because related work is available.
