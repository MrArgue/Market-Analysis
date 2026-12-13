// Additional descriptive outputs from saved scores and prices; no provider/database access.
import fs from "node:fs";
import path from "node:path";
import {
  signalState,
  classifySignals,
} from "../src/signal-portfolio-research.js";
import { sectorProxy } from "../src/monitor-math.js";
import { monthAnniversary, spearman } from "../src/fundamental-study-math.js";
import {
  average,
  quantile,
  hacMean,
  adjustedP,
} from "../src/portfolio-research.js";
const root = path.resolve("../../outputs/fumo-full"),
  pd = path.resolve("../../outputs/technical-cagr/returns"),
  read = (p) => JSON.parse(fs.readFileSync(p)),
  csv = (file, rows) => {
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
const market = read(pd + "/SPY.json").rows.map((r) => r[0]),
  cutoff = "2026-11-20",
  calendar = market.filter((d) => d <= cutoff),
  prices = new Map();
for (const p of fs.readdirSync(pd)) {
  const r = read(pd + "/" + p);
  prices.set(
    p.slice(0, -5),
    new Map(r.rows.map((r) => [r[0], { open: r[1], close: r[4] }])),
  );
}
const stocks = fs
    .readdirSync(root + "/signals")
    .map((p) => read(root + "/signals/" + p)),
  formations = [];
for (let i = 0; i < calendar.length - 1; i++)
  if (
    calendar[i] >= "2016-06-01" &&
    calendar[i].slice(0, 7) !== calendar[i + 1].slice(0, 7)
  )
    formations.push(i);
const ic = [],
  changes = [],
  duration = [],
  counts = [];
for (const model of "ABCDEF") {
  for (const cohort of ["model-specific", "all-six-matched"])
    for (const i of formations) {
      const date = calendar[i],
        entries = [];
      for (const c of stocks) {
        const state = signalState(c.signals[model], date),
          proxy = sectorProxy(c.sector);
        if (
          !state ||
          !prices.get(c.symbol)?.get(date) ||
          !prices.get(proxy)?.get(date)
        )
          continue;
        if (
          cohort === "all-six-matched" &&
          [..."ABCDEF"].some((m) => !signalState(c.signals[m], date))
        )
          continue;
        entries.push({ symbol: c.symbol, state, proxy });
      }
      const groups = classifySignals(entries);
      counts.push({
        model,
        cohort,
        date,
        companies: entries.length,
        comparable: entries.filter((e) => Number.isFinite(e.state.delta))
          .length,
        ...Object.fromEntries(
          Object.entries(groups).map(([g, s]) => [g, s.length]),
        ),
      });
      for (const h of [1, 3, 6, 12]) {
        const target = monthAnniversary(calendar[i + 1], h),
          j = calendar.findIndex((d) => d >= target);
        if (j < 0) continue;
        const rows = [];
        for (const e of entries) {
          const s = prices.get(e.symbol),
            b = prices.get(e.proxy),
            dates = calendar.slice(i + 1, j + 1);
          if (!dates.every((d) => s?.get(d)?.open > 0 && b?.get(d)?.open > 0))
            continue;
          rows.push({
            score: e.state.score,
            delta: e.state.delta,
            r: s.get(calendar[j]).open / s.get(calendar[i + 1]).open - 1,
            sector:
              s.get(calendar[j]).open / s.get(calendar[i + 1]).open -
              b.get(calendar[j]).open / b.get(calendar[i + 1]).open,
          });
        }
        for (const basis of ["absolute", "sector"])
          for (const variable of ["score", "delta"]) {
            const a = rows.filter((r) => Number.isFinite(r[variable])),
              values = a.map((r) => (basis === "absolute" ? r.r : r.sector));
            ic.push({
              model,
              cohort,
              date,
              horizon: h,
              basis,
              variable,
              formed: entries.length,
              observed: a.length,
              rankIC:
                a.length >= 20
                  ? spearman(
                      a.map((r) => r[variable]),
                      values,
                    )
                  : null,
              suppressed: a.length < 20,
              meanChange: average(
                a.map((r) => r.delta).filter(Number.isFinite),
              ),
              medianChange: quantile(
                a.map((r) => r.delta).filter(Number.isFinite),
                0.5,
              ),
            });
          }
      }
    }
  const runs = new Map();
  for (const c of stocks) {
    let last = null,
      length = 0;
    const finish = () => {
      if (last && length) {
        if (!runs.has(last)) runs.set(last, []);
        runs.get(last).push(length);
      }
    };
    for (const d of calendar.filter((d) => d >= "2016-06-01")) {
      const state = signalState(c.signals[model], d),
        available = prices.get(c.symbol)?.has(d),
        label =
          state && available
            ? [
                state.level,
                state.direction,
                state.quadrant ?? "No Quadrant",
              ].join("|")
            : null;
      if (label === last) length++;
      else {
        finish();
        last = label;
        length = 1;
      }
    }
    finish();
  }
  for (const [classification, a] of runs)
    duration.push({
      model,
      classification,
      episodes: a.length,
      meanSessions: average(a),
      medianSessions: quantile(a, 0.5),
      p95Sessions: quantile(a, 0.95),
      rightCensoredAtCutoff: true,
      leftCensoredAtStudyStart: true,
    });
  console.log("Descriptive " + model);
}
csv("formation-group-counts.csv", counts);
csv("score-change-rank-ic.csv", ic);
csv("signal-duration.csv", duration);
const summary = [];
for (const model of "ABCDEF")
  for (const cohort of ["model-specific", "all-six-matched"])
    for (const variable of ["score", "delta"])
      for (const basis of ["absolute", "sector"])
        for (const h of [1, 3, 6, 12]) {
          const a = ic.filter(
            (r) =>
              r.model === model &&
              r.cohort === cohort &&
              r.variable === variable &&
              r.basis === basis &&
              r.horizon === h,
          );
          summary.push({
            model,
            cohort,
            variable,
            basis,
            horizon: h,
            ...hacMean(
              a.map((r) => r.rankIC),
              Math.max(12, h - 1),
            ),
          });
        }
const q = adjustedP(
  summary.map((r) => r.p),
  "bh",
);
summary.forEach((r, i) => (r.exploratoryBH = q[i]));
csv("rank-ic-summary.csv", summary);
