# AU Successor-Identity Review

The existing 250-company job paused at sequence 832 / engine cursor 811 and 730/1,350 attempts. Completed coverage was **181 full financial datasets**, **180 validated stock histories**, PL price quarantine, and one additional AU profile (182 profile records). AU's income response was saved as a checked receipt but not ingested because it contained both CIK 1067428 and 1973832. There were zero stored AU statement rows at the stop. No provider request was repeated during investigation.

The frozen universe and current AU profile use **1973832**, AngloGold Ashanti plc. The 65-row saved income response, spanning June 1997–September 2026, contains the current and former issuer identifiers. It is not safe to infer an alias from ticker similarity or to quarantine an unresolved identity conflict and continue automatically.

Original issuer filings establish the precise relationship:

- [Successor's September 25, 2023 Form 6-K](https://www.sec.gov/Archives/edgar/data/1973832/000095015723000992/form6-k.htm): holding-company reorganization, successor registration under Rule 12g-3, predecessor ADSs replaced by new ordinary shares and continued AU NYSE trading from September 25.
- [Successor's Form S-8](https://www.sec.gov/Archives/edgar/data/1973832/000095015723000997/form-s8.htm): the new registrant became the parent of the predecessor and its subsidiaries and the successor issuer.
- [Predecessor's Form 15](https://www.sec.gov/Archives/edgar/data/1067428/000095015723001025/form15-12g.htm): confirms the same restructuring and transfer of issuer reporting obligations, linking the old CIK to the named new parent.
- [Filed reorganization terms](https://www.sec.gov/Archives/edgar/data/1973832/000095015723000765/form425.htm): one new ordinary share for each predecessor ordinary share, including shares represented by ADSs.

The targeted recovery adds this exact pair to the existing explicit, filing-supported identity-bridge registry, as already used for XOM. It retains frozen company ID **1973832** and the original source CIK in every receipt/statement. It does not infer new ticker aliases, accept a third identifier, change source values, permit unrelated-company conflicts or alter financial calculations. Post-2023 old identifiers remain a provider metadata/vintage issue; this bridge does not independently certify every historical financial value or predecessor price adjustment. AU's prices must still pass normal strict OHLC/calendar checks.

This resolves the reviewed successor relationship rather than waiving identity validation. The entire job remains paused until deployment/checked-receipt verification succeeds. Reuse AU's already checked income receipt with no budget debit; do not recreate the job or spend another request for that endpoint. No migration, infrastructure, subscription, security-setting or universe change is required. Unknown identities still stop globally. Public inputs cannot create or edit bridges.

Tests require the exact pair, reject a third ID and the same pair on an unrelated ticker, and verify real SQLite ingestion retains the old source CIK while the company profile keeps the current identifier. Full regression/authentication/quarantine tests remain required before deployment. Prior 100-company identity handling and quantitative defaults remain unchanged.
