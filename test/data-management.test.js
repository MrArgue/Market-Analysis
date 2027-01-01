import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { operatorGuideMarkdown, operatorGuidePage } from '../src/data-management-guide.js';
import { fixture } from './ingestion-fixture.js';
import { createDiagnosticsHandler } from '../src/diagnostics.js';
import { dataManagementStatus, exceptionCsv } from '../src/data-management.js';
import { responseProblem, allowedActions } from '../src/data-management-client.js';
const paths=['/diagnostics/data-management/help','/diagnostics/data-management','/diagnostics/data-management.css','/diagnostics/data-management.js','/diagnostics/data-management/status','/diagnostics/data-management.csv'];
test('all dashboard resources reject missing or unauthorized trusted identity before DB/provider access',async()=>{
  const h=createDiagnosticsHandler({fetchImpl:()=>assert.fail('provider')});
  const env={DIAGNOSTICS_AUTHORIZED_EMAIL:'owner@example.test',DB:{prepare:()=>assert.fail('DB')}};
  for(const path of paths)for(const ctx of [{},{access:{getIdentity:async()=>({email:'other@example.test'})}}]){
    const r=await h(new Request('https://example.test'+path),env,ctx);assert.ok([401,403].includes(r.status));
  }
});
test('dashboard page and assets do not touch storage or provider and preserve legacy page',async()=>{
  const h=createDiagnosticsHandler({authenticate:async()=>({status:200}),fetchImpl:()=>assert.fail('provider')});
  const env={DB:{prepare:()=>assert.fail('DB')}};
  for(const path of paths.slice(0,4)){const r=await h(new Request('https://example.test'+path),env);assert.equal(r.status,200);assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);}
  assert.match(await (await h(new Request('https://example.test/diagnostics'),env)).text(),/Infrastructure checks/);
});
function statusFixture(){
  const f=fixture();f.sql.exec(readFileSync(new URL('../migrations/0007_maintenance_review.sql',import.meta.url),'utf8'));
  f.write('fundamental-milestone-full-queue-v1:job',{state:'ready',reusedCompanies:['APH'],completedCompanies:[],reusedPrices:['APH','SPY'],completedPrices:[],quarantines:[{symbol:'PL',rule:'adjusted_ohlc_integrity',dataset:'prices',original:'must not export raw'}]});
  return f;
}
const dashboard='https://example.test/diagnostics/data-management';
test('status uses only SELECT, separates source coverage and live heads, and sanitizes exceptions',async(t)=>{
  const f=statusFixture();
  t.mock.method(Date,'now',f.clock);
  const before=f.sql.prepare('SELECT total_changes() n').get().n;
  const d=await (await dataManagementStatus(f.env,new Request(dashboard+'/status'))).json();
  assert.equal(d.overview.frozen.financial,1);assert.equal(d.overview.frozen.validatedStockHistories,1);assert.equal(d.overview.frozen.validatedReferenceHistories,1);assert.equal(d.overview.frozen.both,1);assert.equal(d.providerRequests,0);assert.equal(d.overview.quarantines[0].original,undefined);assert.equal(f.sql.prepare('SELECT total_changes() n').get().n,before);assert.equal(f.calls.length,0);
  assert.equal(d.expectedSession,'2026-11-27');
  assert.equal(d.catchup.withinProposedCeiling,true);
  assert.ok(d.catchup.planHash);
});
test('oversized catch-up gap blocks planning while protected status, export and dashboard remain readable',async(t)=>{
  t.mock.method(Date,'now',()=>Date.parse('2027-01-01T20:00:00Z'));
  const f=statusFixture();
  f.sql.exec("INSERT INTO maintenance_months(month,initial_ceiling,retry_ceiling,initial_used) VALUES('2026-12',24,0,24)");
  const before=f.sql.prepare('SELECT total_changes() n').get().n;
  const handler=createDiagnosticsHandler({authenticate:async()=>({status:200}),fetchImpl:()=>assert.fail('provider')});
  const get=path=>handler(new Request(dashboard+path),f.env);
  const status=await get('/status');
  assert.equal(status.status,200);
  const data=await status.json();
  assert.deepEqual(data.catchup,{
    state:'blocked',reason:'catchup-window-exceeded',session:'2026-12-31',
    symbol:'SPY',lastValidatedThrough:'2026-01-05',violations:['Gap exceeds bounded one-year catch-up window'],
    creationEnabled:false,withinProposedCeiling:false,authorizationEnabled:false,providerRequests:0,
  });
  assert.equal(data.overview.health,'Database read succeeded');
  assert.equal(data.months[0].initial_used,24);
  assert.ok(Array.isArray(data.jobs));
  assert.ok(Array.isArray(data.freshness));
  const csv=await get('.csv');
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/PL.*adjusted_ohlc_integrity/);

  const elements=new Map();
  function element(id){
    if(!elements.has(id))elements.set(id,{value:'',dataset:{},insertAdjacentHTML(){},
      addEventListener(event,callback){this[event]=callback;}});
    return elements.get(id);
  }
  runInNewContext(await (await get('.js')).text(),{
    document:{getElementById:element,querySelectorAll:()=>[]},
    fetch:async(path,options)=>{
      assert.equal(path,'/diagnostics/data-management/status');
      assert.equal(options.method,undefined);
      return get('/status');
    },
  });
  await element('read').click();
  assert.match(element('catchup-plan').textContent,/Creation blocked: Gap exceeds bounded one-year/);
  assert.equal(element('catchup-start').disabled,true);
  assert.match(element('cards').innerHTML,/Database Health/);
  assert.match(element('feedback').textContent,/Saved status verified/);
  assert.equal(f.sql.prepare('SELECT total_changes() n').get().n,before);
  assert.deepEqual([f.calls.length,f.queue.length],[0,0]);
});
test('unrelated catch-up storage errors still fail closed',async(t)=>{
  const f=statusFixture();
  t.mock.method(Date,'now',f.clock);
  f.fail(sql=>sql.includes("SELECT DISTINCT e.symbol,e.dataset"));
  const handler=createDiagnosticsHandler({authenticate:async()=>({status:200}),fetchImpl:()=>assert.fail('provider')});
  const status=await handler(new Request(dashboard+'/status'),f.env);
  assert.equal(status.status,503);
  assert.match((await status.json()).error,/Saved status could not be read/);
});
test('feedback differentiates Access, non-JSON, HTTP rejection and success',()=>{
  assert.match(responseProblem(401,{error:'private'}),/Authentication/);assert.match(responseProblem(200,null),/did not return JSON/);assert.match(responseProblem(409,{error:'Budget exhausted'}),/Budget exhausted/);assert.equal(responseProblem(200,{}),null);assert.match(responseProblem(200,{},true),/Authentication/);
});
test('controls fail closed and enforce saved policy, current month, selected job and remaining budget',()=>{
  assert.equal(allowedActions(null,'').start,false);
  const s={state:'configured',observedAt:'2026-12-05',executionEnabled:true,policy:{enabled:false,options:{monthlyInitial:24}},months:[{month:'2026-12',initial_ceiling:24,initial_used:20}],jobs:[{id:'j',state:'paused',initial_ceiling:4}]};
  assert.equal(allowedActions(s,'j',4).start,false);assert.equal(allowedActions(s,'j',4).enable,true);
  s.policy.enabled=true;assert.equal(allowedActions(s,'j',4).start,true);assert.equal(allowedActions(s,'j',4).resume,true);
  s.months[0].initial_used=24;assert.equal(allowedActions(s,'j',4).start,false);assert.equal(allowedActions(s,'j',4).resume,false);assert.equal(allowedActions(s,'j',0).start,true);
  s.jobs[0].state='ready';assert.equal(allowedActions(s,'j').cancel,false);
  s.jobs[0].state='running';assert.equal(allowedActions(s,'j').start,false);assert.equal(allowedActions(s,'j').pause,true);
});
test('exception CSV escapes formulas and does not expose source observation payloads',()=>{
  const csv=exceptionCsv({overview:{quarantines:[{symbol:'=formula',dataset:'prices',original:'secret',dates:[],resolution:'Review'}]},exceptions:[]});
  assert.match(csv,/'=formula/);assert.ok(!csv.includes('secret'));
});

test('operator guide is synchronized, styled, structured and contains current budget controls',()=>{
 assert.equal(operatorGuideMarkdown,readFileSync(new URL('../docs/data-management-operator-guide.md',import.meta.url),'utf8'));
 const html=operatorGuidePage();assert.ok(html.includes("<h1>Data Management Operator Guide</h1>"));assert.match(html,/<h2>/);assert.match(html,/7,012/);assert.match(html,/7,153/);assert.match(html,/data-management.css/);assert.ok(!html.includes('<script'));
});
