# OBOS and Combined Technical Research Review

Read findings.md first; review.html is a self-contained offline chart and matrix. All CSVs retain underlying numeric precision. Missing and sparse comparisons are withheld, not replaced with zeros. Detailed private formation-date files and company caches remain saved outside the public repository.

## Reproduction

Run from the existing repository with the original private frozen inputs and outputs directory arrangement:

1. node scripts/verify-obos-research.mjs
2. node scripts/prepare-obos-research.mjs (reuses verified caches)
3. node scripts/obos-technical-study.mjs (reuses cohort checkpoints)
4. node scripts/obos-technical-supplement.mjs
5. node scripts/finalize-obos-coverage.mjs
6. node scripts/obos-technical-diagnostics.mjs
7. node scripts/report-obos-technical.mjs
8. node scripts/package-obos-research.mjs

Do not rerun completed financial research or contact FMP. Preserve exact source code, analysis plan, private input manifest and binary hashes. Independent reconciliation: powershell -File scripts/check-obos-technical.ps1. Tests: node --test test/*.test.js. Worker build: node node_modules/wrangler/bin/wrangler.js deploy --dry-run. Reconstruction peak RSS approximately 2.38 GiB; portfolio pass 1.37 GiB.

The source financial/price histories and original workbook are private and excluded. The review PR stacks on FuMo PR82, which stacks on Technical Score PR81. Neither is authorization to merge or deploy.
