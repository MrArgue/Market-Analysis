import {currentFinancialStatements} from './current-financial-reader.js';
import {ingestionMembers as researchUniverseMembers} from './ingestion-manifest.js';
import frozenUniverse from '../docs/factor-universe-20261127.json' with {type:'json'};
import {normalizedCompanyId} from './company-identity-audit.js';
import {readFundamentalQuarantine} from './fundamental-quarantine.js';
import frozenResearchSample from '../docs/fundamental-sample-50.json' with {type:'json'};
import { normalizationOptions, comparisonMethodology, auditRows } from './fundamental-methodology.js';
import { profileEvidence } from './exclusion-audit.js';
import { validDate } from './technical.js';
import { calculateFundamentals, fiscalQuarter, methodology } from './fundamental-math.js';

export const pilot = {
  AAPL: 'Apple', APH: 'Amphenol', MSFT: 'Microsoft', CAT: 'Caterpillar', XOM: 'Exxon Mobil',
  AMZN: 'Amazon', JPM: 'JPMorgan Chase', PLD: 'Prologis', PLTR: 'Palantir Technologies',
};
const priorResearchCompanies={...pilot,...Object.fromEntries(frozenResearchSample.selected.map(c=>[c.symbol,c.name]))};
export const storedResearchCompanies={...priorResearchCompanies,...Object.fromEntries(researchUniverseMembers.filter(m=>!Object.hasOwn(priorResearchCompanies,m.representative)).map(m=>[m.representative,m.representative]))};
const investmentRepresentatives = new Map(frozenUniverse.entries.map(entry => [entry.representative, entry.companyId]));

export function isCurrentFinancialCandidate(symbol) {
  return investmentRepresentatives.has(symbol);
}

export function matchesCurrentFinancialIssuer(symbol, company) {
  return isCurrentFinancialCandidate(symbol) && normalizedCompanyId(company?.cik) === investmentRepresentatives.get(symbol);
}

// A profile alone may be left by partial ingestion. Require the completed
// native publication as well as the exact manifest registrant for new names.
export async function hasCurrentFinancialBaseline(db, symbol, company) {
  if (!matchesCurrentFinancialIssuer(symbol, company)) return false;
  return Boolean(await db.prepare('SELECT 1 FROM fundamental_results WHERE symbol=? AND methodology=? AND available_date IS NOT NULL LIMIT 1').bind(symbol, methodology).first());
}

const stages = {
  profile: 'profile',
  income: 'income-statement',
  balance: 'balance-sheet-statement',
  cash: 'cash-flow-statement',
  metrics: 'key-metrics',
  earnings: 'earnings',
};
const probes = {
  ...stages,
  'as-reported-income': 'income-statement-as-reported',
  'as-reported-balance': 'balance-sheet-statement-as-reported',
  'as-reported-cash': 'cash-flow-statement-as-reported',
  'historical-membership': 'historical-sp500-constituent',
  'adjusted-prices': 'historical-price-eod/dividend-adjusted',
  delisted: 'delisted-companies',
  'delisted-prices': 'historical-price-eod/dividend-adjusted',
};
export const fundamentalProbeKinds = Object.keys(probes);
const kinds = Object.keys(stages);
const noStore = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (value, status = 200) => Response.json(value, { status, headers: noStore });
const present = value => Number.isFinite(value);
const date = value => typeof value === 'string' && validDate(value.slice(0, 10)) ? value.slice(0, 10) : null;
const nextDate = (value, days) => new Date(Date.parse(value) + days * 86400000).toISOString().slice(0, 10);

async function provider(env, kind, symbol, limit, fetchImpl) {
  const params = new URLSearchParams({ apikey: env.FMP_API_KEY });
  if (kind !== 'delisted' && kind !== 'historical-membership') params.set('symbol', kind === 'delisted-prices' ? 'ATVI' : symbol);
  if (kind === 'adjusted-prices' || kind === 'delisted-prices') {
    params.set('from', '2020-01-01');
    params.set('to', '2020-02-01');
  } else if (kind === 'delisted') {
    params.set('page', '0');
    params.set('limit', '10');
  } else if (kind !== 'profile' && kind !== 'historical-membership') {
    params.set('limit', String(limit));
    if (kind !== 'earnings') params.set('period', 'quarter');
  }
  let http = null;
  let bytes = null;
  try {
    const response = await fetchImpl('https://financialmodelingprep.com/stable/' + probes[kind] + '?' + params, {
      redirect: 'manual', signal: AbortSignal.timeout(12000),
    });
    http = response.status;
    if (!response.ok) {
      await response.body?.cancel();
      return { http, bytes, rows: null, retryAfter: http === 429 ? response.headers.get('Retry-After') : null };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let body = '';
    bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2000000) {
        await reader.cancel();
        return { http, bytes, rows: null };
      }
      body += decoder.decode(value, { stream: true });
    }
    const rows = JSON.parse(body + decoder.decode());
    return { http, bytes, rows: Array.isArray(rows) ? rows : null };
  } catch {
    return { http, bytes, rows: null };
  }
}

function evidence(kind, symbol, result) {
  const { rows, ...metadata } = result;
  if (!rows) return { ...metadata, kind, symbol, calls: 1, usable: false };
  const observations = rows.map(row => ({
    fiscalQuarter: fiscalQuarter(row), periodEnd: date(row.date ?? row.dateAdded ?? row.delistedDate),
    filingDate: date(row.filingDate ?? row.fillingDate), acceptedAt: date(row.acceptedDate) ? row.acceptedDate : null,
    interestExpense: present(row.interestExpense) ? row.interestExpense : null,
    quarterlyRoic: present(row.returnOnInvestedCapital) ? row.returnOnInvestedCapital : null,
    earningsDate: kind === 'earnings' ? date(row.date) : null,
  }));
  const dates = observations.map(row => row.periodEnd).filter(Boolean).sort();
  const quarters = [...new Set(observations.map(row => row.fiscalQuarter).filter(Number.isInteger))].sort((a, b) => a - b);
  const gaps = [];
  for (let q = quarters[0]; q < quarters.at(-1); q++) {
    if (!quarters.includes(q)) gaps.push(Math.floor(q / 4) + ' Q' + (q % 4 + 1));
  }
  return {
    ...metadata, kind, symbol, calls: 1, usable: rows.length > 0, count: rows.length,
    firstDate: dates[0] ?? null, lastDate: dates.at(-1) ?? null, gaps,
    duplicateFiscalQuarterRows: observations.filter(row => row.fiscalQuarter !== null).length - quarters.length,
    zeroInterest: observations.filter(r => r.interestExpense === 0).length,
    missingInterest: observations.filter(r => r.interestExpense === null).length,
    negativeInterest: observations.filter(r => r.interestExpense < 0).length,
    roicCount: observations.filter(r => r.quarterlyRoic !== null).length,
    fields: [...new Set(rows.slice(0, 3).flatMap(r => Object.keys(r)))],
    observations: observations.slice(0, 120),
    caveat: 'A single snapshot cannot establish original versus restated values or verify reported zero interest.',
  };
}

export async function normalize(row, kind, symbol, observed, periodEnd = date(row.date), q = fiscalQuarter(row)) {
  if (row.symbol !== symbol || q === null || !periodEnd || periodEnd > observed.slice(0, 10)) return null;
  const filing = date(row.filingDate ?? row.fillingDate);
  const accepted = date(row.acceptedDate) ? row.acceptedDate : null;
  const earnings = kind === 'earnings' ? date(row.date) : null;
  const reported = [filing, date(accepted)].filter(value => value > periodEnd && value <= observed.slice(0, 10)).sort().at(-1);
  const payload = Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]]));
  if (kind === 'income') {
    const interest = row.interestExpense;
    payload.verifiedInterestExpense = present(interest) && interest > 0 ? interest : null;
    payload.ebit = present(row.ebit) ? row.ebit
      : present(row.incomeBeforeTax) && payload.verifiedInterestExpense !== null
        ? row.incomeBeforeTax + payload.verifiedInterestExpense : null;
  }
  const revisionInput = JSON.stringify(payload);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(revisionInput));
  const revision = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  return { symbol, kind, q, periodEnd, filing, accepted, earnings, availability: reported ?? null, revision, payload: revisionInput };
}

async function saveStatements(db, symbol, kind, rows, observed) {
  let records;
  if (kind === 'earnings') {
    const { results: periods } = await db.prepare(
      "SELECT DISTINCT fiscal_quarter, period_end FROM fundamental_statements WHERE symbol=? AND kind='income' ORDER BY period_end"
    ).bind(symbol).all();
    // Match releases to the most recent reported fiscal period only when the
    // release is within 100 days of the period and precedes the next period.
    records = await Promise.all(rows.map(row => {
      const released = date(row.date);
      const period = periods.findLast(p => p.period_end < released && nextDate(p.period_end, 100) >= released);
      return period ? normalize(row, kind, symbol, observed, period.period_end, period.fiscal_quarter) : null;
    }));
  } else {
    records = await Promise.all(rows.map(row => normalize(row, kind, symbol, observed)));
  }
  return records.filter(Boolean);
}

export function prepareStatements(results) {
  const seen = new Set();
  const filings = new Map();
  for (const row of results) {
    if (row.kind === 'metrics' || row.kind === 'earnings' || !row.available_date) continue;
    const stamp = row.fiscal_quarter + ':' + row.kind;
    if (!filings.has(stamp)) filings.set(stamp, row.available_date);
  }
  return results.map(row => {
    const key = row.fiscal_quarter + ':' + row.kind;
    const revision = seen.has(key);
    seen.add(key);
    let availability = row.available_date;
    // Vendor ratios lack publication timestamps. Link only when all three
    // filings are dated, and disclose that the ratio vintage is inferred.
    if (row.kind === 'metrics' && !availability) {
      const dates = ['income', 'balance', 'cash'].map(kind => filings.get(row.fiscal_quarter + ':' + kind));
      if (dates.every(Boolean)) availability = dates.sort().at(-1);
    }
    if (revision) availability = [availability, row.observed_at.slice(0, 10)].filter(Boolean).sort().at(-1);
    return { ...row, provider_available_date: row.available_date, available_date: availability, payload: JSON.parse(row.payload) };
  });
}

async function publish(db, symbol, token, now) {
  const company = await db.prepare('SELECT * FROM fundamental_companies WHERE symbol=?').bind(symbol).first();
  const { results } = await db.prepare(
    'SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at, revision'
  ).bind(symbol).all();
  const statements = prepareStatements(results);
  const calculated = calculateFundamentals(statements, { financial: company.sector === 'Financials' || symbol === 'JPM' });
  const batch = [];
  for (let i = 0; i < calculated.length; i += 10) {
    batch.push(db.prepare(`INSERT INTO fundamental_results
      SELECT ?, ?, json_extract(value,'$.fiscalQuarter'), json_extract(value,'$.available'),
        json_extract(value,'$.eligibleSession'), value FROM json_each(?)
      WHERE EXISTS (SELECT 1 FROM fundamental_ingestion WHERE symbol=? AND lease_token=?)
      ON CONFLICT(symbol,methodology,fiscal_quarter) DO UPDATE SET
        available_date=excluded.available_date, eligible_session=excluded.eligible_session, payload=excluded.payload`)
      .bind(symbol, methodology, JSON.stringify(calculated.slice(i, i + 10)), symbol, token));
  }
  batch.push(db.prepare('UPDATE fundamental_ingestion SET cursor=0, completed_at=? WHERE symbol=? AND lease_token=?').bind(now, symbol, token));
  await db.batch(batch);
  return calculated.length;
}

export async function fundamentalOperator(env, path, input, fetchImpl = fetch, clock = Date.now, allowed = pilot) {
  const { symbol, kind } = input;
  if (!Object.hasOwn(allowed, symbol ?? '')) return reply({ error: 'Select a pilot ticker.' }, 400);
  if (!env.FMP_API_KEY?.trim()) return reply({ error: 'FMP_API_KEY is unavailable in this execution environment.' }, 503);
  if (path.endsWith('/probe')) {
    if (!Object.hasOwn(probes, kind ?? '')) return reply({ error: 'Unknown probe.' }, 400);
    return reply(evidence(kind, symbol, await provider(env, kind, symbol, 120, fetchImpl)));
  }
  const db = env.DB;
  if (!db?.batch) return reply({ error: 'DB binding unavailable.' }, 503);
  const start = clock();
  const observed = new Date(start).toISOString();
  const token = crypto.randomUUID();
  let lease;
  try {
    const quarantine = await readFundamentalQuarantine(db,symbol);
    if(quarantine)return reply({symbol,state:'quarantined',error:'Financial dataset requires reviewed reconciliation before ingestion or calculation.',providerRequests:0},409);
    lease = await db.prepare(`INSERT INTO fundamental_ingestion(symbol, lease_token, lease_until) VALUES (?,?,?)
      ON CONFLICT(symbol) DO UPDATE SET lease_token=excluded.lease_token, lease_until=excluded.lease_until
      WHERE fundamental_ingestion.lease_until<=?
      RETURNING cursor, completed_at`).bind(symbol, token, start + 120000, start).first();
    if (!lease) return reply({ error: 'An ingestion step is already running.' }, 409);
    if(await readFundamentalQuarantine(db,symbol))return reply({symbol,state:'quarantined',error:'Financial dataset requires reviewed reconciliation before ingestion or calculation.',providerRequests:0},409);
    if (lease.cursor === 0 && lease.completed_at && start - Date.parse(lease.completed_at) < 86400000) {
      return reply({ symbol, state: 'ready', completedAt: lease.completed_at, calls: 0 });
    }
    if (lease.cursor === kinds.length) {
      return reply({ symbol, state: 'ready', quarters: await publish(db, symbol, token, observed), completedAt: observed, calls: 0 });
    }
    const stage = kinds[lease.cursor];
    const result = await provider(env, stage, symbol, lease.completed_at ? 8 : 120, fetchImpl);
    if (!result.rows) return reply({ ...evidence(stage, symbol, result), error: 'Provider request failed. Check diagnostics and resume this step.' }, 502);
    const reserved = await db.prepare('SELECT 1 FROM fundamental_ingestion WHERE symbol=? AND lease_token=?').bind(symbol, token).first();
    if (!reserved) return reply({ error: 'The ingestion lease expired. Resume the saved step.' }, 409);
    const statements = [];
    if (stage === 'profile') {
      const p = profileEvidence(result.rows, null, symbol);
      if (!p.exactSymbol || !p.name || !p.canonicalSector) return reply({ error: 'Company profile was incomplete.' }, 502);
      const prior = await db.prepare('SELECT cik FROM fundamental_companies WHERE symbol=?').bind(symbol).first();
      if (prior?.cik && p.cik && prior.cik !== p.cik) return reply({ error: 'Company identifier changed. Review ticker history before continuing.' }, 409);
      statements.push(db.prepare(`INSERT INTO fundamental_companies VALUES (?,?,?,?,?,?)
        ON CONFLICT(symbol) DO UPDATE SET cik=coalesce(excluded.cik,fundamental_companies.cik),
        name=excluded.name, sector=excluded.sector, industry=excluded.industry, observed_at=excluded.observed_at`)
        .bind(symbol, p.cik, p.name, p.canonicalSector, p.industry, observed));
      if (p.cik) statements.push(db.prepare('INSERT OR IGNORE INTO fundamental_ticker_history VALUES (?,?,?)').bind(p.cik, symbol, observed));
    } else {
      const records = await saveStatements(db, symbol, stage, result.rows.slice(0, lease.completed_at ? 8 : 120), observed);
      if (stage !== 'earnings' && result.rows.length && !records.length) {
        return reply({ ...evidence(stage, symbol, result), error: 'Could not validate fiscal quarters and provider identifiers.' }, 502);
      }
      for (let i = 0; i < records.length; i += 10) {
        statements.push(db.prepare(`INSERT OR IGNORE INTO fundamental_statements
          SELECT ?, ?, json_extract(value,'$.q'), json_extract(value,'$.periodEnd'),
            json_extract(value,'$.filing'), json_extract(value,'$.accepted'), json_extract(value,'$.earnings'),
            json_extract(value,'$.availability'), ?, ?, json_extract(value,'$.revision'), json_extract(value,'$.payload')
          FROM json_each(?)`).bind(symbol, stage, observed, 'fmp/stable/' + stages[stage], JSON.stringify(records.slice(i, i + 10))));
      }
    }
    statements.push(db.prepare('UPDATE fundamental_ingestion SET cursor=cursor+1 WHERE symbol=? AND lease_token=?').bind(symbol, token));
    await db.batch(statements);
    return reply({ ...evidence(stage, symbol, result), state: 'in-progress', next: kinds[lease.cursor + 1] ?? 'publish' });
  } catch {
    return reply({ error: 'Ingestion could not complete. Check migration 0003 and resume the saved step.' }, 503);
  } finally {
    if (lease) {
      try {
        await db.prepare('UPDATE fundamental_ingestion SET lease_until=0, lease_token=NULL WHERE symbol=? AND lease_token=?').bind(symbol, token).run();
      } catch { /* The lease expires if D1 is unavailable. */ }
    }
  }
}

export async function handleFundamentals(request, env, clock = Date.now) {
  if (request.method !== 'GET') return reply({ error: 'GET required.' }, 405);
  const query = new URL(request.url).searchParams;
  const symbol = (query.get('symbol') ?? '').trim().toUpperCase();
  const established = Object.hasOwn(storedResearchCompanies, symbol);
  const comparison = query.get('view') === 'comparison';
  const baselineOnly = query.get('view') === 'baseline';
  const audit = query.get('format') === 'audit-csv';
  if (!established && (query.has('view') || audit || !isCurrentFinancialCandidate(symbol))) return reply({ error: 'Ticker is outside the stored research datasets.' }, 404);
  if (!env.DB?.prepare) return reply({ error: 'Fundamental storage unavailable.' }, 503);
  try {
    const quarantine=await readFundamentalQuarantine(env.DB,symbol);
    if(quarantine && !established)return reply({ error: 'Ticker is outside the stored research datasets.' }, 404);
    if(quarantine)return reply({symbol,state:'quarantined',rows:[],flags:['fundamental_dataset_quarantined'],error:'Fundamental dataset quarantined: unverified parent/subsidiary reporting scope.'},409);
    const company = await env.DB.prepare('SELECT symbol, cik, name, sector, industry FROM fundamental_companies WHERE symbol=?').bind(symbol).first();
    const ingestion = await env.DB.prepare('SELECT completed_at FROM fundamental_ingestion WHERE symbol=?').bind(symbol).first();
    if (!established && !(await hasCurrentFinancialBaseline(env.DB, symbol, company))) return reply({ error: 'Ticker has no validated current financial baseline.' }, 404);
    let settings;
    if (comparison) {
      try {
        const include = query.get('includeCurrent');
        if (include !== null && !['true','false'].includes(include)) throw Error();
        settings = normalizationOptions({ years:query.get('years')??20, mode:query.get('mode')??'rolling',
          anchor:query.get('anchor')??'2011-09-01', includeCurrent:include==='true', cap:query.get('cap')??2,
          roic:query.get('roic')??'provider-quarterly' });
      } catch { return reply({error:'Invalid methodology settings.'},400); }
    }
    if (comparison || audit) {
      const stored = await env.DB.prepare('SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at, revision').bind(symbol).all();
      const statements = prepareStatements(stored.results);
      if (query.get('format') === 'audit-csv') return csvResponse(auditRows(statements),symbol,'financial-statement-audit-v1','immutable-baseline');
      const rows = calculateFundamentals(statements,{...settings,financial:company?.sector==='Financials'||symbol==='JPM'});
      if(query.get('format')==='csv') return csvResponse(rows,symbol,comparisonMethodology,'immutable-baseline');
      return reply({symbol,company,methodology:comparisonMethodology,freshness:{source:'immutable-baseline',reason:'baseline-only-comparison'},settings,rows,refreshedAt:ingestion?.completed_at??null,
        stale:!rows.length || rows.at(-1).periodEnd < nextDate(new Date().toISOString().slice(0,10),-150),flags:['research_comparison_only',...(symbol==='PLD'?['reit_accounting_review']:[])],publishedMethodology:methodology});
    }
    const { results } = await env.DB.prepare('SELECT payload FROM fundamental_results WHERE symbol=? AND methodology=? ORDER BY fiscal_quarter').bind(symbol, methodology).all();
    let rows = results.map(row => JSON.parse(row.payload));
    let freshness={source:'immutable-baseline',reason:baselineOnly?'baseline-only-reference':'current-reader-disabled'};
    if(!baselineOnly && env.MAINTENANCE_READERS_ENABLED==='approved-current-v1'){
      const baseline=(await env.DB.prepare('SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at,revision').bind(symbol).all()).results;
      const current=await currentFinancialStatements({env,symbol,company,baseline,cutoff:new Date(clock()).toISOString().slice(0,10),methodology});
      freshness={...current,rows:undefined};
      if(current.source==='validated-maintenance'){
        const reportingCutoffs = new Map(rows.map(row => [row.fiscalQuarter, row.available]));
        rows=calculateFundamentals(prepareStatements(current.rows),{financial:company?.sector==='Financials'||symbol==='JPM',reportingCutoffs});
      }
    }
    if (query.get('format') === 'csv' && ingestion?.completed_at) return csvResponse(rows, symbol, methodology, freshness.source);
    return reply({
      symbol, company, methodology, rows, freshness, refreshedAt: ingestion?.completed_at ?? null,
      stale: !rows.length || rows.at(-1).periodEnd < nextDate(new Date().toISOString().slice(0, 10), -150),
      flags: symbol === 'PLD' ? ['reit_accounting_review'] : [],
    });
  } catch {
    return reply({ error: 'Stored fundamentals unavailable. Check migration 0003.' }, 503);
  }
}

function csvResponse(rows, symbol, version, dataVintage) {
  const flatten = (value, prefix = '', result = {}) => {
    for (const [key, nested] of Object.entries(value)) {
      const label = prefix + key;
      if (nested && typeof nested === 'object' && !Array.isArray(nested)) flatten(nested, label + '.', result);
      else result[label] = Array.isArray(nested) ? nested.join('|') : nested;
    }
    return result;
  };
  const flat = rows.map(row => flatten({ symbol, methodology: version, dataVintage, ...row }));
  const columns = [...new Set(flat.flatMap(Object.keys))];
  const escape = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  const body = [columns.map(escape).join(','), ...flat.map(row => columns.map(key => escape(row[key])).join(','))].join('\r\n');
  return new Response(body, { headers: { ...noStore, 'X-Data-Vintage': dataVintage, 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + symbol + '-fundamental-momentum.csv"' } });
}
