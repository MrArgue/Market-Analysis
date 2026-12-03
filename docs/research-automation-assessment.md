# Research Automation Assessment

December 2, 2026. Existing implementation and measurements are distinguished from proposals below. **No research scheduler, remote batch runner or new architecture is implemented by this preparation.** The 500-company results and 25 public CSVs remain unchanged; no completed study was rerun.

## Current Workflow and Recovery

Cloudflare ingestion is independent of Codex once an authorized job exists. Research preparation, full empirical calculations, large CSV delivery and GitHub publication currently use local Node.js and private filesystem inputs. They do not inherently require an AI model: an operator can execute the same commands on a controlled computer. They are not currently autonomous Cloudflare research jobs.

Existing commands (paths are operator-supplied private locations; never commit raw data):

```powershell
node scripts/prepare-expansion-research-input.mjs PRIVATE_EXPORT_DIRECTORY PRIVATE_250_INPUT.json PRIVATE_500_INPUT.json
node --max-old-space-size=16384 scripts/fundamental-expansion-coverage.mjs PRIVATE_500_INPUT.json PRIVATE_COVERAGE_DIRECTORY
node --max-old-space-size=16384 scripts/fundamental-expansion-research.mjs PRIVATE_500_INPUT.json docs/fundamental-500-analysis-plan.json PRIVATE_STUDY_DIRECTORY
node --max-old-space-size=16384 scripts/financial-factor-research.js PRIVATE_INPUT.json PRIVATE_FACTOR_CONFIG.json PRIVATE_FACTOR_DIRECTORY
```

The preparation script is specifically pinned to 500 members and the previous 250 input; the empirical runner explicitly permits only 100/250/500 targets. **These commands do not yet support 1,011.** The general factor command requires the frozen factor config, not an invented optimized parameter file. Use the saved study/recovery manifests to verify completed output hashes and presence before rerunning anything. The special saved standalone recovery commands and streaming export helpers from the 500 run remain private operational artifacts; they are not a deployed service.

Existing workflow: protected read-only source export → identity/quarantine validation → source-indexed prepared statements and consistently adjusted histories → 30-metric coverage and native/NOPAT/pretax composites → frozen A–F panels and matched/model-specific samples → standalone CFO/ROIC, quintile/decile panels → compact summaries, detailed observations/formations/sectors/sensitivity → public sanitized exports and documentation. Calculations use stored data, with no new FMP calls merely to change methodology or rerun statistics. Source revisions, manifests, cutoff and parameter hashes must identify each result.

## Observed 500-Company Resources

The private prepared input is 475,036,340 bytes. Large standalone JSON outputs are approximately 519/535 MB; compact summaries about 60/62 MB; corresponding panel CSVs about 129/146 MB. Private observations and detailed report artifacts add hundreds of MB. The saved delivery manifest covers 72 files, including 25 public CSV exports / 165,726 rows. Preserve their recovery manifests and original study snapshots.

The original main calculation took about 73 minutes. Resumed standalone work spanned approximately 13:15–16:28 Pacific (193 minutes wall time); a sampled process measurement showed at least 9,663 CPU seconds and 5,510,967,296 resident bytes (5.51 GB). These are observed values, **not exact total CPU or a measured peak-memory bound**. Export/serialization recovery succeeded from saved compact results without repeating the statistical work.

Full-universe input could approach 0.96 GB by linear scaling, above the runtime's single-string limit for a monolithic JSON read. Increasing Node heap alone does not fix that. Global arrays, multiple comparisons and leave-one-company-out work also make CPU/memory scaling nonlinear. Existing atomic JSON writes and saved summaries recover exports, but the main calculation does not yet provide durable per-model/horizon/panel restart checkpoints. A full-universe research task must first partition input/output and checkpoint calculations while proving equality with the frozen 500 results; no promise of simply passing target 1,011 to today's runner.

## Recommended Route to Independence

Near term, retain the reproducible private Node batch engine on a controlled machine or private batch VM with **16–32 GB RAM and at least 20 GB scratch capacity** as a starting benchmark, not a guaranteed requirement. Stream/partition company inputs, save validated observation partitions and panel results atomically, and record source/version hashes plus completed-stage manifests. Resume missing partitions only. Export failure must not force statistical recomputation. Validate unchanged models and matched samples against saved 500 outputs before using expanded data. This is a separate implementation/review task.

A user-controlled task scheduler or approved private CI could run it after a completed ingestion checkpoint and publish only sanitized reviewed summaries. Public-repository Actions must not receive private licensed inputs/artifacts by default. A remote runner needs separately approved read-only data access, private encrypted storage, restricted publication rights, finite resource budgets, job locks and durable checkpoints. Credentials belong in managed secrets; public research endpoints cannot launch arbitrary jobs or commands.

Ordinary Workers/Queues offer 128 MB memory and bounded CPU; the observed multi-GB, multi-hour research job cannot be moved into one consumer merely by using Workers Paid. Workflows orchestrates steps and retries but does not eliminate each step's Worker resource limits or the need to partition global statistical work. Containers/private batch compute could accommodate larger memory, but require separate resources, cost approval and operational work. Do not provision them here. [Worker limits](https://developers.cloudflare.com/workers/platform/limits/), [Workflow limits](https://developers.cloudflare.com/workflows/reference/limits/).

Cost should be estimated as measured vCPU-hours × the selected compute rate, plus memory-hours, private storage and export transfer. Without a selected runner and full-universe benchmark, a precise dollar quote would be false precision. Reusing stored data keeps FMP consumption at zero for the research calculation itself. A controlled local machine has no extra cloud-compute bill; a private batch runner would be paid only for its approved runs and retained private artifacts. Compare actual hosting prices when that implementation is authorized.

Automatable later: read-only validated export, source/methodology hash checks, coverage, frozen panel calculation, controlled checkpoint recovery, completeness tests, CSV generation and freshness/status publication. Human review remains necessary for unresolved issuer histories, source discrepancies, licensing changes, methodology decisions and interpreting exploratory findings. Preserve historical snapshots rather than overwriting them with a moving universe or revised provider history. No model winner, optimized windows or point-in-time claim is introduced.
