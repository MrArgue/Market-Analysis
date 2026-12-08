import { maintenanceDataset } from './maintenance-dependencies.js';
// Review-only maintenance kernel. No fetch, scheduler or production write path.
import { milestoneFullManifest, hashManifest } from "./ingestion-milestones.js";
import { classifyFinancialDataset } from "./dataset-rejection-policy.js";
import { normalizedCompanyId } from "./company-identity-audit.js";
import { researchIdentity } from "./fundamental-study-identities.js";
import { validateAdjustedRows } from "./price-quarantine.js";
import { validDate } from "./technical.js";
import { canonicalSector } from "./monitor-math.js";

export const maintenanceVersion = "maintenance-review-v1";
const endpoints = [
  "income-statement",
  "balance-sheet-statement",
  "cash-flow-statement",
  "key-metrics",
  "earnings",
];
export const maintenanceKinds = [
  "calendar",
  "prices",
  "financial-detection",
  "financial-reconciliation",
  "profiles",
  "metrics",
];
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export async function fingerprint(value) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(canonical(value)),
      ),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
function identity(symbol, expected, reported) {
  const id = normalizedCompanyId(reported);
  if (!id) return false;
  try {
    return id === expected || !!researchIdentity(symbol, [expected, id]).bridge;
  } catch {
    return false;
  }
}
function finiteBudget(n) {
  return Number.isSafeInteger(n) && n >= 0 && n <= 10000;
}
export async function planMaintenance(
  { kind, session, from, exceptions = [], retryReserve = 0 },
  manifest = milestoneFullManifest,
) {
  if (
    !maintenanceKinds.includes(kind) ||
    !validDate(session) ||
    !finiteBudget(retryReserve)
  )
    throw Error("Invalid maintenance plan");
  if (
    kind === "prices" &&
    (!validDate(from) ||
      from > session ||
      Date.parse(session) - Date.parse(from) > 35 * 86400000)
  )
    throw Error("Bounded price overlap required");
  const financialDenied = new Set(
      exceptions
        .filter((q) => (q.dataset === 'fundamental-statements' || maintenanceDataset(q) === 'fundamental-statements') && q.dataset !== 'profiles' && q.dataset !== 'dividend-adjusted-history')
        .map((q) => q.symbol),
    ),
    priceDenied = new Set(
      exceptions
        .filter((q) => q.dataset === "dividend-adjusted-history")
        .map((q) => q.symbol),
    );
  const profileDenied=new Set(exceptions.filter(q=>q.dataset==='profiles').map(q=>q.symbol));
  const units = [];
  for (const c of manifest.members) {
    if (kind === "profiles") {
      if (financialDenied.has(c.representative) || profileDenied.has(c.representative)) continue;
      units.push({
        symbol: c.representative,
        companyId: c.companyId,
        endpoint: "profile",
        params: { symbol: c.representative },
      });
      continue;
    }
    if (kind === "prices" || financialDenied.has(c.representative)) continue;
    for (const endpoint of kind === "financial-detection"
      ? ["income-statement"]
      : kind === "financial-reconciliation"
        ? endpoints
        : [])
      units.push({
        symbol: c.representative,
        companyId: c.companyId,
        endpoint,
        params: {
          symbol: c.representative,
          limit: 8,
          ...(endpoint === "earnings" ? {} : { period: "quarter" }),
        },
      });
    if (kind === "metrics")
      units.push({
        symbol: c.representative,
        companyId: c.companyId,
        endpoint: null,
        params: { storedOnly: true },
      });
  }
  if (kind === "prices")
    for (const symbol of manifest.assets.filter((s) => !priceDenied.has(s)))
      units.push({
        symbol,
        endpoint: "historical-price-eod/dividend-adjusted",
        params: { symbol, from, to: session },
        basis: "verified-split-and-dividend-adjusted",
      });
  const initial = units.filter((u) => u.endpoint).length;
  return {
    version: maintenanceVersion,
    kind,
    session,
    manifestHash: await hashManifest(manifest),
    units,
    initial,
    retryReserve,
    total: initial + retryReserve,
    executionEnabled: false,
    entitlement: "incremental-parameters-not-yet-verified",
    id: await fingerprint({
      version: maintenanceVersion,
      kind,
      session,
      from: from ?? null,
      units,
      retryReserve,
    }),
  };
}

// Incoming provider records are never edited; new source vintages are separate.
export async function financialDelta({
  symbol,
  companyId,
  endpoint,
  previous = [],
  incoming,
  observedAt,
  quarantined = false,
}) {
  if (quarantined)
    return {
      status: "quarantined",
      rule: "existing_dataset_quarantine",
      accepted: [],
      original: incoming,
    };
  if (
    !endpoints.includes(endpoint) ||
    !Number.isFinite(Date.parse(observedAt)) ||
    !Array.isArray(incoming) ||
    incoming.length > 8
  )
    throw Error("Unsupported incremental financial response");
  const issue = classifyFinancialDataset(
    symbol,
    companyId,
    endpoint,
    incoming,
    observedAt.slice(0, 10),
  );
  if (issue)
    return {
      status: "quarantined",
      ...issue,
      accepted: [],
      original: incoming,
    };
  if (incoming.some((r) => r.symbol !== symbol))
    throw Error("Wrong-security response requires global pause");
  if (
    incoming.some(
      (r) =>
        (r.cik != null || endpoint === "income-statement") &&
        !identity(symbol, companyId, r.cik),
    )
  )
    throw Error("Unclassified issuer scope requires global pause");
  const seen = new Set();
  const accepted = [];
  for (const row of incoming) {
    const hash = await fingerprint(row);
    if (seen.has(hash)) continue;
    seen.add(hash);
    const old = previous.filter(
      (p) => p.row.date === row.date && p.endpoint === endpoint,
    );
    if (old.some((p) => p.hash === hash)) continue;
    const published =
      [row.filingDate ?? row.fillingDate, row.acceptedDate]
        .filter((x) => typeof x === "string" && Number.isFinite(Date.parse(x)))
        .sort()
        .at(-1) ?? null;
    if (published && Date.parse(published) > Date.parse(observedAt))
      return {
        status: "quarantined",
        rule: "future_availability",
        accepted: [],
        original: incoming,
      };
    accepted.push({
      symbol,
      endpoint,
      row: structuredClone(row),
      hash,
      observedAt,
      providerAvailable: published,
      eligibleFrom: published
        ? [published, observedAt]
            .sort((a, b) => Date.parse(a) - Date.parse(b))
            .at(-1)
        : null,
      revision: old.length > 0,
    });
  }
  return {
    status: accepted.length ? "changed" : "no-change",
    accepted,
    original: incoming,
    recalculate: accepted.length > 0,
  };
}

// OHLC changes require vintage review. Valid volume-only revisions are retained
// explicitly as new versions; no tolerance discards provider differences.
export function priceDelta({
  symbol,
  previous,
  incoming,
  from,
  to,
  expectedSessions,
  identityVerified = false,
  quarantined = false,
}) {
  if (
    !validDate(from) ||
    !validDate(to) ||
    from > to ||
    !Array.isArray(expectedSessions) ||
    expectedSessions.some((d) => !validDate(d) || d < from || d > to)
  )
    throw Error("Unverified completed-session window");
  if (quarantined)
    return {
      status: "quarantined",
      rule: "existing_dataset_quarantine",
      accepted: [],
      original: incoming,
    };
  if (!identityVerified) throw Error("Unverified security identity");
  if (
    !Array.isArray(previous) ||
    !Array.isArray(incoming) ||
    incoming.some((r) => r.symbol && r.symbol !== symbol)
  )
    throw Error("Wrong-security or unclassified price response");
  try {
    validateAdjustedRows(incoming, from, to);
  } catch (e) {
    if (e.rule !== "adjusted_ohlc_integrity") throw e;
    return {
      status: "quarantined",
      rule: e.rule,
      accepted: [],
      original: incoming,
    };
  }
  const dates = incoming.map((r) => r.date),
    expected = new Set(expectedSessions);
  if (
    !incoming.length ||
    new Set(dates).size !== dates.length ||
    dates.some((d) => !expected.has(d)) ||
    expectedSessions.some((d) => !dates.includes(d))
  )
    return {
      status: "quarantined",
      rule: "adjusted_session_integrity",
      accepted: [],
      original: incoming,
    };
  if (incoming.some((r) => !Number.isSafeInteger(r.volume) || r.volume < 0))
    return {
      status: "quarantined",
      rule: "missing_or_invalid_volume",
      accepted: [],
      original: incoming,
    };
  const old = new Map(previous.map((r) => [r.date, r]));
  const overlap = incoming.filter((r) => old.has(r.date));
  if(overlap.some(r=>!Number.isSafeInteger(old.get(r.date).volume)||old.get(r.date).volume<0))return {status:'held',rule:'previous_volume_invalid',accepted:[],original:incoming};
  if (previous.length && !overlap.length)
    return {
      status: "held",
      rule: "overlap_missing",
      accepted: [],
      original: incoming,
    };
  const changed = overlap.filter((r) =>
    ["adjOpen", "adjHigh", "adjLow", "adjClose"].some(
      (k) => r[k] !== old.get(r.date)[k],
    ),
  );
  if (changed.length)
    return {
      status: "held",
      rule: "historical_adjustment_or_revision",
      dates: changed.map((r) => r.date),
      accepted: [],
      original: incoming,
      repairRequiresSeparateBudget: true,
    };
  const volumeRevisions=overlap.filter(r=>r.volume!==old.get(r.date).volume).map(r=>({date:r.date,previousVolume:old.get(r.date).volume,volume:r.volume,ohlc:['adjOpen','adjHigh','adjLow','adjClose'].map(k=>r[k])}));
  const accepted = incoming
    .filter((r) => !old.has(r.date))
    .map((r) => structuredClone(r))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    status: accepted.length || volumeRevisions.length ? "changed" : "no-change",
    accepted,
    ...(volumeRevisions.length?{volumeRevisions,revisionPolicy:'provider-volume-only-v1',invalidateVolumeCalculations:true}:{}),
    original: incoming,
  };
}
export function profileDelta({
  symbol,
  companyId,
  sector,
  industry,
  incoming,
}) {
  if (
    !Array.isArray(incoming) ||
    incoming.length !== 1 ||
    incoming[0]?.symbol !== symbol
  )
    throw Error("Unattributable profile");
  const row = incoming[0];
  const identityConflict = !identity(symbol, companyId, row.cik);
  return !identityConflict &&
    canonicalSector(row.sector) === canonicalSector(sector) &&
    (industry == null || industry === row.industry)
    ? { status: "no-change", original: incoming }
    : {
        status: "held",
        rule: "identity_or_classification_review",
        identityConflict,
        datasetCost: identityConflict ? 2 : 1,
        original: incoming,
      };
}
export function freshness({
  priceDate,
  financialDate,
  lastValidatedAt,
  expectedSession,
  quarantined = false,
}) {
  return {
    priceDate: priceDate ?? null,
    financialDate: financialDate ?? null,
    lastValidatedAt: lastValidatedAt ?? null,
    status: quarantined
      ? "quarantined"
      : !priceDate
        ? "missing"
        : priceDate < expectedSession
          ? "stale"
          : "current",
    financialAgeIsNotPriceAge: true,
  };
}
