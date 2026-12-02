import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { calculateFundamentals, fiscalQuarter } from '../src/fundamental-math.js';
import { fundamentalOperator, handleFundamentals } from '../src/fundamental-data.js';
import { createDiagnosticsHandler } from '../src/diagnostics.js';
import worker from '../src/index.js';

const base = 1990 * 4;
function fixtures(n) {
  return Array.from({ length: n }, (_, i) => {
    const q = base + i;
    const end = new Date(Date.UTC(1990, (i + 1) * 3, 0)).toISOString().slice(0, 10);
    const available = new Date(Date.UTC(1990, (i + 1) * 3, 20)).toISOString().slice(0, 10);
    const revenue = 1000 + i * 4 + i ** 2;
    const common = { fiscal_quarter: q, period_end: end, available_date: available, observed_at: '2026-11-26' };
    return [
      { ...common, kind: 'income', payload: { revenue, operatingIncome: revenue * (0.1 + i ** 2 / 100000),
        ebit: 140 + i * 2, verifiedInterestExpense: 30 - i / 5 } },
      { ...common, kind: 'cash', payload: { operatingCashFlow: 60 + i ** 2 / 20 } },
      { ...common, kind: 'metrics', payload: { returnOnInvestedCapital: i ** 2 / 100000 } },
    ];
  }).flat();
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' vs ' + expected);

test('strict prior comparison, 80 quarters and population standard deviation', () => {
  const rows = calculateFundamentals(fixtures(120));
  const last = rows.at(-1).components.roic;
  close(last.baseline, rows.slice(-13, -1).reduce((sum, row) => sum + row.components.roic.value, 0) / 12);
  close(last.raw, last.value - last.baseline);
  const samples = rows.slice(-81, -1).map(row => row.components.roic.raw);
  const mean = samples.reduce((a,b) => a+b, 0) / 80;
  assert.equal(last.n, 80);
  close(last.mean, mean);
  close(last.deviation, Math.sqrt(samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / 80));
  assert.equal(rows[12].components.roic.n, 0);
  assert.equal(rows[31].components.roic.z, null);
  assert.equal(rows[32].components.roic.n, 20);
});

test('future quarters and subsequently observed revisions cannot change an earlier signal', () => {
  const source = fixtures(60);
  const first = calculateFundamentals(source.slice(0, -6));
  const revision = { ...source[100], available_date: '2026-10-01', observed_at: '2026-12-01', payload: { operatingCashFlow: 1 } };
  assert.deepEqual(calculateFundamentals([...source, revision]).slice(0,-2), first);
});

test('interest distinguishes verified zeros, missing expenses and nonpositive EBIT', () => {
  const zero = fixtures(45);
  for (const row of zero.filter(r => r.kind === 'income')) row.payload.verifiedInterestExpense = 0;
  const result = calculateFundamentals(zero).at(-1);
  assert.equal(result.components.interest.z, 0);
  assert.equal(result.components.interest.legacyZ, null);
  const latest = zero.at(-3);
  latest.payload.verifiedInterestExpense = null;
  assert.equal(calculateFundamentals(zero).at(-1).components.interest.value, null);
  latest.payload.verifiedInterestExpense = 0;
  for (const ebit of [0,-1]) {
    for (const row of zero.slice(-12).filter(r => r.kind === 'income')) row.payload.ebit = ebit;
    assert.equal(calculateFundamentals(zero).at(-1).components.interest.value, null);
  }
});

test('CFO rejects nonpositive and small comparison denominators, preserving legacy arithmetic', () => {
  for (const amount of [-2, 0, 0.01]) {
    const source = fixtures(45);
    for (const row of source.filter(r => r.kind === 'cash')) row.payload.operatingCashFlow = amount;
    source.at(-2).payload.operatingCashFlow = 100;
    const cash = calculateFundamentals(source).at(-1).components.cash;
    assert.equal(cash.raw, null);
    assert.ok(cash.flags.includes('nonpositive_or_small_cfo_baseline'));
    assert.equal(Number.isFinite(cash.legacy), amount !== 0);
  }
});

test('missing quarters, capped components, score breadth and Financials', () => {
  const rows = fixtures(45);
  rows.at(-1).payload.returnOnInvestedCapital = 400;
  const result = calculateFundamentals(rows).at(-1);
  assert.ok(result.components.roic.z > 2);
  assert.equal(result.components.roic.capped, 2);
  assert.equal(result.count, 5);
  assert.equal(result.scoreBreadth, Object.values(result.components).filter(row => row.z > 0).length);
  const partial = calculateFundamentals(rows.slice(0, -1)).at(-1);
  assert.equal(partial.count, 4);
  assert.ok(Number.isFinite(partial.robust));
  const gap = calculateFundamentals(rows.filter(row => row.fiscal_quarter !== base + 36)).at(-1);
  assert.equal(gap.components.roic.baseline, null);
  assert.equal(gap.robust, null);
  assert.equal(calculateFundamentals(rows, { financial: true }).at(-1).uncapped, null);
  for (const row of rows.filter(r => r.kind === 'metrics')) row.payload.returnOnInvestedCapital = 1;
  assert.equal(calculateFundamentals(rows).at(-1).components.roic.z, null);
});

test('uses latest required filing date and conservatively delays to following trading session', () => {
  const records = fixtures(45);
  records.at(-2).available_date = '2026-11-25';
  const last = calculateFundamentals(records).at(-1);
  assert.equal(last.available, '2026-11-25');
  assert.equal(last.eligibleSession, '2026-11-27');
  assert.equal(fiscalQuarter({ date: '2024-12-30', fiscalYear: 2025, period: 'Q1' }), 2025 * 4);
});

function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0002_market_history.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0003_fundamental_momentum.sql', import.meta.url), 'utf8'));
  const prepare = query => ({
    bind(...args) {
      const statement = sql.prepare(query);
      return {
        first: async () => statement.get(...args), all: async () => ({ results: statement.all(...args) }),
        run: async () => statement.run(...args),
      };
    },
  });
  async function batch(statements) {
    sql.exec('BEGIN');
    try {
      for (const statement of statements) await statement.run();
      sql.exec('COMMIT');
    } catch (error) {
      sql.exec('ROLLBACK');
      throw error;
    }
  }
  return { sql, DB: { prepare, batch } };
}

test('migration, checkpoints, concurrent claims, resumable errors, revisions, and read-only CSV', async () => {
  const { sql, DB } = database();
  const calls = [];
  const env = { DB, FMP_API_KEY: 'fixture-secret' };
  let now = Date.parse('2026-11-26');
  let fail = true;
  let refresh = false;
  const fetchImpl = async url => {
    const parsed = new URL(url);
    const path = parsed.pathname.split('/').at(-1);
    calls.push([path, parsed.searchParams.get('limit')]);
    if (path === 'cash-flow-statement' && fail) return new Response(null, { status: 429 });
    if (path === 'profile') return Response.json([{ symbol: 'AAPL', cik: '0000320193', companyName: 'Apple', sector: 'Technology' }]);
    if (path === 'earnings') return Response.json([{ symbol: 'AAPL', date: '2026-07-20' }]);
    return Response.json([{ symbol: 'AAPL', fiscalYear: 2026, period: 'Q2', date: '2026-06-30',
      filingDate: path === 'key-metrics' ? undefined : '2026-07-23', acceptedDate: '2026-07-24 16:42:10',
      interestExpense: 0, revenue: refresh && path === 'income-statement' ? 105 : 100,
      operatingCashFlow: 55, returnOnInvestedCapital: 0.12 }]);
  };
  const step = () => fundamentalOperator(env, '/diagnostics/fundamentals/step', { symbol: 'AAPL' }, fetchImpl, () => now);
  const claim = await Promise.all([step(), step()]);
  assert.deepEqual(claim.map(r => r.status).sort(), [200,409]);
  await step();
  await step();
  assert.equal((await step()).status, 502);
  fail = false;
  for (let i = 0; i < 4; i++) assert.equal((await step()).status, 200);
  assert.equal(sql.prepare('SELECT count(*) n FROM fundamental_statements').get().n, 5);
  const publicRequest = format => handleFundamentals(new Request('https://app.test/api?symbol=AAPL&format=' + format), { DB });
  const first = await (await publicRequest('json')).json();
  assert.equal(first.rows[0].earningsDate, '2026-07-20');
  assert.equal(first.rows[0].available, '2026-07-24');
  assert.equal(first.rows[0].components.interest.value, null);
  assert.match(await (await publicRequest('csv')).text(), /components.roic.baseline/);
  const comparison = await handleFundamentals(new Request('https://app.test/api?symbol=AAPL&view=comparison&years=5&includeCurrent=true&cap=3'),{DB});
  const comparisonData=await comparison.json();assert.equal(comparisonData.methodology,'fumo-research-v2');assert.equal(comparisonData.settings.years,5);assert.equal(comparisonData.settings.includeCurrent,true);
  const audit=await handleFundamentals(new Request('https://app.test/api?symbol=AAPL&format=audit-csv'),{DB});
  const auditText=await audit.text();assert.match(auditText,/provider_reported_zero/);assert.match(auditText,/interestExpense/);assert.doesNotMatch(auditText,/fixture-secret/);
  assert.equal((await handleFundamentals(new Request('https://app.test/api?symbol=AAPL&view=comparison&years=7'),{DB})).status,400);
  assert.equal((await handleFundamentals(new Request('https://app.test/api?symbol=AAPL&view=comparison&includeCurrent=yes'),{DB})).status,400);
  assert.equal((await handleFundamentals(new Request('https://app.test/api?symbol=AAPL&view=comparison&format=csv'),{DB})).headers.get('Content-Type'),'text/csv; charset=utf-8');
  assert.deepEqual((await (await publicRequest('json')).json()).rows,first.rows);

  assert.equal((await (await step()).json()).calls, 0);
  now += 86400000;
  refresh = true;
  for (let i = 0; i < 7; i++) assert.equal((await step()).status, 200);
  assert.equal(sql.prepare('SELECT count(*) n FROM fundamental_statements').get().n, 6);
  assert.deepEqual((await (await publicRequest('json')).json()).rows, first.rows);
  assert.ok(calls.some(([path, limit]) => path === 'income-statement' && limit === '120'));
  assert.ok(calls.some(([path, limit]) => path === 'income-statement' && limit === '8'));
});

test('protected probe sends exactly one request and redacts errors and credentials', async () => {
  let calls = 0;
  const makeHandler = authenticate => createDiagnosticsHandler({
    authenticate: async () => ({ status: authenticate ? 200 : 403 }),
    fetchImpl: async () => { calls++; throw Error('fixture-secret'); },
  });
  const request = () => new Request('https://app.test/diagnostics/fundamentals/probe', {
    method: 'POST', headers: { Origin: 'https://app.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: true, symbol: 'AAPL', kind: 'income' }),
  });
  assert.equal((await makeHandler(false)(request(), { FMP_API_KEY: 'fixture-secret' })).status, 403);
  assert.equal(calls, 0);
  const result = await makeHandler(true)(request(), { FMP_API_KEY: 'fixture-secret' });
  assert.equal(calls, 1);
  assert.doesNotMatch(await result.text(), /fixture-secret/);
  assert.match(await (await worker.fetch(new Request('https://app.test/fundamental-momentum'))).text(), /Quarterly calculations/);
  const script = await (await worker.fetch(new Request('https://app.test/fundamental-momentum.js'))).text();
  assert.doesNotThrow(() => new Function(script));
});


test('stored pilot methodology reads preserve warnings, never fetch FMP and cannot write D1', async () => {
  const {sql,DB}=database();
  sql.prepare('INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)').run('PLD','fixture-cik','Prologis','Real Estate','REIT','2026-11-27');
  sql.prepare('INSERT INTO fundamental_ingestion(symbol,completed_at) VALUES(?,?)').run('PLD','2026-11-27');
  for(const row of fixtures(45)) sql.prepare('INSERT INTO fundamental_statements(symbol,kind,fiscal_quarter,period_end,available_date,observed_at,source,revision,payload) VALUES(?,?,?,?,?,?,?,?,?)').run('PLD',row.kind,row.fiscal_quarter,row.period_end,row.available_date,row.observed_at,'fmp/stable/fixture',String(row.fiscal_quarter),JSON.stringify(row.payload));
  const readOnly={prepare(query){assert.match(query,/^SELECT /);return DB.prepare(query);}};
  const changes=sql.prepare('SELECT total_changes() n').get().n;
  const originalFetch=globalThis.fetch;
  let calls=0;globalThis.fetch=async()=>{calls++;throw Error('Network forbidden for stored research');};
  try {
    for(const roic of ['provider-quarterly','ttm-net-income-proxy-v1','ttm-nopat-v1']) {
      const response=await handleFundamentals(new Request('https://app.test/api?symbol=PLD&view=comparison&years=5&includeCurrent=true&cap=3&roic='+roic),{DB:readOnly});
      assert.equal(response.status,200);const result=await response.json();assert.equal(result.rows.length,45);assert.ok(result.flags.includes('reit_accounting_review'));
    }
    for(const format of ['csv','audit-csv']) assert.equal((await handleFundamentals(new Request('https://app.test/api?symbol=PLD&view=comparison&format='+format),{DB:readOnly})).status,200);
  } finally {globalThis.fetch=originalFetch;}
  assert.equal(calls,0);assert.equal(sql.prepare('SELECT total_changes() n').get().n,changes);
});
