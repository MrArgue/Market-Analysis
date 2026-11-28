# Development Roadmap

Verified update: **November 27, 2026 (Pacific)**. PR #55 deployed commit `92151abaf4203591a89841b8e6ae8a3d13aee818`, Cloudflare version `30a4f7a2`, 100% production traffic. This update supersedes conflicting scope/authentication claims in the earlier October planning baseline.

Completed: PR #55 production rollout, 59-company identity audit, all 30 metric definitions/coverage, live cache-only lab/calculation/CSV verification, and the nine-call valuation feasibility test. XOM continuity is filing-backed; source IDs/data remain original. Six JAN null IDs/stub periods and original APH CFO/XOM interest issues remain flagged.

Next decision is the [frozen broad-universe plan](https://github.com/MrArgue/Market-Analysis/blob/main/docs/factor-universe-milestones.md), not additional hand-selected performance pilots. It contains 1,011 identified companies from existing October 29 IWB holdings, deterministic cached-first/nonfinancial-first/hash ordering, share-class mapping and explicit exclusions. Current-member exploratory coverage is distinct from historical PIT index membership. Refresh/re-freeze the manifest deliberately before an approved build; do not change it mid-run.

Cumulative new financial + adjusted-price attempts at 100/250/500/1,000 companies are estimated at 399/1,749/3,999/8,499 including a once-only three-call XLF reserve; the nine feasibility calls are already consumed separately. The ten nonfinancial sector ETFs plus SPY are already adjusted; XLF is not, and its three requests may be deferred if financial-sector returns stay disabled. No broad valuation budget is established. Financial-sector definitions must be reviewed before applying operating-capital ratios broadly. Reuse stored statements/prices, shared rate reservations, checkpointed bounded batches and incremental filing/revision updates.

Measured D1 starting size is 1.32 GB; illustrative physical planning envelopes are 1.40–1.44 / 1.58–1.74 / 1.90–2.25 / 2.53–3.26 GB, using explicitly assumed overhead on new logical allowances. Calibrate bytes/query/CPU at the first approved milestone. Propose compaction/reference audits and recovery tests; no deletion, restore or background schedule was initiated.

Resolve valuation share/date/class/currency methodology before broad valuation ingestion. Preserve source vintages and frozen studies. Future stages: standalone valuation factors, conditional/multifactor comparisons, technical interactions, incremental information and portfolio exposure analysis. No model selection or full-universe ingestion is authorized by this preparation report.


[Complete production rollout, valuation results and outstanding limitations](factor-lab-rollout-results.md).
