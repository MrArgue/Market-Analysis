import fs from "node:fs";
import { estimateIngestionCapacity } from "../src/ingestion-capacity.js";
const [milestoneDirectory, output] = process.argv.slice(2);
if (!milestoneDirectory || !output)
  throw Error("Usage: PRIVATE_MILESTONE_DIRECTORY OUTPUT.json");
const read = (name) =>
    JSON.parse(fs.readFileSync(milestoneDirectory + "/" + name)),
  job = read("live-completed-20261130.json").job,
  rows = read("attempt-accounting.json").rows;
if (
  job.state !== "ready" ||
  job.attempts !== 399 ||
  rows.length !== 399 ||
  rows.some((r) => r.http !== 200)
)
  throw Error("Verified completed baseline required");
const sum = (rows) => rows.reduce((n, r) => n + r.bytes, 0);
const compact = fs
  .readdirSync(milestoneDirectory)
  .filter((f) => f.endsWith("-adjusted.json"));
if (compact.length !== 51) throw Error("Expected 51 new compact price exports");
const measured = {
  physicalBytes: job.final.databaseBytes,
  physicalGrowthBytes: job.final.databaseBytes - job.baseline.databaseBytes,
  sourceGrowthBytes: job.final.sourceBytes - job.baseline.sourceBytes,
  financialResponseBytes: sum(rows.filter((r) => !r.from)),
  priceResponseBytes: sum(rows.filter((r) => r.from)),
  compactPriceBytes: compact.reduce(
    (n, f) => n + fs.statSync(milestoneDirectory + "/" + f).size,
    0,
  ),
};
fs.writeFileSync(
  output,
  JSON.stringify(
    {
      baseline: measured,
      forecasts: [250, 500, 1000].map((t) =>
        estimateIngestionCapacity(t, measured),
      ),
    },
    null,
    2,
  ),
);
console.log("Wrote planning forecasts from saved data; provider requests: 0");
