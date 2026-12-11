import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {currentFinancialStatements} from '../src/current-financial-reader.js';
import {fingerprint} from '../src/maintenance-core.js';
import {handleFinancialFactor} from '../src/financial-factor-data.js';
import {handleFundamentals} from '../src/fundamental-data.js';
import {calculateFundamentals} from '../src/fundamental-math.js';
import {fixture as ingestionFixture} from './ingestion-fixture.js';import fs from 'node:fs';
const reviewedRegistry = JSON.parse(fs.readFileSync(new URL('../docs/current-maintenance-reader-identities.json',import.meta.url),'utf8'));
const registry = () => structuredClone(reviewedRegistry);

async function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(`CREATE TABLE maintenance_heads(symbol,dataset,version_hash,validated_at,run_id);CREATE TABLE maintenance_versions(symbol,dataset,version_hash,payload);CREATE TABLE maintenance_observations(hash,payload);CREATE TABLE maintenance_runs(id,state,plan_json);CREATE TABLE maintenance_exceptions(symbol,dataset,rule,details,run_id,unit_key);CREATE TABLE maintenance_resolutions(symbol,dataset,exception_run,unit_key);`);
 const DB={prepare(query){const wrap=(args=[])=>({bind:(...a)=>wrap(a),first:async()=>sql.prepare(query).get(...args)??null,all:async()=>({results:sql.prepare(query).all(...args)})});return wrap();}};
 const baseline=[],row={symbol:'APH',kind:'income',period_end:'2026-09-30',available_date:'2026-11-01',observed_at:'2026-12-04T20:00:00Z',payload:JSON.stringify({cik:'0000820313'})},hash=await fingerprint(row);
 sql.prepare('INSERT INTO maintenance_observations VALUES(?,?)').run(hash,JSON.stringify(row));
 const value={status:'changed',baseline:'fundamental_statements',baselineHash:await fingerprint(baseline),observationHashes:[hash],lastFinancialPeriod:'2026-09-30'},version=await fingerprint(value);
 sql.prepare('INSERT INTO maintenance_heads VALUES(?,?,?,?,?)').run('APH','financials',version,Date.parse('2026-12-04T20:00:00Z'),'run');sql.prepare('INSERT INTO maintenance_versions VALUES(?,?,?,?)').run('APH','financials',version,JSON.stringify(value));sql.prepare('INSERT INTO maintenance_runs VALUES(?,?,?)').run('run','ready',JSON.stringify({units:[{symbol:'APH',companyId:'820313'}]}));
 const env={DB,MAINTENANCE_READERS_ENABLED:'approved-current-v1',MAINTENANCE_READER_IDENTITIES:registry()};
 return {sql,args:{env,symbol:'APH',company:{cik:'820313'},baseline,cutoff:'2026-12-08',methodology:'unchanged-default'}};
}
test('frozen/historical mode and disabled current readers never access maintenance',async()=>{for(const config of [{mode:'frozen'},{mode:'historical'},{env:{}}]){const r=await currentFinancialStatements({env:{DB:{prepare:()=>assert.fail()}},baseline:[1],...config});assert.deepEqual(r.rows,[1]);}});
test('validated immutable financial head feeds current source without substituting frozen A–F scores',async()=>{const f=await fixture(),r=await currentFinancialStatements(f.args);assert.equal(r.source,'validated-maintenance');assert.equal(r.rows.length,1);assert.equal(r.methodology,'unchanged-default');assert.equal(r.providerRequests,0);assert.ok(r.dependencyKey);assert.equal(r.models,undefined);});
test('unknown identity, baseline mutation, future head and incomplete job fall back',async()=>{for(const kind of ['identity','baseline','future','job']){const f=await fixture();if(kind==='identity')f.args.env.MAINTENANCE_READER_IDENTITIES.APH.cik='99';if(kind==='baseline')f.args.baseline=[{}];if(kind==='future')f.args.cutoff='2026-12-03';if(kind==='job')f.sql.exec("UPDATE maintenance_runs SET state='running'");assert.equal((await currentFinancialStatements(f.args)).source,'immutable-baseline');}});
test('held financials, corrupted source hashes and mismatched source plan never enter current views',async()=>{for(const kind of ['hold','hash','issuer']){const f=await fixture();if(kind==='hold')f.sql.exec("INSERT INTO maintenance_exceptions VALUES('APH','financials','issuer_conflict','{}','run','1')");if(kind==='hash')f.sql.exec("UPDATE maintenance_observations SET payload='{}'");if(kind==='issuer')f.sql.exec(`UPDATE maintenance_runs SET plan_json='{"units":[{"symbol":"APH","companyId":"99"}]}'`);assert.equal((await currentFinancialStatements(f.args)).source,'immutable-baseline');}});
test('explicit historical factor cutoffs and frozen research routing remain independent',async()=>{const denied={DB:{prepare:()=>assert.fail()}};assert.equal((await handleFundamentals(new Request('https://fixture.test/api/fundamental-momentum?symbol=NOT_A_MEMBER'),denied)).status,404);assert.equal((await handleFinancialFactor(new Request('https://fixture.test/api/financial-factor?symbol=NOT_A_MEMBER'),denied)).status,404);});
test('current FuMo and Factor Lab routes consume compatible heads; explicit historical factor view stays baseline',async()=>{
 const f=ingestionFixture({manifest:{members:[],assets:[],spec:{}},reused:0});f.sql.exec(fs.readFileSync(new URL('../migrations/0007_maintenance_review.sql',import.meta.url),'utf8'));
 f.sql.prepare('INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)').run('APH','820313','APH','Industrials','fixture','2026-12-04T20:00:00Z');
 const observedAt='2026-12-04T20:00:00Z';
 const row={symbol:'APH',kind:'income',fiscal_quarter:8106,period_end:'2026-09-30',available_date:'2026-11-01',observed_at:observedAt,revision:'fixture',payload:JSON.stringify({cik:'820313',revenue:1234,reportedCurrency:'USD'})};
 const hash=await fingerprint(row);
 const undated={...row,kind:'metrics',available_date:null,payload:JSON.stringify({returnOnInvestedCapital:999})};
 const undatedHash=await fingerprint(undated);
 f.sql.prepare('INSERT INTO maintenance_observations(hash,payload) VALUES(?,?)').run(hash,JSON.stringify(row));
 f.sql.prepare('INSERT INTO maintenance_observations(hash,payload) VALUES(?,?)').run(undatedHash,JSON.stringify(undated));
 const value={status:'changed',baseline:'fundamental_statements',baselineHash:await fingerprint([]),observationHashes:[hash,undatedHash],lastFinancialPeriod:'2026-09-30'},version=await fingerprint(value);
 f.sql.prepare('INSERT INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint) VALUES(?,?,?,?,?,?,?,?)').run('reader-fixture','reader-fixture','fixture',JSON.stringify({units:[{symbol:'APH',companyId:'820313'}]}),'ready',0,0,0);
 f.sql.prepare('INSERT INTO maintenance_versions(symbol,dataset,version_hash,payload,run_id,first_observed) VALUES(?,?,?,?,?,?)').run('APH','financials',version,JSON.stringify(value),'reader-fixture','2026-12-04T20:00:00Z');
 f.sql.prepare('INSERT INTO maintenance_heads VALUES(?,?,?,?,?)').run('APH','financials',version,Date.parse('2026-12-04T20:00:00Z'),'reader-fixture');
 f.env.MAINTENANCE_READERS_ENABLED='approved-current-v1';f.env.MAINTENANCE_READER_IDENTITIES=JSON.stringify(registry());
 const clock=()=>Date.parse('2026-12-08T22:00:00Z');
 const fumo=await handleFundamentals(new Request('https://fixture.test/api/fundamental-momentum?symbol=APH'),f.env,clock);assert.equal(fumo.status,200);const fumoData=await fumo.json();assert.equal(fumoData.freshness.source,'validated-maintenance');assert.equal(fumoData.rows.at(-1).periodEnd,'2026-09-30');assert.equal(fumoData.rows.at(-1).components.roic.value,null);assert.deepEqual(fumoData.freshness.excludedUndated,{metrics:1});
 const current=await handleFinancialFactor(new Request('https://fixture.test/api/financial-factor?symbol=APH&metric=revenue'),f.env,clock);assert.equal(current.status,200);const factor=await current.json();assert.equal(factor.freshness.source,'validated-maintenance');assert.equal(factor.current.value,1234);assert.equal(factor.current.available,'2026-12-04');assert.deepEqual(factor.freshness.excludedUndated,{metrics:1});
 const baseline=await handleFundamentals(new Request('https://fixture.test/api/fundamental-momentum?symbol=APH&view=baseline'),f.env,clock);
 assert.equal((await baseline.json()).freshness.reason,'baseline-only-reference');
 const comparison=await handleFundamentals(new Request('https://fixture.test/api/fundamental-momentum?symbol=APH&view=comparison'),f.env,clock);
 assert.deepEqual((await comparison.json()).freshness,{source:'immutable-baseline',reason:'baseline-only-comparison'});
 for (const query of ['view=comparison&format=csv','format=audit-csv']) {
   const response=await handleFundamentals(new Request('https://fixture.test/api/fundamental-momentum?symbol=APH&'+query),f.env,clock);
   assert.equal(response.headers.get('X-Data-Vintage'),'immutable-baseline');
 }
 const historical=await handleFinancialFactor(new Request('https://fixture.test/api/financial-factor?symbol=APH&asOf=2026-12-03'),f.env,()=>Date.parse('2026-12-08'));assert.equal(historical.status,200);assert.equal((await historical.json()).freshness.source,'immutable-baseline');
});

test('registry evidence and approval window fail closed before maintenance access', async () => {
  for (const changes of [{ evidenceHash:'0'.repeat(64) }, { securityId:'security:sec:820313:common' }, { to:'2026-12-07' }]) {
    const {args}=await fixture();
    Object.assign(args.env.MAINTENANCE_READER_IDENTITIES.APH,changes);
    args.env.DB={prepare:()=>assert.fail('rejected registry must not access maintenance')};
    assert.equal((await currentFinancialStatements(args)).reason,'unverified-permanent-security-identity');
  }
  for (const symbol of Object.keys(reviewedRegistry)) {
    const {status,evidenceHash,...identity}=reviewedRegistry[symbol];
    assert.equal(status,'reviewed');
    assert.equal(evidenceHash,await fingerprint({symbol,...identity}));
  }
});

test('undated-only heads fall back after verifying the undated observation integrity', async () => {
 const {sql,args}=await fixture();
 const row=JSON.parse(sql.prepare('SELECT payload FROM maintenance_observations').get().payload);
 Object.assign(row,{kind:'earnings',available_date:null});
 const hash=await fingerprint(row);
 sql.prepare('UPDATE maintenance_observations SET hash=?,payload=?').run(hash,JSON.stringify(row));
 const version=JSON.parse(sql.prepare('SELECT payload FROM maintenance_versions').get().payload);
 version.observationHashes=[hash];
 const next=await fingerprint(version);
 sql.prepare('UPDATE maintenance_versions SET version_hash=?,payload=?').run(next,JSON.stringify(version));
 sql.prepare('UPDATE maintenance_heads SET version_hash=?').run(next);
 const result=await currentFinancialStatements(args);
 assert.equal(result.reason,'no-dated-maintenance-observations');
 assert.deepEqual(result.excludedUndated,{earnings:1});
 sql.prepare('UPDATE maintenance_observations SET payload=?').run(JSON.stringify({...row,symbol:'MSFT'}));
 assert.equal((await currentFinancialStatements(args)).reason,'observation-identity-hash-or-temporal-failure');
});

test('out-of-cohort representatives require validated baseline and remain current-only', async () => {
 const f=ingestionFixture({manifest:{members:[],assets:[],spec:{}},reused:0});
 f.sql.prepare('INSERT INTO fundamental_companies VALUES(?,?,?,?,?,?)').run('CRM','1108524','Salesforce','Information Technology','Software','2026-12-04T20:00:00Z');
 const clock=()=>Date.parse('2026-12-08T22:00:00Z');
 const request=(route,query='')=>new Request('https://fixture.test/api/'+route+'?symbol=CRM'+query);
 const fumo=query=>handleFundamentals(request('fundamental-momentum',query),f.env,clock);
 const factor=query=>handleFinancialFactor(request('financial-factor',query),f.env,clock);
 assert.equal((await fumo()).status,404);
 assert.equal((await factor()).status,404);
 f.sql.prepare('INSERT INTO fundamental_statements VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run('CRM','income',8107,'2026-10-31',null,null,null,'2026-12-04','2026-12-04T20:00:00Z','fixture','r1',JSON.stringify({cik:'1108524',revenue:1234,reportedCurrency:'USD'}));
 const preview=await factor('&metric=revenue');
 assert.equal(preview.status,200);
 assert.equal((await preview.json()).current.value,1234);
 assert.equal((await fumo()).status,404);
 f.sql.prepare('INSERT INTO fundamental_results VALUES(?,?,?,?,?,?)').run('CRM','fumo-experimental-v1',8107,'2026-12-04','2026-12-07','{}');
 assert.equal((await fumo()).status,200);
 assert.equal((await factor()).status,200);
 assert.equal((await fumo('&view=comparison')).status,404);
 assert.equal((await fumo('&view=baseline')).status,404);
 assert.equal((await fumo('&format=audit-csv')).status,404);
 assert.equal((await factor('&asOf=2026-12-07')).status,404);
 f.sql.prepare('UPDATE fundamental_statements SET payload=? WHERE symbol=?').run(JSON.stringify({cik:'9999999',revenue:1234}),'CRM');
 assert.equal((await factor()).status,409);
 f.sql.exec("UPDATE fundamental_companies SET cik='9999999' WHERE symbol='CRM'");
 assert.equal((await fumo()).status,404);
 assert.equal((await factor()).status,404);
});

test('current overlays preserve a published reporting cutoff and exclude later source metadata', () => {
 const q=8106;
 const first={kind:'income',fiscal_quarter:q,period_end:'2026-09-30',available_date:'2026-11-01',observed_at:'2026-11-01T00:00:00Z',revision:'first',payload:{revenue:100,operatingIncome:20}};
 const later={...first,kind:'cash',available_date:'2026-12-04',observed_at:'2026-12-04T00:00:00Z',revision:'later',payload:{operatingCashFlow:900}};
 const earnings={...later,kind:'earnings',earnings_date:'2026-12-04'};
 const [row]=calculateFundamentals([first,later,earnings],{reportingCutoffs:new Map([[q,'2026-11-01']])});
 assert.equal(row.available,'2026-11-01');
 assert.equal(row.earningsDate,null);
 assert.deepEqual(Object.keys(row.sources),['income']);
 assert.equal(row.components.cash.value,null);
 assert.equal(row.robust,null);
});
