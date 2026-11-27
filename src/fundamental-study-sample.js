import { studySpec } from "./fundamental-study-spec.js";
import { sectorEtfs, sectorAliases } from "./sectors.js";
export async function stratifiedSample(members) {
  const exclusions = [],
    byCompany = new Map();
  for (const member of members) {
    const sector = sectorAliases[member.sector] ?? member.sector,
      id = String(member.cik ?? "").replace(/^0+/, "");
    if (
      !id ||
      !/^\d+$/.test(id) ||
      !Object.hasOwn(sectorEtfs, sector) ||
      sector === "Financials"
    ) {
      exclusions.push({
        symbol: member.symbol,
        reason:
          sector === "Financials"
            ? "financial_sector"
            : "missing_identity_or_sector",
      });
      continue;
    }
    const row = {
      symbol: member.symbol,
      name: member.name,
      sector,
      companyId: id,
    };
    if (!byCompany.has(id)) byCompany.set(id, []);
    byCompany.get(id).push(row);
  }
  const companies = [];
  for (const [id, rows] of byCompany) {
    if (new Set(rows.map((r) => r.sector)).size !== 1) {
      exclusions.push({
        companyId: id,
        reason: "conflicting_share_class_sectors",
      });
      continue;
    }
    companies.push(rows.sort((a, b) => a.symbol.localeCompare(b.symbol))[0]);
  }
  for (const row of companies) {
    const bytes = new TextEncoder().encode(
      studySpec.seed + "|" + row.sector + "|" + row.companyId,
    );
    row.rankHash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
  }
  const sectors = Object.keys(sectorEtfs)
      .filter((s) => s !== "Financials")
      .sort(),
    selected = [];
  for (const sector of sectors) {
    const frame = companies
      .filter((c) => c.sector === sector)
      .sort(
        (a, b) =>
          a.rankHash.localeCompare(b.rankHash) ||
          a.companyId.localeCompare(b.companyId),
      );
    if (frame.length < 5) throw Error("Insufficient sampling frame: " + sector);
    selected.push(...frame.slice(0, 5));
  }
  return {
    study: studySpec.id,
    seed: studySpec.seed,
    rule: studySpec.sample,
    frameCompanies: companies.length,
    frameBySector: Object.fromEntries(
      sectors.map((s) => [s, companies.filter((c) => c.sector === s).length]),
    ),
    selected,
    exclusions,
    shareClassDuplicates:
      members.length -
      exclusions.filter((r) => r.symbol).length -
      companies.length,
  };
}
