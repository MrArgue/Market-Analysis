# Company and Security Identity Reconciliation

Review: November 27, 2026. Existing source records and prepared studies are preserved. The earlier PR #55 note described XOM as unresolved too broadly: the repository already contains a documented successor bridge in `src/fundamental-study-identities.js`, exercised by the cached empirical-study builder and tests.

## XOM finding

The [successor registration filing](https://www.sec.gov/Archives/edgar/data/2115436/000119312526291990/d71068d8k12b.htm) and [September 2026 10-Q](https://www.sec.gov/Archives/edgar/data/2115436/000211543626000020/xom-20260930.htm) establish the July 1, 2026 redomiciliation: ExxonMobil Holdings Corporation became the publicly traded parent, replacing Exxon Mobil Corporation; outstanding shares exchanged one-for-one. The consolidated reporting basis continued. This supports an explicit economic-company bridge, not a general rule that equal tickers prove equal issuers.

- Cached IWB membership uses predecessor CIK **34088**; the stored current company/profile uses successor CIK **2115436**.
- Stored statement payloads contain 354 income/balance/cash records with predecessor CIK, spanning December 1996–March 2026, and six with successor CIK for June/September 2026. The June period ending before the effective date was reported following the reorganization; a reported CIK need not equal the legal registrant active at period end.
- The saved `monitor-v1:history:XOM` price cache uses CIK `34088` and contains 2,767 observations, 2015-11-19–2026-11-20; the current stored financial profile uses `2115436`. This is the pricing/financial join affected by direct raw-ID matching. The source price cache is not rewritten.
- Ticker-keyed financial results and XOM price caches are not automatically reassigned. Classification remains Energy. No source statement, price, company row or classification was updated by this audit.
- The existing empirical builder resolves the two numeric IDs via the explicit bridge to economic company `34088`. XOM occurs once in the original pilot; it is not in the frozen expanded 50-company sample. The new company laboratory is ticker-selected, without a membership-ID join. We found no evidence that this mismatch changes published arithmetic or the frozen 50 results. The provider's price/corporate-action and financial-data limitations remain; this audit is not a complete independent reconciliation of every historical price or statement.
- Future universe inventory can safely recognize 58 cached nonfinancial economic companies after this bridge, rather than 57 exact-ID matches. The proposed statement-call estimate becomes 795 × 6 = 4,770; the bridge is not permission to rewrite old registrant IDs or combine other ticker histories.

## Other 58 companies

[The complete read-only identity audit](company-identity-audit.json) compares stored profile IDs, reported statement CIKs and current IWB membership. No additional conflicting **valid numeric** company IDs were found. Six JAN income/cash records carry the literal string `"null"` instead of an identifier. These are preserved and flagged as invalid source identifiers, not treated as another company. JAN's valid statement/profile/member CIK is `2100805`. JAN also contains a March 19, 2026 stub-period date; quarterly comparability, limited history and availability need review before relying on its growth/TTM signals. A valid company ID alone does not validate those financial observations.

## Validation contract

`company-identity-audit.js` is a pure audit utility: digits-only, nonzero normalized CIKs; original reported values remain attached; current ticker ambiguity or unexplained numeric conflicts makes `safeToJoin=false`. Missing or literal-null IDs are quality flags; other corroborating identifiers may establish the company without filling or replacing the missing source field. Filing-backed successor exceptions require explicit IDs, effective date and reference. Do not apply successor canonical IDs retrospectively as legal registrant IDs.

Keep economic-company, legal-registrant and security identifiers separate. Multiple share classes may share one financial entity but retain separate symbols/prices/corporate actions. Use one company vote for breadth/ranks and company-level market cap without duplicated class value. Current CIK/ticker matches do not establish historical ticker intervals, ISIN/FIGI history, exchange changes or original index membership. Those require dated evidence and a separately versioned security master; unexplained ticker reuse or class aggregation must stop the affected join. No broad identity-provider calls were made.

The [saved price-identity audit](price-identity-audit.csv) covers all 59 research companies using the original-nine price caches and the 50 separately stored adjusted histories. Every stock history has a valid numeric identity; all reconcile with stored company IDs after the XOM exception, with no other conflicts. This validates the identity join for those saved study inputs, not every historical corporate action or adjustment convention.
