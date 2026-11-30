import universe from "../docs/factor-universe-20261127.json" with { type: "json" };
import { sectorProxy } from "./monitor-math.js";
export const milestone100Members = universe.entries.slice(0, 100);
export const milestone100Spec = Object.freeze({
  id: "fundamental-milestone-100-v1",
  universeVersion: universe.version,
  holdingsAsOf: universe.holdingsAsOf,
  target: 100,
  providerCeiling: 399,
  priceCutoff: "2026-11-20",
  financialLimit: 120,
  maxDatabaseBytes: 6_000_000_000,
  windows: [
    ["2015-11-20", "2020-11-19"],
    ["2020-11-20", "2025-11-19"],
    ["2025-11-20", "2026-11-20"],
  ],
});
export const milestone100Assets = [
  ...new Set([
    ...milestone100Members.map((m) => m.representative),
    ...milestone100Members.map((m) => sectorProxy(m.sector)),
    "SPY",
  ]),
].sort();
if (
  milestone100Members.length !== 100 ||
  new Set(milestone100Members.map((m) => m.companyId)).size !== 100 ||
  new Set(milestone100Members.map((m) => m.representative)).size !== 100 ||
  milestone100Assets.includes(undefined)
)
  throw Error("Invalid frozen 100-company manifest");
