import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {fixture,message} from './ingestion-fixture.js';
import {createHistoricalService} from '../src/historical-runtime.js';
import {historicalPlanHash,rawHash} from '../src/historical-ingestion.js';
import fixed from '../src/historical-fixed-plan.json' with {type:'json'};
import {createHistoricalRoutes} from '../src/historical-routes.js';
async function setup(rows,options={}){
 const f=fixture({manifest:{members:[],assets:[],spec:{}},reused:0});
 for(const name of ['0005_ingestion_500_budget.sql','0006_full_universe_ingestion.sql','0007_maintenance_review.sql','0008_historical_registry.REVIEW.sql'])f.sql.exec('BEGIN;'+fs.readFileSync(new URL(name,new URL('../migrations/',import.meta.url)),'utf8')+'COMMIT;');
 let migration=fs.readFileSync(new URL('../migrations/0009_historical_fixed_journal.REVIEW.sql',import.meta.url),'utf8');if(options.retrieve)migration=migration.replace("scope='historical-benchmark-staging-v1' AND attempt_ceiling=0","scope='historical-benchmark-staging-v1' AND attempt_ceiling=1");f.sql.exec('BEGIN;'+migration+'COMMIT;');
 const unit={...fixed.units[0],key:'fixture-price',params:{symbol:'SPY',from:'2005-01-01',to:'2009-12-31'}};
 const bytes=new TextEncoder().encode(JSON.stringify(rows??[{symbol:'SPY',date:'2005-01-03',adjOpen:2,adjHigh:3,adjLow:1,adjClose:2,volume:100}]));unit.evidenceKey='fixture:raw';unit.evidenceHash=await rawHash(bytes);
 if(!options.retrieve){f.write(unit.evidenceKey,{complete:true,sha256:unit.evidenceHash,http:200,chunks:['fixture:chunk']});f.write('fixture:chunk',{rawBase64:Buffer.from(bytes).toString('base64')});}else{unit.mode='retrieve';delete unit.evidenceKey;delete unit.evidenceHash;}
 const plan={...fixed,units:[unit],initialCeiling:options.retrieve?1:0};f.env.HISTORICAL_INGESTION_ENABLED='approved-plan-v1';f.env.DIAGNOSTICS_AUTHORIZED_EMAIL='operator@example.test';
 const service=createHistoricalService(plan,{clock:f.clock,fetchImpl:options.fetcher??(()=>assert.fail('No provider request permitted'))});
 const input={confirm:true,creationKey:'historical-fixture-key',recoveryBookmark:'fixture-saved-bookmark',manifestHash:await historicalPlanHash(plan)};
 return {...f,service,plan,input,bytes};
}
test('D1/queue end-to-end: fixed saved response staging is ready, atomic checkpoint/outbox and duplicate delivery do not fetch',async()=>{const f=await setup();await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);const body=f.queue.shift();await f.service.consume({messages:[message(body)]},f.env);const s=await f.service.status(f.env);assert.equal(s.state,'ready');assert.equal(s.completed,1);assert.equal(s.providerAttempts,0);assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_ingestion_outbox').get().n,0);const stage=f.sql.prepare('SELECT * FROM historical_dataset_versions').get();assert.equal(stage.status,'validated-structure');assert.equal(stage.technical_eligible,0);assert.equal(stage.fundamental_eligible,0);await f.service.consume({messages:[message(body)]},f.env);assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_dataset_versions').get().n,1);});
test('recognized invalid source quarantines; no signal/membership/investment return eligibility granted',async()=>{const f=await setup([{symbol:'SPY',date:'2005-01-03',adjOpen:2,adjHigh:1,adjLow:1,adjClose:2,volume:10}]);await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await f.service.consume({messages:[message(f.queue.shift())]},f.env);const s=await f.service.status(f.env);assert.equal(s.state,'ready');assert.equal(s.exceptions[0].rule,'invalid_adjusted_price_observation');const row=f.sql.prepare('SELECT * FROM historical_dataset_versions').get();assert.equal(row.status,'quarantined');assert.equal(row.technical_eligible,0);assert.equal(row.fundamental_eligible,0);});
test('interrupted checkpoint rolls back progress and replay reuses original bytes, idempotent stage and settled budget',async()=>{const f=await setup();await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);const body=f.queue.shift();f.fail(sql=>sql.startsWith('UPDATE market_history_cache SET payload='));await f.service.consume({messages:[message(body)]},f.env);f.fail(null);const paused=await f.service.status(f.env);assert.equal(paused.state,'paused');assert.equal(paused.completed,0);await f.service.control(f.env,{...f.input,id:paused.id,action:'resume'},f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await f.service.consume({messages:[message(body)]},f.env);assert.equal((await f.service.status(f.env)).state,'ready');assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_dataset_versions').get().n,1);});
test('pause, cancellation, disabled flag, storage guard and repair cannot create or restart unauthorized jobs',async()=>{const f=await setup();await f.service.repair(f.env);assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_ingestion_jobs').get().n,0);await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);const state=await f.service.status(f.env);await f.service.control(f.env,{...f.input,id:state.id,action:'pause'},f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await f.service.consume({messages:[message(f.queue.shift())]},f.env);assert.equal((await f.service.status(f.env)).completed,0);await f.service.control(f.env,{...f.input,id:state.id,action:'cancel'},f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await assert.rejects(()=>f.service.control(f.env,{...f.input,id:state.id,action:'resume'},f.env.DIAGNOSTICS_AUTHORIZED_EMAIL),/unsafe_resume/);const g=await setup();g.physical(5990000000);await assert.rejects(()=>g.service.create(g.env,g.input,g.env.DIAGNOSTICS_AUTHORIZED_EMAIL),/storage/);});
test('new provider transmission debits durable budget, retains exact bytes before JSON parsing and never duplicates on delivery',async()=>{let calls=0;const raw=' [ {"symbol":"SPY","date":"2005-01-03","adjOpen":2,"adjHigh":3,"adjLow":1,"adjClose":2,"volume":100} ] \n';const f=await setup(undefined,{retrieve:true,fetcher:async()=>{calls++;return new Response(raw);}});await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);const body=f.queue.shift();await f.service.consume({messages:[message(body)]},f.env);assert.equal((await f.service.status(f.env)).state,'ready');assert.equal((await f.service.status(f.env)).providerAttempts,1);const attempt=f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get();assert.equal(attempt.state,'checked');const saved=await f.service.evidence(f.env,JSON.parse(attempt.receipt).evidenceKey);assert.equal(new TextDecoder().decode(saved.bytes),raw);await f.service.consume({messages:[message(body)]},f.env);assert.equal(calls,1);});
test('ambiguous provider timeout consumes budget, pauses and cannot replay another transmission',async()=>{let calls=0;const f=await setup(undefined,{retrieve:true,fetcher:async()=>{calls++;throw Error('timeout');}});await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await f.service.consume({messages:[message(f.queue.shift())]},f.env);const s=await f.service.status(f.env);assert.equal(s.providerAttempts,1);assert.equal(s.unsettled,1);assert.equal(s.state,'paused');await assert.rejects(()=>f.service.control(f.env,{...f.input,id:s.id,action:'resume'},f.env.DIAGNOSTICS_AUTHORIZED_EMAIL),/unsafe_resume/);assert.equal(calls,1);});
test('protected routes reject anonymous/status/export/creation before any read, and reject arbitrary plans',async()=>{const denied=createHistoricalRoutes({authenticate:async()=>({status:401}),service:{status:()=>assert.fail()}});for(const suffix of ['', '?status=1','?export=exceptions'])assert.equal((await denied(new Request('https://fixture.test/diagnostics/historical-ingestion'+suffix),{})).status,401);const f=await setup(),route=createHistoricalRoutes({authenticate:async()=>({status:200}),service:f.service});const post=new Request('https://fixture.test/diagnostics/historical-ingestion',{method:'POST',headers:{Origin:'https://fixture.test','Content-Type':'application/json'},body:JSON.stringify({...f.input,action:'create',plan:{units:[]}})});assert.equal((await route(post,f.env)).status,400);});
test('concurrent repair claims dispatch once; unknown queue hashes cannot start work',async()=>{const f=await setup();await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);f.queue.splice(0);f.sql.exec('UPDATE historical_ingestion_outbox SET due_at=0,send_until=0');await Promise.all([f.service.repair(f.env),f.service.repair(f.env)]);assert.equal(f.queue.length,1);await f.service.consume({messages:[message({...f.queue[0],manifestHash:'untrusted'})]},f.env);assert.equal((await f.service.status(f.env)).completed,0);});
test('corrupted retained hashes block the entire job and never create eligible stages',async()=>{const f=await setup();f.write('fixture:chunk',{rawBase64:Buffer.from('[]').toString('base64')});await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await f.service.consume({messages:[message(f.queue.shift())]},f.env);assert.equal((await f.service.status(f.env)).state,'paused');assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_dataset_versions').get().n,0);});
test('additive journal migration preserves representative existing records, indexes, FKs, quarantine cache and maintenance guards',()=>{
 const f=fixture({manifest:{members:[],assets:[],spec:{}},reused:0});for(const name of ['0005_ingestion_500_budget.sql','0006_full_universe_ingestion.sql','0007_maintenance_review.sql'])f.sql.exec('BEGIN;'+fs.readFileSync(new URL(name,new URL('../migrations/',import.meta.url)),'utf8')+'COMMIT;');
 f.sql.exec("INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES('saved','saved-key','fundamental-milestone-250-queue-v1','hash','{}','bookmark','running',1350,1,1);INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at,receipt) VALUES('saved','retained',1,'checked',1,'{\"unaltered\":true}');UPDATE ingestion_jobs SET state='ready',seq=1 WHERE id='saved';INSERT INTO ingestion_units VALUES('saved',0,'done',2);");f.sql.exec("INSERT INTO ingestion_outbox(job_id,seq,due_at) VALUES('saved',0,2)");
 f.write('quarantine:PL',{rejected:true,originalHash:'retained'});
 const tables=['ingestion_jobs','ingestion_units','ingestion_outbox','ingestion_attempts'],before=tables.map(t=>f.sql.prepare('SELECT * FROM '+t).all()),quarantine=f.read('quarantine:PL');
 const legacySchema = () => f.sql.prepare(
  "SELECT name,sql,rootpage FROM sqlite_schema WHERE tbl_name GLOB 'ingestion_*' AND name NOT GLOB '*_exclusive_*' ORDER BY name"
 ).all();
 const existingSchema = legacySchema();
 f.sql.exec('BEGIN;'+fs.readFileSync(new URL('../migrations/0008_historical_registry.REVIEW.sql',import.meta.url),'utf8')+fs.readFileSync(new URL('../migrations/0009_historical_fixed_journal.REVIEW.sql',import.meta.url),'utf8')+'COMMIT;');
 assert.deepEqual(legacySchema(),existingSchema);
 assert.deepEqual(tables.map(t=>f.sql.prepare('SELECT * FROM '+t).all()),before);assert.deepEqual(f.read('quarantine:PL'),quarantine);assert.deepEqual(f.sql.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(f.sql.prepare("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name IN('ingestion_maintenance_lock_insert','ingestion_maintenance_lock_update')").get().n,2);assert.throws(()=>f.sql.exec("INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES('bad','bad-key','historical-arbitrary','hash','{}','bookmark','queued',999,1,1)"));
});
test('provider rate limit is retained with a future retry time and no automatic duplicate transmission',async()=>{let calls=0;const f=await setup(undefined,{retrieve:true,fetcher:async()=>{calls++;return new Response('limited',{status:429,headers:{'Retry-After':'120'}});}});await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);const b=f.queue.shift();await f.service.consume({messages:[message(b)]},f.env);const s=await f.service.status(f.env);assert.equal(s.state,'paused');assert.equal(s.error,'provider_rate_hold');assert.ok(s.retryNotBefore>f.clock());assert.equal(s.providerAttempts,1);const r=f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get();assert.equal(r.state,'failed');const saved=await f.service.evidence(f.env,JSON.parse(r.receipt).evidenceKey);assert.equal(new TextDecoder().decode(saved.bytes),'limited');await f.service.consume({messages:[message(b)]},f.env);assert.equal(calls,1);});
test('receipt persistence failure retains conservative uncertain debit; storage cannot trigger a replacement request',async()=>{let calls=0;const f=await setup(undefined,{retrieve:true,fetcher:async()=>{calls++;return new Response('[]');}});await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);f.fail((sql,args)=>sql.startsWith('INSERT INTO market_history_cache VALUES')&&String(args[0]).includes(':raw:'));await f.service.consume({messages:[message(f.queue.shift())]},f.env);f.fail(null);const s=await f.service.status(f.env);assert.equal(s.providerAttempts,1);assert.equal(s.unsettled,1);assert.equal(s.state,'paused');assert.equal(calls,1);});
test('fixed zero-attempt production registration rejects a reservation and preserves original source bytes',async()=>{const f=await setup();await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);const s=await f.service.status(f.env);f.sql.prepare("UPDATE historical_ingestion_jobs SET state='running' WHERE id=?").run(s.id);assert.throws(()=>f.sql.prepare("INSERT INTO historical_ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) VALUES(?,?,1,'reserved',1)").run(s.id,'not-authorized'));assert.equal((await f.service.status(f.env)).providerAttempts,0);assert.deepEqual(f.read('fixture:chunk').rawBase64,Buffer.from(f.bytes).toString('base64'));});
test('oversized response preserves explicitly incomplete prefix and uncertain debit without research eligibility',async()=>{const f=await setup(undefined,{retrieve:true,fetcher:async()=>new Response('x'.repeat(2000001))});await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);await f.service.consume({messages:[message(f.queue.shift())]},f.env);const s=await f.service.status(f.env);assert.equal(s.state,'paused');assert.equal(s.unsettled,1);const attempt=f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get(),record=f.read(JSON.parse(attempt.receipt).evidenceKey);assert.equal(record.complete,false);assert.equal(record.hashBasis,'retained-incomplete-prefix');assert.equal(record.bytes,2000000);assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_dataset_versions').get().n,0);});
import securityPlan from '../src/historical-security-plan.json' with {type:'json'};
import {compareHistoricalBenchmark} from '../src/historical-benchmark-overlap.js';

test('compiled security scope requires its own approval and runs exactly four durable initial requests', async () => {
 const f = await setup();
 const hash = await historicalPlanHash(securityPlan);
 const lumn = securityPlan.identities[0];
 assert.equal(await historicalPlanHash(lumn.mappingEvidence), lumn.tickers[0].evidenceHash);
 const actor = f.env.DIAGNOSTICS_AUTHORIZED_EMAIL;
 const transactions = [];
 const service = createHistoricalService(securityPlan, { clock: f.clock, fetchImpl: async target => {
  const symbol = target.searchParams.get('symbol');
  const date = target.searchParams.get('from');
  transactions.push(symbol);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_ingestion_attempts').get().n, transactions.length);
  assert.equal(target.pathname, '/stable/historical-price-eod/dividend-adjusted');
  return Response.json([{symbol,date,adjOpen:2,adjHigh:3,adjLow:1,adjClose:2,volume:100}]);
 }});
 const input = {...f.input, manifestHash: hash};
 await assert.rejects(service.create(f.env,input,actor), /unauthorized_fixed_job_creation/);
 f.env.HISTORICAL_SECURITY_APPROVED_MANIFEST_HASH = f.input.manifestHash;
 await assert.rejects(service.create(f.env,input,actor), /unauthorized_fixed_job_creation/);
 f.env.HISTORICAL_SECURITY_APPROVED_MANIFEST_HASH = hash;
 const created = await service.create(f.env,input,actor);
 const first = f.queue[0];
 await service.consume({messages:[message(f.queue.shift())]},f.env);
 await service.consume({messages:[message(first)]},f.env);

 const reserve = f.sql.prepare("INSERT INTO historical_ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) VALUES(?,?,?,'reserved',1)");
 f.sql.prepare("UPDATE historical_ingestion_jobs SET state='running' WHERE id=?").run(created.id);
 assert.throws(()=>reserve.run(created.id,'extra-symbol',1), /outside fixed allocation/);
 assert.throws(()=>reserve.run(created.id,'lumn-adjusted-price',2), /outside fixed allocation/);

 while(f.queue.length) await service.consume({messages:[message(f.queue.shift())]},f.env);
 assert.deepEqual(transactions, ['LUMN','SPY','XLV','XLF']);
 const status = await service.status(f.env);
 assert.equal(status.state,'ready');
 assert.equal(status.providerAttempts,4);
 assert.equal(status.remainingInitial,0);
 assert.equal(status.remainingRetries,0);
 const staged = f.sql.prepare('SELECT * FROM historical_dataset_versions WHERE security_id=?').get(lumn.securityId);
 const details = JSON.parse(staged.details);
 assert.equal(staged.status,'validated-structure');
 assert.equal(staged.technical_eligible,0);
 assert.equal(staged.fundamental_eligible,0);
 assert.equal(details.membershipStatus,'provisional');
 assert.equal(details.membershipVerified,false);
 assert.equal(details.signalEligible,false);
 assert.equal(details.investmentReturnEligible,false);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_membership_intervals').get().n,0);
});

test('benchmark bridge requires matching dated sessions and adjusted OHLC on both sides', () => {
 const unit=securityPlan.units.find(unit=>unit.key==='xlf-overlap');
 const rows=(month)=>Array.from({length:20}, (_, index)=>({
  date: '2015-'+month+'-'+String(index+1).padStart(2,'0'), symbol:'XLF',
  adjOpen:2,adjHigh:3,adjLow:1,adjClose:2,
 }));
 const envelope=(rows, digit)=>({securityId:unit.securityId, endpoint:unit.endpoint, sha256:digit.repeat(64), rows});
 const early=envelope(rows('10'),'1');
 const late=envelope(rows('12'),'2');
 const bridge=envelope([...early.rows,...late.rows],'3');
 const compare=(revised)=>compareHistoricalBenchmark('XLF',{early,late,bridge:revised});
 assert.equal(compare(bridge).compatible,true);
 assert.equal(compare(bridge).researchEligible,false);
 assert.equal(compare({...bridge,rows:bridge.rows.slice(20)}).compatible,false);
 assert.equal(compare({...bridge,rows:bridge.rows.slice(1)}).before.sessionMatch,false);
 assert.equal(compare({...bridge,endpoint:'historical-price-eod/full'}).reason,'invalid_source_or_basis');
 const changed=[...bridge.rows.slice(0,-1),{...bridge.rows.at(-1),adjClose:2.01}];
 assert.deepEqual(compare({...bridge,rows:changed}).after.mismatches,['2015-12-20']);
 assert.equal(compare({...bridge,rows:changed}).compatible,false);
});

test('additive journal enforces exclusive ownership across legacy jobs, historical jobs and maintenance', async () => {
 const f = await setup();
 const actor = f.env.DIAGNOSTICS_AUTHORIZED_EMAIL;
 const legacy = f.sql.prepare("INSERT INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES('legacy','legacy-key','fundamental-milestone-250-queue-v1','hash','{}','bookmark',?,1350,1,1)");
 legacy.run('running');
 await assert.rejects(f.service.create(f.env,f.input,actor), /concurrent_job_ownership/);
 f.sql.exec("UPDATE ingestion_jobs SET state='ready' WHERE id='legacy'");
 f.sql.exec("INSERT INTO maintenance_lock VALUES(1,'owner','token',CAST(unixepoch('subsec')*1000 AS INTEGER)+300000)");
 await assert.rejects(f.service.create(f.env,f.input,actor), /concurrent_job_ownership/);
 f.sql.exec('UPDATE maintenance_lock SET lease_until=0');
 const maintenance = f.sql.prepare("INSERT INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint) VALUES(?,?, 'manifest','{}',?,0,0,1)");
 maintenance.run('maintenance','plan','blocked');
 await assert.rejects(f.service.create(f.env,f.input,actor), /concurrent_job_ownership/);
 f.sql.exec("UPDATE maintenance_runs SET state='ready' WHERE id='maintenance'");
 const created = await f.service.create(f.env,f.input,actor);
 await f.service.control(f.env,{...f.input,id:created.id,action:'pause'},actor);
 assert.throws(()=>f.sql.exec("UPDATE ingestion_jobs SET state='queued' WHERE id='legacy'"), /concurrent_job_ownership/);
 assert.throws(()=>maintenance.run('other','other-plan','paused'), /concurrent_job_ownership/);
 assert.throws(()=>f.sql.exec("UPDATE maintenance_runs SET state='running' WHERE id='maintenance'"), /concurrent_job_ownership/);
 assert.throws(()=>f.sql.exec("UPDATE maintenance_lock SET lease_until=CAST(unixepoch('subsec')*1000 AS INTEGER)+300000"), /concurrent_job_ownership/);
 assert.throws(()=>f.sql.exec("DELETE FROM historical_ingestion_jobs"), /registration cannot be reset/);
 await f.service.control(f.env,{...f.input,id:created.id,action:'cancel'},actor);
 f.sql.exec("UPDATE ingestion_jobs SET state='queued' WHERE id='legacy'");
});

test('historical journal prevents replacing a durable settled receipt or re-registering its scope', async () => {
 const f = await setup(undefined,{retrieve:true,fetcher:async()=>Response.json([{symbol:'SPY',date:'2005-01-03',adjOpen:2,adjHigh:3,adjLow:1,adjClose:2,volume:100}])});
 await f.service.create(f.env,f.input,f.env.DIAGNOSTICS_AUTHORIZED_EMAIL);
 await f.service.consume({messages:[message(f.queue.shift())]},f.env);
 const receipt = f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get();
 assert.equal(receipt.state,'checked');
 assert.throws(()=>f.sql.exec("UPDATE historical_ingestion_attempts SET receipt='{}'"), /settled attempt is immutable/);
 assert.throws(()=>f.sql.exec('INSERT OR REPLACE INTO historical_ingestion_attempts SELECT * FROM historical_ingestion_attempts'), /attempt cannot be replaced/);
 assert.throws(()=>f.sql.exec('INSERT OR REPLACE INTO historical_ingestion_jobs SELECT * FROM historical_ingestion_jobs'), /registration cannot be replaced/);
 assert.deepEqual(f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get(),receipt);
});
