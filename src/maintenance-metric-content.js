// Current-only compact artifacts. Original source rows and frozen engines remain unchanged.
import { prepareStatements } from "./fundamental-data.js";
import {
  metricLibrary,
  factorLibraryVersion,
  statementIndex,
  metricSeries,
} from "./financial-metrics.js";
import { modelSignals, studySpec } from "./fundamental-study-math.js";
import { fingerprint } from "./maintenance-core.js";
import { nextMarketSession } from "./market-session.js";
export const metricContentVersion = "maintenance-metrics-semantic-v1";
export const metricDependencies = Object.freeze({
  financialMetrics: "financial-statements-only",
  technicalScore: "price-and-volume",
  valuation: "not-enabled",
});
const day = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (d, n) => day(Date.parse(d) + n * 86400000);
export async function metricReuseSignature(
  records,
  unit,
  now,
  version = metricContentVersion,
) {
  const today = day(now),
    prepared = prepareStatements(records),
    boundaries = ["1900-01-01"];
  for (const r of prepared)
    for (const d of [
      r.period_end,
      r.available_date,
      r.available_date ? nextMarketSession(r.available_date) : null,
      r.available_date ? addDays(r.available_date, 181) : null,
    ])
      if (d && d <= today) boundaries.push(d);
  const semanticAsOf = boundaries.sort().at(-1);
  const sourceHash = await fingerprint(records);
  const definitionHash = await fingerprint({
    version,
    factorLibraryVersion,
    metrics: Object.values(metricLibrary).map(({ calculate, ...d }) => d),
    studySpec,
    sector: unit.sector,
    classificationHeld: unit.classificationHeld === true,
  });
  return {
    reuseKey: await fingerprint({ sourceHash, definitionHash, semanticAsOf }),
    sourceHash,
    definitionHash,
    semanticAsOf,
  };
}
export function legacyMetricView(records, unit, now) {
  const prepared = prepareStatements(records),
    index = statementIndex(prepared),
    cutoff = day(now),
    models = modelSignals(prepared, {
      financial: unit.sector === "Financials",
    });
  return {
    status: "changed",
    methodologies: "unchanged-frozen-definitions",
    cutoff,
    metrics: Object.fromEntries(
      Object.keys(metricLibrary).map((id) => [
        id,
        metricSeries(index, id, cutoff).at(-1) ?? null,
      ]),
    ),
    models: Object.fromEntries(
      Object.entries(models).map(([id, rows]) => [id, rows.at(-1) ?? null]),
    ),
  };
}
export function buildMetricContent(records, unit, now, signature) {
  const prepared = prepareStatements(records),
    index = statementIndex(prepared),
    cutoff = day(now),
    models = modelSignals(prepared, {
      financial: unit.sector === "Financials",
    }),
    refs = [],
    refIndex = new Map();
  function compactMetric(value) {
    if (!value) return null;
    return {
      ...value,
      inputs: value.inputs.map(({ fields, ...ref }) => {
        const key = JSON.stringify(ref);
        if (!refIndex.has(key)) {
          refIndex.set(key, refs.length);
          refs.push(ref);
        }
        return refIndex.get(key);
      }),
    };
  }
  const metrics = Object.fromEntries(
    Object.keys(metricLibrary).map((id) => [
      id,
      compactMetric(metricSeries(index, id, cutoff).at(-1) ?? null),
    ]),
  );
  const selected = Object.fromEntries(
    Object.entries(models).map(([id, rows]) => {
      const row =
        rows.findLast(
          (r) =>
            r.available &&
            r.available <= cutoff &&
            r.periodEnd <= cutoff &&
            r.eligibleSession <= cutoff,
        ) ?? null;
      const stale =
        !!row &&
        Date.parse(cutoff) - Date.parse(row.available) > 180 * 86400000;
      return [
        id,
        row ? { ...row, stale, eligibleScore: stale ? null : row.score } : null,
      ];
    }),
  );
  return JSON.parse(
    JSON.stringify({
      schema: metricContentVersion,
      ...signature,
      methodologies: "unchanged-frozen-definitions",
      classificationHeld: unit.classificationHeld === true,
      sectorDependentEligible: unit.classificationHeld !== true,
      metrics,
      models: selected,
      sourceReferences: refs,
      sourceValues:
        "Resolve against immutable financial baseline/observation revisions; no audit inputs deleted",
    }),
  );
}
export async function reusableMetricContent(
  records,
  unit,
  now,
  previous,
  version,
) {
  const signature = await metricReuseSignature(records, unit, now, version);
  if (
    previous?.schema === metricContentVersion &&
    previous.reuseKey === signature.reuseKey
  )
    return { content: previous, reused: true };
  return {
    content: buildMetricContent(records, unit, now, signature),
    reused: false,
  };
}
