import test from "node:test";
import assert from "node:assert/strict";
import {
  auditCompanyIdentities,
  normalizedCompanyId,
} from "../src/company-identity-audit.js";
test("filing-backed successor bridge is explicit, null identifiers stay flagged and source records are immutable", () => {
  const companies = [
      {
        symbol: "XOM",
        companyId: "2115436",
        statements: [
          {
            kind: "income",
            period_end: "2026-03-31",
            payload: { cik: "0000034088" },
          },
        ],
      },
      {
        symbol: "JAN",
        companyId: "2100805",
        statements: [
          {
            kind: "income",
            period_end: "2026-03-31",
            payload: { cik: "null" },
          },
        ],
      },
    ],
    before = JSON.stringify(companies),
    a = auditCompanyIdentities(companies, [
      { symbol: "XOM", cik: "34088" },
      { symbol: "JAN", cik: "2100805" },
    ]);
  assert.equal(a[0].identity.companyId, "34088");
  assert.equal(a[0].identity.bridge.effective, "2026-07-01");
  assert.equal(a[1].invalidSourceIdentifiers.length, 1);
  assert.equal(a[1].safeToJoin, true);
  assert.equal(normalizedCompanyId("null"), null);
  assert.equal(JSON.stringify(companies), before);
});
test("unproved numeric conflicts and duplicate securities are isolated rather than ticker-merged", () => {
  const c = { symbol: "OTHER", companyId: "123", statements: [] };
  assert.equal(
    auditCompanyIdentities([c], [{ symbol: "OTHER", cik: "456" }])[0]
      .safeToJoin,
    false,
  );
  assert.equal(
    auditCompanyIdentities(
      [c],
      [
        { symbol: "OTHER", cik: "123" },
        { symbol: "OTHER", cik: "123" },
      ],
    )[0].safeToJoin,
    false,
  );
});
