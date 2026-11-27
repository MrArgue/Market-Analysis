import { calculateFundamentals, components } from "./fundamental-math.js";
import { median } from "./forward-returns.js";
import { sectorProxy } from "./monitor-math.js";
import { studySpec } from "./fundamental-study-spec.js";
export { studySpec };
export const componentKeys = Object.keys(components);
export const mean = (a) =>
  a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const finite = Number.isFinite,
  clip = (v, cap) => (cap === null ? v : Math.max(-cap, Math.min(cap, v)));
export function ranks(values) {
  const ordered = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v),
    out = [];
  for (let i = 0; i < ordered.length;) {
    let j = i + 1;
    while (j < ordered.length && ordered[j].v === ordered[i].v) j++;
    for (let k = i; k < j; k++) out[ordered[k].i] = (i + j - 1) / 2 + 1;
    i = j;
  }
  return out;
}
export function pearson(x, y) {
  if (x.length < 3 || x.length !== y.length) return null;
  const a = mean(x),
    b = mean(y),
    xx = x.map((v) => v - a),
    yy = y.map((v) => v - b),
    den = Math.sqrt(
      xx.reduce((s, v) => s + v * v, 0) * yy.reduce((s, v) => s + v * v, 0),
    );
  return den > 0 ? xx.reduce((s, v, i) => s + v * yy[i], 0) / den : null;
}
export const spearman = (x, y) => pearson(ranks(x), ranks(y));
export function quantile(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b),
    x = (s.length - 1) * p,
    i = Math.floor(x);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (x - i);
}
export function modelSignals(statements, { financial = false } = {}) {
  const cache = new Map();
  return Object.fromEntries(
    studySpec.models.map((m) => {
      const key = m.roic + ":" + m.years;
      if (!cache.has(key))
        cache.set(
          key,
          calculateFundamentals(statements, {
            financial,
            roic: m.roic,
            years: m.years,
            includeCurrent: false,
            minimum: 20,
            cap: 2,
          }),
        );
      const rows = cache.get(key).map((row) => {
        const values = Object.fromEntries(
          componentKeys.map((k) => [
            k,
            {
              ...row.components[k],
              capped:
                row.components[k].z === null
                  ? null
                  : clip(row.components[k].z, m.cap),
            },
          ]),
        );
        const valid = Object.values(values).filter((c) => finite(c.z));
        const score =
          !financial && valid.length >= 4
            ? mean(valid.map((c) => c.capped))
            : null;
        // Base arithmetic is reused; composite aliases and metadata must describe
        // this research model, including E/F caps and the four-component floor.
        const { robust, uncapped, legacy, legacyCount, ...source } = row;
        return {
          ...source,
          normalization: { ...row.normalization, cap: m.cap },
          robust: score,
          uncapped:
            !financial && valid.length >= 4
              ? mean(valid.map((c) => c.z))
              : null,
          legacyReferenceComposite: legacy,
          methodology: studySpec.id + ":" + m.id,
          definition: m,
          components: values,
          score,
          validComponents: valid.length,
        };
      });
      return [m.id, rows];
    }),
  );
}
export function modelComparisons(stocks) {
  const tables = Object.fromEntries(
    studySpec.models.map((m) => [m.id, new Map()]),
  );
  for (const s of stocks)
    for (const m of studySpec.models)
      for (const r of s.signals[m.id])
        if (finite(r.score))
          tables[m.id].set(s.companyId + ":" + r.fiscalQuarter, r.score);
  const common = [...tables.A.keys()].filter((k) =>
    studySpec.models.every((m) => tables[m.id].has(k)),
  );
  const pairs = [];
  for (let i = 0; i < studySpec.models.length; i++)
    for (let j = i + 1; j < studySpec.models.length; j++) {
      const a = studySpec.models[i].id,
        b = studySpec.models[j].id;
      function compare(keys) {
        const x = keys.map((k) => tables[a].get(k)),
          y = keys.map((k) => tables[b].get(k));
        return {
          n: keys.length,
          pearson: pearson(x, y),
          spearman: spearman(x, y),
          signAgreement: mean(
            x.map((v, i) => Number(Math.sign(v) === Math.sign(y[i]))),
          ),
          meanAbsoluteDifference: mean(x.map((v, i) => Math.abs(v - y[i]))),
        };
      }
      const matched = [...tables[a].keys()].filter((k) => tables[b].has(k));
      pairs.push({
        a,
        b,
        pairwise: compare(matched),
        allSixMatched: compare(common),
        unmatchedA: tables[a].size - matched.length,
        unmatchedB: tables[b].size - matched.length,
      });
    }
  const persistence = studySpec.models.map((m) => {
    const pairs = [];
    for (const stock of stocks) {
      const byQ = new Map(stock.signals[m.id].map((r) => [r.fiscalQuarter, r]));
      for (const row of byQ.values()) {
        const prior = byQ.get(row.fiscalQuarter - 1);
        if (finite(row.score) && finite(prior?.score))
          pairs.push([prior.score, row.score]);
      }
    }
    return {
      model: m.id,
      validQuarters: tables[m.id].size,
      consecutiveQuarterPairs: pairs.length,
      lagOneCorrelation: pearson(
        pairs.map((p) => p[0]),
        pairs.map((p) => p[1]),
      ),
      signPersistence: mean(
        pairs.map((p) => Number(Math.sign(p[0]) === Math.sign(p[1]))),
      ),
      classificationChangeRate: mean(
        pairs.map((p) => Number(Math.sign(p[0]) !== Math.sign(p[1]))),
      ),
      meanAbsoluteQuarterChange: mean(pairs.map((p) => Math.abs(p[0] - p[1]))),
    };
  });
  return { allSixMatchedQuarters: common.length, pairs, persistence };
}
export function dataQuality(statements, signals) {
  const kinds = ["income", "balance", "cash", "metrics"],
    periods = [...new Set(statements.map((r) => r.fiscal_quarter))].sort(
      (a, b) => a - b,
    );
  const missing = {};
  for (const kind of kinds) {
    const rows = statements.filter((r) => r.kind === kind);
    missing[kind] = {
      rows: rows.length,
      missingPeriods: periods.filter(
        (q) => !rows.some((r) => r.fiscal_quarter === q),
      ).length,
      missingAvailability: rows.filter((r) => !r.available_date).length,
    };
  }
  const income = statements.filter((r) => r.kind === "income"),
    balance = statements.filter((r) => r.kind === "balance");
  const models = studySpec.models.map((m) => {
    const rows = signals[m.id],
      flags = {};
    for (const row of rows)
      for (const c of Object.values(row.components))
        for (const f of c.flags) flags[f] = (flags[f] || 0) + 1;
    return {
      model: m.id,
      periods: rows.length,
      scored: rows.filter((r) => finite(r.score)).length,
      firstScore: rows.find((r) => finite(r.score))?.periodEnd ?? null,
      lastScore: rows.findLast((r) => finite(r.score))?.periodEnd ?? null,
      validComponents: Object.fromEntries(
        [0, 1, 2, 3, 4, 5].map((n) => [
          n,
          rows.filter((r) => r.validComponents === n).length,
        ]),
      ),
      components: Object.fromEntries(
        componentKeys.map((k) => [
          k,
          {
            valid: rows.filter((r) => finite(r.components[k].z)).length,
            insufficientNormalization: rows.filter(
              (r) => r.components[k].n < 20,
            ).length,
          },
        ]),
      ),
      flags,
    };
  });
  return {
    periods: periods.length,
    firstPeriod:
      statements
        .map((r) => r.period_end)
        .filter(Boolean)
        .sort()[0] ?? null,
    lastPeriod:
      statements
        .map((r) => r.period_end)
        .filter(Boolean)
        .sort()
        .at(-1) ?? null,
    missing,
    tax: {
      missingFields: income.filter(
        (r) =>
          !finite(r.payload.incomeTaxExpense) ||
          !finite(r.payload.incomeBeforeTax),
      ).length,
      nonpositiveTtmPretax: signals.B.filter(
        (r) => finite(r.roicCandidate.pretax) && r.roicCandidate.pretax <= 0,
      ).length,
      invalidRate: signals.B.filter(
        (r) =>
          finite(r.roicCandidate.taxRate) &&
          (r.roicCandidate.taxRate < 0 || r.roicCandidate.taxRate > 1),
      ).length,
      missingTtmRate: signals.B.filter((r) => r.roicCandidate.taxRate === null)
        .length,
    },
    interest: {
      missing: income.filter((r) => !finite(r.payload.interestExpense)).length,
      zero: income.filter((r) => r.payload.interestExpense === 0).length,
      negative: income.filter((r) => r.payload.interestExpense < 0).length,
      nonpositiveEbit: income.filter(
        (r) => finite(r.payload.ebit) && r.payload.ebit <= 0,
      ).length,
    },
    capital: {
      missing: balance.filter(
        (r) =>
          ![
            "totalStockholdersEquity",
            "totalDebt",
            "cashAndCashEquivalents",
          ].every((k) => finite(r.payload[k])),
      ).length,
      nonpositive: balance.filter(
        (r) =>
          [
            "totalStockholdersEquity",
            "totalDebt",
            "cashAndCashEquivalents",
          ].every((k) => finite(r.payload[k])) &&
          r.payload.totalStockholdersEquity +
            r.payload.totalDebt -
            r.payload.cashAndCashEquivalents <=
            0,
      ).length,
    },
    problematicTaxPeriods: signals.B.filter((r) =>
      r.roicCandidate.flags.includes("invalid_ttm_effective_tax_rate"),
    ).length,
    models,
    potentialRestatementBias: true,
  };
}
export function monthAnniversary(date, n) {
  const d = new Date(date + "T12:00:00Z"),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
export function monthlyFormations(calendar, asOf) {
  const months = new Map();
  for (const date of calendar)
    if (date < asOf.slice(0, 7) + "-01" && date >= studySpec.development[0])
      months.set(date.slice(0, 7), date);
  return [...months.values()];
}
export function eligibleSignal(rows, formation, entry) {
  return (
    rows
      .filter(
        (r) =>
          r.available &&
          r.available <= formation &&
          r.eligibleSession &&
          r.eligibleSession <= entry,
      )
      .sort((a, b) => a.fiscalQuarter - b.fiscalQuarter)
      .at(-1) ?? null
  );
}
export function returnOutcomes(prices, sector, market, formation, asOf) {
  const calendar = market.map((r) => r.date),
    index = calendar.indexOf(formation),
    entry = index >= 0 ? calendar[index + 1] : null;
  const lookup = (rows) => new Map(rows.map((r) => [r.date, r]));
  const stockBy = lookup(prices),
    sectorBy = lookup(sector),
    marketBy = lookup(market),
    out = {};
  for (const h of studySpec.horizons) {
    const target = entry ? monthAnniversary(entry, h) : null,
      exit = target ? calendar.find((d) => d >= target) : null;
    const delayed =
      exit && target
        ? (Date.parse(exit) - Date.parse(target)) / 86400000
        : Infinity;
    const valid = entry && exit && exit < asOf && delayed <= 7;
    const path = valid
      ? calendar.slice(index + 1, calendar.indexOf(exit) + 1)
      : [];
    const ret = (by) =>
      valid &&
      path.every((d) => by.has(d)) &&
      by.get(entry)?.open > 0 &&
      by.get(exit)?.open > 0
        ? (by.get(exit).open / by.get(entry).open - 1) * 100
        : null;
    const absolute = ret(stockBy),
      mr = ret(marketBy),
      sr = ret(sectorBy);
    out[h] = {
      entry: entry ?? null,
      exit: valid ? exit : null,
      absolute,
      market: absolute !== null && mr !== null ? absolute - mr : null,
      sector: absolute !== null && sr !== null ? absolute - sr : null,
      marketReturn: mr,
      sectorReturn: sr,
      reason: !entry
        ? "missing_entry"
        : !exit || exit >= asOf
          ? "unmatured"
          : delayed > 7
            ? "late_exit"
            : absolute === null
              ? "incomplete_stock_prices"
              : null,
    };
  }
  return out;
}
export function formObservations(stock, priceMap, asOf) {
  const market = priceMap["^GSPC"] ?? [],
    prices = priceMap[stock.symbol] ?? [],
    proxy = sectorProxy(stock.sector),
    sector = priceMap[proxy] ?? [],
    formations = monthlyFormations(
      market.map((r) => r.date),
      asOf,
    ),
    result = [];
  for (const date of formations) {
    const outcomes = returnOutcomes(prices, sector, market, date, asOf);
    const entry = outcomes[1].entry;
    const selected = Object.fromEntries(
      studySpec.models.map((m) => [
        m.id,
        entry && prices.some((r) => r.date === date)
          ? eligibleSignal(stock.signals[m.id], date, entry)
          : null,
      ]),
    );
    const matched = studySpec.models.every((m) =>
      finite(selected[m.id]?.score),
    );
    for (const m of studySpec.models) {
      const row = selected[m.id],
        prior = stock.signals[m.id].find(
          (r) => r.fiscalQuarter === row?.fiscalQuarter - 1,
        ),
        previous =
          prior &&
          prior.available <= date &&
          prior.eligibleSession <= entry &&
          finite(prior.score)
            ? prior
            : null;
      const delta =
          finite(row?.score) && previous ? row.score - previous.score : null,
        sign = finite(row?.score) ? Math.sign(row.score) : null;
      const regime =
        sign === null || sign === 0 || delta === null
          ? "unavailable"
          : delta === 0
            ? sign > 0
              ? "positive-flat"
              : "negative-flat"
            : (sign > 0 ? "positive-" : "negative-") +
              (delta > 0 ? "rising" : "falling");
      result.push({
        model: m.id,
        symbol: stock.symbol,
        companyId: stock.companyId,
        sector: stock.sector,
        sectorProxy: proxy,
        formation: date,
        periodEnd: row?.periodEnd ?? null,
        fiscalQuarter: row?.fiscalQuarter ?? null,
        available: row?.available ?? null,
        eligibleSession: row?.eligibleSession ?? null,
        score: row?.score ?? null,
        validComponents: row?.validComponents ?? 0,
        sign,
        delta,
        regime,
        matched,
        components: row
          ? Object.fromEntries(
              componentKeys.map((k) => [
                k,
                {
                  z: row.components[k].z,
                  capped: row.components[k].capped,
                  flags: row.components[k].flags,
                },
              ]),
            )
          : {},
        returns: outcomes,
        stale: row?.available
          ? Date.parse(date) - Date.parse(row.available) > 180 * 86400000
          : null,
      });
    }
  }
  return result;
}
export function splitFor(date) {
  for (const key of ["development", "holdout", "monitoring"])
    if (date >= studySpec[key][0] && date <= studySpec[key][1]) return key;
  return "outside";
}
export function hacMean(series, horizon, companies) {
  const entries = series
    .map((v, i) =>
      typeof v === "number"
        ? { index: i, value: v }
        : {
            index:
              Number((v.formation ?? v.date).slice(0, 4)) * 12 +
              Number((v.formation ?? v.date).slice(5, 7)),
            value: v.value ?? v.mean,
          },
    )
    .sort((a, b) => a.index - b.index);
  const n = entries.length,
    lag = Math.max(studySpec.hacMinimumLag, horizon - 1);
  if (
    n < studySpec.minimumInferenceMonths ||
    companies < studySpec.minimumInferenceCompanies
  )
    return {
      eligible: false,
      reason: "Fewer than 60 formation months or 20 distinct companies",
      months: n,
      companies,
      lag,
    };
  const m = mean(entries.map((r) => r.value)),
    u = entries.map((r) => r.value - m),
    byIndex = new Map(entries.map((r, i) => [r.index, u[i]]));
  let variance = u.reduce((s, v) => s + v * v, 0) / n;
  for (let k = 1; k <= Math.min(lag, n - 1); k++) {
    let cov = 0;
    for (let t = 0; t < n; t++)
      if (byIndex.has(entries[t].index - k))
        cov += u[t] * byIndex.get(entries[t].index - k);
    variance += (2 * (1 - k / (lag + 1)) * cov) / n;
  }
  const se = Math.sqrt(Math.max(0, variance) / n);
  const t = se > 0 ? m / se : null;
  // Two-sided asymptotic normal tail. Family = 6 models * 4 horizons *
  // 3 return bases * 3 prespecified statistics (sign spread, quintile spread, IC).
  const z = t === null ? null : Math.abs(t),
    tail = z === null ? null : 1 / (1 + 0.2316419 * z);
  const p =
    z === null
      ? null
      : Math.min(
          1,
          ((2 * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI)) *
            (0.31938153 * tail -
              0.356563782 * tail ** 2 +
              1.781477937 * tail ** 3 -
              1.821255978 * tail ** 4 +
              1.330274429 * tail ** 5),
        );
  return {
    eligible: true,
    months: n,
    companies,
    lag,
    standardError: se,
    t,
    pApproximate: p,
    bonferroniFamily: 216,
    pBonferroni: p === null ? null : Math.min(1, p * 216),
    low: m - 1.96 * se,
    high: m + 1.96 * se,
    method:
      "Newey-West monthly formation panels; approximate 95% interval; Bonferroni 216-test family per period for sign spread / quintile spread / IC; other component/sector intervals descriptive",
  };
}
function panelStats(rows, value, horizon) {
  const valid = rows
      .map((r) => ({ r, v: value(r) }))
      .filter((x) => finite(x.v)),
    byDate = new Map();
  for (const { r, v } of valid) {
    if (!byDate.has(r.formation)) byDate.set(r.formation, []);
    byDate.get(r.formation).push(v);
  }
  const panels = [...byDate]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, values]) => ({
      date,
      mean: mean(values),
      median: median(values),
      hit: mean(values.map((v) => Number(v > 0))),
      n: values.length,
    }));
  const values = valid.map((x) => x.v),
    dates = panels.map((p) => p.mean),
    companies = new Set(valid.map((x) => x.r.companyId)).size;
  return {
    observations: valid.length,
    companies,
    months: panels.length,
    mean: mean(dates),
    median: median(panels.map((p) => p.median)),
    hitRate: mean(panels.map((p) => p.hit)),
    percentiles: Object.fromEntries(
      [0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [p, quantile(values, p)]),
    ),
    inference: hacMean(panels, horizon, companies),
    panels,
  };
}
export function studyPanel(
  observations,
  {
    model = "A",
    horizon = 3,
    basis = "sector",
    split = "holdout",
    matched = true,
    bins = 5,
    customFactor = false,
  } = {},
) {
  if (
    (!customFactor && !studySpec.models.some((m) => m.id === model)) ||
    !studySpec.horizons.includes(horizon) ||
    !["absolute", "market", "sector"].includes(basis) ||
    !["all", "development", "holdout", "monitoring"].includes(split) ||
    ![5, 10].includes(bins)
  )
    throw Error("Invalid research panel settings");
  const all = observations.filter(
    (r) =>
      r.model === model &&
      finite(r.score) &&
      (split === "all" || splitFor(r.formation) === split),
  );
  const candidateRows = all.filter((r) => !matched || r.matched),
    candidateDates = new Map();
  for (const row of candidateRows) {
    if (!candidateDates.has(row.formation))
      candidateDates.set(row.formation, []);
    candidateDates.get(row.formation).push(row);
  }
  const completeDates = new Set(
    [...candidateDates]
      .filter(([date, rows]) =>
        rows.every((r) => finite(r.returns[horizon]?.[basis])),
      )
      .map(([date]) => date),
  );
  const chosen = candidateRows.filter((r) => completeDates.has(r.formation));
  const value = (r) => r.returns[horizon][basis],
    summary = (rows) => panelStats(rows, value, horizon);
  const positive = summary(chosen.filter((r) => r.score > 0)),
    negative = summary(chosen.filter((r) => r.score < 0));
  const spreads = (a, b) => {
    const bm = new Map(b.panels.map((p) => [p.date, p]));
    return a.panels
      .filter((p) => bm.has(p.date))
      .map((p) => ({ formation: p.date, value: p.mean - bm.get(p.date).mean }));
  };
  const signSpreads = spreads(positive, negative);
  const byDate = new Map();
  for (const r of chosen) {
    if (!byDate.has(r.formation)) byDate.set(r.formation, []);
    byDate.get(r.formation).push(r);
  }
  const quantiles = Array.from({ length: bins }, () => []),
    ics = [],
    turnover = [];
  let previous = null;
  for (const [date, rows] of [...byDate].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (rows.length >= studySpec.minimumIcCompanies) {
      const ic = spearman(
        rows.map((r) => r.score),
        rows.map(value),
      );
      if (ic !== null) ics.push({ formation: date, value: ic, n: rows.length });
    }
    if (rows.length < Math.max(studySpec.minimumQuintileCompanies, bins * 4))
      continue;
    const sorted = [...rows].sort(
        (a, b) => a.score - b.score || a.companyId.localeCompare(b.companyId),
      ),
      rank = ranks(sorted.map((r) => r.score)),
      groups = new Map();
    for (let i = 0; i < sorted.length; i++) {
      const bucket = Math.min(
        bins - 1,
        Math.floor(((rank[i] - 1) * bins) / sorted.length),
      );
      quantiles[bucket].push(sorted[i]);
      if (!groups.has(bucket)) groups.set(bucket, new Set());
      groups.get(bucket).add(sorted[i].companyId);
    }
  }
  // Turnover is an ex-ante signal statistic, independent of outcome maturity.
  for (const [date, rows] of [...candidateDates].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (rows.length < Math.max(studySpec.minimumQuintileCompanies, bins * 4)) {
      previous = null;
      continue;
    }
    const sorted = [...rows].sort((a, b) => a.score - b.score),
      rank = ranks(sorted.map((r) => r.score));
    const top = new Set(
      sorted
        .filter(
          (r, i) =>
            Math.min(
              bins - 1,
              Math.floor(((rank[i] - 1) * bins) / sorted.length),
            ) ===
            bins - 1,
        )
        .map((r) => r.companyId),
    );
    if (
      previous &&
      monthAnniversary(previous.date, 1).slice(0, 7) === date.slice(0, 7) &&
      top.size &&
      previous.top.size
    ) {
      const ids = new Set([...top, ...previous.top]);
      turnover.push({
        formation: date,
        value:
          [...ids].reduce(
            (sum, id) =>
              sum +
              Math.abs(
                (top.has(id) ? 1 / top.size : 0) -
                  (previous.top.has(id) ? 1 / previous.top.size : 0),
              ),
            0,
          ) / 2,
      });
    }
    previous = { date, top };
  }
  const buckets = quantiles.map((rows, i) => ({
      bucket: i + 1,
      ...summary(rows),
    })),
    topBottom = spreads(buckets.at(-1), buckets[0]);
  const spreadSummary = (values, rows) => {
    const dates = new Set(values.map((r) => r.formation));
    const contributing = rows.filter((r) => dates.has(r.formation));
    const companies = new Set(contributing.map((r) => r.companyId)).size;
    return {
      months: values.length,
      observations: contributing.length,
      companies,
      mean: mean(values.map((r) => r.value)),
      median: median(values.map((r) => r.value)),
      inference: hacMean(values, horizon, companies),
      panels: values,
    };
  };
  const regimes = Object.fromEntries(
    [
      "positive-rising",
      "positive-falling",
      "negative-rising",
      "negative-falling",
    ].map((k) => [k, summary(chosen.filter((r) => r.regime === k))]),
  );
  const componentStudy = componentKeys.map((k) => {
    const crows = chosen.filter((r) => finite(r.components[k]?.z));
    const reduced = chosen
      .map((r) => {
        const rest = componentKeys
          .filter((key) => key !== k)
          .map((key) => r.components[key]?.capped)
          .filter(finite);
        return {
          ...r,
          originalScore: r.score,
          score: rest.length >= 4 ? mean(rest) : null,
        };
      })
      .filter((r) => finite(r.score));
    const cs = [];
    for (const [date, group] of byDate) {
      const valid = group.filter((r) => finite(r.components[k]?.z));
      if (valid.length >= studySpec.minimumIcCompanies) {
        const ic = spearman(
          valid.map((r) => r.components[k].z),
          valid.map(value),
        );
        if (ic !== null) cs.push(ic);
      }
    }
    return {
      component: k,
      coverage: crows.length,
      meanIc: mean(cs),
      icMonths: cs.length,
      positive: summary(crows.filter((r) => r.components[k].z > 0)),
      negative: summary(crows.filter((r) => r.components[k].z < 0)),
      leaveOneOut: {
        minimumComponents: 4,
        coverage: reduced.length,
        matchedFull: summary(reduced),
        fullPositive: summary(reduced.filter((r) => r.originalScore > 0)),
        fullNegative: summary(reduced.filter((r) => r.originalScore < 0)),
        positive: summary(reduced.filter((r) => r.score > 0)),
        negative: summary(reduced.filter((r) => r.score < 0)),
      },
    };
  });
  const monthlyChanges = [];
  const lastByCompany = new Map();
  for (const r of [...candidateRows].sort((a, b) =>
    a.formation.localeCompare(b.formation),
  )) {
    const prev = lastByCompany.get(r.companyId);
    if (
      prev &&
      monthAnniversary(prev.formation, 1).slice(0, 7) ===
        r.formation.slice(0, 7)
    )
      monthlyChanges.push(Number(Math.sign(prev.score) !== Math.sign(r.score)));
    lastByCompany.set(r.companyId, r);
  }
  const formationGroups = [...candidateDates]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([formation, rows]) => ({
      formation,
      eligible: rows.length,
      complete: completeDates.has(formation),
      quintilesEligible:
        rows.length >= Math.max(studySpec.minimumQuintileCompanies, bins * 4),
    }));
  const companySensitivity = [...new Set(chosen.map((r) => r.companyId))].map(
    (companyId) => {
      const rows = chosen.filter((r) => r.companyId !== companyId),
        dates = new Map();
      for (const row of rows) {
        if (!dates.has(row.formation)) dates.set(row.formation, []);
        dates.get(row.formation).push(row);
      }
      const sign = [],
        tails = [],
        ic = [];
      for (const group of dates.values()) {
        const positive = group.filter((r) => r.score > 0).map(value),
          negative = group.filter((r) => r.score < 0).map(value);
        if (positive.length && negative.length)
          sign.push(mean(positive) - mean(negative));
        if (group.length >= 5) {
          const v = spearman(
            group.map((r) => r.score),
            group.map(value),
          );
          if (v !== null) ic.push(v);
        }
        if (group.length >= Math.max(20, bins * 4)) {
          const rank = ranks(group.map((r) => r.score)),
            q = group.map((r, i) =>
              Math.min(
                bins - 1,
                Math.floor(((rank[i] - 1) * bins) / group.length),
              ),
            );
          const low = group.filter((r, i) => q[i] === 0).map(value),
            high = group.filter((r, i) => q[i] === bins - 1).map(value);
          if (low.length && high.length) tails.push(mean(high) - mean(low));
        }
      }
      return {
        excludedCompanyId: companyId,
        excludedSymbol: chosen.find((r) => r.companyId === companyId).symbol,
        remainingCompanies: new Set(rows.map((r) => r.companyId)).size,
        signSpread: mean(sign),
        signMonths: sign.length,
        quintileSpread: mean(tails),
        quintileMonths: tails.length,
        meanIc: mean(ic),
      };
    },
  );
  const sectors = Object.fromEntries(
    [...new Set(chosen.map((r) => r.sector))].map((s) => [
      s,
      summary(chosen.filter((r) => r.sector === s)),
    ]),
  );
  return {
    model,
    horizon,
    basis,
    split,
    periodLabel: studySpec.periodLabels[split] ?? split,
    matched,
    bins,
    formationGroups,
    companySensitivity,
    coverage: {
      eligibleSignalObservations: all.length,
      matchedSignals: all.filter((r) => r.matched).length,
      outcomes: chosen.length,
      completeFormationDates: completeDates.size,
      incompleteFormationDates: candidateDates.size - completeDates.size,
      availableCaseOutcomes: candidateRows.filter((r) =>
        finite(r.returns[horizon]?.[basis]),
      ).length,
      unmatchedSignals: all.filter((r) => !r.matched).length,
      missingOutcomes: all.filter(
        (r) => (!matched || r.matched) && !finite(r.returns[horizon]?.[basis]),
      ).length,
    },
    overall: summary(chosen),
    positive,
    negative,
    positiveMinusNegative: spreadSummary(
      signSpreads,
      chosen.filter((r) => r.score !== 0),
    ),
    buckets,
    topMinusBottom: spreadSummary(topBottom, [
      ...quantiles[0],
      ...quantiles.at(-1),
    ]),
    quintileLimitation: !topBottom.length
      ? "Insufficient companies or tied ranks: at least " +
        Math.max(20, bins * 4) +
        " required"
      : null,
    regimes,
    components: componentStudy,
    sectors,
    ic: {
      mean: mean(ics.map((r) => r.value)),
      median: median(ics.map((r) => r.value)),
      positiveFraction: mean(ics.map((r) => Number(r.value > 0))),
      months: ics.length,
      inference: hacMean(
        ics,
        horizon,
        new Set(
          chosen
            .filter((r) => ics.some((ic) => ic.formation === r.formation))
            .map((r) => r.companyId),
        ).size,
      ),
      stabilitySD: ics.length
        ? Math.sqrt(
            mean(
              ics.map((r) => (r.value - mean(ics.map((x) => x.value))) ** 2),
            ),
          )
        : null,
      byYear: Object.fromEntries(
        [...new Set(ics.map((r) => r.formation.slice(0, 4)))].map((y) => [
          y,
          mean(
            ics.filter((r) => r.formation.startsWith(y)).map((r) => r.value),
          ),
        ]),
      ),
      panels: ics,
    },
    turnover: {
      topBucketMean: mean(turnover.map((r) => r.value)),
      classificationChangeRate: mean(monthlyChanges),
      classificationPairs: monthlyChanges.length,
      panels: turnover,
    },
    weighting:
      "Equal company observations within formation date; equal formation-date weight. Median = median of formation-date within-group medians. Percentiles describe pooled observations.",
  };
}
