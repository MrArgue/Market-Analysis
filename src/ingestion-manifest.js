import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
import { milestone100Spec } from "./fundamental-expansion-manifest.js";
import { sectorProxy } from "./monitor-math.js";
import { normalizedCompanyId } from "./company-identity-audit.js";

export const ingestionMembers = universe.entries.slice(0, 250);
export const validationSymbols = Object.freeze(
  ingestionMembers.slice(100, 103).map((c) => c.representative),
);
export const ingestionSpec = Object.freeze({
  ...milestone100Spec,
  id: "fundamental-milestone-250-queue-v1",
  target: 250,
  providerCeiling: 1350,
});
export const ingestionAssets = [
  ...new Set([
    ...ingestionMembers.map((c) => c.representative),
    ...ingestionMembers.map((c) => sectorProxy(c.sector)),
    "SPY",
  ]),
].sort();
if (
  ingestionMembers.length !== 250 ||
  new Set(ingestionMembers.map((c) => normalizedCompanyId(c.companyId)))
    .size !== 250 ||
  ingestionMembers.some(
    (c) =>
      !normalizedCompanyId(c.companyId) ||
      !c.symbols.includes(c.representative),
  ) ||
  new Set(ingestionMembers.map((c) => c.representative)).size !== 250 ||
  ingestionAssets.includes(undefined)
)
  throw Error("Invalid frozen queue universe");
export const ingestionManifest = {
  members: ingestionMembers,
  spec: ingestionSpec,
  assets: ingestionAssets,
};
export async function ingestionManifestHash() {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(ingestionManifest)),
      ),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
