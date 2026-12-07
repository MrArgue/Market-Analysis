import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "technical-research.spec.js",
  workers: 1,
  timeout: 30000,
  use: { headless: true, channel: "chrome" },
});
