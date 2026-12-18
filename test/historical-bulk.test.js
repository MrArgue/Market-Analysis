import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture, message} from './ingestion-fixture.js';
import {createHistoricalRoutes} from '../src/historical-routes.js';
import {consumeHistorical,createHistoricalService} from '../src/historical-runtime.js';
import {bulkGate,historicalPlanHash,rawHash} from '../src/historical-ingestion.js';
import {bulkApprovalKey,bulkApprovalMessage,registerBulkManifest,validateBulkManifest} from '../src/historical-manifest.js';
import legacy from '../src/historical-security-plan.json' with {type:'json'};

const migration = name => readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8');
const upgrade = migration('0010_historical_manifest_approvals.sql');
const actor = 'operator@example.test';
const keyPair = await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const publicKey = Buffer.from(await crypto.subtle.exportKey('raw',keyPair.publicKey)).toString('base64url');
const sign = async hash => Buffer.from(await crypto.subtle.sign('Ed25519',keyPair.privateKey,bulkApprovalMessage(hash))).toString('base64url');
const hash = 'a'.repeat(64);
const ticker = {symbol:'ABC',exchange:'NYSE',from:'2010-01-01',to:'2025-12-31',evidenceHash:hash};
const identity = {securityId:'security:cusip:000000101',issuerId:'issuer:cik:123',cik:'123',
  securityType:'common',mappingReviewed:true,evidenceHash:hash,tickers:[ticker]};
const financial = endpoint => ({key:endpoint,securityId:identity.securityId,mode:'retrieve',dataset:'financial',endpoint,
  params:{symbol:'ABC',period:'quarter',limit:120},coverage:{from:'2012-01-01',to:'2025-12-31'}});
const makePlan = (units=[financial('income-statement'),financial('balance-sheet-statement'),financial('cash-flow-statement')]) => ({
  schema:'historical-ingestion-plan-v1',id:'historical-bulk-fixture',identities:[structuredClone(identity)],units,
  initialCeiling:units.filter(unit=>unit.mode==='retrieve').length,retryCeiling:0,
  responseCapBytes:20000,aggregateRawCapBytes:100000,retentionReserveBytes:50000000,maxDatabaseBytes:6000000000,batchSize:2
});
function setup(apply=true) {
  const f=fixture({manifest:{members:[],assets:[],spec:{}},reused:0});
  for(const name of ['0005_ingestion_500_budget.sql','0006_full_universe_ingestion.sql','0007_maintenance_review.sql','0008_historical_registry.REVIEW.sql','0009_historical_fixed_journal.REVIEW.sql'])f.sql.exec(migration(name));
  if(apply)f.sql.exec('BEGIN;'+upgrade+'COMMIT;');
  f.env.DIAGNOSTICS_AUTHORIZED_EMAIL=actor;
  f.env.HISTORICAL_INGESTION_ENABLED='approved-plan-v1';
  f.env[bulkGate]='approved-manifests-v1';
  f.env[bulkApprovalKey]=publicKey;
  return f;
}
async function approval(f,plan){
  const manifestHash=await historicalPlanHash(plan);
  const input={confirm:true,manifestHash,manifest:plan,approvalSignature:await sign(manifestHash)};
  await registerBulkManifest(f.env,input,actor,f.clock);
  return {...input,creationKey:'historical-fixture-key',recoveryBookmark:'fixture-bookmark'};
}
const validResponse=()=>Response.json([{symbol:'ABC',cik:'123',date:'2020-03-31',period:'Q1'}]);

test('migration preserves settled PR #88 and the previous receipt, guards and references',async()=>{
  const f=setup(false),planHash=await historicalPlanHash(legacy);
  f.sql.prepare('INSERT INTO historical_ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES(?,?,?,?,?,?,?,4,1,1)')
    .run('pilot','historical-pilot-key',legacy.id,planHash,JSON.stringify(legacy),'bookmark','running');
  f.sql.exec("INSERT INTO historical_ingestion_units VALUES('pilot',0,'done',2); INSERT INTO historical_ingestion_attempts(job_id,request_key,ordinal,state,reserved_at,http,bytes,receipt) VALUES('pilot','lumn-adjusted-price',1,'checked',1,200,2,'{}'); UPDATE historical_ingestion_jobs SET state='ready',seq=1 WHERE id='pilot';");
  f.write('monitor-v1:approved-run:iwb',{state:'blocked',remaining:1963});
  const before=f.sql.prepare('SELECT * FROM historical_ingestion_jobs').all();
  const receipts=f.sql.prepare('SELECT * FROM historical_ingestion_attempts').all();
  f.sql.exec('BEGIN;'+upgrade+'COMMIT;');
  assert.deepEqual(f.sql.prepare('SELECT * FROM historical_ingestion_jobs').all(),before);
  assert.deepEqual(f.sql.prepare('SELECT * FROM historical_ingestion_attempts').all(),receipts);
  assert.deepEqual(f.sql.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.deepEqual(f.read('monitor-v1:approved-run:iwb'),{state:'blocked',remaining:1963});
  assert.throws(()=>f.sql.exec("DELETE FROM historical_ingestion_jobs WHERE id='pilot'"),/cannot be reset/);
  assert.throws(()=>f.sql.exec("INSERT INTO historical_ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES('wrong','different','historical-bulk-wrong','wrong','{}','bookmark','queued',5,1,1)"),/approval required/);
});

test('late migration failure rolls back all schema changes',()=>{
  const f=setup(false);
  f.sql.exec('BEGIN;');
  assert.throws(()=>f.sql.exec(upgrade+'SELECT unrecognized_migration_test();'));
  f.sql.exec('ROLLBACK;');
  assert.equal(f.sql.prepare("SELECT count(*) n FROM sqlite_master WHERE name='historical_manifest_approvals'").get().n,0);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM sqlite_master WHERE name='legacy_exclusive_insert'").get().n,1);
});

test('registration requires Access plus the externally approved exact hash',async()=>{
  const f=setup(),plan=makePlan(),manifestHash=await historicalPlanHash(plan);
  const request=(body, origin='https://market.test')=>new Request('https://market.test/diagnostics/historical-ingestion?scope=bulk&action=register&manifest='+manifestHash,{
    method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const payload={confirm:true,manifestHash,manifest:plan,approvalSignature:await sign(manifestHash)};
  const anonymous=createHistoricalRoutes({bulk:true,authenticate:async()=>({status:401})});
  assert.equal((await anonymous(request(payload),f.env)).status,401);
  const route=createHistoricalRoutes({bulk:true,authenticate:async()=>({status:200})});
  assert.equal((await route(request(payload,'https://another.test'),f.env)).status,403);
  assert.equal((await route(request({...payload,approvalSignature:await sign('b'.repeat(64))}),f.env)).status,409);
  assert.equal((await route(request({...payload,manifest:{...plan,batchSize:1}}),f.env)).status,409);
  assert.equal((await route(request(payload),f.env)).status,200);
  assert.equal((await route(request(payload),f.env)).status,200);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_ingestion_jobs').get().n,0);
  assert.throws(()=>f.sql.exec('UPDATE historical_manifest_approvals SET approved_at=10'),/immutable historical approval/);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_securities WHERE security_id=?').get(identity.securityId).n,1);
});

test('rejects arbitrary provider parameters, duplicate calls and invalid dates',()=>{
  const bad=makePlan();bad.units[0].params.apikey='unapproved';
  assert.throws(()=>validateBulkManifest(bad));
  const duplicate=makePlan();duplicate.units[1]={...duplicate.units[0],key:'another-key'};
  assert.throws(()=>validateBulkManifest(duplicate),/duplicate_bulk_request/);
  const invalid=makePlan();invalid.units[0].coverage.from='2020-02-31';
  assert.throws(()=>validateBulkManifest(invalid),/unreviewed_financial_coverage/);
  const budget=makePlan();budget.initialCeiling++;
  assert.throws(()=>validateBulkManifest(budget),/bulk_budget_mismatch/);
});

test('autonomous batches settle once, skip no independent endpoint, and preserve ownership',async()=>{
  const f=setup(),plan=makePlan(),input=await approval(f,plan);
  let transmissions=0;
  const service=createHistoricalService(plan,{clock:f.clock,fetchImpl:async()=>{
    transmissions++;
    assert.equal(f.sql.prepare('SELECT consumed FROM historical_ingestion_jobs').get().consumed,transmissions);
    return transmissions===1?Response.json([]):validResponse();
  }});
  const started=await service.create(f.env,input,actor);
  assert.equal((await service.create(f.env,input,actor)).id,started.id);
  assert.throws(()=>f.write('monitor-v1:approved-run:iwb',{state:'running'}),/concurrent_job_ownership/);
  const initial=f.queue.shift();
  await Promise.all([service.consume({messages:[message(initial)]},f.env),service.consume({messages:[message(initial)]},f.env)]);
  assert.equal(transmissions,2);
  const next=f.queue.find(item=>item.seq===2);
  assert.ok(next);
  await service.consume({messages:[message(next)]},f.env);
  const done=await service.status(f.env);
  assert.equal(done.state,'ready');
  assert.equal(done.providerAttempts,3);
  assert.equal(done.exceptions.length,1);
  assert.equal(done.skipped.length,0);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_ingestion_outbox').get().n,0);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_dataset_versions WHERE fundamental_eligible<>0').get().n,0);
});

test('interrupted unit retains its debit and an uncertain request is never replayed',async()=>{
  const f=setup(),plan=makePlan(),input=await approval(f,plan);
  let sent=0;
  const service=createHistoricalService(plan,{clock:f.clock,fetchImpl:async()=>{sent++;throw Error('fixture timeout');}});
  const started=await service.create(f.env,input,actor),pending=f.queue.shift();
  await service.consume({messages:[message(pending)]},f.env);
  await service.consume({messages:[message(pending)]},f.env);
  assert.equal(sent,1);
  const stopped=await service.status(f.env);
  assert.equal(stopped.state,'paused');
  assert.equal(stopped.unsettled,1);
  await assert.rejects(service.control(f.env,{...input,id:started.id,action:'resume'},actor),/unsafe_resume/);
});

test('retained former-constituent bytes stage without provider access and require matching request metadata',async()=>{
  for(const mismatch of [false,true]){
    const f=setup(),unit=financial('income-statement'),bytes=new TextEncoder().encode(JSON.stringify([{symbol:'ABC',date:'2020-03-31',period:'Q1'}]));
    unit.mode='reuse';unit.evidenceKey='former-constituent-feasibility-31-v1:slot:2';unit.evidenceHash=await rawHash(bytes);
    const chunk=unit.evidenceKey+':chunk:0';
    f.write(unit.evidenceKey,{state:'retained',http:200,bytes:bytes.length,sha256:unit.evidenceHash,endpoint:unit.endpoint,
      params:mismatch?{...unit.params,symbol:'WRONG'}:unit.params,chunks:[chunk]});
    f.write(chunk,{rawBase64:Buffer.from(bytes).toString('base64')});
    const plan=makePlan([unit]),input=await approval(f,plan);
    const service=createHistoricalService(plan,{clock:f.clock,fetchImpl:()=>assert.fail('No provider request permitted')});
    await service.create(f.env,input,actor);
    await service.consume({messages:[message(f.queue.shift())]},f.env);
    const result=await service.status(f.env);
    assert.equal(result.providerAttempts,0);
    assert.equal(result.state,mismatch?'paused':'ready');
    assert.equal(result.error,mismatch?'reuse_scope_mismatch':null);
  }
});



test('the normal dispatcher resolves only the approved enrolled manifest and continues across batches',async t=>{
  const f=setup(),plan=makePlan(),input=await approval(f,plan);
  const route=createHistoricalRoutes({bulk:true,authenticate:async()=>({status:200})});
  const target='https://market.test/diagnostics/historical-ingestion?scope=bulk&manifest='+input.manifestHash;
  const {manifest,approvalSignature,...creation}=input;
  const response=await route(new Request(target,{
    method:'POST',headers:{Origin:'https://market.test','Content-Type':'application/json'},body:JSON.stringify({...creation,action:'create'})
  }),f.env);
  assert.equal(response.status,200);
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.origin,'https://financialmodelingprep.com');
    return validResponse();
  });
  const initial=f.queue.shift();
  await consumeHistorical({messages:[message({...initial,manifestHash:'b'.repeat(64)})]},f.env);
  assert.equal(globalThis.fetch.mock.callCount(),0);
  await consumeHistorical({messages:[message(initial)]},f.env);
  assert.equal(globalThis.fetch.mock.callCount(),2);
  await consumeHistorical({messages:[message(f.queue.shift())]},f.env);
  assert.equal(globalThis.fetch.mock.callCount(),3);
  delete f.env[bulkGate];
  const final=await (await route(new Request(target+'&status=1'),f.env)).json();
  assert.equal(final.state,'ready');
  assert.equal(final.enabled,false);
  assert.equal(final.providerAttempts,3);
});

test('review manifest has exactly the staged and provider units covered by the published evidence',async()=>{
  const plan=JSON.parse(readFileSync(new URL('../docs/historical-fumo-first-manifest.json',import.meta.url),'utf8'));
  validateBulkManifest(plan);
  assert.equal(await historicalPlanHash(plan),'f5f2dbe4ed53a9e8f07db4f3a976a9e64551e6bcb19953f7fc966980a9f5aaba');
  assert.equal(plan.units.filter(unit=>unit.mode==='reuse').length,27);
  assert.equal(plan.units.filter(unit=>unit.mode==='retrieve').length,47);
  const f=setup();
  const input=await approval(f,plan);
  const service=createHistoricalService(plan,{clock:f.clock,fetchImpl:()=>assert.fail('No provider request permitted')});
  assert.equal((await service.create(f.env,input,actor)).state,'queued');
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_securities').get().n,12);
  assert.deepEqual(f.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('one installed verifier supports distinct signed scopes without changing Worker settings',async()=>{
  const f=setup(),first=makePlan([financial('income-statement')]),second={...makePlan([financial('balance-sheet-statement')]),id:'historical-bulk-next-fixture'};
  const inputs=await Promise.all([approval(f,first),approval(f,second)]);
  const services=[first,second].map(plan=>createHistoricalService(plan,{clock:f.clock,fetchImpl:validResponse}));
  await services[0].create(f.env,inputs[0],actor);
  const secondInput={...inputs[1],creationKey:'historical-fixture-next-key'};
  await assert.rejects(services[1].create(f.env,secondInput,actor),/concurrent_job_ownership/);
  await services[0].consume({messages:[message(f.queue.shift())]},f.env);
  assert.equal((await services[0].status(f.env)).state,'ready');
  await services[1].create(f.env,secondInput,actor);
  await services[1].consume({messages:[message(f.queue.shift())]},f.env);
  assert.equal((await services[1].status(f.env)).state,'ready');
  assert.equal(f.sql.prepare('SELECT sum(consumed) n FROM historical_ingestion_jobs').get().n,2);
});

const coreEndpoints=['income-statement','balance-sheet-statement','cash-flow-statement'];
function multiIssuerPlan(companyCount,endpoints){
  const identities=Array.from({length:companyCount},(_,index)=>{
    const cik=String(1000+index);
    return {...identity,cik,issuerId:'issuer:cik:'+cik,securityId:'security:cusip:00000'+cik,
      tickers:[{...ticker,symbol:'FIX'+index}]};
  });
  const units=identities.flatMap(company=>endpoints.map(endpoint=>{
    const {symbol}=company.tickers[0];
    const unit=financial(endpoint);
    return {...unit,key:symbol.toLowerCase()+'-'+endpoint,securityId:company.securityId,params:{...unit.params,symbol}};
  }));
  return {...makePlan(units),identities};
}

async function seedPausedReceipt(f,plan,body='[]'){
  const input=await approval(f,plan);
  const service=createHistoricalService(plan,{clock:f.clock,fetchImpl:()=>assert.fail('Recovery sent a provider request')});
  const {id}=await service.create(f.env,input,actor);
  const unit=plan.units[0],bytes=Buffer.from(body),evidenceHash=await rawHash(bytes);
  const key=plan.id+':raw:'+id+':'+unit.key+':1';
  f.write(key,{complete:true,sha256:evidenceHash,http:200,bytes:bytes.length,
    endpoint:unit.endpoint,params:unit.params,chunks:[key+':chunk:0']});
  f.write(key+':chunk:0',{rawBase64:bytes.toString('base64')});
  f.sql.prepare("UPDATE historical_ingestion_jobs SET state='running',lease_until=? WHERE id=?").run(f.clock()+1000,id);
  f.sql.prepare("INSERT INTO historical_ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) VALUES(?,?,1,'reserved',?)")
    .run(id,unit.key,f.clock());
  f.sql.prepare("UPDATE historical_ingestion_attempts SET state='checked',http=200,bytes=?,receipt=? WHERE job_id=? AND request_key=?")
    .run(bytes.length,JSON.stringify({evidenceKey:key}),id,unit.key);
  f.sql.prepare("UPDATE historical_ingestion_jobs SET state='paused',lease_until=0,error_code='systemic_dataset_failure_cluster' WHERE id=?").run(id);
  f.queue.length=0;
  return {service,recovery:{id,manifestHash:input.manifestHash,confirm:true,action:'recover-unavailable',cursor:0,evidenceHash},input};
}

test('protected receipt recovery advances once, stays paused and never re-debits or dispatches',async()=>{
  const f=setup(),plan=makePlan();
  const {service,recovery}=await seedPausedReceipt(f,plan);
  const receipt=f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get();
  delete f.env.FMP_API_KEY;
  const route=createHistoricalRoutes({bulk:true,authenticate:async()=>({status:200})});
  const anonymous=createHistoricalRoutes({bulk:true,authenticate:async()=>({status:401})});
  const send=(handler,payload,origin='https://market.test')=>handler(new Request(
    'https://market.test/diagnostics/historical-ingestion?scope=bulk&manifest='+recovery.manifestHash,{
      method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(payload)
    }),f.env);
  assert.equal((await send(anonymous,recovery)).status,401);
  assert.equal((await send(route,recovery,'https://elsewhere.test')).status,403);
  assert.equal((await send(route,{...recovery,retryProvider:true})).status,400);
  assert.equal((await send(route,{...recovery,evidenceHash:hash})).status,409);
  assert.equal((await service.status(f.env)).error,'systemic_dataset_failure_cluster');
  const responses=await Promise.all([send(route,recovery),send(route,recovery)]);
  assert.deepEqual(responses.map(response=>response.status).sort(),[200,409]);
  const after=await service.status(f.env);
  assert.equal(after.id,recovery.id);
  assert.equal(after.manifestHash,recovery.manifestHash);
  assert.equal(after.state,'paused');
  assert.equal(after.completed,1);
  assert.equal(after.providerAttempts,1);
  assert.equal(after.remainingInitial,2);
  assert.equal(after.remainingRetries,0);
  assert.equal(after.exceptions[0].resolution,'unavailable; original retained');
  assert.equal(after.exceptions[0].evidenceHash,recovery.evidenceHash);
  assert.equal(f.queue.length,0);
  assert.deepEqual(f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get(),receipt);
  assert.equal(f.sql.prepare('SELECT seq FROM historical_ingestion_outbox').get().seq,1);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM maintenance_audit WHERE action='historical:recover-unavailable'").get().n,1);
  assert.deepEqual({...f.sql.prepare('SELECT status,fundamental_eligible,technical_eligible FROM historical_dataset_versions').get()},
    {status:'quarantined',fundamental_eligible:0,technical_eligible:0});
});

test('receipt recovery rejects a populated receipt and leaves a real systemic stop paused',async()=>{
  const f=setup(),plan=makePlan();
  const {service,recovery}=await seedPausedReceipt(f,plan,JSON.stringify([{symbol:'ABC',cik:'456',date:'2020-03-31',period:'Q1'}]));
  await assert.rejects(service.control(f.env,recovery,actor),/unsafe_unavailable_recovery/);
  const after=await service.status(f.env);
  assert.equal(after.state,'paused');
  assert.equal(after.completed,0);
  assert.equal(after.providerAttempts,1);
  assert.equal(after.error,'systemic_dataset_failure_cluster');
  assert.equal(f.queue.length,0);
});

test('storage and an interrupted recovery transaction leave the same receipt and checkpoint recoverable',async()=>{
  const f=setup(),plan=makePlan();
  const {service,recovery}=await seedPausedReceipt(f,plan);
  const receipt=f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get();
  const checkpoint=f.read(plan.id+':checkpoint');
  f.physical(plan.maxDatabaseBytes-plan.retentionReserveBytes);
  await assert.rejects(service.control(f.env,recovery,actor),/storage_safeguard/);
  f.physical(1_500_000_000);
  f.fail(query=>query.includes("'historical:recover-unavailable'"));
  await assert.rejects(service.control(f.env,recovery,actor),/injected private failure/);
  f.fail(null);
  assert.deepEqual(f.read(plan.id+':checkpoint'),checkpoint);
  assert.deepEqual(f.sql.prepare('SELECT * FROM historical_ingestion_attempts').get(),receipt);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM historical_dataset_versions').get().n,0);
  assert.equal(f.sql.prepare('SELECT seq FROM historical_ingestion_outbox').get().seq,0);
  const after=await service.control(f.env,recovery,actor);
  assert.equal(after.completed,1);
  assert.equal(after.state,'paused');
  assert.equal(after.providerAttempts,1);
});

async function runScope(f,plan,fetchImpl){
  const service=createHistoricalService(plan,{clock:f.clock,fetchImpl});
  await service.create(f.env,await approval(f,plan),actor);
  while(f.queue.length)await service.consume({messages:[message(f.queue.shift())]},f.env);
  return service.status(f.env);
}

test('six isolated unavailable datasets across three issuers allow the unrelated fourth issuer',async()=>{
  const f=setup(),plan=multiIssuerPlan(4,coreEndpoints);
  const status=await runScope(f,plan,async url=>{
    const symbol=url.searchParams.get('symbol');
    const endpoint=url.pathname.split('/').at(-1);
    return Number(symbol.at(-1))<3&&endpoint!=='cash-flow-statement'?Response.json([]):
      Response.json([{symbol,cik:String(1000+Number(symbol.at(-1))),date:'2020-03-31',period:'Q1'}]);
  });
  assert.equal(status.state,'ready');
  assert.equal(status.providerAttempts,12);
  assert.equal(status.exceptions.length,6);
  assert.equal(status.skipped.length,0);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM historical_dataset_versions WHERE status='validated-structure' AND security_id=?")
    .get(plan.identities[3].securityId).n,3);
});

test('bulk acquisition pauses for correlated endpoint gaps, foreign routing and provider failures',async t=>{
  for(const [label,issuerCount,endpoints,response,expectedError] of [
    ['common endpoint',6,[coreEndpoints[0]],()=>Response.json([]),'systemic_dataset_failure_cluster'],
    ['cross-endpoint gaps',5,coreEndpoints.slice(0,2),()=>Response.json([]),'systemic_dataset_failure_cluster'],
    ['repeated foreign issuer',4,[coreEndpoints[0]],url=>Response.json([{symbol:url.searchParams.get('symbol'),cik:'9999',date:'2020-03-31',period:'Q1'}]),'systemic_dataset_failure_cluster'],
    ['upstream unavailable',4,[coreEndpoints[0]],()=>new Response('',{status:503}),'provider_http_failure']
  ])await t.test(label,async()=>{
    const f=setup(),plan=multiIssuerPlan(issuerCount,endpoints);
    const status=await runScope(f,plan,async url=>response(url));
    assert.equal(status.state,'paused');
    assert.equal(status.error,expectedError);
    assert.ok(status.providerAttempts<plan.initialCeiling);
    assert.equal(status.remainingRetries,0);
  });
});

test('an all-zero reported CIK is quarantined as unverified and dependent statements are skipped',async()=>{
  const f=setup(),plan=makePlan();
  const status=await runScope(f,plan,async()=>Response.json([{symbol:'ABC',cik:'0000000000',date:'2020-03-31',period:'Q1'}]));
  assert.equal(status.state,'ready');
  assert.equal(status.providerAttempts,1);
  assert.equal(status.skipped.length,2);
  assert.equal(status.exceptions[0].rule,'missing_issuer_identifier');
  assert.deepEqual(status.exceptions[0].reportedCompanyIds,[]);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM historical_dataset_versions WHERE status='validated-structure'").get().n,0);
});
