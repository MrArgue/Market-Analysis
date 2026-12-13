# Research Lab handoff

December 13, 2026 (Pacific). Local review branch `codex/research-lab` in the attached Research Lab worktree.

## Implementation and evidence

- `/research-lab` catalogs three versioned study pages. Each has filtered portfolio, forward-return, inference and coverage tables, source links, methodology and bias disclosures, and CSV downloads of the selected saved rows. The existing Technical Score chart and the canonical FuMo/OBOS detail exports and offline reviews remain available.
- `src/research-lab-catalog.js` defines study metadata, table fields, filters and source files. `node scripts/build-research-lab-data.mjs --check` verifies that the bundled presentation snapshot matches the frozen source projections. New research can use the same study descriptor and renderer. Configurable backtesting is a future capability.
- The December 6–7 research packages are frozen through November 20, 2026. Git comparison against the original stacked head confirmed that the published numerical artifacts and calculation engines match. The presentation only projects saved fields and formats units. No research rerun, FMP requests, production access, database writes, migrations, merges or deployments.
- 58 targeted tests passed. Wrangler dry build passed at 3,479.76 KiB / 729.49 KiB gzip. The compiled Worker passed six fixture reads and the existing compiled dashboard smoke check. Browser visual review remains pending.

## Dependencies and publication

- Verified GitHub `main` at `785417d1941ab167b5002567005b83b22c5f09ab`. All three research PRs are open. [#81](https://github.com/MrArgue/Market-Analysis/pull/81) `f63c4fb` → [#82](https://github.com/MrArgue/Market-Analysis/pull/82) `6b4ed94` → [#83](https://github.com/MrArgue/Market-Analysis/pull/83) `beecaa2`. The local replay applies them in that order as `3ffa1b7`, `1a173c9`, `cc035b5`. The #81 and #82 replays reconcile documentation conflicts and retain the newer main handoff material.
- Before publication, refresh main and PR heads and obtain approval for the exact revision and its preview-build handling. For sequential publication, reconcile #81 with then-current main, retarget and validate each child after its parent lands, and place the Lab commit on top of the landed stack. Run GitHub Validation and desktop/mobile browser checks on the candidate. Treat merges and production deployment as separate approval gates. With an explicitly authorized temporary preview pause, restore the original preview setting immediately after publication or failure.
- PR #88 remains gated on Cloudflare support confirmation of the previous import's terminal status. Existing maintenance and live-reader settings were preserved. Provider, database-write and execution budgets for this assignment were zero.
