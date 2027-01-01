import { ownerFetch } from "../test/research-access-fixture.js";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile, mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {parseCsv} from "./research-csv.mjs";

const {chromium} = createRequire(import.meta.url)("@playwright/test");
const {default: worker} = await import(pathToFileURL(resolve(process.argv[2] ?? "dist/index.js")));
const screenshots = process.argv[3];
if (screenshots) await mkdir(screenshots, {recursive: true});

const origin = "http://research-lab.test";
const root = "/research-lab";
const fixture = { DB: { prepare: () => assert.fail("Unexpected DB access") } };
const detailedRoutes = new Set(["/technical-research", "/technical-research.js", "/technical-research-data.json", "/technical-research.csv"]);
const launch = {headless: true};
const browser = await chromium.launch(launch);

async function verify(name, viewport, isMobile) {
  const context = await browser.newContext({viewport, isMobile, hasTouch: isMobile, acceptDownloads: true});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    const unexpected = [];
    let labOpened = false;
    page.on("pageerror", error => { if (labOpened) errors.push(error.message); });
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      const allowed = url.origin === origin && request.method() === "GET" &&
        (url.pathname === "/" || url.pathname === root || url.pathname.startsWith(root + "/") || detailedRoutes.has(url.pathname));
      if (!allowed) {
        if (labOpened) unexpected.push(url.href);
        return route.fulfill({status: 204});
      }
      const response = await ownerFetch(worker, new Request(url), fixture);
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    });
    const capture = async label => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " document overflow: " + label);
      if (screenshots) await page.screenshot({path: resolve(screenshots, name + "-" + label + ".png")});
    };
    const openStudy = async label => {
      await page.getByRole("link", {name: "All studies", exact: true}).click();
      await page.getByRole("link", {name: label, exact: true}).click();
      await page.getByRole("heading", {name: label, exact: true}).waitFor();
    };
    const resultView = label => page.getByRole("navigation", {name: "Result views"}).getByRole("link", {name: label, exact: true}).click();
    const select = (label, value) => page.getByLabel(label, {exact: true}).selectOption(value);
    const apply = () => page.getByRole("button", {name: "Apply filters"}).click();
    const rows = () => page.getByRole("table").locator("tbody").innerText();
    const download = async suffix => {
      const pending = page.waitForEvent("download");
      await page.getByRole("link", {name: "Download selected rows (CSV)"}).click();
      const file = await pending;
      assert.ok(file.suggestedFilename().endsWith(suffix));
      return parseCsv(await readFile(await file.path(), "utf8"));
    };

    await page.goto(origin);
    await page.getByRole("navigation", {name: "Research tools"}).getByRole("link", {name: "Research Lab"}).click();
    await page.getByRole("heading", {name: "Research Lab", exact: true}).waitFor();
    labOpened = true;
    assert.equal(await page.getByRole("navigation", {name: "Research tools"}).locator('[aria-current="page"]').innerText(), "Research Lab");
    assert.ok(await page.getByRole("navigation", {name: "Research tools"}).locator('[aria-current="page"]').evaluate(link => {
      const bounds = link.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth;
    }));
    await capture("catalog");

    await page.getByRole("link", {name: "Technical Score 50/100", exact: true}).click();
    assert.match(await rows(), /N\/A/);
    assert.match(await page.getByLabel("Findings").innerText(), /Risk management/);
    await select("Cohort", "Aligned");
    await apply();
    assert.match(await rows(), /22\.16%/);
    assert.match(await rows(), /2\.88%/);
    if (isMobile) assert.ok(await page.getByRole("region", {name: "Portfolios table"}).evaluate(region => region.scrollWidth > region.clientWidth));
    await capture("technical-portfolios");
    assert.equal((await download("-portfolios.csv")).find(row => row.group === "Weak 0-1").cohort, "Aligned");
    await resultView("Forward returns");
    assert.equal(await page.getByLabel("Cohort", {exact: true}).inputValue(), "Aligned");
    await select("Horizon (sessions)", "126");
    await apply();
    assert.match(await rows(), /10\.37%/);
    await resultView("Statistical tests");
    assert.match(await rows(), /downside semivariance/);
    await resultView("Wealth chart and detailed results");
    await page.locator("#chart svg path").first().waitFor();
    assert.equal(await page.locator("#chart svg path").count(), 4);
    await page.locator("#groups").selectOption("individual");
    assert.equal(await page.locator("#chart svg path").count(), 7);
    await page.locator("#chart-title").scrollIntoViewIfNeeded();
    await capture("technical-chart");
    await page.getByRole("navigation", {name: "Research tools"}).getByRole("link", {name: "Research Lab"}).click();
    await page.getByRole("link", {name: "Fundamental Momentum Models A–F", exact: true}).click();
    assert.match(await rows(), /15\.75%/);
    await select("Model", "F");
    await apply();
    assert.match(await rows(), /15\.80%/);
    await resultView("Forward returns");
    assert.equal(await page.getByLabel("Model", {exact: true}).inputValue(), "F");
    await select("Horizon (months)", "12");
    await apply();
    assert.ok((await download("-forward.csv")).every(row => row.model === "F" && row.horizon === "12"));
    await resultView("Statistical tests");
    assert.equal(await page.getByRole("table").locator("tbody tr").count(), 4);
    await resultView("Wealth chart");
    assert.equal(await page.getByLabel("Model", {exact: true}).inputValue(), "F");
    assert.equal(await page.locator(".wealth polyline").count(), 6);
    assert.match(await page.locator(".wealth figcaption").innerText(), /gross wealth/);
    await capture("fumo-chart");

    await openStudy("OBOS and Combined Technical Signals");
    assert.match(await rows(), /17\.98%/);
    await select("Cohort", "OBOS-only");
    await apply();
    await resultView("Forward returns");
    assert.equal(await page.getByLabel("Cohort", {exact: true}).inputValue(), "OBOS-only");
    await select("Horizon (sessions)", "5");
    await apply();
    assert.match(await rows(), /Entry OS/);
    await resultView("Statistical tests");
    assert.equal(await page.getByRole("table").locator("tbody tr").count(), 6);
    await capture("obos-statistics");
    assert.ok((await download("-statistics.csv")).every(row => row.holmP === "1"));
    await resultView("Wealth chart");
    assert.equal(await page.locator(".wealth polyline").count(), 3);
    assert.match(await page.locator(".wealth ul").innerText(), /Neutral.*missing/);
    await capture("obos-chart");
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    console.log(name + " passed: navigation, filters, three charts, inference and three CSV downloads");
  } finally {
    await context.close();
  }
}

try {
  await verify("desktop", {width: 1440, height: 1000}, false);
  await verify("mobile", {width: 390, height: 844}, true);
} finally {
  await browser.close();
}
