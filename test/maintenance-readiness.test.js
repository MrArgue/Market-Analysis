import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,message} from './ingestion-fixture.js';
import {canonical,fingerprint,priceDelta} from '../src/maintenance-core.js';
import {resolveStoredVolume} from '../src/maintenance-volume-recovery.js';
import {livePrices,completedSessionDates} from '../src/maintenance-live.js';
import {gapWindow,catchupPreview,catchupFlag,catchupLimits,catchupViolations,verifyCatchupBinding,CatchupWindowExceeded} from '../src/maintenance-readiness.js';
import {createCatchup,approveMaintenancePolicy,setMaintenancePolicy,consumeMaintenance,repairMaintenance,lastCompletedSession} from '../src/maintenance-runtime.js';
const actor='operator@example.test',bar=(date,symbol='NEWT',volume=100)=>({symbol,date,adjOpen:10,adjHigh:11,adjLow:9,adjClose:10,volume});
function budgetPlan(prices=1012,financial=5000,profiles=1000,retries=141){const units=[...Array.from({length:prices},()=>({endpoint:'historical-price-eod/dividend-adjusted'})),...Array.from({length:financial},()=>({endpoint:'income-statement'})),...Array.from({length:profiles},()=>({endpoint:'profile'}))];return {units,initial:units.length,retryReserve:retries,total:units.length+retries};}
test('aggregate, each dataset, retry, repair and unknown endpoint ceilings are enforced independently',()=>{
 assert.deepEqual(catchupViolations(budgetPlan()),[]);
 for(const [p,f,r] of [[1013,5000,999],[1012,5001,999],[1012,4999,1001]])assert.ok(catchupViolations(budgetPlan(p,f,r)).length);
 assert.ok(catchupViolations({...budgetPlan(),initial:7013,total:7154}).length);assert.ok(catchupViolations(budgetPlan(1012,5000,1000,142)).length);
 assert.ok(catchupViolations({...budgetPlan(1,0,0),units:[{endpoint:'profile',repairPartition:true}]}).length);
 assert.ok(catchupViolations({...budgetPlan(1,0,0),units:[{endpoint:'other'}]}).length);
});
test('approved plan binding rejects a changed cutoff, scope or obsolete runtime authorization',async()=>{
 const plan={...budgetPlan(1,1,1),session:'2026-12-04'};plan.id=await fingerprint(plan);const env={MAINTENANCE_CATCHUP_ENABLED:catchupFlag,MAINTENANCE_CATCHUP_PLAN_HASH:plan.id};
 assert.equal(await verifyCatchupBinding(env,plan),true);assert.equal(await verifyCatchupBinding(env,{...plan,session:'2026-12-07'}),false);
 assert.equal(await verifyCatchupBinding({...env,MAINTENANCE_CATCHUP_ENABLED:'approved-7017-141-v1'},plan),false);
 const changed={...budgetPlan(2,1,1),session:'2026-12-07'};changed.id=await fingerprint(changed);assert.equal(await verifyCatchupBinding(env,changed),false);
});
function delta(incoming){return priceDelta({symbol:'NEWT',previous:[bar('2026-12-01')],incoming,from:'2026-12-01',to:'2026-12-02',expectedSessions:['2026-12-01','2026-12-02'],identityVerified:true});}
test('previously unseen symbols retain any legitimate volume-only revision without a tolerance and keep new sessions',()=>{
  for(const volume of [0,101,117,1000000000]){const r=delta([bar('2026-12-01','NEWT',volume),bar('2026-12-02')]);assert.equal(r.status,'changed');assert.equal(r.volumeRevisions[0].previousVolume,100);assert.equal(r.volumeRevisions[0].volume,volume);assert.equal(r.accepted.length,1);assert.equal(r.invalidateVolumeCalculations,true);}
});
test('invalid volumes, changed OHLC, truncated sessions and wrong security remain rejected',()=>{
  for(const volume of [-1,NaN,Infinity,null,1.5,Number.MAX_SAFE_INTEGER+1])assert.equal(delta([bar('2026-12-01','NEWT',volume),bar('2026-12-02')]).rule,'missing_or_invalid_volume');
  assert.equal(delta([{...bar('2026-12-01'),adjClose:10.1},bar('2026-12-02')]).status,'held');
  assert.equal(delta([bar('2026-12-01')]).rule,'adjusted_session_integrity');
  assert.throws(()=>delta([bar('2026-12-01','OTHER'),bar('2026-12-02')]),/Wrong-security/);
});
test('gap-aware windows include omitted sessions; holidays are not fabricated and unbounded gaps fail closed',()=>{
  const from=gapWindow({first:'2025-01-01',last:'2026-10-30',session:'2026-12-04'});assert.equal(from,'2026-10-23');
  assert.deepEqual(completedSessionDates('2026-11-25','2026-11-30'),['2026-11-25','2026-11-27','2026-11-30']);
  assert.throws(()=>gapWindow({first:'2010-01-01',last:'2020-01-01',session:'2026-12-04'}),/one-year/);
  const boundary={first:'2020-01-01',last:'2026-01-08',symbol:'SPY'};
  assert.equal(gapWindow({...boundary,session:'2027-01-02'}),'2026-01-01');
  assert.throws(()=>gapWindow({...boundary,session:'2027-01-03'}),{
    constructor:CatchupWindowExceeded,symbol:'SPY',last:'2026-01-08',
  });
});
async function stored(incoming=[bar('2026-12-01','NEWT',117),bar('2026-12-02')]){
  const f=fixture();f.sql.exec(readFileSync(new URL('../migrations/0007_maintenance_review.sql',import.meta.url),'utf8'));f.env.MAINTENANCE_ENABLED='approved-v1';f.env.DIAGNOSTICS_AUTHORIZED_EMAIL=actor;
  f.write('fundamental-milestone-full-queue-v1:job',{state:'ready',quarantines:[],reusedCompanies:['APH'],completedCompanies:[],reusedPrices:['NEWT','SPY'],completedPrices:[]});
  for(const symbol of ['NEWT','SPY'])f.write('fundamental-empirical-v1:adjusted-history:'+symbol,{basis:'verified-split-and-dividend-adjusted',rows:(symbol==='SPY'?['2026-12-01','2026-12-02']:['2026-12-01']).map(d=>[d,10,11,9,10,100])});
  const old={status:'no-change',accepted:[],lastObservation:'2026-12-01'},oldHash=await fingerprint(old),hash=await fingerprint(incoming),plan={units:[{symbol:'NEWT',endpoint:'historical-price-eod/dividend-adjusted',params:{symbol:'NEWT',from:'2026-12-01',to:'2026-12-02'}}]};
  f.sql.prepare("INSERT INTO maintenance_months(month,initial_ceiling,retry_ceiling) VALUES('2026-12',1,0)").run();
  f.sql.prepare("INSERT INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint,budget_month,kind) VALUES('source','source','fixture',?,'running',1,0,?,'2026-12','prices')").run(JSON.stringify(plan),f.clock());
  f.sql.prepare('INSERT INTO maintenance_payloads VALUES(?,?)').run(hash,canonical(incoming));
  f.sql.prepare("INSERT INTO maintenance_receipts VALUES('source','0',1,'checked',200,?,?)").run(hash,'2026-12-03T01:00:00Z');
  f.sql.prepare("UPDATE maintenance_runs SET state='ready',cursor=1 WHERE id='source'").run();
  f.sql.prepare("INSERT INTO maintenance_versions VALUES('NEWT','prices',?,?,?,'source')").run(oldHash,JSON.stringify(old),'2026-12-01T23:30:00Z');
  f.sql.prepare("INSERT INTO maintenance_heads VALUES('NEWT','prices',?,?,'source')").run(oldHash,f.clock());
  f.sql.prepare("INSERT INTO maintenance_exceptions VALUES('source','NEWT','prices','0','historical_adjustment_or_revision',?,?)").run(JSON.stringify({previousVersion:oldHash}),f.clock());
  return f;
}
test('stored checked response recovery is versioned, idempotent, zero-provider and leaves exhausted budgets and frozen rows intact',async()=>{
  const f=await stored(),before=f.read('fundamental-empirical-v1:adjusted-history:NEWT'),receipts=f.sql.prepare('SELECT * FROM maintenance_receipts').all();
  const r=await resolveStoredVolume(f.env,{symbol:'NEWT',runId:'source'},actor,f.clock());assert.equal(r.providerRequests,0);assert.equal(r.revisions,1);assert.equal(r.appended,1);
  const live=await livePrices(f.env.DB,'NEWT');assert.equal(live.rows[0].volume,117);assert.equal(live.rows.at(-1).date,'2026-12-02');assert.deepEqual(f.read('fundamental-empirical-v1:adjusted-history:NEWT'),before);assert.deepEqual(f.sql.prepare('SELECT * FROM maintenance_receipts').all(),receipts);assert.equal(f.sql.prepare('SELECT initial_used FROM maintenance_months').get().initial_used,1);assert.equal(f.sql.prepare('SELECT count(*) n FROM maintenance_resolutions').get().n,1);assert.equal((await resolveStoredVolume(f.env,{symbol:'NEWT',runId:'source'},actor,f.clock())).state,'already-resolved');assert.equal(f.calls.length,0);
});
test('stored recovery cannot release price, identity or invalid volume failures',async()=>{
  for(const raw of [[{...bar('2026-12-01','NEWT',117),adjClose:10.2},bar('2026-12-02')],[bar('2026-12-01','NEWT',-1),bar('2026-12-02')],[bar('2026-12-01','OTHER',117),bar('2026-12-02')]]){
    const f=await stored(raw);await assert.rejects(()=>resolveStoredVolume(f.env,{symbol:'NEWT',runId:'source'},actor,f.clock()));assert.equal(f.sql.prepare('SELECT count(*) n FROM maintenance_resolutions').get().n,0);assert.equal((await livePrices(f.env.DB,'NEWT')).rows[0].volume,100);
  }
});
test('database failure rolls back stored recovery without partial publication or budget changes',async()=>{
  const f=await stored();f.fail(sql=>sql.startsWith('INSERT INTO maintenance_resolutions'));await assert.rejects(()=>resolveStoredVolume(f.env,{symbol:'NEWT',runId:'source'},actor,f.clock()));f.fail(null);assert.equal((await livePrices(f.env.DB,'NEWT')).rows[0].volume,100);assert.equal(f.sql.prepare('SELECT count(*) n FROM maintenance_resolutions').get().n,0);assert.equal(f.sql.prepare('SELECT initial_used FROM maintenance_months').get().initial_used,1);
});
test('catch-up cannot be created without separate runtime authorization or reset the validation allocation',async()=>{
  const f=await stored();await assert.rejects(()=>createCatchup(f.env,{bandwidthConfirmed:true},actor,f.clock()),/Separate/);assert.equal(f.sql.prepare('SELECT count(*) n FROM maintenance_runs').get().n,1);assert.equal(f.sql.prepare('SELECT initial_used FROM maintenance_months').get().initial_used,1);
});
test('authorized fixture catch-up runs autonomously, isolates its immutable allocation, versions unseen volume revisions and survives duplicate creation/delivery',async()=>{
  const f=fixture();f.sql.exec(readFileSync(new URL('../migrations/0007_maintenance_review.sql',import.meta.url),'utf8'));f.env.MAINTENANCE_ENABLED='approved-v1';f.env.MAINTENANCE_CATCHUP_ENABLED=catchupFlag;f.env.DIAGNOSTICS_AUTHORIZED_EMAIL=actor;
  f.write('fundamental-milestone-full-queue-v1:job',{state:'ready',quarantines:[],reusedCompanies:['APH'],completedCompanies:[],reusedPrices:['APH','SPY'],completedPrices:[]});
  for(const symbol of ['APH','SPY'])f.write('fundamental-empirical-v1:adjusted-history:'+symbol,{basis:'verified-split-and-dividend-adjusted',rows:[['2026-11-20',10,11,9,10,100]]});
  const caps={prices:true,financials:true,profiles:true,earningsCalendar:true};
  await approveMaintenancePolicy(f.env,{kinds:['prices','financial-reconciliation','profiles'],manualOnly:true,monthlyInitial:24,monthlyRetry:0},actor,f.clock(),caps);await setMaintenancePolicy(f.env,true,actor,f.clock());
  f.sql.prepare("INSERT INTO maintenance_months(month,initial_ceiling,retry_ceiling,initial_used) VALUES('2026-11',24,0,24)").run();
  const p=await catchupPreview(f.env,lastCompletedSession(f.clock())),input={planHash:p.plan.id,bandwidthConfirmed:true};f.env.MAINTENANCE_CATCHUP_PLAN_HASH=p.plan.id;
  const [a,b]=await Promise.all([createCatchup(f.env,input,actor,f.clock()),createCatchup(f.env,input,actor,f.clock())]);assert.equal(a.id,b.id);assert.equal(p.summary.initial,8);
  await repairMaintenance(f.env,f.clock(),{caps});let transmissions=0,failedOnce=false;
  const fetcher=async url=>{transmissions++;const u=new URL(url);if(u.pathname.includes('historical-price')){const symbol=u.searchParams.get('symbol');return Response.json(completedSessionDates(u.searchParams.get('from'),u.searchParams.get('to')).map(d=>bar(d,symbol,symbol==='APH'&&d==='2026-11-20'?117:100)));}if(!failedOnce){failedOnce=true;return new Response('temporary',{status:503});}return f.fetcher(url);};
  for(let i=0;i<12&&f.queue.length;i++){const m=message(f.queue.shift());await consumeMaintenance({messages:[m]},f.env,{clock:f.clock,caps,fetchImpl:fetcher});const current=f.sql.prepare('SELECT state FROM maintenance_runs WHERE id=?').get(a.id);if(current.state==='paused'){f.tick(61000);await repairMaintenance(f.env,f.clock(),{caps});}}
  const run=f.sql.prepare('SELECT * FROM maintenance_runs WHERE id=?').get(a.id);assert.equal(run.state,'ready',run.error_code);assert.equal(run.initial_used,8);assert.equal(transmissions,9);assert.equal(run.retry_used,1);assert.equal(f.sql.prepare("SELECT initial_used FROM maintenance_months WHERE month='2026-11'").get().initial_used,24);
  const live=await livePrices(f.env.DB,'APH');assert.equal(live.rows[0].volume,117);assert.equal(f.read('fundamental-empirical-v1:adjusted-history:APH').rows[0][5],100);assert.ok(f.sql.prepare("SELECT 1 FROM maintenance_heads WHERE symbol='APH' AND dataset='volume-dependent-calculations'").get());
  await consumeMaintenance({messages:[message({type:'maintenance-v1',id:a.id,cursor:0})]},f.env,{clock:f.clock,caps,fetchImpl:()=>assert.fail('duplicate provider request')});assert.equal((await createCatchup(f.env,input,actor,f.clock())).id,a.id);
});
