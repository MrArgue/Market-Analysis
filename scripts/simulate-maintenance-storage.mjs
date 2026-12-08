import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { financialRows } from "../test/maintenance-financial-fixture.js";
import {
  reusableMetricContent,
  legacyMetricView,
} from "../src/maintenance-metric-content.js";
import { nextMarketSession } from "../src/market-session.js";
const out = "../../outputs/maintenance-sustainability",
  unit = { symbol: "APH", sector: "Industrials" },
  dates = ["2026-11-23"];
while (dates.length < 21) dates.push(nextMarketSession(dates.at(-1)));
const summaries = [],
  details = [];
for (const scenario of ["unchanged", "new-report-and-revision"]) {
  let rows = financialRows(),
    previous = null,
    newReports = 0,
    revisions = 0,
    recalculations = 0,
    reuses = 0;
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE versions(kind TEXT,hash TEXT,payload TEXT,PRIMARY KEY(kind,hash));",
  );
  for (let i = 0; i < dates.length; i++) {
    const date = dates[i],
      now = Date.parse(date + "T23:00:00Z");
    if (scenario !== "unchanged" && i === 5) {
      const future = rows
        .slice(-4)
        .map((r) => ({
          ...r,
          fiscal_quarter: r.fiscal_quarter + 1,
          period_end: "2026-09-30",
          available_date: dates[6],
          observed_at: dates[5] + "T22:00:00Z",
          revision: r.revision + "-new-report",
        }));
      rows.push(...future);
      newReports++;
    }
    if (scenario !== "unchanged" && i === 12) {
      const old = rows.filter((r) => r.kind === "cash").at(-5),
        r = {
          ...old,
          revision: old.revision + "-revision",
          observed_at: date + "T22:00:00Z",
          available_date: date,
        },
        p = JSON.parse(r.payload);
      p.operatingCashFlow += 45;
      r.payload = JSON.stringify(p);
      rows.push(r);
      revisions++;
    }
    const legacy = legacyMetricView(rows, unit, now),
      next = await reusableMetricContent(rows, unit, now, previous);
    previous = next.content;
    if (next.reused) reuses++;
    else recalculations++;
    for (const [kind, value] of [
      ["legacy", legacy],
      ["semantic", next.content],
    ]) {
      const body = JSON.stringify(value),
        hash = createHash("sha256").update(body).digest("hex");
      db.prepare("INSERT OR IGNORE INTO versions VALUES(?,?,?)").run(
        kind,
        hash,
        body,
      );
    }
    const totals = db
      .prepare(
        "SELECT kind,count(*) versions,sum(length(CAST(payload AS BLOB))) bytes FROM versions GROUP BY kind",
      )
      .all();
    details.push({
      scenario,
      session: date,
      reused: next.reused,
      ...Object.fromEntries(
        totals.flatMap((r) => [
          [r.kind + "Bytes", r.bytes],
          [r.kind + "Versions", r.versions],
        ]),
      ),
    });
  }
  const rowsOut = db
      .prepare(
        "SELECT kind,count(*) versions,sum(length(CAST(payload AS BLOB))) bytes FROM versions GROUP BY kind",
      )
      .all(),
    legacy = rowsOut.find((r) => r.kind === "legacy"),
    semantic = rowsOut.find((r) => r.kind === "semantic");
  for (const row of db.prepare("SELECT payload FROM versions").all())
    assert.equal(
      Buffer.byteLength(row.payload),
      new TextEncoder().encode(row.payload).length,
    );
  const JSsum = db
    .prepare("SELECT payload FROM versions WHERE kind=?")
    .all("semantic")
    .reduce((n, r) => n + Buffer.byteLength(r.payload), 0);
  assert.equal(JSsum, semantic.bytes);
  summaries.push({
    scenario,
    sessions: 21,
    newReports,
    revisions,
    recalculations,
    reuses,
    legacyVersions: legacy.versions,
    legacyBytes: legacy.bytes,
    semanticVersions: semantic.versions,
    semanticBytes: semantic.bytes,
    reduction: 1 - semantic.bytes / legacy.bytes,
    notes:
      "Synthetic financial fixtures; actual current calculations/dedup; logical payload only, excludes historical retained versions, metadata/indexes, raw responses and queue journals",
  });
  db.close();
}
assert.equal(summaries[0].semanticVersions, 1);
assert.equal(summaries[0].reuses, 20);
assert.ok(summaries[1].semanticVersions > 1);
fs.writeFileSync(
  out + "/storage-simulation.json",
  JSON.stringify(
    {
      dates,
      summaries,
      independentCheck:
        "SQLite byte SUM equals independent Buffer/TextEncoder accounting; no production/FMP access",
    },
    null,
    2,
  ),
);
const keys = Object.keys(details[0]);
fs.writeFileSync(
  out + "/storage-simulation.csv",
  [keys.join(","), ...details.map((r) => keys.map((k) => r[k]).join(","))].join(
    "\r\n",
  ),
);
console.log(JSON.stringify(summaries, null, 2));
