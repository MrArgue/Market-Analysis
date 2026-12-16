import {checkRecoveryStocks,readRecoveryReference,recoveryPhases,recoveryQuotesMatch,recoveryReferences} from './monitor-recovery.js';
import {expectedMarketSession} from './market-session.js';
import {sitmRepair,sitmRepairRanges} from './monitor-sitm-repair.js';

const key='monitor-v1:approved-run:iwb';
const leaseKey='monitor-v1:lease:iwb';
export const monitorMessage='monitor-budget-v1';
export const maxMonitorNormal=2753;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const row=(db,sql,...args)=>db.prepare(sql).bind(...args);
const read=(db,k)=>row(db,'SELECT payload FROM market_history_cache WHERE cache_key=?',k).first();
export async function readMonitorRun(db){
 return JSON.parse((await read(db,key))?.payload||'null');
}
export async function monitorMembershipHash(membership){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(membership)));
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function usableMonitorMembership(membership,session){
 const age=(Date.parse(session)-Date.parse(membership?.holdingsAsOf))/86400000;
 return age>=0&&age<=10&&Array.isArray(membership.members)&&membership.members.length>0;
}
// All mutations of the allocation are fenced by the current job lease and sequence.
async function update(db,run,token,now,fields,condition='',params=[]){
 const result=await row(db,
  "UPDATE market_history_cache SET payload=json_set(payload,"+fields+"),fetched_at=? WHERE cache_key=? AND json_extract(payload,'$.id')=? AND json_extract(payload,'$.turn')=? AND json_extract(payload,'$.state')='running' AND EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND payload=? AND fetched_at>?) "+condition+" RETURNING payload",
  ...params,now,key,run.id,run.turn,leaseKey,token,now).first();
 return result&&JSON.parse(result.payload);
}
export function reserveMonitorAttempt(db,run,token,now,fallback){
 const field=fallback?'fallbackUsed':'normalUsed',limit=fallback?'fallbackLimit':'normalLimit';
 return update(db,run,token,now,"'$.dirty',1,'$."+field+"',json_extract(payload,'$."+field+"')+1",
   "AND json_extract(payload,'$."+field+"')<json_extract(payload,'$."+limit+"')");
}
export function reserveSitmRepairAttempt(db,run,token,now){
 return update(db,run,token,now,"'$.dirty',1,'$.repair.used',json_extract(payload,'$.repair.used')+1",
  "AND json_extract(payload,'$.repair.used')<json_extract(payload,'$.repair.limit')");
}
export function finishMonitorTurn(db,run,token,now,state,code=null,delay=0){
 return update(db,run,token,now,"'$.dirty',0,'$.turn',json_extract(payload,'$.turn')+1,'$.state',?,'$.code',?,'$.dueAt',?",
  '',[state,code,now+delay*1000]);
}
export async function wakeMonitor(env,run,now=Date.now()){
 if(run?.state!=='running')return;
 const delaySeconds=Math.max(0,Math.ceil((run.dueAt-now)/1000));
 await env.INGESTION_QUEUE.send({type:monitorMessage,id:run.id,turn:run.turn},{delaySeconds});
}
export async function repairMonitorDispatch(env,now=Date.now()){
 try{
  const run=await readMonitorRun(env.DB);
  const lease=await row(env.DB,'SELECT fetched_at FROM market_history_cache WHERE cache_key=?',leaseKey).first();
  if(run?.state==='running'&&run.dueAt<=now&&!(lease?.fetched_at>now))await wakeMonitor(env,run,now);
 }catch{console.warn('Monitor queue dispatch deferred');}
}
const operatorPath='/diagnostics/monitor-refresh';
function sitmRepairEligible(run){
 return run?.id===sitmRepair.runId&&run.session===sitmRepair.session&&run.state==='blocked'
  &&run.code===sitmRepair.stop&&!run.dirty&&!run.repair&&run.normalUsed===790&&run.normalLimit===2753
  &&run.fallbackUsed===1&&run.fallbackLimit===1;
}
async function approvePinnedRecovery(env,run,input,now,eligible){
 const repair=input?.action==='repair-sitm'&&sitmRepairEligible(run);
 const resume=input?.action==='resume-pinned'&&run.code==='approved_session_changed';
 if((!repair&&!resume)||input.runId!==run.id||input.bandwidthConfirmed!==true||run.state!=='blocked'
  ||run.dirty||run.recovery||run.session>eligible)return null;
 const job=JSON.parse((await read(env.DB,'monitor-v1:budget-job:'+run.id))?.payload||'null');
 const meta=JSON.parse((await read(env.DB,job?.staticKey||''))?.payload||'null');
 const membership=JSON.parse((await read(env.DB,'monitor-v1:members:iwb:'+run.month))?.payload||'null');
 const phase=job?.failure?.stage;
 if(!job?.id||job.asOf!==run.session||job.phase!=='failed'||job.failure?.code!==run.code
  ||job.completedTurn!==run.turn-1||!recoveryPhases.includes(phase)
  ||!Array.isArray(meta?.members)||!Array.isArray(meta.symbols)||!recoveryQuotesMatch(meta,run.session)
  ||!Number.isInteger(job.cursor)||job.cursor<0||job.cursor>meta.members.length
  ||job.quoteCursor!==meta.symbols.length||job.refCursor!==recoveryReferences.length
  ||!usableMonitorMembership(membership,run.session)||await monitorMembershipHash(membership)!==run.membershipHash
  ||await monitorMembershipHash(meta.members)!==await monitorMembershipHash(membership.members))return null;
 if(repair&&(job.id!==sitmRepair.checkpointId||phase!=='stocks'||job.cursor!==583
  ||meta.members[job.cursor]?.symbol!==sitmRepair.symbol))return null;
 const published=JSON.parse((await read(env.DB,'monitor-v1:report-50-100-extreme200:iwb'))?.payload||'null');
 if(published?.asOf>run.session)return {blocked:'newer_snapshot_published'};
 const remaining=meta.members.slice(job.cursor).map(member=>({...member,...job.memberUpdates?.[member.symbol]}));
 const blocked=await checkRecoveryStocks(env.DB,remaining,meta.quotes,run.session,run.dueAt,repair?sitmRepair.symbol:null);
 if(blocked)return {blocked};
 const references={};
 for(const symbol of recoveryReferences){
  const rows=await readRecoveryReference(env.DB,symbol,run.session,run.dueAt);
  if(!rows)return {blocked:'pinned_reference_unavailable'};
  references[symbol]=await monitorMembershipHash(rows);
 }
 const recovery={jobId:job.id,cutoff:run.session,phase,observedThrough:run.dueAt,metadataHash:await monitorMembershipHash(meta),references};
 const fields=repair?",'$.repair',json(?)":"";
 const repairArgs=repair?[JSON.stringify({symbol:sitmRepair.symbol,limit:sitmRepairRanges().length,used:0})]:[];
 const result=await row(env.DB,"UPDATE market_history_cache SET payload=json_set(payload,'$.state','running','$.dueAt',?,'$.recovery',json(?)"+fields+"),fetched_at=? WHERE cache_key=? AND json_extract(payload,'$.id')=? AND json_extract(payload,'$.turn')=? AND json_extract(payload,'$.state')='blocked' AND json_extract(payload,'$.code')=? AND json_extract(payload,'$.dirty')=0 AND json_type(payload,'$.recovery') IS NULL AND NOT EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND fetched_at>?) RETURNING payload",
  now,JSON.stringify(recovery),...repairArgs,now,key,run.id,run.turn,run.code,leaseKey,now).first();
 return result&&JSON.parse(result.payload);
}
function safeRunId(id){return /^[a-f0-9-]{36}$/.test(id)?id:'';}
function form(run,session,hash){
 const details=run?JSON.stringify(run,null,2):'No refresh has been authorized.';
 const safe=details.replaceAll('&','&amp;').replaceAll('<','&lt;');
 const repair=sitmRepairEligible(run)&&run.session<=session?'<form method="post" action="'+operatorPath+'"><input type="hidden" name="action" value="repair-sitm"><input type="hidden" name="runId" value="'+sitmRepair.runId+'"><label><input name="bandwidthConfirmed" type="checkbox" value="true" required> FMP account bandwidth verified</label> <button>Repair SITM and continue saved refresh</button></form>':'';
 const resume=run?.state==='blocked'&&run.code==='approved_session_changed'&&!run.recovery&&!run.dirty&&run.session<=session?'<form method="post" action="'+operatorPath+'"><input type="hidden" name="action" value="resume-pinned"><input type="hidden" name="runId" value="'+safeRunId(run.id)+'"><label><input name="bandwidthConfirmed" type="checkbox" value="true" required> FMP account bandwidth verified</label> <button>Resume saved dated refresh</button></form>':'';
 const content=run?repair||resume:hash?'<form method="post" action="'+operatorPath+'"><input type="hidden" name="session" value="'+session+'"><input type="hidden" name="membershipHash" value="'+hash+'"><label>Normal FMP attempt ceiling <input type="number" name="normalLimit" min="1" max="'+maxMonitorNormal+'" required></label><p><label><input type="checkbox" name="bandwidthConfirmed" value="true" required> FMP account bandwidth verified</label></p><button>Start approved IWB refresh</button></form>':'<p>Eligible saved membership is unavailable.</p>';
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>IWB monitor refresh</title><h1>IWB monitor refresh</h1><p>Eligible session '+session+'. One index quote fallback. Zero retries, repairs or membership requests.</p>'+content+'<pre>'+safe+'</pre><p><a href="'+operatorPath+'?view=operator">Read saved status</a></p></html>',{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","X-Content-Type-Options":"nosniff"}});
}
// The caller already enforced Cloudflare Access and the configured operator identity.
export async function monitorOperator(request,env,now=Date.now()){
 if(!env.DB?.prepare||!env.INGESTION_QUEUE?.send)return reply({error:'Monitor storage or queue unavailable'},503);
 const url=new URL(request.url),session=expectedMarketSession(now),month=session.slice(0,7);
 const existing=await readMonitorRun(env.DB);
 if(request.method==='GET'&&url.searchParams.get('view')!=='operator')return reply({run:existing});
 if(!['GET','POST'].includes(request.method))return reply({error:'Method not allowed'},405);
 if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return reply({error:'Same-origin request required'},403);
 if(existing){
  if(request.method==='GET')return form(existing,session);
  const formPost=request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded');
  let input;
  try{input=formPost?Object.fromEntries(await request.formData()):await request.json();}catch{return reply({error:'Invalid approval'},400);}
  if(formPost)input.bandwidthConfirmed=input.bandwidthConfirmed==='true';
  const approved=await approvePinnedRecovery(env,existing,input,now,session);
  if(approved?.blocked)return reply({error:approved.blocked,run:existing},409);
  if(!approved)return reply({run:existing,reused:true},409);
  try{await wakeMonitor(env,approved,now);}catch{console.warn('Monitor queue dispatch deferred');}
  return formPost?Response.redirect(new URL(operatorPath+'?view=operator',url),303):reply({run:approved},202);
 }
 const membership=JSON.parse((await read(env.DB,'monitor-v1:members:iwb:'+month))?.payload||'null');
 const membershipHash=usableMonitorMembership(membership,session)?await monitorMembershipHash(membership):null;
 if(request.method==='GET')return form(null,session,membershipHash);
 const formPost=request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded');
 let input;
 try{input=formPost?Object.fromEntries(await request.formData()):await request.json();}catch{return reply({error:'Invalid approval'},400);}
 const normalLimit=formPost?Number(input.normalLimit):input?.normalLimit;
 if(!membershipHash||input?.membershipHash!==membershipHash||input.session!==session)return reply({error:'Verify the current session and saved membership before approval'},409);
 if(!Number.isInteger(normalLimit)||normalLimit<1||normalLimit>maxMonitorNormal||input.bandwidthConfirmed!==(formPost?'true':true))return reply({error:'Fixed budget and bandwidth confirmation required'},400);
 const run={id:crypto.randomUUID(),session,month,membershipHash,normalLimit,fallbackLimit:1,normalUsed:0,fallbackUsed:0,dirty:0,state:'running',turn:0,dueAt:now,startedAt:now};
 const inserted=await row(env.DB,'INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) RETURNING cache_key',key,JSON.stringify(run),now).first();
 if(!inserted)return reply({run:await readMonitorRun(env.DB),reused:true},409);
 try{await wakeMonitor(env,run,now);}catch{console.warn('Monitor queue dispatch deferred');}
 return formPost?Response.redirect(new URL(operatorPath+'?view=operator',url),303):reply({run},202);
}
