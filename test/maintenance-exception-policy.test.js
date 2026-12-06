import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './ingestion-fixture.js';
import {maintenanceIsolationStop,MaintenanceValidationStop} from '../src/maintenance-exception-policy.js';
import {financialDelta,fingerprint} from '../src/maintenance-core.js';
import {createMaintenanceRun,controlMaintenance,stepMaintenance} from '../src/maintenance-journal.js';
import {assessMaintenanceRecovery} from '../src/maintenance-runtime.js';
import {reconcileLive,livePrices} from '../src/maintenance-live.js';

const hold=(symbol,rule='historical_adjustment_or_revision',cursor=0)=>({symbol,rule,status:'held',accepted:[],jobId:'j',workCursor:cursor});
test('many previously unseen price vintages remain rejected without mimicking a corruption cluster',()=>{
 const prior=Array.from({length:100},(_,i)=>hold('UNSEEN'+i));
 assert.equal(maintenanceIsolationStop(prior,hold('NEW101'),'j',101),null);
 const bad=[hold('BAD1','adjusted_ohlc_integrity'),hold('BAD2','adjusted_session_integrity'),hold('BAD3','missing_or_invalid_volume')];
 assert.equal(maintenanceIsolationStop([...prior,...bad],hold('BAD4','adjusted_ohlc_integrity'),'j',102),'systemic_dataset_exception_boundary');
 assert.equal(maintenanceIsolationStop(prior,hold('BAD4','adjusted_ohlc_integrity'),'j',102),null);
 assert.equal(maintenanceIsolationStop([],hold('SPY','adjusted_ohlc_integrity'),'j',0),'shared_reference_validation_failure');
 assert.equal(maintenanceIsolationStop([],hold('UNKNOWN','not-reviewed'),'j',0),'unclassified_dataset_failure');
 const foreign={...hold('ISSUER2','unresolved_financial_reporting_entity'),reportedCompanyIds:['987']};
 assert.equal(maintenanceIsolationStop([{...hold('ISSUER1',foreign.rule),reportedCompanyIds:['987']}],foreign,'j',1),'systemic_dataset_exception_boundary');
});

test('unseen mixed reporting entities are rejected, while wrong-security routing still throws',async()=>{
 for(const symbol of ['UNSEENA','UNSEENB']){
  const rows=[{symbol,cik:'123',date:'2026-09-30',period:'Q3'},{symbol,cik:'456',date:'2026-06-30',period:'Q2'}];
  const before=JSON.stringify(rows),r=await financialDelta({symbol,companyId:'123',endpoint:'income-statement',incoming:rows,observedAt:'2026-12-06T18:00:00Z'});
  assert.equal(r.status,'quarantined');assert.equal(r.rule,'unresolved_financial_reporting_entity');assert.deepEqual(r.accepted,[]);assert.equal(JSON.stringify(rows),before);
 }
 await assert.rejects(financialDelta({symbol:'RIGHT',companyId:'123',endpoint:'income-statement',incoming:[{symbol:'WRONG',cik:'123',date:'2026-09-30'}],observedAt:'2026-12-06T18:00:00Z'}),/Wrong-security/);
});

async function setup(){
 const f=fixture();f.sql.exec(readFileSync(new URL('../migrations/0007_maintenance_review.sql',import.meta.url),'utf8'));
 const dates=['2026-11-20','2026-11-23'];
 for(const symbol of ['NEWT','OTHER','SPY'])f.write('fundamental-empirical-v1:adjusted-history:'+symbol,{rows:[['2026-11-20',10,12,9,11,100]]});
 const units=['NEWT','OTHER'].map(symbol=>({symbol,endpoint:'historical-price-eod/dividend-adjusted',params:{symbol,from:dates[0],to:dates[1]}}));
 const plan={units,initial:2,retryReserve:0,executionEnabled:false,manifestHash:'fixture'};plan.id=await fingerprint(plan);
 await createMaintenanceRun(f.env.DB,plan,f.clock());await controlMaintenance(f.env.DB,plan.id,'resume',f.clock());
 const raw=symbol=>dates.map(date=>({symbol,date,adjOpen:10,adjHigh:12,adjLow:9,adjClose:date===dates[0]?10:11,volume:100}));
 // The shared reference is independently validated and includes the new session.
 f.write('fundamental-empirical-v1:adjusted-history:SPY',{rows:dates.map(d=>[d,10,12,9,11,100])});
 return {f,plan,raw};
}
test('saved settled rejection replays without a provider retry, then unrelated processing continues; original prices remain',async()=>{
 const {f,plan,raw}=await setup();let calls=0;
 const failed=await stepMaintenance({db:f.env.DB,id:plan.id,now:f.clock(),request:async u=>(calls++,{http:200,rows:raw(u.symbol)}),reconcile:async()=>{throw new MaintenanceValidationStop('systemic_dataset_exception_boundary',{symbol:'NEWT',endpoint:plan.units[0].endpoint,validationRule:'historical_adjustment_or_revision'});}});
 assert.equal(failed.state,'blocked');assert.equal(calls,1);
 let run=f.sql.prepare('SELECT * FROM maintenance_runs WHERE id=?').get(plan.id);
 const before=f.sql.prepare('SELECT * FROM maintenance_receipts WHERE run_id=?').all(plan.id);
 assert.equal(before[0].state,'checked');assert.equal(run.initial_used,1);
 const changes=f.sql.prepare('SELECT total_changes() n').get().n;
 const assessment=await assessMaintenanceRecovery(f.env,run);assert.equal(assessment.allowed,true);assert.equal(assessment.symbol,'NEWT');assert.equal(assessment.validationRule,'historical_adjustment_or_revision');assert.equal(f.sql.prepare('SELECT total_changes() n').get().n,changes);
 await controlMaintenance(f.env.DB,plan.id,'resume',f.clock());
 const next=await stepMaintenance({db:f.env.DB,id:plan.id,now:f.clock(),request:()=>assert.fail('duplicate provider call'),reconcile:(u,r,m)=>reconcileLive(f.env.DB,run,u,r,m)});
 assert.equal(next.state,'checkpointed');assert.equal(next.status,'held');assert.equal((await livePrices(f.env.DB,'NEWT')).rows[0].adjClose,11);
 assert.deepEqual(f.sql.prepare('SELECT * FROM maintenance_receipts WHERE run_id=?').all(plan.id),before);
 run=f.sql.prepare('SELECT * FROM maintenance_runs WHERE id=?').get(plan.id);
 await stepMaintenance({db:f.env.DB,id:plan.id,now:f.clock(),request:async u=>(calls++,{http:200,rows:raw(u.symbol)}),reconcile:(u,r,m)=>reconcileLive(f.env.DB,run,u,r,m)});
 assert.equal(calls,2);run=f.sql.prepare('SELECT * FROM maintenance_runs WHERE id=?').get(plan.id);assert.equal(run.cursor,2);assert.equal(run.retry_used,0);
 await stepMaintenance({db:f.env.DB,id:plan.id,now:f.clock(),request:()=>assert.fail('finalization'),reconcile:()=>assert.fail('finalization')});
 assert.equal(f.sql.prepare('SELECT state FROM maintenance_runs WHERE id=?').get(plan.id).state,'ready');
});

test('recovery refuses unknown failures and altered stored receipts without accepting data',async()=>{
 const {f,plan,raw}=await setup();await stepMaintenance({db:f.env.DB,id:plan.id,now:f.clock(),request:async()=>({http:200,rows:raw('NEWT')}),reconcile:async()=>{throw Error('private secret must not be persisted');}});
 let run=f.sql.prepare('SELECT * FROM maintenance_runs WHERE id=?').get(plan.id);
 assert.ok(!f.sql.prepare('SELECT details FROM maintenance_audit').all().some(r=>r.details.includes('private secret')));
 assert.equal((await assessMaintenanceRecovery(f.env,run)).allowed,false);
 assert.equal((await assessMaintenanceRecovery(f.env,{...run,error_code:'storage_guard'})).allowed,false);
 const r=f.sql.prepare('SELECT response_hash FROM maintenance_receipts').get();
 // Local corruption fixture only. Production values are never modified.
 f.sql.exec('DROP TRIGGER maintenance_payload_update');f.sql.prepare("UPDATE maintenance_payloads SET payload='[]' WHERE hash=?").run(r.response_hash);
 assert.equal((await assessMaintenanceRecovery(f.env,run)).allowed,false);
});
