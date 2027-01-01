import { ownerFetch } from "../test/research-access-fixture.js";
import { test, expect } from "@playwright/test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";
const { default: worker } = await import(
  pathToFileURL(
    resolve(
      process.env.TECHNICAL_BUILT_BUNDLE ?? "dist-technical-research/index.js",
    ),
  )
);
for (const [name, width] of [
  ["desktop", 1440],
  ["mobile", 390],
])
  test(
    name + " saved research controls and missing-data warnings",
    async ({ page }) => {
      const requests = [],
        errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width, height: 1000 });
      await page.route("http://127.0.0.1:8799/**", async (route) => {
        requests.push(route.request().url());
        const r = await ownerFetch(worker, new Request(route.request().url()), {
          DB: {
            prepare() {
              throw Error("No database access permitted");
            },
          },
        });
        await route.fulfill({
          status: r.status,
          headers: Object.fromEntries(r.headers),
          body: await r.text(),
        });
      });
      await page.goto("http://127.0.0.1:8799/technical-research");
      await expect(page.locator("#status")).toContainText(
        "Full-calendar CAGR is withheld",
      );
      await expect(page.locator("#summary")).toContainText("N/A");
      expect(await page.locator("svg path").count()).toBe(4);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.locator("#cohort").selectOption("aligned");
      await page.locator("#timing").selectOption("oo");
      await expect(page.locator("#summary")).toContainText("22.16%");
      await expect(page.locator("#summary")).toContainText("16.76%");
      await expect(page.locator("#status")).toContainText(
        "ex-post availability screen",
      );
      await page.locator("#groups").selectOption("individual");
      expect(await page.locator("svg path").count()).toBe(7);
      await page.locator("#measure").selectOption("relative");
      await expect(page.locator("#chart-note")).toContainText(
        "ratio of paired",
      );
      await page.locator("#horizon").selectOption("63");
      await expect(page.locator("#forward")).toContainText("5.52%");
      expect(errors).toEqual([]);
      expect(requests.every((r) => r.includes("technical-research"))).toBe(
        true,
      );
      await page.screenshot({
        path: fileURLToPath(
          new URL(
            "../../../outputs/technical-cagr/research-" + name + ".png",
            import.meta.url,
          ),
        ),
        fullPage: true,
      });
    },
  );
