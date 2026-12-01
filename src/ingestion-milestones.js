import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
import {
  ingestionManifest,
  ingestionManifestHash,
} from "./ingestion-manifest.js";
import { sectorProxy } from "./monitor-math.js";
import { normalizedCompanyId } from "./company-identity-audit.js";

const members = universe.entries.slice(0, 500);
export const milestone500Manifest = {
  members,
  spec: {
    ...ingestionManifest.spec,
    id: "fundamental-milestone-500-queue-v1",
    target: 500,
    providerCeiling: 2250,
    requiredHeadroomBytes: 750000000,
    previousScope: ingestionManifest.spec.id,
    previousAttempts: 1345,
  },
  assets: [
    ...new Set([
      ...members.map((c) => c.representative),
      ...members.map((c) => sectorProxy(c.sector)),
      "SPY",
    ]),
  ].sort(),
};
if (
  members.length !== 500 ||
  new Set(members.map((c) => normalizedCompanyId(c.companyId))).size !== 500 ||
  members.some(
    (c) =>
      !normalizedCompanyId(c.companyId) ||
      !c.symbols.includes(c.representative),
  ) ||
  new Set(members.map((c) => c.representative)).size !== 500 ||
  milestone500Manifest.assets.includes(undefined)
)
  throw Error("Invalid frozen 500-company universe");
export async function hashManifest(manifest) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(manifest)),
      ),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
export const ingestionMilestones = Object.freeze({
  250: ingestionManifest,
  500: milestone500Manifest,
});
export function inheritedQuarantines(previous) {
  const expected = [
    [
      "PL",
      "1836833",
      "dividend-adjusted-history",
      "adjusted_ohlc_integrity",
      "2021-06-11",
    ],
    [
      "PEG",
      "788784",
      "fundamental-statements",
      "unverified_parent_subsidiary_reporting_scope",
      "2026-09-30",
    ],
  ];
  const q = previous?.quarantines;
  if (
    previous?.state !== "ready" ||
    previous.coverageCursor !== 250 ||
    !Array.isArray(q) ||
    q.length !== expected.length ||
    expected.some(
      ([symbol, id, dataset, rule, date]) =>
        !q.some(
          (x) =>
            x.symbol === symbol &&
            x.companyId === id &&
            x.dataset === dataset &&
            x.rule === rule &&
            x.status === "quarantined" &&
            x.dates?.length === 1 &&
            x.dates[0] === date,
        ),
    )
  )
    throw Error(
      "Prior milestone or unresolved quarantine register changed; review required",
    );
  return q.map((x) => ({ ...x, inheritedFrom: ingestionManifest.spec.id }));
}
export { ingestionManifestHash };
