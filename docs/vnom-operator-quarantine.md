# VNOM Financial Dataset Review

December 2, 2026 Pacific. This is a dataset rejection, not an accepted issuer alias or a source-value correction.

## Saved Evidence

The existing 500-company job paused at sequence 2,492, engine cursor 2,451, with 495 company slots processed and 2,199 of its immutable 2,250 attempts consumed. All 2,199 receipts were checked; none was unsettled. The failed step was `financial:VNOM:income-statement`, ordinal one, HTTP 200. The retained response has 52 rows from December 2013 through September 2026; its SHA-256 is `1d379d0cd6111df56577c49425d8d7a612107047bfae0c6a4ee3c26a8b8065cb`.

The frozen company and saved profile use CIK 2074176. Forty-nine income rows report 1602065. That includes December 2025 and March 2026, although September 2025 reports the new identifier. September 2025 also has an August 4, 2025 filing/acceptance date, before its reported quarter-end. Original identifiers, dates and amounts have not been changed. No VNOM statement/result row was accepted.

## Filing Review and Disposition

The [Viper 2025 10-K](https://www.sec.gov/Archives/edgar/data/2074176/000207417626000010/vnom-20251231.htm), Note 1 and Note 4, documents the August 19, 2025 holding-company reorganization and Sitio acquisition. Former Viper became a subsidiary of the new public parent. Outstanding former Class A shares converted one for one into new Class A shares. These facts support economic share continuity, rather than treating the reorganization date as an IPO boundary. They do not reconcile the provider's nonmonotonic identifiers or premature availability date, or establish consistent financial reporting scope for every row.

The whole financial dataset is quarantined pending reconciliation of reporting scope and historical availability. Its profile and exact original responses/receipts remain stored. No predecessor/successor financial records are combined, filtered into an accepted subset, relabeled or repaired. Independently validated dividend-adjusted VNOM prices remain a separate dataset. No new listing-date restriction was supplied; normal identity, session and adjusted-OHLC validation still applies.

## Verified Operator Recovery

The reusable protected Diagnostics workflow deployed in PRs #69 and #70 recorded decision `fundamental-milestone-500-queue-v1:decision:fundamentals:VNOM:2492`. It required a fresh saved-response fingerprint, explicit rejection, filing reference and the trusted configured operator identity. Approval made zero provider calls and left the job paused with 2,199 attempts consumed. A read-only comparison confirmed the saved profile/income receipts remained exactly equal and accepted statement rows remained zero. Earlier PL, PEG, SAIL and VSNT exclusions remained visible.

Only afterward was the same job resumed. Four unfetched financial endpoints are skipped without reserving attempts. The projected additional work is three independent VNOM price windows and four remaining companies at nine attempts each: 39 attempts, projected cumulative 2,238. Final counters and independent price eligibility must be taken from the completed checkpoint rather than this projection.

This second operator-reviewed exclusion required no ticker-specific software patch, migration, new infrastructure or authentication-policy change. Unsupported or systemic failures still pause the job. The unchanged ceiling is 2,250; unused allocations never transfer to another milestone.

The completed checkpoint subsequently verified **2,238 consumed / 12 unused**, all 500 slots and coverage partitions ready. VNOM's independent adjusted-price dataset passed with **2,766 observations, November 20, 2015 through November 20, 2026**; its financial statements remain quarantined. See [the completion and consolidated exception report](fundamental-500-completion.md).

When reviewing a different company, replace the explanation and filing reference and explicitly clear or replace any optional trading-date field left from the prior review. The date is a rejection boundary, not an override.
