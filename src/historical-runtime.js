import securityPlan from './historical-security-plan.json' with {type:'json'};
import fixedPlan from './historical-fixed-plan.json' with {type:'json'};
import {bulkGate,createHistoricalUnitEngine,validateHistoricalPlan,historicalPlanHash,rawHash} from './historical-ingestion.js';
import {retryAfter} from './ingestion-provider.js';
import {bulkScopePrefix, isManifestHash, loadBulkManifest} from './historical-manifest.js';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args),get=(db,sql,...args)=>q(db,sql,...args).first();
const key=plan=>plan.id+':checkpoint';
const json=v=>JSON.stringify(v);
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const encode=b=>{let s='';for(let n=0;n<b.length;n+=8192)s+=String.fromCharCode(...b.subarray(n,n+8192));return btoa(s);};
const read=async(db,k)=>{const row=await get(db,'SELECT payload FROM market_history_cache WHERE cache_key=?',k);return row?JSON.parse(row.payload):null;};
const fail=code=>{const e=new Error(code);e.code=code;throw e;};
// Production binds either a legacy plan or a manifest verified against its durable approval.
export function createHistoricalService(plan=fixedPlan,{clock=Date.now,fetchImpl=fetch}={}){
 validateHistoricalPlan(plan);
 if(plan.units.length===0)fail('empty_fixed_scope');
 if(!Number.isSafeInteger(plan.responseCapBytes)||plan.responseCapBytes<1||plan.responseCapBytes>2000000||!Number.isSafeInteger(plan.aggregateRawCapBytes)||plan.aggregateRawCapBytes<plan.responseCapBytes)fail('invalid_raw_retention_limits');
 const bulk=plan.id.startsWith(bulkScopePrefix), manifestHash=historicalPlanHash(plan);
 const enabled=async env=>!!env.INGESTION_QUEUE?.send
  && (bulk?env[bulkGate]==='approved-manifests-v1':env.HISTORICAL_INGESTION_ENABLED==='approved-plan-v1')
  && (plan.id!=='historical-security-acquisition-v1' || env.HISTORICAL_SECURITY_APPROVED_MANIFEST_HASH===await manifestHash);
 const planHash=()=>manifestHash;
 async function physical(env){const r=await env.DB.prepare('SELECT 1 AS historical_storage_guard').run();const n=r.meta?.size_after;if(!Number.isFinite(n)||n+plan.retentionReserveBytes>=plan.maxDatabaseBytes)fail('storage_safeguard');return n;}
 async function evidence(env,evidenceKey,unit){
  if(!evidenceKey)return null;
  const receiptKey=bulk&&unit?.mode==='reuse'&&/^historical-security-acquisition-v1:receipt:[a-z0-9-]+$/.test(evidenceKey);
  if(receiptKey){
   const requestKey=evidenceKey.slice('historical-security-acquisition-v1:receipt:'.length);
   const settled=await get(env.DB,"SELECT a.receipt FROM historical_ingestion_attempts a JOIN historical_ingestion_jobs j ON j.id=a.job_id WHERE j.scope='historical-security-acquisition-v1' AND j.state='ready' AND a.request_key=? AND a.ordinal=1 AND a.state='checked'",requestKey);
   if(!settled)return null;
   evidenceKey=JSON.parse(settled.receipt).evidenceKey;
   if(!/^historical-security-acquisition-v1:raw:[a-z0-9-]+:[a-z0-9-]+:1$/.test(evidenceKey??''))fail('reuse_scope_mismatch');
  }
  const record=await read(env.DB,evidenceKey);if(!record)return null;const former=bulk&&/^former-constituent-feasibility-31-v1:slot:\d+$/.test(evidenceKey)&&record.state==='retained'&&record.http===200;
  if((!record.complete&&!former)||!record.sha256||!Array.isArray(record.chunks))fail('incomplete_saved_response');
  if(bulk&&unit){
   const pairs=o=>JSON.stringify(Object.entries(o??{}).sort(([a],[b])=>a.localeCompare(b)));
   if(record.endpoint!==unit.endpoint||pairs(record.params)!==pairs(unit.params)||record.chunks.some((k,i)=>k!==evidenceKey+':chunk:'+i))fail('reuse_scope_mismatch');
  }
  const parts=[];let size=0;for(const chunkKey of record.chunks){const c=await read(env.DB,chunkKey);if(!c?.rawBase64)fail('missing_raw_chunk');const b=decode(c.rawBase64);size+=b.length;if(size>plan.responseCapBytes)fail('response_size_stop');parts.push(b);}const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}if((bulk&&Number.isInteger(record.bytes)&&record.bytes!==size)||await rawHash(bytes)!==record.sha256)fail('source_hash_mismatch');return {...record,complete:true,evidenceKey,bytes,providerRequests:0};
 }
 async function status(env){
  const job=await get(env.DB,'SELECT * FROM historical_ingestion_jobs WHERE scope=?',plan.id),checkpoint=await read(env.DB,key(plan)),hash=await planHash();
  const counts=job?await get(env.DB,"SELECT count(*) attempts,sum(ordinal=1) initial,sum(ordinal=2) retries,sum(state IN('reserved','uncertain')) unsettled FROM historical_ingestion_attempts WHERE job_id=?",job.id):{};
  const unit=plan.units[job?.seq??0];return {id:job?.id??null,state:job?.state??'not-created',manifestHash:hash,scope:plan.id,units:plan.units.length,completed:job?.seq??0,currentUnit:unit?{key:unit.key,symbol:unit.params.symbol,dataset:unit.dataset,endpoint:unit.endpoint,mode:unit.mode}:null,providerAttempts:job?.consumed??0,initialCeiling:plan.initialCeiling,retryCeiling:plan.retryCeiling,remainingInitial:plan.initialCeiling-(counts.initial??0),remainingRetries:plan.retryCeiling-(counts.retries??0),unsettled:counts.unsettled??0,lastCheckpoint:job?.checkpoint_at??null,error:job?.error_code??null,retryNotBefore:job?.retry_not_before??null,exceptions:checkpoint?.exceptions??[],skipped:checkpoint?.skipped??[],recoveryAllowed:!counts.unsettled,enabled:await enabled(env),providerRequests:0};
 }
 async function create(env,input,actor){
  if(!await enabled(env)||actor!==env.DIAGNOSTICS_AUTHORIZED_EMAIL||input.manifestHash!==await planHash()||input.confirm!==true||!/^historical-[a-zA-Z0-9-]{8,100}$/.test(input.creationKey??'')||!input.recoveryBookmark)fail('unauthorized_fixed_job_creation');
  const existing=await get(env.DB,'SELECT id FROM historical_ingestion_jobs WHERE scope=?',plan.id);if(existing)return status(env);
  await physical(env);if(await get(env.DB,"SELECT 1 FROM ingestion_jobs WHERE state IN('queued','running','paused') UNION ALL SELECT 1 FROM historical_ingestion_jobs WHERE state IN('queued','running','paused') UNION ALL SELECT 1 FROM maintenance_runs WHERE state IN('running','paused','blocked') LIMIT 1"))fail('concurrent_job_ownership');
  const id=crypto.randomUUID(),hash=await planHash(),now=clock(),checkpoint={jobId:id,planHash:hash,cursor:0,sequence:0,state:'queued',exceptions:[],skipped:[]};
  await env.DB.batch([
   q(env.DB,"INSERT INTO historical_ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES(?,?,?,?,?,?,'queued',?,?,?)",id,input.creationKey,plan.id,hash,json(plan),input.recoveryBookmark,plan.initialCeiling+plan.retryCeiling,now,now),
   q(env.DB,'INSERT INTO market_history_cache VALUES(?,?,?)',key(plan),json(checkpoint),now),
   q(env.DB,"INSERT INTO historical_ingestion_units(job_id,seq,state) VALUES(?,0,'pending')",id),q(env.DB,'INSERT INTO historical_ingestion_outbox(job_id,seq,due_at) VALUES(?,0,?)',id,now),
   q(env.DB,'INSERT INTO maintenance_audit(id,actor,action,at,details) VALUES(?,?,?,?,?)',crypto.randomUUID(),actor,'historical:create',now,json({jobId:id,scope:plan.id,manifestHash:hash,initial:plan.initialCeiling,retries:plan.retryCeiling}))
  ]);await repair(env);return status(env);
 }
 async function control(env,input,actor){
  if(actor!==env.DIAGNOSTICS_AUTHORIZED_EMAIL||input.confirm!==true||input.manifestHash!==await planHash()||!['pause','resume','cancel','recover-unavailable'].includes(input.action))fail('operator_authorization_required');
  const s=await status(env);if(!s.id||s.id!==input.id)fail('existing_job_required');if(input.action==='resume'&&(!await enabled(env)||s.unsettled||s.state!=='paused'))fail('unsafe_resume');
  if(input.action==='recover-unavailable'){
   if(!bulk||!await enabled(env)||s.state!=='paused'||s.error!=='systemic_dataset_failure_cluster'||
    s.unsettled||s.completed!==input.cursor||!isManifestHash(input.evidenceHash))fail('unsafe_unavailable_recovery');
   if(!await processUnit(env,{jobId:s.id,seq:s.completed},s.manifestHash,{evidenceHash:input.evidenceHash,actor}))fail('checkpoint_conflict');
   return status(env);
  }
  const audit=q(env.DB,'INSERT INTO maintenance_audit(id,actor,action,at,details) VALUES(?,?,?,?,?)',crypto.randomUUID(),actor,'historical:'+input.action,clock(),json({jobId:s.id,scope:plan.id,manifestHash:s.manifestHash,retryProvider:input.retryProvider===true}));
  if(input.action==='resume'){
   await physical(env);
   const now=clock(),next=s.completed===plan.units.length?'ready':'queued';
   const [updated]=await env.DB.batch([
    q(env.DB,"UPDATE historical_ingestion_jobs SET state=?,error_code=NULL,retry_permitted=?,updated_at=? WHERE id=? AND seq=? AND state='paused' AND lease_until<=?",next,input.retryProvider===true?1:0,now,s.id,s.completed,now),
    q(env.DB,"UPDATE historical_ingestion_outbox SET due_at=?,send_until=0,send_token=NULL WHERE job_id=? AND seq=? AND EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE id=? AND seq=? AND state='queued')",now,s.id,s.completed,s.id,s.completed),
    audit
   ]);
   if((updated.meta?.changes??updated.changes)!==1)fail('unsafe_resume');
  }
  else await env.DB.batch([q(env.DB,"UPDATE historical_ingestion_jobs SET state=?,updated_at=? WHERE id=? AND state IN('queued','running','paused')",input.action==='cancel'?'cancelled':'paused',clock(),s.id),audit]);
  await repair(env);return status(env);
 }
 async function repair(env){
  if(!await enabled(env))return;const now=clock(),hash=await planHash();
  const row=await get(env.DB,"SELECT o.job_id,o.seq FROM historical_ingestion_outbox o JOIN historical_ingestion_jobs j ON j.id=o.job_id JOIN historical_ingestion_units u ON u.job_id=o.job_id AND u.seq=o.seq WHERE j.scope=? AND j.manifest_hash=? AND j.seq=o.seq AND j.state IN('queued','running') AND j.lease_until<=? AND j.retry_not_before<=? AND o.due_at<=? AND o.send_until<=? AND u.state='pending' LIMIT 1",plan.id,hash,now,now,now,now);
  if(!row)return;const token=crypto.randomUUID(),claimed=await get(env.DB,'UPDATE historical_ingestion_outbox SET send_token=?,send_until=? WHERE job_id=? AND seq=? AND send_until<=? RETURNING job_id',token,now+60000,row.job_id,row.seq,now);if(!claimed)return;
  try{await env.INGESTION_QUEUE.send({type:'historical-v1',jobId:row.job_id,manifestHash:hash,seq:row.seq},{contentType:'json'});await q(env.DB,'UPDATE historical_ingestion_outbox SET last_sent_at=?,due_at=?,send_token=NULL,send_until=0 WHERE job_id=? AND seq=? AND send_token=?',now,now+180000,row.job_id,row.seq,token).run();}catch{await q(env.DB,'UPDATE historical_ingestion_outbox SET due_at=?,send_token=NULL,send_until=0 WHERE job_id=? AND seq=? AND send_token=?',now+60000,row.job_id,row.seq,token).run();}
 }
 async function consume(batch,env){
  const hash=await planHash();
  for(const message of batch.messages){
   const body=message.body;
   if(!await enabled(env)||body?.type!=='historical-v1'||body.manifestHash!==hash||!Number.isSafeInteger(body.seq)||body.seq<0||Object.keys(body).sort().join(',')!=='jobId,manifestHash,seq,type'){message.ack();continue;}
   // Each internal unit keeps the same atomic checkpoint and outbox boundary.
   for(let offset=0;offset<(bulk?plan.batchSize:1);offset++){
    if(!await processUnit(env,{...body,seq:body.seq+offset},hash))break;
   }
   message.ack();
   await repair(env);
  }
 }

 async function processUnit(env,b,hash,recovery){
   const token=crypto.randomUUID(),now=clock();let job;
   try{
    const requiredState=recovery?"state='paused' AND error_code='systemic_dataset_failure_cluster'":"state IN('queued','running')";
    job=await get(env.DB,"UPDATE historical_ingestion_jobs SET state=?,lease_token=?,lease_until=?,updated_at=? WHERE id=? AND scope=? AND manifest_hash=? AND seq=? AND "+requiredState+" AND lease_until<=? AND retry_not_before<=? RETURNING *",recovery?'paused':'running',token,now+180000,now,b.jobId,plan.id,hash,b.seq,now,now);if(!job)return false;
    const guard=async phase=>{const j=await get(env.DB,'SELECT state,lease_token,lease_until,consumed,(SELECT count(*) FROM historical_ingestion_attempts WHERE job_id=historical_ingestion_jobs.id) attempts FROM historical_ingestion_jobs WHERE id=?',job.id);if(!await enabled(env)||j?.lease_token!==token||j.lease_until<=clock())fail('lease_lost');if(j.consumed!==j.attempts)fail('request_accounting_integrity');if(phase!=='commit'&&j.state!==(recovery?'paused':'running'))fail('operator_stopped');};
    async function requestUnit(requestKey,unit){
     await guard('request');await physical(env);
     const prior=await get(env.DB,'SELECT * FROM historical_ingestion_attempts WHERE job_id=? AND request_key=? ORDER BY ordinal DESC LIMIT 1',job.id,requestKey);
     if(prior?.state==='checked'){
      const evidenceKey=JSON.parse(prior.receipt).evidenceKey;
      if(bulk&&evidenceKey!==plan.id+':raw:'+job.id+':'+requestKey+':'+prior.ordinal)fail('reuse_scope_mismatch');
      const saved=await evidence(env,evidenceKey,unit);
      if(!saved||saved.http!==prior.http||saved.bytes.length!==prior.bytes)fail('incomplete_saved_response');
      if(recovery){
       if(saved.http!==200||saved.sha256!==recovery.evidenceHash)fail('unsafe_unavailable_recovery');
       let rows;try{rows=JSON.parse(new TextDecoder().decode(saved.bytes));}catch{fail('unsafe_unavailable_recovery');}
       if(!Array.isArray(rows)||rows.length)fail('unsafe_unavailable_recovery');
      }
      return saved;
     }
     if(recovery)fail('unsafe_unavailable_recovery');
     if(prior&&['reserved','uncertain'].includes(prior.state))fail('uncertain_provider_outcome');
     if(!env.FMP_API_KEY)fail('missing_provider_secret');const hold=await read(env.DB,'monitor-v1:provider-hold');if(hold?.until>clock())fail('rate_hold');
     const current=await get(env.DB,'SELECT retry_permitted,consumed,attempt_ceiling FROM historical_ingestion_jobs WHERE id=?',job.id),split=await get(env.DB,'SELECT sum(ordinal=1) initial,sum(ordinal=2) retries FROM historical_ingestion_attempts WHERE job_id=?',job.id);
     const ordinal=prior?2:1;if(current.consumed>=current.attempt_ceiling||(ordinal===1?(split.initial??0)>=plan.initialCeiling:(split.retries??0)>=plan.retryCeiling))fail('budget_exhausted');
     if(prior&&(prior.ordinal!==1||current.retry_permitted!==1||![429,500,502,503,504].includes(prior.http)||prior.retry_at>clock()))fail('provider_retry_not_authorized');
     const rate=await get(env.DB,"INSERT INTO market_history_cache VALUES('monitor-v1:provider-budget',json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",now,now,now-60000,now,now,now-60000);if(!rate)fail('rate_hold');
     const retained=await get(env.DB,'SELECT coalesce(sum(bytes),0) bytes FROM historical_ingestion_attempts WHERE job_id=?',job.id);if(retained.bytes+plan.responseCapBytes>plan.aggregateRawCapBytes)fail('raw_retention_budget');
     const reserved=await get(env.DB,"INSERT INTO historical_ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) SELECT ?,?,?,'reserved',? FROM historical_ingestion_jobs WHERE id=? AND state='running' AND lease_token=? AND lease_until>? RETURNING ordinal",job.id,requestKey,ordinal,clock(),job.id,token,clock());if(!reserved)fail('lease_lost');
     // The existing journal trigger debits before transmission. No uncertain
     // reservation is refunded, stolen or retried by queue redelivery.
     const sourceKey=plan.id+':raw:'+job.id+':'+requestKey+':'+ordinal,target=new URL('https://financialmodelingprep.com/stable/'+unit.endpoint);for(const[k,v]of Object.entries(unit.params))target.searchParams.set(k,String(v));target.searchParams.set('apikey',env.FMP_API_KEY);
     try{
      const response=await fetchImpl(target,{redirect:'manual',signal:AbortSignal.timeout(15000)}),parts=[],reader=response.body?.getReader();let size=0,complete=true;
      while(reader){const {done,value}=await reader.read();if(done)break;const keep=Math.min(value.length,plan.responseCapBytes-size);if(keep>0)parts.push(value.slice(0,keep));size+=value.length;if(size>plan.responseCapBytes){await reader.cancel();complete=false;break;}}
      const bytes=new Uint8Array(Math.min(size,plan.responseCapBytes));let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}const sourceHash=await rawHash(bytes),chunks=[];for(let n=0;n<bytes.length;n+=65536)chunks.push({key:sourceKey+':chunk:'+chunks.length,value:{rawBase64:encode(bytes.slice(n,n+65536))}});
      const record={http:response.status,complete,hashBasis:complete?'complete-body':'retained-incomplete-prefix',sha256:sourceHash,receivedBytes:size,bytes:bytes.length,chunks:chunks.map(c=>c.key),endpoint:unit.endpoint,params:unit.params,retrievedAt:new Date(clock()).toISOString(),researchEligible:false},retryAt=[429,500,502,503,504].includes(response.status)?retryAfter(response.headers.get('Retry-After'),clock()):0;
      await env.DB.batch([...chunks.map(c=>q(env.DB,'INSERT INTO market_history_cache VALUES(?,?,?)',c.key,json(c.value),clock())),q(env.DB,'INSERT INTO market_history_cache VALUES(?,?,?)',sourceKey,json(record),clock()),...(retryAt?[q(env.DB,"INSERT INTO market_history_cache VALUES('monitor-v1:provider-hold',?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_object('until',MAX(COALESCE(json_extract(market_history_cache.payload,'$.until'),0),json_extract(excluded.payload,'$.until'))),fetched_at=excluded.fetched_at",json({until:retryAt}),clock())]:[]),q(env.DB,"UPDATE historical_ingestion_attempts SET state=?,receipt=?,http=?,bytes=?,finished_at=?,retry_at=? WHERE job_id=? AND request_key=? AND ordinal=? AND state='reserved'",!complete?'uncertain':response.ok?'checked':'failed',json({evidenceKey:sourceKey}),response.status,bytes.length,clock(),retryAt,job.id,requestKey,ordinal)]);
      return {...record,evidenceKey:sourceKey,bytes,providerRequests:1};
     }catch(error){await q(env.DB,"UPDATE historical_ingestion_attempts SET state='uncertain',finished_at=? WHERE job_id=? AND request_key=? AND ordinal=? AND state='reserved'",clock(),job.id,requestKey,ordinal).run().catch(()=>{});throw error;}
    }
    const sources=new Map();const runtime={guard,physicalBytes:()=>physical(env),loadCheckpoint:()=>read(env.DB,key(plan)),readEvidence:(k,unit)=>recovery?null:evidence(env,k,unit),requestUnit,
     retainEvidence:async(unit,e)=>{if(await rawHash(e.bytes)!==e.sha256)fail('source_hash_mismatch');sources.set(unit.key,e.evidenceKey);},
     stageDataset:async(unit,identity,data)=>{if(recovery)fail('unsafe_unavailable_recovery');await guard('commit');await q(env.DB,'INSERT OR IGNORE INTO historical_dataset_versions VALUES(?,?,?,?,?,?,?,?,?,?)',identity.securityId,unit.dataset,unit.endpoint,data.evidenceHash,sources.get(unit.key),new Date(clock()).toISOString(),'validated-structure',0,0,json({...data,rows:undefined,params:unit.params,signalEligible:false,investmentReturnEligible:false})).run();},
     commitCheckpoint:async(before,next)=>{
      await guard('commit');const current=await get(env.DB,'SELECT state FROM historical_ingestion_jobs WHERE id=?',job.id),state=['paused','cancelled'].includes(current.state)?current.state:next.state;
      // Stage writes are immutable/idempotent and never eligible. This batch is
      // the sole progress publication: journal, checkpoint, completion and next
      // dispatch intent advance together under the original lease and sequence.
      const checkSQL="SELECT 1 FROM historical_ingestion_jobs WHERE id=? AND lease_token=? AND seq=?";
      const unit=plan.units[before.cursor],issue=next.exceptions.length>before.exceptions.length?next.exceptions.at(-1):null;
      if(recovery&&(state!=='paused'||issue?.rule!=='empty_dataset'||issue.evidenceHash!==recovery.evidenceHash||unit.mode!=='retrieve'))fail('unsafe_unavailable_recovery');
      await env.DB.batch([
       ...(issue?[q(env.DB,'INSERT OR IGNORE INTO historical_dataset_versions SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS('+checkSQL+') AND EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND payload=?)',
        issue.securityId,issue.dataset,issue.endpoint,issue.evidenceHash,sources.get(unit.key),new Date(clock()).toISOString(),'quarantined',0,0,json({...issue,signalEligible:false,investmentReturnEligible:false}),job.id,token,b.seq,key(plan),json(before))]:[]),
       q(env.DB,'UPDATE market_history_cache SET payload=?,fetched_at=? WHERE cache_key=? AND payload=? AND EXISTS('+checkSQL+')',json({...next,state}),clock(),key(plan),json(before),job.id,token,b.seq),
       q(env.DB,"UPDATE historical_ingestion_jobs SET seq=?,state=?,checkpoint_at=?,updated_at=?,error_code=NULL,retry_permitted=0,lease_token=NULL,lease_until=0 WHERE id=? AND lease_token=? AND seq=? AND EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND json_extract(payload,'$.sequence')=?)",next.sequence,state,clock(),clock(),job.id,token,b.seq,key(plan),next.sequence),
       q(env.DB,"UPDATE historical_ingestion_units SET state='done',done_at=? WHERE job_id=? AND seq=? AND EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE id=? AND seq=?)",clock(),job.id,b.seq,job.id,next.sequence),
       q(env.DB,"DELETE FROM historical_ingestion_outbox WHERE job_id=? AND seq=? AND EXISTS(SELECT 1 FROM historical_ingestion_units WHERE job_id=? AND seq=? AND state='done')",job.id,b.seq,job.id,b.seq),
       q(env.DB,"INSERT OR IGNORE INTO historical_ingestion_units(job_id,seq,state) SELECT id,seq,'pending' FROM historical_ingestion_jobs WHERE id=? AND seq=? AND state IN('queued','running','paused')",job.id,next.sequence),
       q(env.DB,"INSERT OR IGNORE INTO historical_ingestion_outbox(job_id,seq,due_at) SELECT id,seq,? FROM historical_ingestion_jobs WHERE id=? AND seq=? AND state IN('queued','running','paused') AND seq<?",clock(),job.id,next.sequence,plan.units.length),
       ...(recovery?[q(env.DB,"INSERT INTO maintenance_audit(id,actor,action,at,details) SELECT ?,?,'historical:recover-unavailable',?,? WHERE EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE id=? AND seq=? AND state='paused')",
        crypto.randomUUID(),recovery.actor,clock(),json({jobId:job.id,scope:plan.id,manifestHash:hash,cursor:b.seq,evidenceHash:issue.evidenceHash,providerRequests:0}),job.id,next.sequence)]:[])
      ]);const committed=await get(env.DB,'SELECT seq FROM historical_ingestion_jobs WHERE id=?',job.id);if(committed.seq!==next.sequence)fail('checkpoint_conflict');
     }};
    const engine=createHistoricalUnitEngine(plan,runtime);const result=await engine(env,job.id,b.seq);
    return recovery||!result.ready;
   }catch(error){
    if(recovery){
     if(job)await q(env.DB,'UPDATE historical_ingestion_jobs SET lease_token=NULL,lease_until=0 WHERE id=? AND lease_token=?',job.id,token).run().catch(()=>{});
     throw error;
    }
    if(job){const retry=await get(env.DB,"SELECT coalesce(max(retry_at),0) at FROM historical_ingestion_attempts WHERE job_id=? AND state='failed'",job.id).catch(()=>null);await q(env.DB,"UPDATE historical_ingestion_jobs SET state=CASE WHEN state='cancelled' THEN state ELSE 'paused' END,error_code=?,retry_not_before=MAX(retry_not_before,?),lease_token=NULL,lease_until=0,updated_at=? WHERE id=? AND lease_token=?",/^[a-z_]+$/.test(error.code??'')?error.code:'storage_or_unclassified_failure',retry?.at??0,clock(),job.id,token).run().catch(()=>{});}return false;}
 }
 return {status,create,control,repair,consume,evidence,plan};
}
export const historicalService=createHistoricalService();

export const historicalSecurityService=createHistoricalService(securityPlan);

export async function consumeHistorical(batch, env) {
 const securityHash=await historicalPlanHash(securityPlan);
 const matchesSecurity=message=>message.body?.manifestHash===securityHash;
 const security=batch.messages.filter(matchesSecurity);
 const retained=batch.messages.filter(message=>!matchesSecurity(message));
 if(security.length) await historicalSecurityService.consume({...batch,messages:security},env);
 if(!retained.length)return;
 const fixedHash=await historicalPlanHash(fixedPlan);
 const fixedMessages=retained.filter(message=>message.body?.manifestHash===fixedHash);
 if(fixedMessages.length)await historicalService.consume({...batch,messages:fixedMessages},env);
 if(env[bulkGate]!=='approved-manifests-v1'){
  for(const message of retained)if(message.body?.manifestHash!==fixedHash)message.ack();
  return;
 }
 const active=await findActiveBulk(env);
 const bulkMessages=[];
 for(const message of retained){
  if(message.body?.manifestHash===fixedHash)continue;
  if(active&&message.body?.jobId===active.id&&message.body?.manifestHash===active.manifest_hash)bulkMessages.push(message);
  else message.ack();
 }
 if(bulkMessages.length){
  const plan=await loadBulkManifest(env,active.manifest_hash);
  if(!plan)fail('approved_manifest_integrity');
  await createHistoricalService(plan).consume({...batch,messages:bulkMessages},env);
 }
}

function findActiveBulk(env){
 return get(env.DB,"SELECT id,manifest_hash FROM historical_ingestion_jobs WHERE state IN('queued','running') AND substr(scope,1,16)=? LIMIT 1",bulkScopePrefix);
}

export async function repairHistorical(env) {
 await historicalService.repair(env);
 await historicalSecurityService.repair(env);
 if(env[bulkGate]!=='approved-manifests-v1')return;
 const active=await findActiveBulk(env);
 if(!isManifestHash(active?.manifest_hash))return;
 const plan=await loadBulkManifest(env,active.manifest_hash);
 if(plan)await createHistoricalService(plan).repair(env);
}
