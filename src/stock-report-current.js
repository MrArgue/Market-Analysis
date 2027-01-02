import { expectedMarketSession } from "./market-session.js";
import { validDate } from "./technical.js";

export const stockReportPublicationKey = "stock-report:published-current:v1:";
export const fmpConsensusAdjustment = "fmp-analyst-estimates-non-gaap";
const finite = Number.isFinite;
const positive = (n) => finite(n) && n > 0;
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const instant = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(s) &&
  validDate(s.slice(0, 10))
    ? Date.parse(s)
    : NaN;
const basis = (s) => (s === "GAAP" || s === "Adjusted" ? s : null);
const labels = ["Forward 4Q", "Current fiscal year", "Next fiscal year"];
const consensusWindowMs = 15 * 60000;

function lastCompletedSession(now) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const minute =
    Number(parts.find((p) => p.type === "hour").value) * 60 +
    Number(parts.find((p) => p.type === "minute").value);
  return expectedMarketSession(
    minute >= 570 && minute < 960 ? now - (minute - 540) * 60000 : now,
  );
}

function fiscalCalendar(periods) {
  const years = new Map();
  const quarters = new Map();
  for (const p of Array.isArray(periods) ? periods : []) {
    if (
      !Number.isInteger(p?.year) ||
      p.year < 1900 ||
      p.year > 2200 ||
      !validDate(p.start) ||
      !validDate(p.end) ||
      p.start > p.end ||
      !Array.isArray(p.quarters) ||
      p.quarters.length !== 4 ||
      !p.quarters.every(
        (d, i) =>
          validDate(d) && d >= p.start && (i === 0 || d > p.quarters[i - 1]),
      ) ||
      p.quarters[3] !== p.end ||
      years.has(p.year)
    )
      return null;
    years.set(p.year, p);
    p.quarters.forEach((date, i) => quarters.set(p.year * 4 + i, date));
  }
  const periodsByStart = [...years.values()].sort((a, b) =>
    a.start.localeCompare(b.start),
  );
  if (
    periodsByStart.some(
      (p, i) =>
        i &&
        (periodsByStart[i - 1].end >= p.start ||
          periodsByStart[i - 1].year >= p.year),
    )
  )
    return null;
  return { years, quarters };
}

// Only a reviewed projection may reach the valuation and presentation checks.
export function currentStockReport(
  input,
  { symbol, issuer, now, latestIncome, scope = "public" },
) {
  const cutoff = new Date(now).toISOString().slice(0, 10);
  if (
    input?.symbol !== symbol ||
    input.issuer !== issuer ||
    input.publication?.scope !== scope ||
    typeof input.publication.reference !== "string" ||
    !input.publication.reference.trim() ||
    !validDate(input.publication.reviewedOn) ||
    input.publication.reviewedOn > cutoff ||
    !validDate(input.publication.validThrough) ||
    input.publication.validThrough < cutoff ||
    input.currency !== latestIncome?.currency ||
    !/^[A-Z]{3}$/.test(input.currency ?? "") ||
    typeof input.shareBasis !== "string" ||
    !input.shareBasis.trim()
  )
    return null;
  const calendar = fiscalCalendar(input.fiscalPeriods);
  if (
    !calendar ||
    calendar.quarters.get(latestIncome?.id) !== latestIncome?.date
  )
    return null;
  const currency = input.currency;
  const fresh = (row) => {
    const from = instant(row?.observedAt);
    return (
      Number.isFinite(from) &&
      from <= now &&
      validDate(row?.validThrough) &&
      row.validThrough >= cutoff
    );
  };
  const compatible = (row) =>
    row?.currency === currency && row.shareBasis === input.shareBasis;
  const q = input.quote;
  const quotedAt = instant(q?.quotedAt);
  const quote =
    fresh(q) &&
    compatible(q) &&
    positive(q.price) &&
    q.kind === "regular-close" &&
    q.session === lastCompletedSession(now) &&
    q.quotedAt?.slice(0, 10) === q.session &&
    quotedAt <= instant(q.observedAt) &&
    quotedAt <= now
      ? {
          price: q.price,
          session: q.session,
          quotedAt: q.quotedAt,
          observedAt: q.observedAt,
          currency,
        }
      : null;

  const summary = {};
  const target = input.target;
  if (
    fresh(target) &&
    compatible(target) &&
    positive(target.low) &&
    positive(target.high) &&
    [target.consensus, target.median].every(
      (v) => positive(v) && target.low <= v && v <= target.high,
    )
  ) {
    Object.assign(summary, {
      target: target.consensus,
      targetMedian: target.median,
      targetLow: target.low,
      targetHigh: target.high,
      targetObservedAt: target.observedAt,
      currency,
    });
    // A current comparison can pair observations taken at different times.
    // Forward P/E below still requires consensus available at the quote.
    if (quote) {
      const upside = target.consensus / quote.price - 1;
      if (finite(upside)) {
        Object.assign(summary, { upside, upsideQuoteAt: quote.quotedAt });
      }
    }
  }
  const rating = input.recommendations;
  const buckets = ["strongBuy", "buy", "hold", "sell", "strongSell"];
  if (
    fresh(rating) &&
    rating.definitionVerified === true &&
    buckets.every((k) => count(rating[k])) &&
    typeof rating.consensus === "string" &&
    rating.consensus.trim()
  ) {
    summary.recommendations = rating.consensus.trim().slice(0, 60);
    summary.recommendationCounts = Object.fromEntries(
      buckets.map((k) => [k, rating[k]]),
    );
    summary.recommendationsObservedAt = rating.observedAt;
  }
  const yieldRow = input.dividendYield;
  if (
    fresh(yieldRow) &&
    compatible(yieldRow) &&
    yieldRow.unit === "fraction" &&
    finite(yieldRow.value) &&
    yieldRow.value >= 0 &&
    (yieldRow.value !== 0 || yieldRow.zeroVerified === true)
  ) {
    summary.dividendYield = yieldRow.value;
    summary.dividendYieldObservedAt = yieldRow.observedAt;
  }

  const seen = new Set();
  const forecasts = { quarters: [], years: [] };
  for (const row of Array.isArray(input.estimates) ? input.estimates : []) {
    const annual = row?.frequency === "FY";
    if (!annual && row?.frequency !== "quarter") continue;
    const date = annual
      ? calendar.years.get(row.id)?.end
      : calendar.quarters.get(row.id);
    const key = row.frequency + ":" + row.id;
    if (seen.has(key)) return null;
    seen.add(key);
    if (
      !date ||
      date !== row.date ||
      !fresh(row) ||
      !compatible(row) ||
      (annual ? row.id * 4 + 3 : row.id) <= latestIncome.id
    )
      continue;
    const epsBasis = basis(row.basis);
    const reviewedProviderEps =
      finite(row.eps) &&
      count(row.epsAnalysts) &&
      row.epsAnalysts > 0
        ? row.eps
        : null;
    const eps = epsBasis ? reviewedProviderEps : null;
    const adjustmentDefinition =
      eps !== null && epsBasis === "Adjusted" ? row.adjustmentDefinition ?? null : null;
    const unclassifiedEps =
      scope === "owner" && row.basis === "Unverified"
        ? reviewedProviderEps
        : null;
    const revenue =
      row.revenueBasisVerified === true &&
      finite(row.revenue) &&
      count(row.revenueAnalysts) &&
      row.revenueAnalysts > 0
        ? row.revenue
        : null;
    if (eps === null && unclassifiedEps === null && revenue === null) continue;
    const field = epsBasis === "Adjusted" ? "adjustedEps" : "gaapEps";
    forecasts[annual ? "years" : "quarters"].push({
      id: row.id,
      date,
      currency,
      estimate: true,
      asOf: row.observedAt,
      observedAt: row.observedAt,
      cohort:
        typeof row.cohort === "string" &&
        /^[a-zA-Z0-9_-]{1,64}$/.test(row.cohort)
          ? row.cohort
          : null,
      fiscalYear: annual ? row.id : Math.floor(row.id / 4),
      quarter: annual ? null : (row.id % 4) + 1,
      basis: eps === null ? null : epsBasis,
      adjustmentDefinition,
      adjustedShareBasis: adjustmentDefinition ? row.shareBasis : null,
      eps,
      epsAnalysts: eps === null && unclassifiedEps === null ? null : row.epsAnalysts,
      revenueAnalysts: revenue === null ? null : row.revenueAnalysts,
      values: { [field]: eps, revenue, ...(unclassifiedEps !== null && { unclassifiedEps }) },
    });
  }
  forecasts.quarters.sort((a, b) => a.id - b.id);
  forecasts.years.sort((a, b) => a.id - b.id);
  const anchorOn = latestIncome.incomeAvailable;
  const anchorObserved = latestIncome.incomeObserved;
  const anchorAtQuote =
    quote &&
    validDate(anchorOn) &&
    validDate(anchorObserved) &&
    anchorOn < quote.session &&
    anchorObserved < quote.session;
  const atQuote = (row) =>
    row && anchorAtQuote && instant(row.observedAt) < quotedAt;
  const next = Array.from({ length: 4 }, (_, i) =>
    forecasts.quarters.find((r) => r.id === latestIncome.id + i + 1),
  );
  const times = next.map((r) => instant(r?.observedAt));
  const sameSnapshot =
    next.every((r) => r?.observedAt === next[0]?.observedAt) ||
    (next[0]?.cohort &&
      next.every((r) => r?.cohort === next[0].cohort) &&
      Math.max(...times) - Math.min(...times) <= consensusWindowMs);
  const comparableQuarters =
    sameSnapshot &&
    next.every(
      (r) => finite(r?.eps) && r.basis === next[0].basis &&
        r.adjustmentDefinition === next[0].adjustmentDefinition,
    );
  const complete = comparableQuarters && next.every(atQuote);
  const valuationDay = quote?.session ?? cutoff;
  const year = [...calendar.years.values()].find(
    (r) => r.start <= valuationDay && valuationDay <= r.end,
  )?.year;
  const fy = [year, year + 1].map((id) =>
    forecasts.years.find((r) => r.id === id),
  );
  const valuation = labels.map((label, i) => {
    const r = i === 0 ? (complete ? next[0] : null) : fy[i - 1];
    const eps =
      i === 0
        ? complete
          ? next.reduce((sum, x) => sum + x.eps, 0)
          : null
        : r?.eps;
    const approved = atQuote(r) && positive(eps) &&
      r.adjustmentDefinition !== fmpConsensusAdjustment;
    return {
      label,
      fiscalYear: i && Number.isInteger(year) ? year + i - 1 : null,
      fiscalEnd: i
        ? (calendar.years.get(year + i - 1)?.end ?? null)
        : complete
          ? next[3].date
          : null,
      basis: approved ? r.basis : null,
      eps: approved ? eps : null,
      multiple: approved ? quote.price / eps : null,
      priceAsOf: approved ? quote.session : null,
      estimateObservedAt: approved
        ? i === 0
          ? new Date(Math.max(...times)).toISOString()
          : r.observedAt
        : null,
    };
  });
  const indicativeValuation = [];
  if (
    scope === "owner" &&
    quote &&
    validDate(anchorOn) &&
    validDate(anchorObserved) &&
    anchorOn <= cutoff &&
    anchorObserved <= cutoff
  ) {
    // Current owner research may pair a close with later consensus. Keep
    // these ratios separate from valuation snapshots valid at the close.
    const references = [
      comparableQuarters ? next : [],
      ...fy.map((row) => (row ? [row] : [])),
    ];
    for (const [i, rows] of references.entries()) {
      const strict = valuation[i];
      if (strict.multiple !== null || !rows.length) continue;
      const eps = rows.reduce((total, row) => total + row.eps, 0);
      if (!rows.every((row) => row.basis && finite(row.eps) &&
        row.adjustmentDefinition !== fmpConsensusAdjustment) || !positive(eps))
        continue;
      const multiple = quote.price / eps;
      if (!finite(multiple)) continue;
      indicativeValuation.push({
        ...strict,
        fiscalEnd: rows.at(-1).date,
        basis: rows[0].basis,
        eps,
        multiple,
        priceAsOf: quote.session,
        priceQuotedAt: quote.quotedAt,
        estimateObservedAt: new Date(
          Math.max(...rows.map((row) => instant(row.observedAt))),
        ).toISOString(),
      });
    }
  }
  // Provider-adjusted EPS is eligible for a separate, current owner
  // comparison. A capture after the close must be paired with the same quote
  // observation window and is never interpreted as an estimate known at close.
  const forwardConsensusValuation = [];
  if (scope === "owner" && anchorAtQuote) {
    const quoteObserved = instant(quote.observedAt);
    const windows = [
      sameSnapshot ? next : [],
      ...fy.map((row) => (row ? [row] : [])),
    ];
    for (const [i, rows] of windows.entries()) {
      if (
        !rows.length ||
        !rows.every((row) =>
          row?.adjustmentDefinition === fmpConsensusAdjustment &&
          finite(row.eps) &&
          (atQuote(row) ||
            Math.abs(instant(row.observedAt) - quoteObserved) <= consensusWindowMs),
        )
      ) continue;
      const eps = rows.reduce((total, row) => total + row.eps, 0);
      if (!positive(eps)) continue;
      const multiple = quote.price / eps;
      if (!finite(multiple)) continue;
      forwardConsensusValuation.push({
        ...valuation[i],
        fiscalEnd: rows.at(-1).date,
        fiscalPeriodEnds: rows.map((row) => row.date),
        basis: "Adjusted",
        adjustmentDefinition: fmpConsensusAdjustment,
        eps,
        multiple,
        priceAsOf: quote.session,
        priceQuotedAt: quote.quotedAt,
        priceObservedAt: quote.observedAt,
        estimateObservedAt: new Date(
          Math.max(...rows.map((row) => instant(row.observedAt))),
        ).toISOString(),
        knownAtClose: rows.every(atQuote),
      });
    }
  }
  return {
    quote,
    summary,
    estimates: forecasts,
    valuation,
    indicativeValuation,
    forwardConsensusValuation,
  };
}
