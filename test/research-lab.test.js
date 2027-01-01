import { ownerFetch } from "./research-access-fixture.js";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {gunzipSync} from "node:zlib";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {parseCsv} from "../scripts/research-csv.mjs";

const base = "/research-lab";
const tech = base + "/technical-score-2026-11-20-v1";
const fumo = base + "/fundamental-momentum-2026-11-20-v1";
const obos = base + "/obos-combined-2026-11-20-v1";
const env = new Proxy({}, {get: (_, property) => assert.fail("Research touched " + String(property))});
const request = (path, method) => ownerFetch(worker, new Request("https://offline.test" + path, {method}), env);
const body = async path => {
  const response = await request(path);
  assert.equal(response.status, 200);
  return response.text();
};

test("Research Lab links the three frozen studies and explains future backtesting", async () => {
  const html = await body(base);
  for (const path of [tech, fumo, obos]) assert.ok(html.includes('href="' + path + '"'));
  assert.match(html, /Configurable backtesting is proposed future work/);
  assert.match(await body("/"), /href="\/research-lab"/);
  assert.match(await body("/technical-research"), /Browse the completed studies/);
});

test("all study views render through read-only routes with frozen methodology and provenance", async () => {
  for (const [path, views] of [[tech, ["portfolios", "forward", "statistics", "coverage"]], [fumo, ["portfolios", "forward", "statistics", "coverage"]], [obos, ["portfolios", "forward", "statistics", "coverage"]]]) {
    for (const view of views) {
      const response = await request(path + "?view=" + view);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("Content-Security-Policy"), /default-src 'none'; style-src 'self'/);
      const html = await response.text();
      assert.match(html, /Data through <time>2026-11-20/);
      assert.match(html, /<dt>Return generation<\/dt>/);
      assert.match(html, /<dt>Risk management<\/dt>/);
      assert.match(html, /Configurable backtesting is future work/);
      assert.match(html, /<dt>Universe<\/dt>/);
      assert.match(html, /<dt>Methodology<\/dt>/);
      assert.match(html, /<dt>Data vintage<\/dt>/);
      assert.match(html, /Survivorship and availability/);
      assert.match(html, /<tbody>\s*<tr>/);
      assert.match(html, /SHA-256 [0-9a-f]{64}/);
      assert.doesNotMatch(html, /<script/);
    }
  }
  assert.match(await body(fumo), /Q3 negative\/falling, Q4 positive\/falling/);
  assert.match(await body(tech + "?view=coverage"), /BMNR/);
  assert.match(await body(tech + "?cohort=Aligned"), /view=statistics&amp;cohort=Aligned/);
  assert.match(await body(tech + "?view=statistics&cohort=Aligned"), /downside semivariance/);
  assert.match(await body(tech + "?view=statistics"), /downside semivariance[\s\S]*?\d\.\d{3}e[-+]\d+/);
  assert.equal((await request(base + "/style.css")).headers.get("Content-Type"), "text/css; charset=utf-8");
});

test("FuMo and OBOS views filter saved rows, preserve exact precision and leave missing values empty", async () => {
  const path = fumo + "/table.csv?model=F&cohort=all-six-matched&rebalance=daily&benchmark=sector";
  const response = await request(path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Content-Disposition"), /attachment; filename="fundamental-momentum-2026-11-20-v1-portfolios.csv"/);
  const rows = parseCsv(await response.text());
  const archive = readFileSync(new URL("../docs/fumo-full/portfolio-summary.csv.gz", import.meta.url));
  const canonical = parseCsv(gunzipSync(archive).toString("utf8"));
  for (const group of ["Rising", "Falling", "Q1", "Q2", "Q3", "Q4"]) {
    const saved = canonical.find(row => row.model === "F" && row.cohort === "all-six-matched" && row.rebalance === "daily" && row.benchmark === "sector" && row.group === group);
    const displayed = rows.find(row => row.group === group);
    assert.equal(displayed.fullPeriodCagr, saved.fullPeriodCagr);
    assert.equal(displayed.cost25bps, saved.cost25bps);
  }
  const obosRows = parseCsv(await body(obos + "/table.csv"));
  assert.equal(obosRows.find(row => row.group === "Neutral").fullPeriodCagr, "");
  assert.ok(obosRows.some(row => row.group === "OS / Weak"));
  assert.ok(obosRows.some(row => row.group === "OB Falling"));
  const tests = parseCsv(await body(obos + "/table.csv?view=statistics"));
  assert.equal(tests.length, 6);
  assert.ok(tests.every(row => row.holmP === "1"));
});

test("Research Lab handles HEAD, rejects writes and bounds the study and table routes", async () => {
  for (const path of [base, tech, fumo + "/table.csv", base + "/style.css"]) {
    const head = await request(path, "HEAD");
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    const post = await request(path, "POST");
    assert.equal(post.status, 405);
    assert.equal(post.headers.get("Allow"), "GET, HEAD");
  }
  for (const path of [base + "/unpublished", obos + "/private.csv", obos + "?view=constructor", obos + "/table.csv?view=__proto__", obos + "//"]) {
    assert.equal((await request(path)).status, 404);
  }
  assert.equal((await request(fumo + "?model=G")).status, 400);
});

test("bundled presentation data matches the canonical CSV projections", () => {
  assert.match(
    execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/build-research-lab-data.mjs", import.meta.url)), "--check"], {encoding: "utf8"}),
    /Verified 3 study snapshots/,
  );
});

test("wealth charts project frozen monthly values and disclose omitted sessions", async () => {
  const cases = [
    [fumo, "fumo-full", "?view=wealth&model=F", row =>
      row.model === "F" && row.cohort === "all-six-matched" && row.rebalance === "daily" && row.basis === "sector" && row.group === "Q1", 6],
    [obos, "obos-combined", "?view=wealth", row =>
      row.cohort === "Matched" && row.benchmark === "sector" && row.group === "Neutral", 3],
  ];

  for (const [path, folder, query, isCanonical, count] of cases) {
    const html = await body(path + query);
    assert.match(html, /Lines with missing sessions chain observed returns/);
    assert.equal(html.match(/<polyline /g).length, count);
    const chartRows = parseCsv(await body(path + "/table.csv" + query));
    const archive = readFileSync(new URL("../docs/" + folder + "/monthly-wealth.csv.gz", import.meta.url));
    const saved = parseCsv(gunzipSync(archive).toString("utf8")).find(isCanonical);
    const displayed = chartRows.find(row => row.group === saved.group && row.date === saved.date);
    for (const key of ["wealth", "relativeWealth", "cumulativeMissing"]) assert.equal(displayed[key], saved[key]);
  }
});
