import fs from "node:fs";
import {
  milestone500Manifest,
  hashManifest,
} from "../src/ingestion-milestones.js";
const { members, assets, spec } = milestone500Manifest;
import path from "node:path";
import { pathToFileURL } from "node:url";
import { prepareStatements } from "../src/fundamental-data.js";
import { researchIdentity } from "../src/fundamental-study-identities.js";
import { normalizedCompanyId } from "../src/company-identity-audit.js";
// Offline only: exported D1 data, never HTTP/provider access or database writes.
const [directory, previousFile, outputFile] = process.argv.slice(2);
if (!directory || !previousFile || !outputFile)
  throw Error("Usage: EXPORT_DIRECTORY PREVIOUS_INPUT.json OUTPUT.json");
const dir = pathToFileURL(path.resolve(directory) + path.sep);
const previous = JSON.parse(fs.readFileSync(previousFile));
if (
  previous.companies.length !== 250 ||
  previous.asOf !== spec.priceCutoff ||
  previous.companies.some((c, i) => c.symbol !== members[i].representative)
)
  throw Error("Unchanged 250-company input and cutoff required");
const status = JSON.parse(fs.readFileSync(new URL("status.json", dir)));
if (
  status.job?.state !== "ready" ||
  status.job.universe !== spec.id ||
  !Number.isSafeInteger(status.job.providerAttempts) ||
  status.job.providerAttempts < 0 ||
  status.job.manifestHash !== (await hashManifest(milestone500Manifest)) ||
  status.job.providerAttempts > spec.providerCeiling
)
  throw Error("Completed bounded 500-company status required");
const allQuarantines = status.exceptions;
if (
  !Array.isArray(allQuarantines) ||
  allQuarantines.some(
    (q) =>
      q.status !== "quarantined" ||
      !["dividend-adjusted-history", "fundamental-statements"].includes(
        q.dataset,
      ) ||
      !members.some(
        (m) => m.representative === q.symbol && m.companyId === q.companyId,
      ),
  )
)
  throw Error("Invalid dataset exception register");
for (const q of [
  ...(previous.priceQuarantines ?? []),
  ...(previous.fundamentalQuarantines ?? []),
])
  if (
    !allQuarantines.some(
      (x) =>
        x.symbol === q.symbol &&
        x.dataset === q.dataset &&
        x.rule === q.rule &&
        JSON.stringify(x.dates) === JSON.stringify(q.dates),
    )
  )
    throw Error("Prior quarantine was silently removed or changed");
const priceQuarantines = allQuarantines.filter(
  (q) => q.dataset === "dividend-adjusted-history",
);
const fundamentalQuarantines = allQuarantines.filter(
  (q) => q.dataset === "fundamental-statements",
);
const metadata = JSON.parse(
  fs.readFileSync(new URL("company-metadata.json", dir)),
);
if (
  !Array.isArray(priceQuarantines) ||
  priceQuarantines.some(
    (q) =>
      q.status !== "quarantined" ||
      q.dataset !== "dividend-adjusted-history" ||
      !members.some((m) => m.representative === q.symbol),
  )
)
  throw Error("Unverified quarantine manifest");
const basis = "verified-split-and-dividend-adjusted";
const companies = members.map((member, i) => {
  const existing = previous.companies[i];
  if (i < 250) {
    if (existing.symbol !== member.representative)
      throw Error("Prior universe changed");
    return existing;
  }
  const quarantined = fundamentalQuarantines.some(
    (q) => q.symbol === member.representative,
  );
  const raw = quarantined
    ? { rows: [] }
    : JSON.parse(
        fs.readFileSync(
          new URL("sources/" + member.representative + "-sources.json", dir),
        ),
      );
  if (!quarantined && !raw.rows.length)
    throw Error("Missing source " + member.representative);
  const company = metadata.find((c) => c.symbol === member.representative);
  if (!company?.cik)
    throw Error("Missing profile identity " + member.representative);
  const sourceIds = raw.rows
    .map((r) => JSON.parse(r.payload).cik)
    .filter((id) => normalizedCompanyId(id));
  const identity = researchIdentity(member.representative, [
    member.companyId,
    company.cik,
    ...sourceIds,
  ]);
  return {
    symbol: member.representative,
    name: company.name ?? member.representative,
    statements: prepareStatements(raw.rows),
    ...identity,
    sector: member.sector,
  };
});
const prices = {},
  priceBasisBySymbol = {};
for (const symbol of assets) {
  if (priceQuarantines.some((q) => q.symbol === symbol)) continue;
  if (previous.prices[symbol]) {
    if (previous.priceBasisBySymbol[symbol] !== basis)
      throw Error("Prior basis mismatch");
    prices[symbol] = previous.prices[symbol];
  } else {
    const data = JSON.parse(
      fs.readFileSync(new URL("prices/" + symbol + "-adjusted.json", dir)),
    );
    if (data.basis !== basis || data.until < spec.priceCutoff)
      throw Error("Basis/cutoff mismatch " + symbol);
    researchIdentity(symbol, [
      members.find((m) => m.representative === symbol).companyId,
      data.identity,
    ]);
    prices[symbol] = data.rows
      .filter((r) => r[0] <= spec.priceCutoff)
      .map((r) => ({
        date: r[0],
        open: r[1],
        high: r[2],
        low: r[3],
        close: r[4],
        volume: r[5],
      }));
  }
  priceBasisBySymbol[symbol] = basis;
}
prices["^GSPC"] = prices.SPY;
priceBasisBySymbol["^GSPC"] = basis;
const input = {
  companies,
  prices,
  priceQuarantines,
  fundamentalQuarantines,
  priceBasis: basis,
  priceBasisBySymbol,
  marketProxy: "SPY",
  asOf: spec.priceCutoff,
  provenance: {
    ...previous.provenance,
    milestone: spec.id,
    selection: "Unchanged first 500 frozen entries; current IWB proxy",
    analysisPlan: "docs/fundamental-500-analysis-plan.json",
    recoveryCommits: {
      price: "d2a8f4a74fc7013ab861e65d06322ec889f4d7fe",
      au: "899f19d1b5d063e82e31306b45f0ce4ea98d77db",
      peg: "e6ed88aee13493cb64101705f128d3d0f7fe05dd",
    },
    sourceReuse:
      "First 250 company slots and validated adjusted histories reused unchanged; additional frozen slots exported from D1 with explicit dataset quarantines; no research provider requests",
  },
};
fs.writeFileSync(outputFile, JSON.stringify(input));
console.log(
  JSON.stringify({
    companies: companies.length,
    priceSeries: Object.keys(prices).filter((k) => k !== "^GSPC").length,
    quarantines: priceQuarantines.length,
    asOf: input.asOf,
    providerRequests: 0,
  }),
);
