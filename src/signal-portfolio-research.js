// Offline only: arbitrary causal signal groups, with scheduled or membership-driven rebalancing.
import { rebalance, average } from "./portfolio-research.js";
export function signalState(rows, date, staleDays = 180) {
  const eligible = rows
      .filter((r) => r.available && r.available <= date)
      .sort((a, b) => a.fiscalQuarter - b.fiscalQuarter),
    r = eligible.at(-1);
  if (
    !r ||
    !Number.isFinite(r.score) ||
    Date.parse(date) - Date.parse(r.available) > staleDays * 86400000
  )
    return null;
  const p = eligible.findLast((p) => p.fiscalQuarter === r.fiscalQuarter - 1),
    delta = Number.isFinite(p?.score) ? r.score - p.score : null;
  const direction =
      delta === null
        ? "Noncomparable"
        : delta > 0
          ? "Rising"
          : delta < 0
            ? "Falling"
            : "Unchanged",
    level = r.score > 0 ? "Positive" : r.score < 0 ? "Negative" : "Zero";
  const quadrant =
    level === "Positive" && direction === "Rising"
      ? "Q1"
      : level === "Negative" && direction === "Rising"
        ? "Q2"
        : level === "Negative" && direction === "Falling"
          ? "Q3"
          : level === "Positive" && direction === "Falling"
            ? "Q4"
            : null;
  return {
    score: r.score,
    delta,
    direction,
    level,
    quadrant,
    quarter: r.fiscalQuarter,
    available: r.available,
  };
}
export const signalGroups = [
  "Positive",
  "Negative",
  "Zero",
  "Rising",
  "Falling",
  "Unchanged",
  "Noncomparable",
  "Q1",
  "Q2",
  "Q3",
  "Q4",
  ...Array.from({ length: 5 }, (_, i) => "Quintile " + (i + 1)),
  ...Array.from({ length: 10 }, (_, i) => "Decile " + (i + 1)),
  "All",
];
export function classifySignals(entries) {
  const groups = Object.fromEntries(signalGroups.map((g) => [g, []])),
    ordered = [...entries].sort((a, b) => a.state.score - b.state.score);
  for (let i = 0; i < ordered.length;) {
    let j = i + 1;
    while (
      j < ordered.length &&
      ordered[j].state.score === ordered[i].state.score
    )
      j++;
    const mid = (i + j - 1) / 2;
    for (let k = i; k < j; k++) {
      const e = ordered[k];
      for (const g of [
        "All",
        e.state.level,
        e.state.direction,
        e.state.quadrant,
      ].filter(Boolean))
        groups[g].push(e.symbol);
      if (entries.length >= 50)
        groups["Quintile " + (1 + Math.floor((mid / entries.length) * 5))].push(
          e.symbol,
        );
      if (entries.length >= 100)
        groups["Decile " + (1 + Math.floor((mid / entries.length) * 10))].push(
          e.symbol,
        );
    }
    i = j;
  }
  return groups;
}
export function weightedSignalDay(
  previous,
  target,
  returns,
  { rebalanceNow = true } = {},
) {
  let weights = previous === null ? new Map() : new Map(previous),
    trade = null,
    turnover = null;
  if (rebalanceNow) {
    const t = rebalance(
      weights,
      target.map((symbol) => ({ symbol })),
    );
    weights = t.weights;
    if (previous !== null) {
      trade = t.stockTraded;
      turnover = t.oneWay;
    }
  }
  const names = [...weights.keys()];
  if (!rebalanceNow && previous === null)
    return {
      r: null,
      sector: null,
      n: target.length,
      missing: 1,
      stockTraded: null,
      turnover: null,
      next: null,
    };
  const invalid = names.filter(
    (s) => ![returns.get(s)?.r, returns.get(s)?.sector].every(Number.isFinite),
  );
  if (invalid.length)
    return {
      r: null,
      sector: null,
      n: names.length,
      missing: invalid.length,
      stockTraded: trade,
      turnover,
      next: null,
    };
  const r = names.reduce((v, s) => v + weights.get(s) * returns.get(s).r, 0),
    sector = names.reduce(
      (v, s) => v + weights.get(s) * returns.get(s).sector,
      0,
    ),
    next = new Map(
      names.map((s) => [
        s,
        (weights.get(s) * (1 + returns.get(s).r)) / (1 + r),
      ]),
    );
  return {
    r,
    sector,
    n: names.length,
    missing: 0,
    stockTraded: rebalanceNow ? trade : 0,
    turnover: rebalanceNow ? turnover : 0,
    next,
  };
}
export function realizedBeta(rows) {
  const a = rows.filter(
    (r) => Number.isFinite(r.r) && Number.isFinite(r.market),
  );
  const x = average(a.map((r) => r.market)),
    y = average(a.map((r) => r.r));
  const den = a.reduce((s, r) => s + (r.market - x) ** 2, 0);
  return den > 0
    ? a.reduce((s, r) => s + (r.market - x) * (r.r - y), 0) / den
    : null;
}
