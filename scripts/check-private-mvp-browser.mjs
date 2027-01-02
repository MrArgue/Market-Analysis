import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { ownerFetch, ownerBindings } from "../test/research-access-fixture.js";
import { ownerFixtureNow, ownerProjectionFixture } from "../test/stock-report-owner-fixture.js";

const { default: worker } = await import(pathToFileURL(resolve(process.argv[2] ?? "dist/index.js")));
const output = process.argv[3];
if (output) mkdirSync(output, { recursive: true });
const origin = "https://private-research.example.test";
const fixture = ownerProjectionFixture({
  lateAnnual: true,
  unverifiedQuarter: true,
  unverifiedAnnual: true,
});
const env = { DB: fixture.db };
const browser = await chromium.launch({ channel: "chrome" });

async function localRoute(route, authenticated) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  const req = new Request(url, {method: route.request().method(), headers: route.request().headers()});
  const originalClock = Date.now;
  Date.now = () => ownerFixtureNow;
  let response;
  try {
    response = authenticated
      ? await ownerFetch(worker, req, env)
      : await worker.fetch(req, ownerBindings(url.host, env));
  } finally {
    Date.now = originalClock;
  }
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
}

try {
  for (const [device, width] of [["desktop", 1440], ["mobile", 390]]) {
    const owner = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    owner.on("pageerror", (error) => errors.push(error.message));
    await owner.route("**/*", (route) => localRoute(route, true));
    const dashboard = await owner.goto(origin + "/stock-report?symbol=APH");
    assert.equal(dashboard.status(), 200);
    await owner.getByText("Reviewed regular-session close · 2026-12-30", { exact: true }).waitFor();
    assert.match(await owner.locator(".primary-price").innerText(), /120\.00/);
    const api = await owner.evaluate(async () => {
      const response = await fetch("/api/stock-report?symbol=APH");
      return { status: response.status, cache: response.headers.get("Cache-Control"), body: await response.json() };
    });
    assert.equal(api.status, 200);
    assert.equal(api.cache, "private, no-store");
    assert.equal(api.body.estimates.quarters.length, 4);
    assert.equal(api.body.estimates.quarters[0].values.adjustedEps, 2);
    assert.equal(api.body.estimates.quarters[0].values.adjustedEpsGrowth, (2 - 1.6) / 1.6);
    assert.equal(api.body.estimates.quarters[0].values.unclassifiedEps, undefined);
    assert.equal(api.body.valuation[1].multiple, null);
    assert.equal(api.body.valuation[2].multiple, null);
    assert.deepEqual(api.body.forwardConsensusValuation.map((row) => row.multiple), [15, 15, 15]);
    await owner.getByText("Forward Consensus P/E · FY2027 · Provider-adjusted EPS", { exact: true }).waitFor();
    assert.doesNotMatch(JSON.stringify(api.body), /private synthetic marker/);
    assert.equal(api.body.summary.upside, 126 / 120 - 1);
    assert.equal(api.body.summary.upsideQuoteAt, api.body.quote.quotedAt);
    await owner.getByText("Indicative upside", { exact: true }).waitFor();
    await owner.getByText("Valuation details", { exact: true }).click();
    await owner.getByText(/Forward Consensus P\/E · FY2027 · period ends 2027-12-31/).waitFor();
    for (const [label, timestamp] of [
      ["Upside target observed", api.body.summary.targetObservedAt],
      ["Upside price as of", api.body.quote.quotedAt],
      ["Upside price observed", api.body.quote.observedAt],
    ]) {
      const row = owner.getByText(label, { exact: true }).locator("..");
      await row.getByText(timestamp.replace("T", " ").replace(/Z$/, " UTC"), { exact: true }).waitFor();
    }

    async function screenshot(view) {
      assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (output) await owner.screenshot({ path: resolve(output, device + "-" + view + ".png"), fullPage: true });
    }
    await screenshot("overview");
    await owner.getByRole("link", { name: "Financial Statements", exact: true }).click();
    const income = owner.getByRole("table", { name: "Income statement", exact: true });
    await income.waitFor();
    assert.equal(await income.locator("th.estimate[scope=col]").count(), 6);
    assert.ok(await income.getByRole("rowheader", {name: "Adjusted diluted EPS",exact:true}).isVisible());
    assert.equal(await income.getByRole("rowheader", {name: "Consensus EPS · basis unverified",exact:true}).count(), 0);
    assert.equal(await income.getByRole("row", {name: /^Adjusted diluted EPS/}).locator("td.estimate").count(), 6);
    const details = owner.getByRole("heading", {name: "Income statement",exact:true}).locator("..").getByText("Period details", {exact:true});
    await details.click();
    assert.ok(await owner.getByText(/EPS analysts 5/).first().isVisible());
    assert.ok(await owner.getByText(/FMP provider-adjusted EPS consensus/).first().isVisible());
    await details.click();
    if (device === "mobile") {
      const region = owner.getByRole("region", { name: "Income statement", exact: true });
      const label = income.locator("tbody th").first();
      const initial = await label.evaluate(el => el.getBoundingClientRect().left);
      await region.evaluate(el => el.scrollLeft = 250);
      const moved = await label.evaluate(el => el.getBoundingClientRect().left);
      assert.ok(Math.abs(initial - moved) < 2);
      await region.evaluate(el => el.scrollLeft = 0);
    }
    await screenshot("statements");
    await owner.getByRole("link", { name: "Financial Trends", exact: true }).click();
    await owner.getByRole("heading", { name: "Financial trends", exact: true }).waitFor();
    const consensus = owner.getByRole("region", { name: "Quarterly consensus estimates" });
    await consensus.getByRole("heading", { name: "Quarterly revenue consensus" }).waitFor();
    const epsChart = owner.getByRole("heading", { name: "Diluted earnings per share", exact: true }).locator("..");
    const epsLegend = epsChart.locator(".legend");
    await epsLegend.getByText("Adjusted EPS (quarter)", { exact: true }).waitFor();
    await epsLegend.getByText("Adjusted EPS · consensus forecast", { exact: true }).waitFor();
    assert.ok(await epsChart.locator('path[stroke-dasharray="5 4"]').count());
    await owner.getByLabel("EPS basis").selectOption("gaap");
    await epsLegend.getByText("GAAP EPS (quarter)", { exact: true }).waitFor();
    assert.equal(await epsLegend.getByText("Adjusted EPS · consensus forecast", { exact: true }).count(), 0);
    await owner.getByLabel("EPS basis").selectOption("adjusted");
    await screenshot("trends");
    assert.deepEqual(errors, []);
    await owner.close();

    const guest = await browser.newPage({ viewport: { width, height: 900 } });
    await guest.route("**/*", (route) => localRoute(route, false));
    for (const path of ["/stock-report?symbol=APH", "/api/stock-report?symbol=APH"]) {
      const denied = await guest.goto(origin + path);
      assert.equal(denied.status(), 401);
      assert.match(await denied.text(), /authentication required/);
      assert.doesNotMatch(await denied.text(), /120|Diluted EPS|private synthetic marker/);
    }
    await guest.close();
  }
} finally {
  fixture.sql.close();
  await browser.close();
}
console.log("Desktop and mobile private Stock Report, direct API, history display, and owner-to-anonymous isolation passed.");
