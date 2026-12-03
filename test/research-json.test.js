import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeResearchJson } from "../scripts/write-research-json.mjs";

function output(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "research-json-"));
  t.after(() => {
    for (const name of ["report.json", "report.json.partial"]) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(dir);
  });
  return path.join(dir, "report.json");
}

test("incremental research export preserves records, missing values and order", (t) => {
  const file = output(t);
  const data = {
    asOf: "2026-11-20",
    missing: undefined,
    nonfinite: NaN,
    coverage: [
      { symbol: "APH", score: -0.06154, flags: [] },
      { symbol: "PL", score: null },
    ],
    nested: {
      horizon: 12,
      absent: undefined,
      dates: [new Date("2026-01-01T00:00:00Z"), undefined],
    },
  };
  writeResearchJson(file, data);
  assert.equal(fs.readFileSync(file, "utf8"), JSON.stringify(data));
  assert.equal(fs.existsSync(file + ".partial"), false);
});

test("large multi-chunk exports preserve Unicode and embedded CSV/JSON text", (t) => {
  const file = output(t);
  const data = {
    observations: Array.from({ length: 9000 }, (_, i) => ({
      id: i,
      label: 'α—研究,"quoted"\nline',
      score: i / 17,
    })),
    metadata: { complete: true },
  };
  const expected = JSON.stringify(data);
  assert.ok(expected.length > 262144);
  writeResearchJson(file, data);
  assert.equal(fs.readFileSync(file, "utf8"), expected);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), data);
});

test("serialization failure cannot overwrite a completed research artifact", (t) => {
  const file = output(t);
  fs.writeFileSync(file, '{"preserved":true}');
  assert.throws(() => writeResearchJson(file, { bad: 1n }), TypeError);
  assert.equal(fs.readFileSync(file, "utf8"), '{"preserved":true}');
  assert.ok(fs.existsSync(file + ".partial"));
});
