import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { calculate, defaults } from "../src/technical.js";
import { researchState, forwardResearch } from "../src/forward-returns.js";
import { sectorProxy } from "../src/monitor-math.js";
import { milestoneFullManifest } from "../src/ingestion-milestones.js";
import {
  validateKnownListingHistory,
  validateAdjustedRows,
} from "../src/price-quarantine.js";
import {
  groupNames,
  groupsFor,
  average,
  quantile,
  statistics,
  hacMean,
  movingBlock,
  adjustedP,
  constructPortfolios,
} from "../src/portfolio-research.js";
const screened = process.argv.includes("--screened");
const dir = path.resolve(process.argv[2] ?? "../../outputs/technical-cagr"),
  resultDir = dir + (screened ? "/results-aligned" : "/results"),
  cutoff = "2026-11-20",
  from = "2016-06-01";
const read = (file) => JSON.parse(fs.readFileSync(file)),
  hash = (value) =>
    createHash("sha256")
      .update(typeof value === "string" ? value : JSON.stringify(value))
      .digest("hex");
const plan = read(dir + "/frozen-analysis-plan.json");
if (
  plan.cutoff !== cutoff ||
  plan.signals.long !== defaults.long ||
  plan.primaryStart !== from
)
  throw Error("Frozen analysis plan mismatch");
fs.mkdirSync(dir + "/computed", { recursive: true });
fs.mkdirSync(resultDir, { recursive: true });
const audit = read(dir + "/catchup-final-audit-private.json"),
  engine = JSON.parse(audit.engine[0].payload),
  sourceManifest = read(dir + "/dataset-manifest-private.json");
const dataHash = hash(sourceManifest),
  engineHash = hash(
    fs.readFileSync(new URL("../src/technical.js", import.meta.url), "utf8"),
  ),
  version = hash({ dataHash, engineHash, plan });
fs.writeFileSync(
  dir + "/research-freeze.json",
  JSON.stringify(
    {
      version,
      dataHash,
      engineHash,
      planHash: hash(plan),
      cutoff,
      universe: milestoneFullManifest.spec.id,
      companies: milestoneFullManifest.members.length,
      sourceFiles: sourceManifest.length,
      createdAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
const unpack = (p) =>
  p.rows
    .filter((r) => r[0] <= cutoff)
    .map((r) => ({
      date: r[0],
      open: r[1],
      high: r[2],
      low: r[3],
      close: r[4],
      volume: r[5],
    }));
const signal = (s) => unpack(read(dir + "/signals/" + s + ".json"));
const adjusted = (s) => {
  const p = read(dir + "/returns/" + s + ".json");
  if (p.basis !== "verified-split-and-dividend-adjusted")
    throw Error("Unverified return basis " + s);
  const r = unpack(p);
  validateAdjustedRows(
    r.map((x) => ({
      date: x.date,
      adjOpen: x.open,
      adjHigh: x.high,
      adjLow: x.low,
      adjClose: x.close,
    })),
    r[0].date,
    cutoff,
  );
  return r;
};
const marketPrices = adjusted("SPY"),
  calendar = marketPrices.map((r) => r.date),
  dateIndex = new Map(calendar.map((d, i) => [d, i])),
  marketSignal = signal("^GSPC");
const nan = () => new Float64Array(calendar.length).fill(NaN),
  market = { cc: nan(), oo: nan() };
for (let i = 1; i < calendar.length; i++) {
  market.cc[i] = marketPrices[i].close / marketPrices[i - 1].close - 1;
  if (i + 1 < calendar.length)
    market.oo[i] = marketPrices[i + 1].open / marketPrices[i].open - 1;
}
const refs = new Map(),
  refSignals = new Map();
for (const s of new Set(
  milestoneFullManifest.members.map((m) => sectorProxy(m.sector)),
)) {
  refs.set(s, new Map(adjusted(s).map((r) => [r.date, r])));
  refSignals.set(s, signal(s));
}
const excluded = new Map(
  (engine.quarantines ?? [])
    .filter((q) => q.dataset === "dividend-adjusted-history")
    .map((q) => [q.symbol, q.rule]),
);
for (const e of audit.exceptions) {
  const d = JSON.parse(e.details);
  if (
    e.dataset === "prices" &&
    (d.identityConflict ||
      e.rule === "unresolved_profile_identity_price_hold") &&
    !audit.resolutions.some(
      (r) =>
        r.symbol === e.symbol &&
        r.exception_run === e.run_id &&
        r.unit_key === e.unit_key,
    )
  )
    excluded.set(e.symbol, "Unresolved maintenance price identity conflict");
}
const screenExclusions = screened
  ? new Set(read(dir + "/missing-outcome-audit.json").map((x) => x.symbol))
  : new Set();
const companies = [],
  coverage = [],
  forwardRecords = [],
  duration = groupNames.map(() => []);
let independentChecks = 0;
for (const member of milestoneFullManifest.members) {
  const symbol = member.representative,
    proxy = sectorProxy(member.sector),
    cache = dir + "/computed/" + symbol + ".json";
  let saved;
  if (fs.existsSync(cache)) {
    const p = read(cache);
    if (p.version === version) saved = p;
  }
  if (!saved) {
    try {
      if (excluded.has(symbol)) throw Error(excluded.get(symbol));
      const raw = signal(symbol),
        prices = adjusted(symbol);
      validateKnownListingHistory(symbol, raw);
      const sector = refSignals.get(proxy),
        sectors = refs.get(proxy),
        total = new Map(prices.map((r) => [r.date, r]));
      const result = calculate(raw, sector, marketSignal),
        rows = result.rows,
        sectorRaw = new Map(sector.map((r) => [r.date, r])),
        sectorCalendar = new Map(sector.map((r, i) => [r.date, i]));
      let previousState = null;
      const samples = rows.map((r, i) => {
        const state = researchState(r, result.options),
          episode = state !== null && state !== previousState;
        previousState = state;
        const values = [];
        for (const h of [21, 63, 126]) {
          let px = null,
            ps = null,
            tr = null,
            ts = null;
          const entry = rows[i + 1],
            exit = rows[i + h],
            begin = entry && sectorCalendar.get(entry.date);
          if (
            entry &&
            exit &&
            sectorCalendar.get(entry.date) === sectorCalendar.get(r.date) + 1 &&
            sectorCalendar.get(exit.date) - begin === h - 1 &&
            rows
              .slice(i + 1, i + h + 1)
              .every(
                (x, j) => sectorCalendar.get(x.date) === begin + j && x.low > 0,
              ) &&
            entry.open > 0 &&
            sectorRaw.get(entry.date)?.open > 0 &&
            sectorRaw.get(exit.date)?.close > 0
          ) {
            px = exit.close / entry.open - 1;
            ps =
              sectorRaw.get(exit.date).close / sectorRaw.get(entry.date).open -
              1;
          }
          const idx = dateIndex.get(r.date),
            td = calendar[idx + 1],
            xd = calendar[idx + h],
            a = total.get(td),
            b = total.get(xd),
            sa = sectors.get(td),
            sb = sectors.get(xd);
          if (
            idx !== undefined &&
            a?.open > 0 &&
            b?.close > 0 &&
            sa?.open > 0 &&
            sb?.close > 0 &&
            calendar.slice(idx + 1, idx + h + 1).length === h &&
            calendar
              .slice(idx + 1, idx + h + 1)
              .every((d) => total.has(d) && sectors.has(d))
          ) {
            tr = b.close / a.open - 1;
            ts = sb.close / sa.open - 1;
          }
          values.push([px, ps, tr, ts]);
        }
        return [r.date, r.score, state, episode, values];
      });
      // Independent check against the established nine-box implementation on stored
      // real histories. Full legacy aggregation below uses its exact path/timing rules.
      if (independentChecks < 6) {
        const legacy = forwardResearch(
          {
            rows,
            options: result.options,
            research: { sector, calendar: sector.map((r) => r.date) },
          },
          {
            from: "2016-05-31",
            to: cutoff,
            horizon: 21,
            mode: "days",
            basis: "absolute",
          },
        );
        const direct = samples.filter(
          (s) => s[0] >= "2016-05-31" && s[2] !== null && s[4][0][0] !== null,
        );
        if (
          legacy.baseline.n !== direct.length ||
          Math.abs(
            (legacy.baseline.mean ?? 0) / 100 -
              (average(direct.map((x) => x[4][0][0])) ?? 0),
          ) > 1e-9
        )
          throw Error("Legacy forward calculation mismatch");
        independentChecks++;
      }
      saved = {
        version,
        symbol,
        sector: member.sector,
        proxy,
        signalRows: rows.map((r) => [r.date, r.score, r.percentile]),
        samples,
        coverage: {
          symbol,
          sector: member.sector,
          proxy,
          signalFirst: raw[0]?.date,
          signalLast: raw.at(-1)?.date,
          signalRows: raw.length,
          returnFirst: prices[0]?.date,
          returnLast: prices.at(-1)?.date,
          returnRows: prices.length,
          firstScore: rows.find((r) => r.score !== null)?.date,
          validScores: rows.filter((r) => r.score !== null).length,
          missingBenchmarkRows: result.missingBenchmarkDates,
          validPercentiles: rows.filter((r) => r.percentile !== null).length,
          sourceVersion: version,
          exclusion: null,
        },
      };
      fs.writeFileSync(cache, JSON.stringify(saved));
    } catch (e) {
      saved = {
        version,
        symbol,
        coverage: {
          symbol,
          sector: member.sector,
          proxy,
          exclusion: e.message,
        },
      };
      fs.writeFileSync(cache, JSON.stringify(saved));
    }
  }
  if (screenExclusions.has(symbol)) {
    coverage.push({
      ...saved.coverage,
      exclusion:
        "Coverage-screen sensitivity: at least one missing formed-position outcome; no imputation. Includes terminal-return/availability bias.",
    });
    continue;
  }
  coverage.push(saved.coverage);
  if (saved.signalRows) {
    const prices = adjusted(symbol),
      pmap = new Map(prices.map((r) => [r.date, r])),
      sec = refs.get(proxy),
      c = {
        symbol,
        sector: member.sector,
        scores: new Int8Array(calendar.length).fill(-1),
        cc: nan(),
        oo: nan(),
        sectorCC: nan(),
        sectorOO: nan(),
      };
    for (const [d, score] of saved.signalRows) {
      const i = dateIndex.get(d);
      if (i !== undefined && score !== null) c.scores[i] = score;
    }
    for (let i = 1; i < calendar.length; i++) {
      const a = pmap.get(calendar[i - 1]),
        b = pmap.get(calendar[i]),
        next = pmap.get(calendar[i + 1]),
        s0 = sec.get(calendar[i - 1]),
        s1 = sec.get(calendar[i]),
        s2 = sec.get(calendar[i + 1]);
      if (a?.close > 0 && b?.close > 0) c.cc[i] = b.close / a.close - 1;
      if (b?.open > 0 && next?.open > 0) c.oo[i] = next.open / b.open - 1;
      if (s0?.close > 0 && s1?.close > 0)
        c.sectorCC[i] = s1.close / s0.close - 1;
      if (s1?.open > 0 && s2?.open > 0) c.sectorOO[i] = s2.open / s1.open - 1;
    }
    for (let k = 0; k < 11; k++) {
      let n = 0;
      for (let i = 0; i < c.scores.length; i++) {
        const inGroup = c.scores[i] >= 0 && groupsFor(c.scores[i]).includes(k);
        if (inGroup) n++;
        else if (n) {
          duration[k].push(n);
          n = 0;
        }
      }
      if (n) duration[k].push(n);
    }
    companies.push(c);
    forwardRecords.push(saved.samples);
  }
  if (coverage.length % 50 === 0) {
    fs.writeFileSync(
      dir + "/coverage-checkpoint.json",
      JSON.stringify(coverage),
    );
    console.log(
      "Prepared " +
        coverage.length +
        "/" +
        milestoneFullManifest.members.length,
    );
  }
}
const csv = (rows, file) => {
  const keys = [...new Set(rows.flatMap(Object.keys))];
  fs.writeFileSync(
    file,
    [keys, ...rows.map((r) => keys.map((k) => r[k] ?? ""))]
      .map((r) =>
        r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
      )
      .join("\n"),
  );
};
csv(coverage, resultDir + "/coverage.csv");
const summaries = [],
  daily = [],
  monthly = [],
  subperiods = [],
  uncertainty = [],
  hypotheses = [];
for (const timing of ["cc", "oo"]) {
  const portfolios = constructPortfolios(companies, calendar, market, {
    timing,
    from,
  });
  for (let k = 0; k < 11; k++) {
    const rows = portfolios[k];
    for (const basis of ["market", "sector", "universe"]) {
      const st = statistics(rows, "r", basis);
      summaries.push({
        timing,
        group: groupNames[k],
        benchmark: basis,
        ...st,
        meanSignalDuration: average(duration[k]),
        medianSignalDuration: quantile(duration[k], 0.5),
        signalEpisodes: duration[k].length,
      });
      if (k !== 10 && basis === "universe")
        uncertainty.push({
          timing,
          group: groupNames[k],
          benchmark: basis,
          ...hacMean(
            rows.map((r) =>
              r.r === null || r.universe === null ? NaN : r.r - r.universe,
            ),
            21,
          ),
        });
    }
    let wealth = 1,
      mw = 1,
      sw = 1,
      uw = 1;
    const months = new Map();
    for (const r of rows) {
      if (r.r !== null) wealth *= 1 + r.r;
      mw *= 1 + r.market;
      if (r.sector !== null) sw *= 1 + r.sector;
      if (r.universe !== null) uw *= 1 + r.universe;
      daily.push({
        timing,
        group: groupNames[k],
        ...r,
        wealth: r.r === null ? null : wealth,
        marketWealth: mw,
        sectorWealth: sw,
        universeWealth: uw,
        relativeMarket: wealth / mw,
        relativeSector: wealth / sw,
        relativeUniverse: wealth / uw,
      });
      const m = r.date.slice(0, 7);
      months.set(m, {
        timing,
        group: groupNames[k],
        month: m,
        wealth,
        marketWealth: mw,
        sectorWealth: sw,
        universeWealth: uw,
      });
    }
    monthly.push(...months.values());
    for (const [label, start, end] of [
      ["2016-2019", "2016", "2019-12-31"],
      ["2020-2022", "2020", "2022-12-31"],
      ["2023-2026", "2023", cutoff],
      ["All Sectors Available 2019+", "2019-01-02", cutoff],
      ...Array.from({ length: 11 }, (_, i) => [
        String(2016 + i),
        String(2016 + i),
        String(2016 + i) + "-12-31",
      ]),
    ]) {
      const part = rows.filter((r) => r.date >= start && r.date <= end);
      if (part.length)
        subperiods.push({
          timing,
          group: groupNames[k],
          period: label,
          ...statistics(part, "r", "sector"),
        });
    }
    const regimes = { above: [], below: [] };
    for (const r of rows) {
      const i = dateIndex.get(r.date) - 1;
      if (i < 199) continue;
      const mean = average(
          marketPrices.slice(i - 199, i + 1).map((r) => r.close),
        ),
        regime = marketPrices[i].close > mean ? "above" : "below";
      regimes[regime].push(r);
    }
    for (const [regime, rr] of Object.entries(regimes))
      if (rr.length) {
        const st = statistics(rr);
        subperiods.push({
          timing,
          group: groupNames[k],
          period: "Prior SPY " + regime + " 200DMA",
          ...st,
          fullPeriodCagr: null,
          relativeCagr: null,
          note: "Noncontiguous regime: conditional annualized return, not calendar CAGR.",
        });
      }
  }
  const strong = portfolios[9],
    weak = portfolios[7],
    all = portfolios[10],
    spread = strong
      .map((r, i) =>
        r.r === null || weak[i].r === null ? NaN : r.r - weak[i].r,
      )
      .filter(Number.isFinite),
    risk = weak
      .map((r, i) =>
        r.r === null || all[i].r === null
          ? NaN
          : Math.min(r.r, 0) ** 2 - Math.min(all[i].r, 0) ** 2,
      )
      .filter(Number.isFinite);
  const test1 = hacMean(spread),
    test2 = hacMean(risk),
    ps = adjustedP([test1.p, test2.p, 1], "holm");
  hypotheses.push(
    {
      timing,
      hypothesis: "Strong minus weak daily arithmetic return",
      ...test1,
      holmP: ps[0],
      blockCI: movingBlock(spread),
      favorable: test1.mean > 0,
    },
    {
      timing,
      hypothesis: "Weak minus all downside semivariance",
      ...test2,
      holmP: ps[1],
      blockCI: movingBlock(risk),
      favorable: test2.mean > 0,
    },
  );
  fs.writeFileSync(
    resultDir + "/" + timing + "-daily.json",
    JSON.stringify(portfolios),
  );
}
const q = adjustedP(
  uncertainty.map((r) => r.p),
  "bh",
);
uncertainty.forEach((r, i) => (r.bhQ = q[i]));
const forwards = [],
  legacy = [];
for (let h = 0; h < 3; h++) {
  const buckets = groupNames.map(() => ({ r: [], s: [], dates: new Map() })),
    cells = Array.from({ length: 9 }, () => ({
      r: [],
      s: [],
      episodes: 0,
      days: 0,
    }));
  for (const samples of forwardRecords)
    for (const [date, score, state, episode, values] of samples) {
      if (date < "2016-05-31" || score === null) continue;
      const [px, ps, tr, ts] = values[h];
      if (tr !== null)
        for (const k of groupsFor(score)) {
          const b = buckets[k];
          b.r.push(tr);
          b.s.push(tr - ts);
          const d = b.dates.get(date) ?? [0, 0, 0];
          d[0] += tr;
          d[1] += tr - ts;
          d[2]++;
          b.dates.set(date, d);
        }
      if (state !== null) {
        const c = cells[state];
        c.days++;
        if (episode) c.episodes++;
        if (px !== null) {
          c.r.push(px);
          c.s.push(px - ps);
        }
      }
    }
  for (let k = 0; k < 11; k++) {
    const b = buckets[k],
      dates = [...b.dates].sort((a, b) => a[0].localeCompare(b[0])),
      cluster = dates.map(([d, v]) => v[1] / v[2]);
    forwards.push({
      horizon: [21, 63, 126][h],
      group: groupNames[k],
      n: b.r.length,
      formationDates: dates.length,
      firstFormation: dates[0]?.[0],
      lastFormation: dates.at(-1)?.[0],
      meanAbsolute: average(b.r),
      medianAbsolute: quantile(b.r, 0.5),
      meanSectorExcess: average(b.s),
      medianSectorExcess: quantile(b.s, 0.5),
      percentile05: quantile(b.s, 0.05),
      percentile95: quantile(b.s, 0.95),
      hitRate: average(b.s.map((x) => Number(x > 0))),
      formationDateEqualWeightMeanExcess: average(cluster),
      hac: hacMean(cluster, [21, 63, 126][h] - 1),
    });
  }
  for (let k = 0; k < 9; k++) {
    const c = cells[k];
    legacy.push({
      horizon: [21, 63, 126][h],
      cell: k,
      days: c.days,
      episodes: c.episodes,
      n: c.r.length,
      meanAbsolute: average(c.r),
      medianAbsolute: quantile(c.r, 0.5),
      meanSectorExcess: average(c.s),
      medianSectorExcess: quantile(c.s, 0.5),
      basis:
        "Original signal price: price returns; existing nine-box all-days timing",
    });
  }
}
csv(summaries, resultDir + "/portfolio-summary.csv");
csv(daily, resultDir + "/daily-portfolios.csv");
csv(monthly, resultDir + "/monthly-wealth.csv");
csv(subperiods, resultDir + "/annual-subperiod-regimes.csv");
csv(uncertainty, resultDir + "/uncertainty.csv");
csv(
  forwards.map(({ hac, ...r }) => ({ ...r, hacP: hac.p, hacSe: hac.se })),
  resultDir + "/forward-returns.csv",
);
csv(legacy, resultDir + "/legacy-matrix.csv");
const result = {
  version,
  analysisCodeHash: hash(
    fs.readFileSync(
      new URL("../src/portfolio-research.js", import.meta.url),
      "utf8",
    ),
  ),
  cohort: screened
    ? "Coverage-screened sensitivity; excludes six missing-outcome securities"
    : "Unrestricted frozen-available universe",
  plan,
  coverage: {
    companies: coverage.length,
    included: companies.length,
    excluded: coverage.filter((r) => r.exclusion),
    first: from,
    cutoff,
  },
  summaries,
  monthly,
  subperiods,
  uncertainty,
  hypotheses,
  forwards,
  legacy,
  independentLegacyChecks: independentChecks,
  resources: { memory: process.memoryUsage(), usage: process.resourceUsage() },
};
fs.writeFileSync(resultDir + "/study-results.json", JSON.stringify(result));
console.log(
  JSON.stringify(
    {
      included: companies.length,
      excluded: result.coverage.excluded,
      hypotheses,
      summaries: summaries
        .filter(
          (r) =>
            r.benchmark === "sector" &&
            [
              groupNames[7],
              groupNames[8],
              groupNames[9],
              groupNames[10],
            ].includes(r.group),
        )
        .map((r) => ({
          timing: r.timing,
          group: r.group,
          cagr: r.fullPeriodCagr,
          relative: r.relativeCagr,
          missing: r.missing,
          n: r.averageCount,
          drawdown: r.maximumDrawdown,
        })),
      resources: result.resources,
    },
    null,
    2,
  ),
);
