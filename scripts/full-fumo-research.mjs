// Offline research: no HTTP, D1 writes, provider credentials or scheduling.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  modelSignals,
  modelComparisons,
  returnOutcomes,
  monthAnniversary,
  spearman,
} from "../src/fundamental-study-math.js";
import { studySpec } from "../src/fundamental-study-spec.js";
import { sectorProxy } from "../src/monitor-math.js";
import { researchIdentity } from "../src/fundamental-study-identities.js";
import {
  average,
  quantile,
  statistics,
  hacMean,
  movingBlock,
  adjustedP,
} from "../src/portfolio-research.js";
import {
  signalState,
  signalGroups,
  classifySignals,
  weightedSignalDay,
  realizedBeta,
} from "../src/signal-portfolio-research.js";
const root = path.resolve("../../outputs/fumo-full"),
  priceDir = path.resolve("../../outputs/technical-cagr/returns"),
  cutoff = "2026-11-20",
  start = "2016-06-01";
const read = (p) => JSON.parse(fs.readFileSync(p)),
  hash = (x) => createHash("sha256").update(x).digest("hex"),
  plan = read(root + "/analysis-plan.json");
const csv = (file, rows) => {
  const cols = [...new Set(rows.flatMap(Object.keys))],
    q = (x) =>
      '"' +
      String(
        x == null ? "" : typeof x === "object" ? JSON.stringify(x) : x,
      ).replaceAll('"', '""') +
      '"';
  fs.writeFileSync(
    root + "/" + file,
    [
      cols.map(q).join(","),
      ...rows.map((r) => cols.map((k) => q(r[k])).join(",")),
    ].join("\r\n"),
  );
};
const definitionFiles = [
  "src/fundamental-math.js",
  "src/fundamental-methodology.js",
  "src/fundamental-study-math.js",
  "src/fundamental-study-spec.js",
  "src/portfolio-research.js",
  "src/signal-portfolio-research.js",
  "scripts/full-fumo-research.mjs",
  "scripts/full-fumo-descriptive.mjs",
];
const definitionDigest = hash(
    definitionFiles.map((p) => hash(fs.readFileSync(p))).join("|") +
      hash(fs.readFileSync(root + "/analysis-plan.json")) +
      hash(fs.readFileSync(root + "/input-manifest-private.json")),
  ),
  guardFile = root + "/checkpoint-definition.json";
if (fs.existsSync(guardFile) && read(guardFile).digest !== definitionDigest)
  throw Error(
    "Frozen checkpoint definitions differ; preserve results and create a separately reviewed study version.",
  );
fs.writeFileSync(
  guardFile,
  JSON.stringify({ digest: definitionDigest, files: definitionFiles }),
);
if (process.argv.includes("--verify-only")) {
  console.log(
    "Frozen definitions verified; no scores or portfolios recalculated",
  );
  process.exit(0);
}
const inputs = read(root + "/financial-input-private.json"),
  manifest = read(root + "/input-manifest-private.json"),
  coverage = [];
let stocks = [];
for (const meta of inputs) {
  const c = read(meta.file);
  let identity;
  try {
    identity = researchIdentity(c.symbol, [
      c.companyId,
      ...c.statements.map((r) => r.payload.cik).filter(Boolean),
    ]);
  } catch (e) {
    coverage.push({
      symbol: c.symbol,
      sector: c.sector,
      reason: "unverified issuer mapping; excluded",
      detail: e.message,
    });
    continue;
  }
  const key = hash(JSON.stringify(c) + manifest.modelHash + manifest.mathHash),
    file = root + "/signals/" + c.symbol + ".json";
  let cached = fs.existsSync(file) ? read(file) : null;
  if (cached?.hash !== key) {
    const signals = modelSignals(c.statements, {
      financial: c.sector === "Financials",
    });
    cached = {
      hash: key,
      symbol: c.symbol,
      companyId: identity.companyId,
      sector: c.sector,
      signals: Object.fromEntries(
        Object.entries(signals).map(([m, rows]) => [
          m,
          rows.map((r) => ({
            score: r.score,
            fiscalQuarter: r.fiscalQuarter,
            periodEnd: r.periodEnd,
            available: r.available,
            eligibleSession: r.eligibleSession,
            validComponents: r.validComponents,
            componentZ: Object.fromEntries(
              Object.entries(r.components).map(([k, v]) => [k, v.z]),
            ),
          })),
        ]),
      ),
    };
    fs.writeFileSync(file, JSON.stringify(cached));
  }
  const cov = {
    symbol: c.symbol,
    sector: c.sector,
    sourceRecords: c.statements.length,
    financialExcluded: c.sector === "Financials",
    priceAvailable: fs.existsSync(priceDir + "/" + c.symbol + ".json"),
  };
  for (const m of studySpec.models) {
    const r = cached.signals[m.id].filter(
      (r) => r.available && r.available <= cutoff,
    );
    cov[m.id + "ValidQuarters"] = r.filter((r) =>
      Number.isFinite(r.score),
    ).length;
    cov[m.id + "FirstAvailable"] = r.find((r) =>
      Number.isFinite(r.score),
    )?.available;
    cov[m.id + "LastAvailable"] = r.findLast((r) =>
      Number.isFinite(r.score),
    )?.available;
  }
  coverage.push(cov);
  stocks.push(cached);
  if (stocks.length % 50 === 0)
    console.log("Signals " + stocks.length + "/" + inputs.length);
}
csv("company-model-coverage.csv", coverage);
fs.writeFileSync(
  root + "/model-correlations.json",
  JSON.stringify(modelComparisons(stocks)),
);
const prices = new Map();
for (const p of fs.readdirSync(priceDir)) {
  const d = read(priceDir + "/" + p);
  if (d.basis !== "verified-split-and-dividend-adjusted")
    throw Error("Unverified basis");
  prices.set(
    p.slice(0, -5),
    d.rows
      .filter((r) => r[0] <= cutoff)
      .map((r) => ({ date: r[0], open: r[1], close: r[4] })),
  );
}
const market = prices.get("SPY"),
  calendar = market.map((r) => r.date),
  dateIndex = new Map(calendar.map((d, i) => [d, i])),
  first = calendar.findIndex((d) => d >= start),
  last = calendar.length - 2;
const arrays = new Map(
  [...prices].map(([s, rows]) => {
    const opens = new Float64Array(calendar.length).fill(NaN),
      closes = new Float64Array(calendar.length).fill(NaN);
    for (const r of rows) {
      const i = dateIndex.get(r.date);
      if (i !== undefined) {
        opens[i] = r.open;
        closes[i] = r.close;
      }
    }
    return [s, { opens, closes, by: new Map(rows.map((r) => [r.date, r])) }];
  }),
);
const ret = (s, i, j = i + 1) => {
  const p = arrays.get(s)?.opens;
  return p && p[i] > 0 && p[j] > 0 ? p[j] / p[i] - 1 : NaN;
};
const timelines = stocks.map((c) => {
  const timelines = {};
  for (const m of studySpec.models) {
    const rows = c.signals[m.id],
      a = [],
      changeDates = new Set(rows.map((r) => r.available).filter(Boolean)),
      available = rows
        .map((r) => r.available)
        .filter(Boolean)
        .sort();
    let state = null,
      prev = "";
    for (const d of calendar) {
      if (
        !prev ||
        available.some((x) => x > prev && x <= d) ||
        (state && Date.parse(d) - Date.parse(state.available) > 180 * 86400000)
      )
        state = signalState(rows, d, 180);
      a.push(state);
      prev = d;
    }
    timelines[m.id] = a;
  }
  return { ...c, timelines, proxy: sectorProxy(c.sector) };
});
const freeze = {
  ...manifest,
  planHash: hash(fs.readFileSync(root + "/analysis-plan.json")),
  signalHashes: stocks.map((s) => ({ symbol: s.symbol, hash: s.hash })),
  engineHash: hash(fs.readFileSync("src/signal-portfolio-research.js")),
  createdAt: new Date().toISOString(),
};
fs.writeFileSync(
  root + "/research-freeze-private.json",
  JSON.stringify(freeze),
);
const pairs = [
    ["Positive", "Negative"],
    ["Rising", "Falling"],
    ["Q2", "Q4"],
    ["Q1", "Q3"],
  ],
  allSummary = [],
  allHyp = [],
  allForward = [],
  allTransitions = [],
  allAnnual = [],
  allMonthly = [],
  allSectors = [],
  formations = [];
for (let i = first; i <= last; i++)
  if (calendar[i - 1].slice(0, 7) !== calendar[i].slice(0, 7))
    formations.push(i - 1);
function outcome(symbol, proxy, i, h) {
  const entry = i + 1,
    target = monthAnniversary(calendar[entry], h),
    exit = calendar.findIndex((d) => d >= target);
  if (
    exit < 0 ||
    exit > calendar.length - 1 ||
    Date.parse(calendar[exit]) - Date.parse(target) > 7 * 86400000
  )
    return null;
  for (let j = entry; j <= exit; j++)
    if (
      !Number.isFinite(arrays.get(symbol)?.opens[j]) ||
      !Number.isFinite(arrays.get(proxy)?.opens[j])
    )
      return null;
  return {
    r: ret(symbol, entry, exit),
    sector: ret(proxy, entry, exit),
    market: ret("SPY", entry, exit),
  };
}
const commonAt = (c, i) => studySpec.models.every((m) => c.timelines[m.id][i]);
const entriesAt = (model, i, matched) =>
  timelines
    .filter(
      (c) =>
        c.timelines[model][i] &&
        (!matched || commonAt(c, i)) &&
        Number.isFinite(arrays.get(c.symbol)?.closes[i]) &&
        Number.isFinite(arrays.get(c.proxy)?.closes[i]),
    )
    .map((c) => ({
      symbol: c.symbol,
      state: c.timelines[model][i],
      proxy: c.proxy,
      sector: c.sector,
    }));
for (const m of studySpec.models)
  for (const cohort of ["model-specific", "all-six-matched"]) {
    const checkpoint = root + "/checkpoints/" + m.id + "-" + cohort + ".json";
    if (fs.existsSync(checkpoint)) {
      const r = read(checkpoint);
      allSummary.push(...r.summary);
      allHyp.push(...r.hypotheses);
      allForward.push(...r.forward);
      allTransitions.push(...r.transitions);
      allAnnual.push(...r.annual);
      allMonthly.push(...r.monthly);
      allSectors.push(...r.sectors);
      continue;
    }
    console.log("Portfolios " + m.id + " " + cohort);
    const matched = cohort === "all-six-matched",
      summary = [],
      hypotheses = [],
      forward = [],
      transitions = [],
      annual = [],
      monthly = [],
      sectors = [],
      rebals = ["daily", "monthly", "report-driven"];
    const dailyGroups = [],
      dailyEntries = [],
      dailyReturns = [];
    for (let i = first; i <= last; i++) {
      const entries = entriesAt(m.id, i - 1, matched),
        groups = classifySignals(entries),
        rets = new Map(
          entries.map((e) => [
            e.symbol,
            { r: ret(e.symbol, i), sector: ret(e.proxy, i) },
          ]),
        );
      dailyEntries.push(entries);
      dailyGroups.push(groups);
      dailyReturns.push(rets);
    }
    for (const rebalance of rebals) {
      const series = Object.fromEntries(signalGroups.map((g) => [g, []])),
        weights = Object.fromEntries(signalGroups.map((g) => [g, new Map()])),
        members = Object.fromEntries(signalGroups.map((g) => [g, ""]));
      for (let k = 0; k < dailyGroups.length; k++) {
        const i = first + k,
          groups = dailyGroups[k],
          rets = dailyReturns[k];
        for (const symbol of new Set(
          Object.values(weights).flatMap((w) => (w ? [...w.keys()] : [])),
        ))
          if (!rets.has(symbol)) {
            const c = timelines.find((c) => c.symbol === symbol);
            rets.set(symbol, { r: ret(symbol, i), sector: ret(c.proxy, i) });
          }
        const day = {};
        for (const g of signalGroups) {
          const target = groups[g],
            fingerprint = [...target].sort().join("|"),
            rebal =
              k === 0 ||
              rebalance === "daily" ||
              (rebalance === "monthly" &&
                calendar[i].slice(0, 7) !== calendar[i - 1].slice(0, 7)) ||
              (rebalance === "report-driven" && fingerprint !== members[g]);
          const d = weightedSignalDay(weights[g], target, rets, {
            rebalanceNow: rebal,
          });
          weights[g] = d.next;
          members[g] = fingerprint;
          day[g] = {
            date: calendar[i],
            entryDate: calendar[i],
            exitDate: calendar[i + 1],
            ...d,
            next: undefined,
            market: ret("SPY", i),
          };
        }
        for (const g of signalGroups) {
          day[g].universe = day.All.r;
          series[g].push(day[g]);
        }
      }
      for (const g of signalGroups) {
        const rows = series[g],
          base = { model: m.id, cohort, rebalance, group: g },
          membershipDays = dailyGroups.map((x) => x[g].length);
        for (const benchmark of ["market", "sector", "universe"]) {
          const stat = statistics(rows, "r", benchmark);
          if (rows.some((r) => r.stockTraded === null))
            for (const k of ["cost10bps", "cost25bps", "cost50bps"])
              stat[k] = null;
          summary.push({
            ...base,
            benchmark,
            beta: realizedBeta(rows),
            formationMinimum: Math.min(...membershipDays),
            ...stat,
          });
        }
        for (const period of [
          ...new Set(rows.map((r) => r.date.slice(0, 4))),
          "2016-2020",
          "2021-2025",
          "2026",
        ]) {
          const subset = rows.filter((r) =>
            period.length === 4
              ? r.date.startsWith(period)
              : r.date >= period.slice(0, 4) &&
                r.date <= Number(period.slice(-4)) + 1 + "-01-01",
          );
          annual.push({
            ...base,
            period,
            beta: realizedBeta(subset),
            ...statistics(subset, "r", "sector"),
          });
        }
        for (const regime of ["above", "below"]) {
          const subset = rows.filter((r, k) => {
            const i = first + k;
            if (i < 200) return false;
            const mean = average(market.slice(i - 200, i).map((r) => r.close));
            return regime === "above"
              ? market[i - 1].close >= mean
              : market[i - 1].close < mean;
          });
          const stat = statistics(subset, "r", "sector");
          stat.fullPeriodCagr = null;
          stat.relativeCagr = null;
          annual.push({
            ...base,
            period: "SPY " + regime + " prior200DMA",
            ...stat,
          });
        }
        for (const basis of ["market", "sector", "universe"]) {
          let w = 1,
            b = 1,
            missing = 0;
          for (let k = 0; k < rows.length; k++) {
            const r = rows[k];
            if (Number.isFinite(r.r) && Number.isFinite(r[basis])) {
              w *= 1 + r.r;
              b *= 1 + r[basis];
            } else missing++;
            if (
              k === rows.length - 1 ||
              rows[k + 1].date.slice(0, 7) !== r.date.slice(0, 7)
            )
              monthly.push({
                ...base,
                basis,
                date: r.exitDate,
                wealth: w,
                benchmarkWealth: b,
                relativeWealth: w / b,
                cumulativeMissing: missing,
                label: missing
                  ? "paired observed-session chain; not full calendar"
                  : "complete through date",
              });
          }
        }
      }
      if (rebalance === "daily") {
        for (const [a, b] of pairs)
          for (const basis of ["absolute", "sector", "universe"]) {
            const vals = series[a].map((r, i) => {
                const other = series[b][i];
                if (!Number.isFinite(r.r) || !Number.isFinite(other.r))
                  return null;
                const ra =
                    basis === "absolute"
                      ? r.r
                      : Number.isFinite(r[basis])
                        ? r.r - r[basis]
                        : null,
                  rb =
                    basis === "absolute"
                      ? other.r
                      : Number.isFinite(other[basis])
                        ? other.r - other[basis]
                        : null;
                return Number.isFinite(ra) && Number.isFinite(rb)
                  ? ra - rb
                  : null;
              }),
              stats = hacMean(vals, 21);
            hypotheses.push({
              model: m.id,
              cohort,
              hypothesis: a + " minus " + b,
              basis,
              ...stats,
              blockCI: movingBlock(
                vals,
                (x) => average(x.filter(Number.isFinite)),
                { block: 63, trials: 500 },
              ),
            });
          }
        csv(
          "daily-" + m.id + "-" + cohort + ".csv",
          Object.entries(series).flatMap(([group, rows]) =>
            rows.map((r) => ({ group, ...r })),
          ),
        );
      }
    }
    const buckets = new Map(),
      events = new Map(),
      sectorBuckets = new Map();
    function add(map, key, value) {
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(value);
    }
    for (const i of formations) {
      const entries = entriesAt(m.id, i, matched),
        groups = classifySignals(entries),
        outs = new Map(
          entries.map((e) => [
            e.symbol,
            Object.fromEntries(
              [1, 3, 6, 12].map((h) => [h, outcome(e.symbol, e.proxy, i, h)]),
            ),
          ]),
        );
      for (const h of [1, 3, 6, 12]) {
        const valid = entries.map((e) => outs.get(e.symbol)[h]).filter(Boolean),
          universe =
            valid.length === entries.length
              ? average(valid.map((o) => o.r))
              : null;
        for (const g of signalGroups) {
          const symbols = groups[g],
            observed = symbols.map((s) => outs.get(s)?.[h]).filter(Boolean);
          for (const basis of ["absolute", "sector", "universe"]) {
            const values = observed
              .map((o) =>
                basis === "absolute"
                  ? o.r
                  : basis === "sector"
                    ? o.r - o.sector
                    : Number.isFinite(universe)
                      ? o.r - universe
                      : null,
              )
              .filter(Number.isFinite);
            add(buckets, g + "|" + h + "|" + basis, {
              date: calendar[i],
              n: symbols.length,
              valid: values.length,
              missing: symbols.length - values.length,
              values,
              mean:
                values.length === symbols.length && values.length
                  ? average(values)
                  : null,
            });
          }
        }
        for (const sector of new Set(entries.map((e) => e.sector))) {
          for (const g of [
            "Positive",
            "Negative",
            "Rising",
            "Falling",
            "Q1",
            "Q2",
            "Q3",
            "Q4",
          ]) {
            const selected = entries.filter(
                (e) => e.sector === sector && groups[g].includes(e.symbol),
              ),
              os = selected.map((e) => outs.get(e.symbol)[h]);
            add(sectorBuckets, sector + "|" + g + "|" + h, {
              date: calendar[i],
              n: selected.length,
              mean:
                selected.length && os.every(Boolean)
                  ? average(os.map((o) => o.r - o.sector))
                  : null,
            });
          }
        }
      }
    }
    for (const [key, rows] of buckets) {
      const [group, horizon, basis] = key.split("|"),
        complete = rows.filter((r) => Number.isFinite(r.mean)),
        values = rows.flatMap((r) => r.values);
      forward.push({
        model: m.id,
        cohort,
        group,
        horizon: +horizon,
        basis,
        formed: rows.reduce((s, r) => s + r.n, 0),
        observed: values.length,
        missing: rows.reduce((s, r) => s + r.missing, 0),
        formationDates: rows.length,
        completeDates: complete.length,
        meanDateReturn: average(complete.map((r) => r.mean)),
        meanStockReturn: average(values),
        median: quantile(values, 0.5),
        p05: quantile(values, 0.05),
        p95: quantile(values, 0.95),
        hitRate: average(values.map((v) => Number(v > 0))),
        ...Object.fromEntries(
          Object.entries(
            hacMean(
              rows.map((r) => r.mean),
              Math.max(12, +horizon - 1),
            ),
          ).map(([k, v]) => ["hac_" + k, v]),
        ),
      });
    }
    for (const [key, rows] of sectorBuckets) {
      const [sector, group, horizon] = key.split("|");
      sectors.push({
        model: m.id,
        cohort,
        sector,
        group,
        horizon: +horizon,
        dates: rows.filter((r) => Number.isFinite(r.mean)).length,
        meanSectorExcess: average(
          rows.map((r) => r.mean).filter(Number.isFinite),
        ),
        minimumCount: Math.min(...rows.map((r) => r.n)),
      });
    }
    const priorQuadrant = new Map();
    for (let k = 0; k < dailyEntries.length; k++) {
      const i = first + k;
      for (const e of dailyEntries[k]) {
        const key = e.symbol,
          prev = priorQuadrant.get(key);
        if (prev?.quarter !== e.state.quarter) {
          if (
            prev?.quadrant &&
            e.state.quadrant &&
            e.state.quarter === prev.quarter + 1 &&
            prev.quadrant !== e.state.quadrant
          ) {
            const j = i + 63,
              absolute = j < calendar.length ? ret(e.symbol, i, j) : NaN,
              sector = j < calendar.length ? ret(e.proxy, i, j) : NaN,
              full =
                j < calendar.length &&
                Array.from(
                  { length: 64 },
                  (_, n) =>
                    Number.isFinite(arrays.get(e.symbol)?.opens[i + n]) &&
                    Number.isFinite(arrays.get(e.proxy)?.opens[i + n]),
                ).every(Boolean);
            add(events, prev.quadrant + " to " + e.state.quadrant, {
              date: calendar[i],
              symbol: e.symbol,
              r: full ? absolute : null,
              sectorExcess: full ? absolute - sector : null,
            });
          }
          priorQuadrant.set(key, e.state);
        }
      }
    }
    for (const [transition, rows] of events) {
      const byDate = new Map();
      for (const r of rows) add(byDate, r.date, r);
      const dates = [...byDate].map(([date, rs]) => ({
        date,
        r: rs.every((r) => Number.isFinite(r.sectorExcess))
          ? average(rs.map((r) => r.sectorExcess))
          : null,
      }));
      transitions.push({
        model: m.id,
        cohort,
        transition,
        holdingSessions: 63,
        events: rows.length,
        observed: rows.filter((r) => Number.isFinite(r.r)).length,
        companies: new Set(rows.map((r) => r.symbol)).size,
        meanAbsolute: average(rows.map((r) => r.r).filter(Number.isFinite)),
        meanSectorExcess: average(
          rows.map((r) => r.sectorExcess).filter(Number.isFinite),
        ),
        ...Object.fromEntries(
          Object.entries(
            hacMean(
              calendar
                .slice(first, last + 1)
                .map((d) => dates.find((r) => r.date === d)?.r ?? null),
              63,
            ),
          ).map(([k, v]) => ["hac_" + k, v]),
        ),
      });
    }
    const result = {
      summary,
      hypotheses,
      forward,
      transitions,
      annual,
      monthly,
      sectors,
    };
    fs.writeFileSync(checkpoint, JSON.stringify(result));
    allSummary.push(...summary);
    allHyp.push(...hypotheses);
    allForward.push(...forward);
    allTransitions.push(...transitions);
    allAnnual.push(...annual);
    allMonthly.push(...monthly);
    allSectors.push(...sectors);
    console.log("Checkpoint " + m.id + " " + cohort);
  }
const holm = adjustedP(
  allHyp.map((r) => r.p),
  "holm",
);
allHyp.forEach((r, i) => (r.holmP = holm[i]));
csv("portfolio-summary.csv", allSummary);
csv("primary-hypotheses.csv", allHyp);
csv("forward-returns.csv", allForward);
csv("quadrant-transitions.csv", allTransitions);
csv("annual-subperiod-regimes.csv", allAnnual);
csv("monthly-wealth.csv", allMonthly);
csv("sector-forward-returns.csv", allSectors);
fs.writeFileSync(
  root + "/study-results.json",
  JSON.stringify({
    plan,
    coverage,
    summary: allSummary,
    hypotheses: allHyp,
    forward: allForward,
    transitions: allTransitions,
    annual: allAnnual,
    sectors: allSectors,
  }),
);
console.log(
  JSON.stringify({
    completed: true,
    companies: inputs.length,
    scoredCompanies: stocks.length,
    portfolioRows: allSummary.length,
    primaryTests: allHyp.length,
    peakRSS: process.resourceUsage().maxRSS,
    cpu: process.cpuUsage(),
    providerCalls: 0,
  }),
);
