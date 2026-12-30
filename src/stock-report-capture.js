import { validDate } from "./technical.js";

export const stockReportNumericId = "stock-report-numeric-pilot-v1";
export const aphTarget = "2026-12-31";
const tickers = new Set(["APH", "AAPL", "JPM", "AMZN"]);
const fields = {
  "analyst-estimates": [
    "date",
    "epsAvg",
    "revenueAvg",
    "numAnalystsEps",
    "numAnalystsRevenue",
  ],
  quote: ["price", "timestamp"],
  "grades-consensus": [
    "strongBuy",
    "buy",
    "hold",
    "sell",
    "strongSell",
    "consensus",
  ],
  "price-target-consensus": [
    "targetConsensus",
    "targetMedian",
    "targetLow",
    "targetHigh",
  ],
  "ratios-ttm": ["dividendYieldTTM"],
};

export function numericSlotAllowed(slot) {
  const projection = fields[slot.endpoint];
  return (
    tickers.has(slot.symbol) &&
    slot.retry === false &&
    projection &&
    slot.fields.length === projection.length &&
    projection.every((field) => slot.fields.includes(field)) &&
    (slot.endpoint === "analyst-estimates"
      ? slot.limit === (slot.period === "annual" ? 6 : 12) &&
        ([undefined, 0].includes(slot.page) ||
          (slot.page === 1 &&
            slot.symbol === "APH" &&
            slot.period === "quarter" &&
            slot.ifMissing === aphTarget))
      : slot.limit === 1) &&
    (slot.ifMissing === undefined ||
      (slot.endpoint === "analyst-estimates" && slot.page === 1))
  );
}

export function numericPlanAllowed(plan) {
  if (
    plan.retryCeiling !== 0 ||
    plan.slots.length > 25 ||
    plan.initialCeiling !== plan.slots.length ||
    !plan.slots.every(numericSlotAllowed)
  )
    return false;
  const index = plan.slots.findIndex((s) => s.ifMissing);
  return (
    index < 0 ||
    (index === plan.slots.length - 1 &&
      plan.slots
        .slice(0, index)
        .some(
          (s) =>
            s.symbol === "APH" &&
            s.endpoint === "analyst-estimates" &&
            s.period === "quarter" &&
            (s.page ?? 0) === 0,
        ))
  );
}

export function projectNumericRows(rows, slot) {
  if (rows.length > slot.limit) return null;
  const projected = [];
  const dates = new Set();
  for (const row of rows) {
    const target = slot.endpoint === "analyst-estimates" ? row.date : null;
    if (target !== null && (!validDate(target) || dates.has(target)))
      return null;
    if (target !== null) dates.add(target);
    const values = {};
    for (const field of slot.fields) {
      if (field === "date" || !Object.hasOwn(row, field)) continue;
      const value = row[field];
      if (
        value === null ||
        (field === "consensus"
          ? typeof value === "string" && value.length <= 60
          : Number.isFinite(value))
      )
        values[field] = value;
      else return null;
    }
    projected.push({ target, values });
  }
  return projected;
}

export function olderPageCandidate(rows, target = aphTarget) {
  return (
    rows.length === 12 &&
    rows.every(
      (row, i) =>
        row.target > target && (!i || row.target < rows[i - 1].target),
    )
  );
}
