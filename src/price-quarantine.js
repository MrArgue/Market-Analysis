import sailReview from "./sail-reviewed-history.json" with { type: "json" };
import { validDate } from "./technical.js";

export class PriceDatasetIssue extends Error {
  constructor(rule, dates, count = dates.length) {
    super(rule);
    this.rule = rule;
    this.dates = dates.slice(0, 20);
    this.count = count;
  }
}

// No tolerance, rounding or repaired values. Identity/reference failures are
// deliberately handled by the caller as job-level stops.
export function validateAdjustedRows(raw, from, to) {
  const bad = raw.filter(
    (r) =>
      !validDate(r.date) ||
      r.date < from ||
      r.date > to ||
      ![r.adjOpen, r.adjHigh, r.adjLow, r.adjClose].every(
        (v) => Number.isFinite(v) && v > 0,
      ) ||
      r.adjHigh < Math.max(r.adjOpen, r.adjClose, r.adjLow) ||
      r.adjLow > Math.min(r.adjOpen, r.adjClose),
  );
  if (bad.length)
    throw new PriceDatasetIssue(
      "adjusted_ohlc_integrity",
      bad.map((r) => (validDate(r.date) ? r.date : null)),
      bad.length,
    );
}

// Applied by BOTH offline research engines, including if a caller accidentally
// supplies a quarantined series. Fundamentals/metric coverage remain available.
export function eligibleResearchPrices(input) {
  const quarantines = input.priceQuarantines ?? [];
  if (!Array.isArray(quarantines))
    throw Error("Invalid price quarantine metadata");
  const prices = { ...input.prices };
  for (const item of quarantines) {
    if (
      item.status !== "quarantined" ||
      item.dataset !== "dividend-adjusted-history" ||
      !input.companies.some((c) => c.symbol === item.symbol)
    )
      throw Error("Invalid company price quarantine");
    // Shared references may never be silently quarantined.
    if (
      item.symbol === "SPY" ||
      item.symbol === "^GSPC" ||
      input.companies.some((c) => c.sectorProxy === item.symbol)
    )
      throw Error("Shared reference quarantine requires job-level review");
    delete prices[item.symbol];
  }
  return prices;
}

// Current SAIL listing must not inherit the separately cashed-out predecessor security.
export function validateKnownListingHistory(
  symbol,
  rows,
  reviewedStart = null,
) {
  const start =
    reviewedStart ??
    (symbol === sailReview.symbol ? sailReview.priceListingStart : null);
  if (!start) return;
  if (!validDate(start)) throw Error("Invalid reviewed listing boundary");
  const old = rows.filter((r) => r.date < start);
  if (old.length)
    throw new PriceDatasetIssue(
      "pre_relisting_security_history",
      old.map((r) => r.date),
      old.length,
    );
}
