// Offline reusable portfolio and statistical kernel. No provider, DB or scheduler access.
export const average = (a) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
export function quantile(a, p) {
  if (!a.length) return null;
  const s = [...a].sort((a, b) => a - b),
    i = (s.length - 1) * p,
    l = Math.floor(i);
  return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l);
}
export function compound(returns) {
  let wealth = 1,
    peak = 1,
    drawdown = 0;
  const path = [];
  for (const r of returns) {
    if (!Number.isFinite(r) || r <= -1)
      throw Error("Unobservable or invalid portfolio return");
    wealth *= 1 + r;
    peak = Math.max(peak, wealth);
    drawdown = Math.min(drawdown, wealth / peak - 1);
    path.push(wealth);
  }
  return { wealth, drawdown, path };
}
export function hacMean(values, lags = 21) {
  const a = values.filter(Number.isFinite),
    n = a.length;
  if (n < 3) return { n, mean: average(a), se: null, t: null, p: null };
  const m = average(a),
    e = values.map((v) => (Number.isFinite(v) ? v - m : 0));
  let v = e.reduce((s, x) => s + x * x, 0) / n;
  for (let k = 1; k <= Math.min(lags, e.length - 1); k++) {
    let c = 0;
    for (let t = k; t < e.length; t++) c += e[t] * e[t - k];
    v += (2 * (1 - k / (lags + 1)) * c) / n;
  }
  const se = Math.sqrt(Math.max(0, v) / n),
    t = se > 0 ? m / se : 0;
  const z = Math.abs(t),
    q = 1 / (1 + 0.2316419 * z),
    density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  const tail =
    density *
    (0.31938153 * q -
      0.356563782 * q * q +
      1.781477937 * q ** 3 -
      1.821255978 * q ** 4 +
      1.330274429 * q ** 5);
  return { n, mean: m, se, t, p: Math.min(1, 2 * tail) };
}
export function movingBlock(
  values,
  statistic = average,
  { block = 63, trials = 500, seed = 71493 } = {},
) {
  const n = values.length;
  if (n < block * 2) return { low: null, high: null, n };
  let state = seed;
  const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    },
    est = [];
  for (let b = 0; b < trials; b++) {
    const sample = [];
    while (sample.length < n) {
      const start = Math.floor(random() * Math.max(1, n - block + 1));
      for (let k = 0; k < block && sample.length < n; k++)
        sample.push(values[start + k]);
    }
    est.push(statistic(sample));
  }
  return { low: quantile(est, 0.025), high: quantile(est, 0.975), n };
}
export function adjustedP(p, method = "holm") {
  const sorted = p.map((p, i) => ({ p: p ?? 1, i })).sort((a, b) => a.p - b.p),
    out = Array(p.length);
  let last = method === "holm" ? 0 : 1;
  for (let j = 0; j < sorted.length; j++) {
    const k = method === "holm" ? j : sorted.length - 1 - j,
      x = sorted[k],
      v = Math.min(
        1,
        method === "holm"
          ? x.p * (sorted.length - k)
          : (x.p * sorted.length) / (k + 1),
      );
    last = method === "holm" ? Math.max(last, v) : Math.min(last, v);
    out[x.i] = last;
  }
  return out;
}
export function rebalance(previous, holdings) {
  const n = holdings.length,
    weights = new Map(holdings.map((h) => [h.symbol, 1 / n])),
    cash = n ? 0 : 1;
  let stockTraded = 0;
  for (const symbol of new Set([...previous.keys(), ...weights.keys()]))
    stockTraded += Math.abs(
      (weights.get(symbol) ?? 0) - (previous.get(symbol) ?? 0),
    );
  const oldCash = 1 - [...previous.values()].reduce((s, x) => s + x, 0);
  return {
    weights,
    cash,
    stockTraded,
    oneWay: 0.5 * (stockTraded + Math.abs(cash - oldCash)),
  };
}
export function portfolioDay(previous, holdings) {
  const t = rebalance(previous, holdings),
    n = holdings.length,
    missing = holdings.filter(
      (h) => ![h.r, h.sector].every(Number.isFinite),
    ).length;
  if (missing)
    return {
      n,
      missing,
      r: null,
      sector: null,
      turnover: t.oneWay,
      stockTraded: t.stockTraded,
      next: null,
    };
  const r = n ? holdings.reduce((s, h) => s + h.r / n, 0) : 0,
    sector = n ? holdings.reduce((s, h) => s + h.sector / n, 0) : 0,
    next = new Map(holdings.map((h) => [h.symbol, (1 + h.r) / (n * (1 + r))]));
  return {
    n,
    missing,
    r,
    sector,
    turnover: t.oneWay,
    stockTraded: t.stockTraded,
    next,
  };
}
export function statistics(rows, key = "r", benchmark = "market") {
  const valid = rows.filter(
      (r) => Number.isFinite(r[key]) && Number.isFinite(r[benchmark]),
    ),
    a = valid.map((r) => r[key]),
    b = valid.map((r) => r[benchmark]);
  if (!a.length) return {};
  const x = compound(a),
    m = average(a),
    sd = Math.sqrt(average(a.map((x) => (x - m) ** 2))),
    spread = a.map((x, i) => x - b[i]),
    sm = average(spread),
    ss = Math.sqrt(average(spread.map((x) => (x - sm) ** 2))),
    complete = valid.length === rows.length,
    years =
      (Date.parse(rows.at(-1).exitDate ?? rows.at(-1).date) -
        Date.parse(rows[0].entryDate ?? rows[0].date)) /
      86400000 /
      365.25;
  const relative = compound(a.map((x, i) => (1 + x) / (1 + b[i]) - 1)),
    months = new Map();
  for (let i = 0; i < valid.length; i++) {
    const month = valid[i].date.slice(0, 7),
      v = months.get(month) ?? [1, 1];
    v[0] *= 1 + a[i];
    v[1] *= 1 + b[i];
    months.set(month, v);
  }
  const active = valid.filter((r) => r.n > 0).map((r) => r[key]),
    captures = (direction) => {
      const pairs = [...months.values()].filter(
        (v) => direction * (v[1] - 1) > 0,
      );
      if (!pairs.length) return null;
      const p = pairs.reduce((s, v) => s * v[0], 1) ** (12 / pairs.length) - 1,
        q = pairs.reduce((s, v) => s * v[1], 1) ** (12 / pairs.length) - 1;
      return Math.abs(q) > 1e-12 ? p / q : null;
    };
  return {
    sessions: rows.length,
    observed: valid.length,
    missing: rows.length - valid.length,
    fullPeriodCagr: complete && years > 0 ? x.wealth ** (1 / years) - 1 : null,
    observedSessionAnnualized: x.wealth ** (252 / a.length) - 1,
    conditionalAnnualized: active.length
      ? compound(active).wealth ** (252 / active.length) - 1
      : null,
    relativeCagr:
      complete && years > 0 ? relative.wealth ** (1 / years) - 1 : null,
    annualVolatility: sd * Math.sqrt(252),
    maximumDrawdown: x.drawdown,
    informationRatio: ss > 0 ? (sm / ss) * Math.sqrt(252) : null,
    monthlyOutperformance: average(
      [...months.values()].map((v) => Number(v[0] > v[1])),
    ),
    upsideCapture: captures(1),
    downsideCapture: captures(-1),
    averageCount: average(rows.map((r) => r.n)),
    minimumCount: Math.min(...rows.map((r) => r.n)),
    emptySessions: rows.filter((r) => !r.n).length,
    meanDailyReturn: m,
    meanDailySpread: sm,
    annualOneWayTurnover: rows.every((r) => Number.isFinite(r.turnover))
      ? average(rows.map((r) => r.turnover)) * 252
      : null,
    turnoverMissingDays: rows.filter((r) => !Number.isFinite(r.turnover))
      .length,
    cost10bps: complete
      ? compound(
          rows.map((r) => (1 + r[key]) * (1 - r.stockTraded * 0.001) - 1),
        ).wealth **
          (1 / years) -
        1
      : null,
    cost25bps: complete
      ? compound(
          rows.map((r) => (1 + r[key]) * (1 - r.stockTraded * 0.0025) - 1),
        ).wealth **
          (1 / years) -
        1
      : null,
    cost50bps: complete
      ? compound(
          rows.map((r) => (1 + r[key]) * (1 - r.stockTraded * 0.005) - 1),
        ).wealth **
          (1 / years) -
        1
      : null,
    percentile05: quantile(a, 0.05),
    median: quantile(a, 0.5),
    percentile95: quantile(a, 0.95),
  };
}
export const groupNames = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "Weak 0-1",
  "Neutral 2-4",
  "Strong 5-6",
  "All Eligible",
];
export const groupsFor = (score) => [
  score,
  score <= 1 ? 7 : score >= 5 ? 9 : 8,
  10,
];
// Formation uses the previous completed signal; missing future outcomes never
// cause renormalization. An affected entire portfolio-day is marked unknown.
export function constructPortfolios(
  companies,
  calendar,
  market,
  { timing = "cc", from = "2016-06-01" } = {},
) {
  const portfolios = groupNames.map(() => []),
    previous = groupNames.map(() => new Map());
  for (let i = 1; i < calendar.length - (timing === "oo" ? 1 : 0); i++) {
    const date = calendar[i];
    if (date < from) continue;
    const buckets = groupNames.map(() => []);
    for (const c of companies) {
      const score = c.scores[i - 1];
      if (score < 0) continue;
      const r = c[timing][i],
        sector = c[timing === "cc" ? "sectorCC" : "sectorOO"][i];
      for (const k of groupsFor(score))
        buckets[k].push({ symbol: c.symbol, r, sector });
    }
    const day = buckets.map((h, k) => {
        const d = portfolioDay(previous[k] ?? new Map(), h);
        if (previous[k] === null) {
          d.turnover = null;
          d.stockTraded = null;
        }
        return d;
      }),
      universe = day[10].r;
    for (let k = 0; k < day.length; k++) {
      const d = day[k];
      portfolios[k].push({
        date,
        entryDate: timing === "cc" ? calendar[i - 1] : date,
        exitDate: timing === "cc" ? date : calendar[i + 1],
        ...d,
        next: undefined,
        market: market[timing][i],
        universe,
      });
      if (d.next) previous[k] = d.next;
      else previous[k] = null;
    }
  }
  return portfolios;
}
