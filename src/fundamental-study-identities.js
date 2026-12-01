// Explicit, filing-supported economic-company continuity. Never infer ticker aliases.
export const researchIdentityBridges = [
  {
    symbol: "AU",
    ids: ["1067428", "1973832"],
    companyId: "1973832",
    effective: "2023-09-25",
    reference:
      "https://www.sec.gov/Archives/edgar/data/1973832/000095015723000992/form6-k.htm",
    predecessorReference:
      "https://www.sec.gov/Archives/edgar/data/1067428/000095015723001025/form15-12g.htm",
    reason:
      "Filed successor issuer after holding-company reorganization; same AU listing, one-for-one shareholder continuity. Original provider identifiers retained.",
  },
  {
    symbol: "XOM",
    ids: ["34088", "2115436"],
    companyId: "34088",
    effective: "2026-07-01",
    reference:
      "https://investor.exxonmobil.com/sec-filings/all-sec-filings/content/0000034088-26-000093/xom-20260630.htm",
    reason:
      "One-for-one successor registrant; filing states consolidated financial reporting basis unchanged",
  },
];
const normalized = (value) => String(value ?? "").replace(/^0+/, "");
export function researchIdentity(symbol, ids) {
  const valid = [...new Set(ids.map(normalized).filter(Boolean))];
  if (!valid.length) throw Error("Missing stable company identity: " + symbol);
  if (valid.length === 1) return { companyId: valid[0], bridge: null };
  const bridge = researchIdentityBridges.find(
    (b) => b.symbol === symbol && valid.every((id) => b.ids.includes(id)),
  );
  if (!bridge) throw Error("Unresolved company identity: " + symbol);
  return { companyId: bridge.companyId, bridge };
}
