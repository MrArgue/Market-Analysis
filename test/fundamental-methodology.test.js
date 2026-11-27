import test from "node:test";
import assert from "node:assert/strict";
import { calculateFundamentals } from "../src/fundamental-math.js";
import {
  candidateRoic,
  normalizationOptions,
  auditRows,
  interestFlags,
  statementIssues,
} from "../src/fundamental-methodology.js";
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + " vs " + b);
function fixture(n = 120) {
  return Array.from({ length: n }, (_, i) => {
    const fiscal_quarter = 1996 * 4 + i;
    const period_end = new Date(Date.UTC(1996, i * 3 + 3, 0))
      .toISOString()
      .slice(0, 10);
    const available_date = new Date(Date.UTC(1996, i * 3 + 3, 20))
      .toISOString()
      .slice(0, 10);
    const common = {
      fiscal_quarter,
      period_end,
      available_date,
      observed_at: "2026-11-27",
      symbol: "APH",
    };
    return [
      {
        ...common,
        kind: "income",
        payload: {
          reportedCurrency: "USD",
          revenue: 100 + i * i,
          operatingIncome: 30 + i,
          ebit: 32 + i,
          incomeTaxExpense: 5 + i / 10,
          incomeBeforeTax: 25 + i,
          netIncome: 20 + i,
          interestExpense: 2,
          verifiedInterestExpense: 2,
        },
      },
      {
        ...common,
        kind: "balance",
        payload: {
          reportedCurrency: "USD",
          totalStockholdersEquity: 100 + i,
          totalDebt: 50,
          cashAndCashEquivalents: 10,
        },
      },
      {
        ...common,
        kind: "cash",
        payload: { reportedCurrency: "USD", operatingCashFlow: 10 + i * i },
      },
      {
        ...common,
        kind: "metrics",
        payload: { returnOnInvestedCapital: (i * i) / 10000 },
      },
    ];
  }).flat();
}
test("all rolling windows, inclusion, population SD and actual sample endpoints", () => {
  const source = fixture();
  for (const years of [5, 10, 15, 20])
    for (const includeCurrent of [false, true]) {
      const rows = calculateFundamentals(source, { years, includeCurrent });
      const last = rows.at(-1).components.roic;
      const selected = rows.slice(
        includeCurrent ? -years * 4 : -years * 4 - 1,
        includeCurrent ? undefined : -1,
      );
      const values = selected.map((r) => r.components.roic.raw),
        mean = values.reduce((a, b) => a + b) / values.length;
      assert.equal(last.n, years * 4);
      close(last.mean, mean);
      close(
        last.deviation,
        Math.sqrt(
          values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length,
        ),
      );
      assert.equal(last.normalizationStart, selected[0].periodEnd);
      assert.equal(last.normalizationEnd, selected.at(-1).periodEnd);
    }
});
test("expanding anchor uses calendar fiscal-end dates, including off-calendar fiscal years", () => {
  const source = fixture();
  for (const row of source) row.fiscal_quarter += 2;
  const result = calculateFundamentals(source, {
    mode: "expanding",
    anchor: "2011-09-01",
    includeCurrent: true,
  }).at(-1).components.roic;
  assert.equal(result.n, 58);
  assert.equal(result.normalizationStart, "2011-09-30");
  assert.equal(result.normalizationEnd, "2025-12-31");
  assert.equal(
    calculateFundamentals(source, {
      mode: "expanding",
      anchor: "2026-01-01",
    }).at(-1).components.roic.n,
    0,
  );
});
test("future observations and later revisions do not enter any comparison mode", () => {
  const full = fixture(100),
    early = full.slice(0, 80 * 4);
  const revision = {
    ...full[40],
    available_date: "2026-12-01",
    observed_at: "2026-12-01",
    payload: { revenue: 999999 },
  };
  for (const mode of ["rolling", "expanding"])
    for (const includeCurrent of [false, true])
      for (const roic of [
        "provider-quarterly",
        "ttm-net-income-proxy-v1",
        "ttm-nopat-v1",
      ]) {
        const options = { mode, includeCurrent, roic, anchor: "2000-01-01" };
        assert.deepEqual(
          calculateFundamentals([...full, revision], options).slice(0, 80),
          calculateFundamentals(early, options),
        );
      }
});
test("candidate TTM NOPAT and beginning/end invested capital are explicit; defaults retain provider ROIC", () => {
  const source = fixture(50);
  const statement = (q, kind) =>
    source.find((r) => r.fiscal_quarter === q && r.kind === kind);
  const q = 1996 * 4 + 49,
    c = candidateRoic(q, statement);
  const inc = [49, 48, 47, 46].map(
    (i) => statement(1996 * 4 + i, "income").payload,
  );
  const sum = (k) => inc.reduce((sum, p) => sum + p[k], 0);
  close(
    c.nopat,
    sum("operatingIncome") *
      (1 - sum("incomeTaxExpense") / sum("incomeBeforeTax")),
  );
  close(
    c.averageCapital,
    [45, 46, 47, 48, 49].reduce((sum, i) => sum + 100 + i + 50 - 10, 0) / 5,
  );
  close(c.value, c.nopat / c.averageCapital);
  close(
    calculateFundamentals(source, { roic: "ttm-net-income-proxy-v1" }).at(-1)
      .components.roic.value,
    sum("netIncome") / c.averageCapital,
  );
  close(
    calculateFundamentals(source).at(-1).components.roic.value,
    (49 * 49) / 10000,
  );
  close(
    calculateFundamentals(source, { roic: "ttm-nopat-v1" }).at(-1).components
      .roic.value,
    c.value,
  );
  statement(q, "balance").payload.reportedCurrency = "EUR";
  assert.ok(
    candidateRoic(q, statement).flags.includes("missing_or_mixed_currency"),
  );
  statement(q, "balance").payload.reportedCurrency = "USD";
  statement(q, "income").payload.incomeBeforeTax = -100000;
  assert.equal(candidateRoic(q, statement).value, null);
});
test("direct burden is workbook baseline; missing, zero, negative and nonpositive EBIT remain distinct", () => {
  const source = fixture(50),
    q = 1996 * 4 + 49,
    statement = (q, kind) =>
      source.find((r) => r.fiscal_quarter === q && r.kind === kind);
  const c = calculateFundamentals(source).at(-1).components.interest;
  close(c.raw, c.baseline - c.value);
  const p = statement(q, "income").payload;
  p.interestExpense = 0;
  p.verifiedInterestExpense = null;
  assert.ok(
    interestFlags(q, statement).includes(
      "provider_reported_zero_interest_unverified",
    ),
  );
  p.interestExpense = -1;
  assert.ok(
    interestFlags(q, statement).includes("provider_negative_interest_expense"),
  );
  delete p.interestExpense;
  assert.ok(interestFlags(q, statement).includes("missing_interest_expense"));
  for (let i = 0; i < 4; i++) statement(q - i, "income").payload.ebit = -1;
  assert.ok(interestFlags(q, statement).includes("nonpositive_ttm_ebit"));
});
test("caps, validation and source audit keep units and missing/zero distinctions", () => {
  const rows = calculateFundamentals(fixture(), { cap: 1 });
  assert.ok(
    Object.values(rows.at(-1).components).every(
      (c) => c.capped === null || Math.abs(c.capped) <= 1,
    ),
  );
  for (const input of [
    { years: 7 },
    { cap: 0 },
    { cap: Infinity },
    { anchor: "2011-02-30" },
    { includeCurrent: "true" },
    { roic: "x" },
  ])
    assert.throws(() => normalizationOptions(input));
  const source = fixture(1);
  source[0].payload.interestExpense = 0;
  source[0].revision = "hash";
  source[0].source = "fmp/stable/income-statement";
  const audit = auditRows(source),
    zero = audit.find((r) => r.field === "interestExpense");
  assert.equal(zero.value, 0);
  assert.equal(zero.units, "USD");
  assert.match(zero.flags, /provider_reported_zero/);
  assert.equal(zero.revision, "hash");
  assert.equal(audit.find((r) => r.field === "totalEquity").value, null);
  assert.ok(audit.every((r) => !Object.hasOwn(r, "payload")));
});

test("filing discrepancy flags do not survive a provider correction", () => {
  const cash = {
    symbol: "APH",
    kind: "cash",
    period_end: "2010-03-31",
    payload: { operatingCashFlow: 113843000 },
  };
  assert.equal(statementIssues(cash).length, 1);
  assert.match(auditRows([cash])[0].filingReference, /sec.gov/);
  cash.payload.operatingCashFlow = 31843000;
  assert.deepEqual(statementIssues(cash), []);
  const interest = {
    symbol: "XOM",
    kind: "income",
    period_end: "2025-12-31",
    payload: { interestExpense: -80000000 },
  };
  assert.equal(statementIssues(interest).length, 1);
  interest.payload.interestExpense = 163000000;
  assert.deepEqual(statementIssues(interest), []);
});
