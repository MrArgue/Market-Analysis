import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  groupNames,
  average,
  statistics,
  hacMean,
  movingBlock,
  adjustedP,
  quantile,
  compound,
} from "../src/portfolio-research.js";
const root = path.resolve(process.argv[2] ?? "../../outputs/technical-cagr"),
  csv = (rows, file) => {
    const keys = [...new Set(rows.flatMap(Object.keys))];
    fs.writeFileSync(
      file,
      [keys, ...rows.map((r) => keys.map((k) => r[k] ?? ""))]
        .map((r) =>
          r
            .map(
              (v) =>
                '"' +
                String(
                  typeof v === "object" ? JSON.stringify(v) : v,
                ).replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\n"),
    );
  },
  allHypotheses = [];
for (const [folder, cohort] of [
  ["results", "Unrestricted"],
  ["results-aligned", "Coverage-screened"],
]) {
  const dir = root + "/" + folder,
    r = JSON.parse(fs.readFileSync(dir + "/study-results.json"));
  r.cohort = cohort;
  r.analysisCodeHash = createHash("sha256")
    .update(
      fs.readFileSync(new URL("../src/portfolio-research.js", import.meta.url)),
    )
    .digest("hex");
  r.hypotheses = [];
  r.uncertainty = [];
  r.monthly = [];
  r.matchedTiming = [];
  r.matchedForward = [];
  r.strongWeak = [];
  const priorSummaries = r.summaries;
  const daily = {
    cc: JSON.parse(fs.readFileSync(dir + "/cc-daily.json")),
    oo: JSON.parse(fs.readFileSync(dir + "/oo-daily.json")),
  };
  for (const timing of ["cc", "oo"]) {
    const p = daily[timing];
    for (const rows of p)
      for (let i = 1; i < rows.length; i++)
        if (rows[i - 1].r === null) {
          rows[i].turnover = null;
          rows[i].stockTraded = null;
        }
    r.summaries = r.summaries.filter((x) => x.timing !== timing);
    for (let k = 0; k < 11; k++)
      for (const basis of ["market", "sector", "universe"])
        r.summaries.push({
          timing,
          group: groupNames[k],
          benchmark: basis,
          ...Object.fromEntries(
            Object.entries(
              priorSummaries.find(
                (x) =>
                  x.timing === timing &&
                  x.group === groupNames[k] &&
                  x.benchmark === basis,
              ) ?? {},
            ).filter(([key]) =>
              [
                "meanSignalDuration",
                "medianSignalDuration",
                "signalEpisodes",
              ].includes(key),
            ),
          ),
          ...statistics(p[k], "r", basis),
        });
    for (let k = 0; k < 11; k++) {
      const rows = p[k];
      for (const basis of ["market", "sector", "universe"]) {
        if (k !== 10 && basis === "universe")
          r.uncertainty.push({
            cohort,
            timing,
            group: groupNames[k],
            benchmark: basis,
            ...hacMean(
              rows.map((x) =>
                Number.isFinite(x.r) && Number.isFinite(x[basis])
                  ? x.r - x[basis]
                  : NaN,
              ),
              21,
            ),
          });
        let pw = 1,
          bw = 1,
          observed = 0;
        const monthly = new Map();
        for (let i = 0; i < rows.length; i++) {
          const x = rows[i];
          if (Number.isFinite(x.r) && Number.isFinite(x[basis])) {
            pw *= 1 + x.r;
            bw *= 1 + x[basis];
            observed++;
          }
          monthly.set(x.date.slice(0, 7), {
            cohort,
            timing,
            group: groupNames[k],
            basis,
            month: x.date.slice(0, 7),
            wealth: pw,
            benchmarkWealth: bw,
            relativeWealth: pw / bw,
            observedSessions: observed,
            totalSessions: i + 1,
            cumulativeMissing: i + 1 - observed,
          });
        }
        r.monthly.push(...monthly.values());
      }
      const matched = rows.filter((x) => x.date <= daily.oo[k].at(-1).date);
      r.matchedTiming.push({
        cohort,
        timing,
        group: groupNames[k],
        ...statistics(matched, "r", "sector"),
      });
      for (const f of r.forwards.filter((f) => f.group === groupNames[k])) {
        const lo = Date.parse(f.firstFormation),
          hi = Date.parse(f.lastFormation),
          end = rows.find((y) => y.date > f.lastFormation)?.date,
          matchedRows = rows.filter(
            (x) => Date.parse(x.date) > lo && x.date <= end,
          );
        r.matchedForward.push({
          cohort,
          timing,
          group: groupNames[k],
          horizon: f.horizon,
          forwardMean: f.meanAbsolute,
          forwardSectorExcess: f.meanSectorExcess,
          ...statistics(matchedRows, "r", "sector"),
        });
      }
    }
    const s = p[9],
      w = p[7],
      u = p[10],
      spread = s.map((x, i) =>
        Number.isFinite(x.r) && Number.isFinite(w[i].r) ? x.r - w[i].r : NaN,
      ),
      risk = w.map((x, i) =>
        Number.isFinite(x.r) && Number.isFinite(u[i].r)
          ? Math.min(x.r, 0) ** 2 - Math.min(u[i].r, 0) ** 2
          : NaN,
      ),
      test1 = hacMean(spread),
      test2 = hacMean(risk),
      holm = adjustedP([test1.p, test2.p, 1], "holm");
    for (const [i, values, h] of [
      [0, spread, "Strong minus weak daily arithmetic return"],
      [1, risk, "Weak minus all downside semivariance"],
    ]) {
      const t = i ? test2 : test1;
      r.hypotheses.push({
        cohort,
        timing,
        hypothesis: h,
        ...t,
        holmP: holm[i],
        blockCI: movingBlock(values, (a) => average(a.filter(Number.isFinite))),
        favorable: t.mean > 0,
      });
    }
    const valid = s
      .map((x, i) => ({ s: x, w: w[i] }))
      .filter((x) => Number.isFinite(x.s.r) && Number.isFinite(x.w.r));
    const years =
      (Date.parse(s.at(-1).exitDate) - Date.parse(s[0].entryDate)) /
      86400000 /
      365.25;
    const wealth = compound(
        valid.map((x) => (1 + x.s.r) / (1 + x.w.r) - 1),
      ).wealth,
      sectorWealth = compound(
        valid.map(
          (x) =>
            (1 + x.s.r) / (1 + x.s.sector) / ((1 + x.w.r) / (1 + x.w.sector)) -
            1,
        ),
      ).wealth;
    r.strongWeak.push({
      cohort,
      timing,
      observedDays: valid.length,
      missingDays: s.length - valid.length,
      annualArithmeticSpread: average(spread.filter(Number.isFinite)) * 252,
      relativeWealth: wealth,
      relativeCagr:
        valid.length === s.length ? wealth ** (1 / years) - 1 : null,
      sectorRelativeWealth: sectorWealth,
      sectorRelativeCagr:
        valid.length === s.length ? sectorWealth ** (1 / years) - 1 : null,
      sectorNeutralDailyTest: hacMean(
        valid.map((x) => x.s.r - x.s.sector - (x.w.r - x.w.sector)),
      ),
    });
  }
  const spy = JSON.parse(
      fs.readFileSync(root + "/returns/SPY.json"),
    ).rows.filter((x) => x[0] <= "2026-11-20"),
    regime = new Map();
  for (let i = 200; i < spy.length; i++)
    regime.set(
      spy[i][0],
      spy[i - 1][4] > average(spy.slice(i - 200, i).map((x) => x[4]))
        ? "above"
        : "below",
    );
  r.subperiods = [];
  for (const timing of ["cc", "oo"])
    for (let k = 0; k < 11; k++) {
      const rows = daily[timing][k];
      for (const [period, lo, hi] of [
        ["2016-2019", "2016", "2019-12-31"],
        ["2020-2022", "2020", "2022-12-31"],
        ["2023-2026", "2023", "2026-11-20"],
        ["All Sectors Available 2019+", "2019-01-02", "2026-11-20"],
        ...Array.from({ length: 11 }, (_, i) => [
          String(2016 + i),
          String(2016 + i),
          String(2016 + i) + "-12-31",
        ]),
      ]) {
        const part = rows.filter((x) => x.date >= lo && x.date <= hi);
        if (part.length)
          r.subperiods.push({
            cohort,
            timing,
            group: groupNames[k],
            period,
            ...statistics(part, "r", "sector"),
          });
      }
      for (const value of ["above", "below"]) {
        const part = rows.filter((x) => regime.get(x.date) === value);
        if (part.length)
          r.subperiods.push({
            cohort,
            timing,
            group: groupNames[k],
            period: "Prior SPY " + value + " 200DMA",
            ...statistics(part, "r", "sector"),
            fullPeriodCagr: null,
            relativeCagr: null,
            note: "Noncontiguous regime, conditional annualized only.",
          });
      }
    }
  csv(r.subperiods, dir + "/annual-subperiod-regimes.csv");
  const q = adjustedP(
    r.uncertainty.map((x) => x.p),
    "bh",
  );
  r.uncertainty.forEach((x, i) => (x.bhQ = q[i]));
  r.legacyEpisodes = [];
  const included = new Set(
      fs
        .readFileSync(dir + "/coverage.csv", "utf8")
        .split("\n")
        .slice(1)
        .filter((line) => line.endsWith(',""'))
        .map((line) => line.split(",")[0].replaceAll('"', "")),
    ),
    buckets = Array.from({ length: 3 }, () =>
      Array.from({ length: 9 }, () => ({ r: [], s: [] })),
    );
  for (const file of fs.readdirSync(root + "/computed")) {
    const x = JSON.parse(fs.readFileSync(root + "/computed/" + file));
    if (!included.has(x.symbol) || !x.samples) continue;
    for (const [date, score, state, episode, values] of x.samples) {
      if (date < "2016-05-31" || state === null || !episode) continue;
      for (let h = 0; h < 3; h++) {
        const [px, ps] = values[h];
        if (px !== null) {
          buckets[h][state].r.push(px);
          buckets[h][state].s.push(px - ps);
        }
      }
    }
  }
  for (let h = 0; h < 3; h++)
    for (let k = 0; k < 9; k++) {
      const b = buckets[h][k];
      r.legacyEpisodes.push({
        cohort,
        horizon: [21, 63, 126][h],
        cell: k,
        mode: "episodes",
        n: b.r.length,
        meanAbsolute: average(b.r),
        medianAbsolute: quantile(b.r, 0.5),
        meanSectorExcess: average(b.s),
        medianSectorExcess: quantile(b.s, 0.5),
      });
    }
  csv(r.summaries, dir + "/portfolio-summary.csv");
  csv(
    ["cc", "oo"].flatMap((timing) =>
      daily[timing].flatMap((rows, k) =>
        rows.map((x) => ({ cohort, timing, group: groupNames[k], ...x })),
      ),
    ),
    dir + "/daily-portfolios.csv",
  );
  csv(r.monthly, dir + "/monthly-wealth.csv");
  csv(r.hypotheses, dir + "/hypotheses.csv");
  csv(r.uncertainty, dir + "/uncertainty.csv");
  csv(r.strongWeak, dir + "/strong-minus-weak.csv");
  csv(r.matchedTiming, dir + "/matched-timing.csv");
  csv(r.matchedForward, dir + "/matched-forward-daily.csv");
  csv(r.legacyEpisodes, dir + "/legacy-episodes.csv");
  fs.writeFileSync(dir + "/study-results.json", JSON.stringify(r));
  allHypotheses.push(...r.hypotheses);
}
const corrected = adjustedP(
  [...allHypotheses.map((x) => x.p), 1, 1, 1, 1],
  "holm",
);
allHypotheses.forEach((x, i) => (x.crossCohortTimingHolmP = corrected[i]));
csv(allHypotheses, root + "/hypotheses-cross-cohort.csv");
console.log(
  JSON.stringify(
    allHypotheses.map((x) => ({
      cohort: x.cohort,
      timing: x.timing,
      hypothesis: x.hypothesis,
      mean: x.mean,
      p: x.p,
      holm: x.holmP,
      expandedHolm: x.crossCohortTimingHolmP,
      ci: x.blockCI,
    })),
    null,
    2,
  ),
);
