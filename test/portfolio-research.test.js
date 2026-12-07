import test from "node:test";
import assert from "node:assert/strict";
import {
  compound,
  rebalance,
  portfolioDay,
  statistics,
  constructPortfolios,
  hacMean,
  movingBlock,
  adjustedP,
} from "../src/portfolio-research.js";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} vs ${b}`);
test("simultaneous stocks average once before daily compounding; geometric relative wealth differs from arithmetic spread", () => {
  const d = portfolioDay(new Map(), [
    { symbol: "A", r: 0.1, sector: 0.02 },
    { symbol: "B", r: -0.1, sector: 0.1 },
  ]);
  near(d.r, 0);
  near(d.sector, 0.06);
  near(compound([d.r]).wealth, 1);
  assert.notEqual(compound([0.1, -0.1]).wealth, 1);
  near(d.next.get("A"), 0.55);
  near(d.next.get("B"), 0.45);
  const next = rebalance(d.next, [{ symbol: "A" }, { symbol: "B" }]);
  near(next.oneWay, 0.05);
  near(next.stockTraded, 0.1);
});
test("missing formed holding is not silently dropped or renormalized; empty bucket holds cash", () => {
  assert.equal(
    portfolioDay(new Map(), [
      { symbol: "A", r: 0.1, sector: 0.1 },
      { symbol: "B", r: NaN, sector: 0.1 },
    ]).r,
    null,
  );
  const d = portfolioDay(new Map(), []);
  near(d.r, 0);
  assert.equal(d.n, 0);
});
test("portfolio formation uses only preceding completed scores; open execution has an explicit following-open exit", () => {
  const calendar = ["2020-01-02", "2020-01-03", "2020-01-06", "2020-01-07"];
  const c = {
      symbol: "A",
      scores: [5, 0, 6, 3],
      cc: [NaN, 0.1, 0.2, 0.3],
      oo: [NaN, 0.04, 0.05, NaN],
      sectorCC: [NaN, 0, 0, 0],
      sectorOO: [NaN, 0, 0, NaN],
    },
    market = { cc: c.cc, oo: c.oo };
  let p = constructPortfolios([c], calendar, market, { from: calendar[0] });
  near(p[9][0].r, 0.1);
  assert.equal(p[7][0].n, 0);
  near(p[7][1].r, 0.2);
  p = constructPortfolios([c], calendar, market, {
    from: calendar[0],
    timing: "oo",
  });
  near(p[9][0].r, 0.04);
  assert.equal(p[9][0].entryDate, "2020-01-03");
  assert.equal(p[9][0].exitDate, "2020-01-06");
  assert.equal(p[0].length, 2);
});
test("calendar CAGR uses actual holding endpoints, costs use gross traded stock dollars and missing periods withhold full CAGR", () => {
  const rows = [
    {
      date: "2020-01-01",
      entryDate: "2019-01-01",
      exitDate: "2020-01-01",
      r: 0.1,
      market: 0.05,
      n: 1,
      turnover: 1,
      stockTraded: 1,
    },
    {
      date: "2021-01-01",
      entryDate: "2020-01-01",
      exitDate: "2021-01-01",
      r: 0.1,
      market: 0.05,
      n: 1,
      turnover: 0,
      stockTraded: 0,
    },
  ];
  const s = statistics(rows);
  const years =
    (Date.parse("2021-01-01") - Date.parse("2019-01-01")) / 86400000 / 365.25;
  near(s.fullPeriodCagr, 1.21 ** (1 / years) - 1);
  near(s.relativeCagr, (1.21 / 1.1025) ** (1 / years) - 1);
  near(s.cost10bps, (1.21 * 0.999) ** (1 / years) - 1);
  assert.equal(
    statistics([rows[0], { ...rows[1], r: null }]).fullPeriodCagr,
    null,
  );
});
test("Holm and BH adjustments, deterministic date-block uncertainty and zero-return inference", () => {
  assert.deepEqual(adjustedP([0.01, 0.04, 0.03], "holm"), [0.03, 0.06, 0.06]);
  assert.deepEqual(adjustedP([0.01, 0.04, 0.03], "bh"), [0.03, 0.04, 0.04]);
  const a = Array.from({ length: 200 }, (_, i) => Math.sin(i) / 100);
  assert.deepEqual(
    movingBlock(a, undefined, { trials: 20 }),
    movingBlock(a, undefined, { trials: 20 }),
  );
  near(hacMean(Array(100).fill(0)).mean, 0);
  assert.ok(hacMean(a).p >= 0 && hacMean(a).p <= 1);
});
test("HAC lags preserve the trading-calendar positions of missing observations", () => {
  near(hacMean([1, NaN, -1, NaN, 0], 1).se, Math.sqrt(2) / 3);
});
test("unknown prior holding drift is reported as unavailable turnover rather than fictitious fresh cash", () => {
  const c = {
    symbol: "A",
    scores: [5, 5, 5, 5],
    cc: [NaN, NaN, 0.1, 0.2],
    oo: [NaN, NaN, 0.1, NaN],
    sectorCC: [0, 0, 0, 0],
    sectorOO: [0, 0, 0, 0],
  };
  const p = constructPortfolios(
    [c],
    ["2020-01-02", "2020-01-03", "2020-01-06", "2020-01-07"],
    { cc: [0, 0, 0, 0], oo: [0, 0, 0, 0] },
    { from: "2020" },
  );
  assert.equal(p[9][0].r, null);
  assert.equal(p[9][1].turnover, null);
  assert.equal(p[9][1].r, 0.1);
});
