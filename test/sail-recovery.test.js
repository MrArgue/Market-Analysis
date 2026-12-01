import test from "node:test";
import assert from "node:assert/strict";
import review from "../src/sail-reviewed-history.json" with { type: "json" };
import {
  reviewedFundamentalIssue,
  readFundamentalQuarantine,
  fundamentalQuarantineKey,
  eligibleFundamentalCompanies,
} from "../src/fundamental-quarantine.js";
import { researchIdentity } from "../src/fundamental-study-identities.js";
import { validateKnownListingHistory } from "../src/price-quarantine.js";
import {
  ingestionSeriesCounts,
  validationFailure,
  failureRequestKey,
} from "../src/ingestion-diagnostics.js";
import { createExpansionOperator } from "../src/fundamental-expansion.js";
import { milestone500Manifest } from "../src/ingestion-milestones.js";
import { fixture } from "./ingestion-fixture.js";
import { handleFundamentals } from "../src/fundamental-data.js";
import { handleFinancialFactor } from "../src/financial-factor-data.js";
const rows = () =>
  review.reviewedDateIds.map(([date, cik]) => ({
    symbol: "SAIL",
    cik: "000" + cik,
    date,
    period: "Q1",
    reportedCurrency: "USD",
    revenue: 100,
  }));
test("reviewed SAIL receipt is rejected as a dataset; no blanket issuer alias or changed response accepted", () => {
  const raw = rows(),
    original = structuredClone(raw),
    q = reviewedFundamentalIssue("SAIL", "income-statement", "2030781", raw);
  assert.equal(q.rule, review.rule);
  assert.equal(q.invalidObservations, 21);
  assert.equal(q.affectedObservations, 38);
  assert.deepEqual(raw, original);
  assert.throws(() => researchIdentity("SAIL", ["2030781", "1627857"]));
  for (const changed of [
    raw.slice(1),
    [...raw, { ...raw[0] }],
    raw.map((r, i) => (i ? r : { ...r, cik: "999999" })),
    raw.map((r, i) => (i ? r : { ...r, symbol: "OTHER" })),
  ])
    assert.equal(
      reviewedFundamentalIssue("SAIL", "income-statement", "2030781", changed),
      null,
    );
  assert.equal(
    reviewedFundamentalIssue("SAIL", "balance-sheet-statement", "2030781", raw),
    null,
  );
});
test("current SAIL listing prices cannot inherit pre-IPO predecessor bars; source values stay intact", () => {
  const raw = [
      { date: "2022-06-30", adjClose: 55 },
      { date: "2025-02-13", adjClose: 22 },
    ],
    before = structuredClone(raw);
  assert.throws(
    () => validateKnownListingHistory("SAIL", raw),
    (e) => e.rule === "pre_relisting_security_history",
  );
  assert.deepEqual(raw, before);
  assert.doesNotThrow(() => validateKnownListingHistory("SAIL", raw.slice(1)));
  assert.doesNotThrow(() => validateKnownListingHistory("OTHER", raw));
});
test("diagnostics exposes safe saved identity failure and splits shared references from stocks", () => {
  const e = {
    state: "paused",
    cursor: 0,
    engineSequence: 1412,
    work: [{ type: "financial", symbol: "SAIL", stage: 1 }],
    validationError:
      "Conflicting company identifiers for SAIL; expected 2030781; reported 1627857",
    reusedPrices: ["SAIL", "SPY", "XLK"],
    completedPrices: ["HUBS"],
  };
  const f = validationFailure(e, {
    state: "checked",
    http: 200,
    ordinal: 1,
    row_count: 38,
  });
  assert.equal(f.category, "security_identity_conflict");
  assert.equal(f.endpoint, "income-statement");
  assert.equal(f.receipt.rows, 38);
  assert.equal(f.expectedCompanyId, "2030781");
  assert.deepEqual(f.reportedCompanyIds, ["1627857"]);
  assert.equal(failureRequestKey(e), "financial:SAIL:income-statement");
  assert.deepEqual(
    ingestionSeriesCounts(e, [
      { representative: "SAIL" },
      { representative: "HUBS" },
    ]),
    {
      validatedPriceHistories: 4,
      validatedStockHistories: 2,
      validatedReferenceHistories: 2,
    },
  );
  assert.ok(
    !JSON.stringify(
      validationFailure({
        ...e,
        validationError: "https://provider.test?apikey=SECRET",
      }),
    ).includes("SECRET"),
  );
  assert.equal(validationFailure({ ...e, state: "loading" }), null);
});
test("saved SAIL receipt can quarantine at unchanged attempts, preserve sources/profile, skip unfetched financials and continue another company", async () => {
  const f = fixture({ manifest: milestone500Manifest, reused: 499 }),
    spec = milestone500Manifest.spec,
    prefix = spec.id + ":";
  f.sql.prepare("DELETE FROM fundamental_statements WHERE symbol='SAIL'").run();
  f.sql.prepare("DELETE FROM fundamental_ingestion WHERE symbol='SAIL'").run();
  const originals = f.sql
    .prepare("SELECT * FROM fundamental_statements ORDER BY symbol,kind")
    .all();
  const storedIncome = rows(),
    storedProfile = [
      {
        symbol: "SAIL",
        cik: "2030781",
        companyName: "fixture",
        sector: "Technology",
      },
    ],
    beforeReceipt = JSON.stringify(storedIncome);
  let count = 2,
    newCalls = 0;
  const engine = createExpansionOperator(milestone500Manifest, {
    boundedPreflight: true,
    datasetQuarantine: true,
    jobId: "saved-fixture-job",
    guard: async () => {},
    attempts: async () => count,
    requestUnit: async (key, details, url, options) => {
      if (key === "financial:SAIL:profile")
        return { rows: storedProfile, attempt: 1 };
      if (key === "financial:SAIL:income-statement")
        return { rows: storedIncome, attempt: 1 };
      newCalls++;
      count++;
      return { rows: await (await f.fetcher(url, options)).json(), attempt: 1 };
    },
  });
  const step = async () => {
    const j = f.read(prefix + "job");
    const response = await engine(
      f.env,
      {
        confirm: true,
        action:
          !j || j.state === "preparing"
            ? "start"
            : j.state === "paused"
              ? "retry"
              : "step",
        id: "saved-fixture-job",
        recoveryBookmark: "fixture-bookmark",
      },
      f.fetcher,
      f.clock,
    );
    assert.equal(response.status, 200, await response.text());
    f.tick();
  };
  while (f.read(prefix + "job")?.state !== "loading") await step();
  let j = f.read(prefix + "job");
  assert.equal(j.work[j.cursor].symbol, "SAIL");
  await step();
  await step();
  const q = await readFundamentalQuarantine(f.env.DB, "SAIL");
  assert.equal(q.status, "quarantined");
  assert.equal(count, 2);
  assert.equal(newCalls, 0);
  assert.equal(JSON.stringify(storedIncome), beforeReceipt);
  assert.equal(
    f.sql
      .prepare(
        "SELECT count(*) n FROM fundamental_statements WHERE symbol='SAIL'",
      )
      .get().n,
    0,
  );
  assert.ok(
    f.sql
      .prepare("SELECT * FROM fundamental_companies WHERE symbol='SAIL'")
      .get(),
  );
  for (let i = 0; i < 5; i++) await step();
  assert.equal(count, 2);
  await step();
  assert.equal(newCalls, 1);
  assert.equal(f.read(prefix + "job").state, "loading");
  for (const row of originals)
    assert.deepEqual(
      f.sql
        .prepare(
          "SELECT * FROM fundamental_statements WHERE symbol=? AND kind=? AND revision=?",
        )
        .get(row.symbol, row.kind, row.revision),
      row,
    );
  for (const handler of [handleFundamentals, handleFinancialFactor]) {
    const response = await handler(
      new Request("https://app.test/api/fundamental-momentum?symbol=SAIL"),
      f.env,
    );
    assert.equal(response.status, 404); // Existing public catalog remains limited to its prior company scope.
  }
  assert.equal(
    eligibleFundamentalCompanies({
      companies: [{ symbol: "SAIL", statements: [{ value: 100 }] }],
      fundamentalQuarantines: [q],
    })[0].statements.length,
    0,
  );
  assert.ok(f.read(fundamentalQuarantineKey("SAIL")));
});
