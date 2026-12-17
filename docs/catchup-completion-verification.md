# Full-Universe Catch-Up Completion And Reconciliation

Read-only verification completed December 6, 2026 Pacific. Original job `c8a2d19adcc51da1141da420ede0151f9a1990b232662d6047709a2718adbdcc` is formally ready: 7,012/7,012 units, 7,007 initial attempts, zero retries, no unsettled receipts. Completion December 7 04:34:06.436 UTC is December 6 20:34:06 Pacific. Cutoff remains December 4.

| Dataset | Actual attempts | Initial ceiling |
|---|---:|---:|
| Adjusted prices | 1,012 | 1,012 |
| Income | 1,000 | |
| Balance sheet | 999 | |
| Cash flow | 999 | |
| Key metrics | 999 | |
| Earnings metadata | 999 | |
| Financial total | 4,996 | 5,000 |
| Profiles | 999 | 1,000 |
| Total | 7,007 | 7,012 |

Retry ceiling141 remains separate; 146 total attempts unused. The prior 24-attempt validation allocation was not reused. Five JAN units were intentionally skipped after an unverifiable financial issuer: balance, cash flow, key metrics, earnings and profile. They are processed slots, not provider calls or complete data.

955 newly published price heads appended 8,595 sessions. Together with four previously current histories, 959 series reach December4: 947 individual stocks plus12 references. Fifty-seven requested price series remained held/quarantined. Previously validated heads were preserved when a revision could not be accepted.

999 companies received financial-head updates; 997 new content versions were inserted and two identical pre-existing versions reused. Core statement inputs include 314 newly encountered endpoint-period observations and186 revisions (500 total), not500 new company quarters. Earnings metadata adds1,595 accepted records (1,024new/571revised), including future calendar dates through April2027: future scheduled earnings are not reported financial periods or eligible historical fundamentals. Normalized observations increased from6 to1,098; retained source/normalization counts are distinct from valid signals. Profile results:913 unchanged,86 classification holds, JAN skipped.

Database physical size3,787,227,136bytes (3.787GB decimal); increase368,877,568bytes from pre-catch-up baseline. The6GB safeguard is unchanged. Frozen source/result/cache inventories and engine snapshots compare exactly with the pre-recovery baseline; foreign-key check returned no violations. This is a bounded integrity/reconciliation check, not a restore rehearsal. Original source values and research snapshots were not overwritten. Recurring policy remains manual-only/off.

## Consolidated Reconciliation Plan

See [exception CSV](catchup-completion-exceptions.csv) for symbols, rules and retained references. These are exception rows grouped by dataset, not mutually exclusive company counts.

| Cause | Rows | Current disposition | Future evidence needed |
|---|---:|---|---|
| Historical OHLC vintage/revision holds | 52 | New candidate retained; validated head not replaced | Date-level adjustment factors, dividends/splits, volume changes, provider corrections; compare like vintages |
| Invalid adjusted sessions | 5 | Candidate quarantined | Original OHLC/adjusted observations and corporate-action evidence; strict bounds retained |
| Profile classification changes | 86 | Classification-only hold; no issuer conflict flagged | Authoritative classification review; no automatic remapping |
| JAN issuer validation | 1 | Financial dataset quarantined | Issuer/reporting boundary evidence; no alias acceptance |
| JAN unfetched endpoints | 5 | Explicitly skipped | Separate bounded authorization if retrieval becomes justified |

Original responses, receipts and prior quarantines remain available. Distinguish lawful dividend/split rescaling from volume revisions, genuine invalid OHLC, provider corrections and identity corruption before any acceptance. Reconcile from stored responses first. Additional retrieval is not automatically approved; scope the exact endpoints, dates and budget only after stored evidence is exhausted. Do not repeatedly fetch an unresolved issuer. Keep independently validated datasets eligible and quarantined inputs out of dependent calculations.

Intermittent protected status-read and saved-response recovery failures remain outstanding operational issues. An authenticated page does not prove every API request receives trusted context. No session-expiration root cause is asserted without evidence. Future read-only diagnostics should distinguish Access redirects/context, frontend handling and backend state. No authentication settings were changed for this audit.

The research study deliberately uses the earlier frozen November20 histories, not new maintenance heads or unresolved candidates. Catch-up exceptions therefore do not block exploratory work on unaffected frozen inputs. No repairs, FMP calls, recurring activation or ingestion were initiated during verification.
## Access And Deployment Boundary Check

A single anonymous check returned200 for `/`, `/sectors`, `/fundamental-momentum` and `/historical-research`; `/diagnostics`, `/diagnostics/data-management` and protected maintenance status returned302 Access redirects. Active production runtime remains d213b4fe, source commit01d31d47442ce74c02967dc2acbe4079450a465a. No production deployment, provider request, data write or security change was performed.
