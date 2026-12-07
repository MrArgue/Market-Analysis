import test from "node:test";
import assert from "node:assert/strict";
import {
  signalState,
  classifySignals,
  weightedSignalDay,
  realizedBeta,
} from "../src/signal-portfolio-research.js";
test("available reporting dates, consecutive quarters, zero ties, stale and invalid latest reports are distinct", () => {
  const rows = [
    { fiscalQuarter: 1, available: "2020-01-02", score: -1 },
    { fiscalQuarter: 2, available: "2020-04-02", score: 1 },
    { fiscalQuarter: 3, available: "2020-07-02", score: null },
  ];
  assert.equal(signalState(rows, "2020-04-01").quadrant, null);
  assert.equal(signalState(rows, "2020-04-02").quadrant, "Q1");
  assert.equal(signalState(rows, "2020-07-02"), null);
  assert.equal(signalState(rows.slice(0, 2), "2021-01-01"), null);
  assert.equal(
    signalState(
      [{ fiscalQuarter: 3, available: "2020-01-01", score: 0 }],
      "2020-01-02",
    ).level,
    "Zero",
  );
  assert.equal(
    signalState(
      [rows[0], { fiscalQuarter: 3, available: "2020-04-02", score: 1 }],
      "2020-04-02",
    ).direction,
    "Noncomparable",
  );
  assert.deepEqual(
    signalState(rows.slice(0, 2), "2020-04-01"),
    signalState(rows, "2020-04-01"),
  );
});
test("ranks require prior declared coverage and tied scores cannot be arbitrarily split", () => {
  const entries = Array.from({ length: 100 }, (_, i) => ({
    symbol: String(i),
    state: {
      score: i < 50 ? 0 : 1,
      level: i < 50 ? "Zero" : "Positive",
      direction: "Unchanged",
      quadrant: null,
    },
  }));
  const groups = classifySignals(entries);
  assert.equal(groups.All.length, 100);
  assert.equal(
    Object.entries(groups)
      .filter(([g]) => g.startsWith("Decile"))
      .filter(([, a]) => a.length).length,
    2,
  );
  assert.equal(classifySignals(entries.slice(0, 49))["Quintile 1"].length, 0);
});
test("monthly hold drifts weights without trading; rebalancing and funding have transparent costs", () => {
  const day1 = weightedSignalDay(
    new Map(),
    ["A", "B"],
    new Map([
      ["A", { r: 0.2, sector: 0.1 }],
      ["B", { r: 0, sector: 0 }],
    ]),
  );
  assert.ok(Math.abs(day1.r - 0.1) < 1e-12);
  assert.equal(day1.stockTraded, 1);
  const day2 = weightedSignalDay(
    day1.next,
    ["A", "B"],
    new Map([
      ["A", { r: 0, sector: 0 }],
      ["B", { r: 0.2, sector: 0.1 }],
    ]),
    { rebalanceNow: false },
  );
  assert.ok(Math.abs((1 + day1.r) * (1 + day2.r) - 1.2) < 1e-12);
  assert.equal(day2.stockTraded, 0);
});
test("missing held stocks cannot be silently removed and unknown drift cannot claim a known trade cost", () => {
  const bad = weightedSignalDay(
    new Map([["A", 1]]),
    ["B"],
    new Map([["B", { r: 0.1, sector: 0 }]]),
    { rebalanceNow: false },
  );
  assert.equal(bad.r, null);
  assert.equal(bad.next, null);
  const next = weightedSignalDay(
    null,
    ["B"],
    new Map([["B", { r: 0.1, sector: 0 }]]),
  );
  assert.equal(next.r, 0.1);
  assert.equal(next.stockTraded, null);
});
test("realized beta reconciles to a known linear exposure", () => {
  assert.ok(
    Math.abs(
      realizedBeta(
        [-2, -1, 0, 1, 2].map((x) => ({
          r: x * 0.02 + 0.001,
          market: x * 0.01,
        })),
      ) - 2,
    ) < 1e-12,
  );
});
