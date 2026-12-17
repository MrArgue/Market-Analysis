# Research Lab publication handoff

December 13, 2026 (Pacific). The attached `codex/research-lab` worktree contains the local publication candidate on verified GitHub `main` `785417d1941ab167b5002567005b83b22c5f09ab`.

## Verified locally

- Desktop at 1440 × 1000 and mobile at 390 × 844 passed against the dry-built Worker using Playwright’s headless test runtime and local fixture responses. Verified shared navigation, all three studies, filters and cross-view state, three wealth charts, statistical tables and three downloaded CSVs per viewport. Inspected the rendered desktop and mobile pages. No unexpected requests or browser errors.
- Eight affected Node tests passed, including exact frozen chart and CSV projections. The accepted `35ddb11` baseline retains its 58 passing targeted checks. The final Wrangler dry build was 3,880.52 KiB / 839.05 KiB gzip and the compiled dashboard smoke check passed.
- `node scripts/build-research-lab-data.mjs --check` verifies the derived presentation data. After a dry build and `npx playwright install --only-shell chromium`, run `node scripts/check-research-lab-browser.mjs dist/index.js` for the dedicated browser check.
- The December 6–7 studies remain frozen through November 20, 2026. Original numerical archives, calculation engines and methodologies match the source PR stack. The Lab separates return findings, risk findings, gross and hypothetical net performance, conditional annualization, fixed-horizon returns and statistical inference. Configurable backtesting remains future work.

## Publication sequence

| Review | Current remote head | Prepared local head | Review base |
| --- | --- | --- | --- |
| [#81](https://github.com/MrArgue/Market-Analysis/pull/81) | `f63c4fb1a7e3fea9fffae6379bcfa50bce937089` | `3ffa1b72044a7f34a70eaa33173950d0fb1b93b6` | `main` |
| [#82](https://github.com/MrArgue/Market-Analysis/pull/82) | `6b4ed94b4323656d5ed8c8523f9cd87f48145c71` | `1a173c90ffb31f72b9a51034439ef01a87c3e606` | `research/technical-score-portfolio-cagr` |
| [#83](https://github.com/MrArgue/Market-Analysis/pull/83) | `beecaa2fac769063d8bb413dd6141e9849b1ff5c` | `cc035b50ec48c3e65663494bfc1be90fddac432f` | `research/full-universe-fumo` |
| New Research Lab draft | — | `codex/research-lab` tip | `research/obos-combined-signals` |

1. Refresh GitHub `main`, heads and PR bases. All three PRs were open and unmerged at verification. #81 conflicts with current main on GitHub. The local replay resolves the documentation conflicts and preserves the #81 → #82 → #83 order. Stop and reconcile if any expected ref moved.
2. Obtain explicit approval to publish the exact stack and handle preview builds. In Cloudflare **Workers & Pages → market-analysis → Settings → Builds → Preview branches**, record the current **Builds for Preview branches** value. If enabled, turn off only preview branch builds, save and reload to confirm. Leave the production branch build settings as configured.
3. Publish the existing three review heads in dependency order using leases on the recorded remote heads. These are authorized history replacements when approved. Open a draft Research Lab PR on the prepared #83 branch and confirm all four bases and heads. Immediately restore the recorded preview-build value and verify it after reload, including if publication fails.
4. Require fresh GitHub **Validation** on each exact published head and applicable target base. The existing workflow runs `npm ci`, `npm test`, `npm run build` and `node scripts/check-built-dashboard.mjs` on Node 22. Require the dedicated desktop/mobile browser check on the Lab candidate. Original heads passed Validation in runs [#81](https://github.com/MrArgue/Market-Analysis/actions/runs/47756025065), [#82](https://github.com/MrArgue/Market-Analysis/actions/runs/47903039004) and [#83](https://github.com/MrArgue/Market-Analysis/actions/runs/47907346289). Replayed heads have no remote CI yet.
5. After separate merge and deployment authorization, land #81, #82, #83 and the Lab in that order. Retarget each child to main after its parent lands and recheck the resulting diff and CI. If a squash changes ancestry, reconcile the child before landing it. A merge to main can trigger a production build.

No remote branches or settings were changed. No production access, merges, deployments, migrations, database writes, FMP requests or empirical reruns. The PR #88 Cloudflare import-status gate and existing maintenance and live-reader settings remain intact.
