import { researchIdentity } from "./fundamental-study-identities.js";
export function normalizedCompanyId(value) {
  const s = String(value ?? "").trim();
  return /^\d+$/.test(s) && !/^0+$/.test(s) ? s.replace(/^0+/, "") : null;
}
export function auditCompanyIdentities(companies, members) {
  return companies.map((company) => {
    const matches = members.filter((m) => m.symbol === company.symbol),
      memberIds = matches
        .map((m) => normalizedCompanyId(m.cik))
        .filter(Boolean),
      sourceIds = new Map(),
      invalid = [];
    for (const r of company.statements) {
      if (r.payload.cik === undefined || r.payload.cik === null) continue;
      const id = normalizedCompanyId(r.payload.cik);
      if (!id) {
        invalid.push({
          kind: r.kind,
          periodEnd: r.period_end,
          reportedId: r.payload.cik,
        });
        continue;
      }
      if (!sourceIds.has(id)) sourceIds.set(id, []);
      sourceIds.get(id).push(r);
    }
    const ids = [
      normalizedCompanyId(company.companyId),
      ...memberIds,
      ...sourceIds.keys(),
    ].filter(Boolean);
    let identity = null,
      error = null;
    try {
      identity = researchIdentity(company.symbol, ids);
    } catch {
      error = "unresolved_numeric_company_identity";
    }
    const ambiguous = matches.length > 1 || new Set(memberIds).size > 1;
    return {
      symbol: company.symbol,
      storedId: company.companyId,
      membershipIds: memberIds,
      sourceIds: [...sourceIds].map(([id, rows]) => ({
        id,
        records: rows.length,
        first: rows.map((r) => r.period_end).sort()[0],
        last: rows
          .map((r) => r.period_end)
          .sort()
          .at(-1),
        kinds: [...new Set(rows.map((r) => r.kind))],
      })),
      invalidSourceIdentifiers: invalid,
      identity,
      qualityFlags: [
        ...(invalid.length ? ["invalid_source_identifier_preserved"] : []),
        ...(ambiguous ? ["ambiguous_current_security"] : []),
        ...(error ? [error] : []),
      ],
      safeToJoin: !!identity && !ambiguous,
    };
  });
}
