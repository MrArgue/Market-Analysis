// Separate deployment review required. No provider operation on GET or module load.
// All writes are private evidence/receipts in the existing cache, never research.
import supplement from './supplemental-request-manifest.json' with {type:'json'};
import benchmark from './next-stage-request-manifest.json' with {type:'json'};
export const proposals={supplement,benchmark};
const sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(v=>v.toString(16).padStart(2,'0')).join('');
export const manifestIdentity=async m=>{const {manifestHash,...body}=m;const computed=await sha(new TextEncoder().encode(JSON.stringify(body)));if(computed!==manifestHash)throw Error('manifest_integrity_failure');return computed;};
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const get=async(db,key)=>{const row=await q(db,'SELECT payload FROM market_history_cache WHERE cache_key=?',key).first();return row?JSON.parse(row.payload):null;};
const base64=bytes=>{let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);};
const prefix='historical-supplement-v1:';
const keyFor=m=>prefix+m.manifestHash;
const retryable=http=>[429,500,502,503,504].includes(http);
const reply=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export function paginationResult(rows,previous,hash){
 if(!Array.isArray(rows))return {blocked:'unclassified_provider_format'};
 if(previous?.hashes?.includes(hash))return {blocked:'repeated_directory_page'};
 const dates=rows.map(r=>r.delistedDate??r.delistingDate);
 if(dates.some(d=>typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))||dates.some((d,i)=>i&&dates[i-1]<d)||previous?.lastDate&&dates[0]>previous.lastDate)return {blocked:'inconsistent_directory_order'};
 return {stopped:rows.length<100,lastDate:dates.at(-1)??previous?.lastDate??null,hashes:[...(previous?.hashes??[]),hash],earliest:dates.at(-1)??null,latest:dates[0]??null};
}
// Native Access is required here as well as at the eventual diagnostics router.
export function createSupplementalHandler({authorize,fetchImpl=fetch,clock=Date.now}){
 return async function handle(request,env){
  const auth=await authorize(request,env);if(auth?.status!==200)return reply({error:'Trusted administrative authentication required',providerRequests:0},auth?.status??401);
  const url=new URL(request.url),group=url.searchParams.get('group'),m=proposals[group];if(!m)return reply({error:'Fixed proposal required'},400);
  await manifestIdentity(m);const key=keyFor(m),controlKey=key+':control',db=env.DB;
  if(!db)return reply({error:'Database required'},503);
  if(request.method==='GET'){
   const control=await get(db,controlKey),download=url.searchParams.get('download');
   if(download){if(!/^\d+:[12]$/.test(download))return reply({error:'Fixed receipt required'},400);const receipt=await get(db,key+':'+download);if(!receipt)return reply({error:'No retained receipt'},404);const chunks=[];for(const chunk of receipt.chunks??[])chunks.push(await get(db,chunk));return reply({receipt,chunks,providerRequests:0});}
   return reply({manifestHash:m.manifestHash,initialCeiling:m.initialCeiling,retryCeiling:m.retryCeiling,control,providerRequests:0});
  }
  if(request.method!=='POST')return reply({error:'POST required'},405);
  if(env.HISTORICAL_SUPPLEMENT_ENABLED!=='approved-fixed-manifests-v1')return reply({error:'Separate helper deployment and activation required',providerRequests:0},409);
  if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply({error:'Same-origin JSON required'},403);
  let input;try{const text=await request.text();if(text.length>512)throw Error();input=JSON.parse(text);}catch{return reply({error:'Bounded confirmation required'},400);}
  if(input.confirm!==true||input.manifestHash!==m.manifestHash||!Number.isInteger(input.slot)||!m.requests.some(r=>r.slot===input.slot)||!['initial','retry'].includes(input.attempt)||Object.keys(input).some(k=>!['confirm','manifestHash','slot','attempt'].includes(k)))return reply({error:'Exact fixed slot required'},400);
  // Account-wide bandwidth and benchmark identity review are external evidence,
  // never operator-supplied POST assertions or inferred from our own call count.
  let approval;try{approval=typeof env.HISTORICAL_SUPPLEMENT_APPROVAL==='string'?JSON.parse(env.HISTORICAL_SUPPLEMENT_APPROVAL):env.HISTORICAL_SUPPLEMENT_APPROVAL;}catch{return reply({error:'Invalid saved execution approval',providerRequests:0},409);}
  if(!approval||approval.manifestHash!==m.manifestHash||!approval.bandwidthEvidenceHash||approval.expiresAt<=clock()||group==='benchmark'&&!approval.identityBasisEvidenceHash)return reply({error:'Current bandwidth/identity review required',providerRequests:0},409);
  if(!env.FMP_API_KEY)return reply({error:'Existing provider secret required'},503);
  const slot=m.requests.find(r=>r.slot===input.slot),prior=await get(db,key+':'+slot.slot+':1'),ordinal=input.attempt==='retry'?2:1;
  if(input.attempt==='initial'&&prior)return reply({saved:prior,providerRequests:0});
  if(input.attempt==='retry'&&(!prior||prior.state!=='retained'||!retryable(prior.http)||!prior.complete||prior.retryNotBefore>clock()))return reply({error:'No safe known-failure retry',providerRequests:0},409);
  const saved=await get(db,key+':'+slot.slot+':'+ordinal);if(saved)return reply({saved,providerRequests:0});
  const now=clock(),empty={manifestHash:m.manifestHash,initial:0,retries:0,rawBytes:0,active:null,blocked:null,pagination:null};
  const old=await get(db,controlKey)??empty;
  if(old.manifestHash!==m.manifestHash||!Number.isInteger(old.initial)||!Number.isInteger(old.retries)||old.initial<0||old.initial>m.initialCeiling||old.retries<0||old.retries>m.retryCeiling||!Number.isFinite(old.rawBytes)||old.rawBytes<0)return reply({error:'Accounting integrity failure'},409);
  if(old.active||old.blocked||old.pendingRetry&&!(ordinal===2&&old.pendingRetry===slot.slot)||ordinal===1&&old.initial>=m.initialCeiling||ordinal===2&&old.retries>=m.retryCeiling||old.rawBytes+m.responseCapBytes>m.aggregateRawCapBytes)return reply({error:'Budget, uncertainty or retention stop',providerRequests:0},409);
  if(slot.endpoint==='delisted-companies'&&(old.pagination?.stopped||slot.params.page>0&&old.pagination?.nextPage!==slot.params.page))return reply({error:'Pagination stopped or preceding page not settled',providerRequests:0},409);
  if(await db.prepare("SELECT 1 FROM ingestion_jobs WHERE state IN('queued','running','paused') UNION ALL SELECT 1 FROM maintenance_runs WHERE state IN('running','paused','blocked') LIMIT 1").first())return reply({error:'Existing job owns processing',providerRequests:0},409);
  const storage=await db.prepare('SELECT 1 AS supplemental_storage_guard').run();if(!Number.isFinite(storage.meta?.size_after)||storage.meta.size_after+m.retentionReserveBytes>=6000000000)return reply({error:'Storage safeguard',providerRequests:0},409);
  const held=await get(db,'monitor-v1:provider-hold');if(held?.until>now)return reply({error:'Provider hold',providerRequests:0},409);
  const busy={...old,initial:old.initial+(ordinal===1?1:0),retries:old.retries+(ordinal===2?1:0),active:slot.slot+':'+ordinal};
  await q(db,'INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?)',controlKey,JSON.stringify(empty),now).run();
  // One control shared by BOTH proposals prevents parallel calls and reserve theft.
  const globalKey=prefix+'active';await q(db,'INSERT OR IGNORE INTO market_history_cache VALUES(?,?,?)',globalKey,'null',now).run();
  const claim=await q(db,"UPDATE market_history_cache SET payload=?,fetched_at=? WHERE cache_key=? AND payload=? AND (SELECT payload FROM market_history_cache WHERE cache_key=?)='null' RETURNING cache_key",JSON.stringify(busy),now,controlKey,JSON.stringify(old),globalKey).first();
  if(!claim)return reply({error:'Concurrent reservation; inspect saved status'},409);
  // Active control persists even if the following receipt write fails. No lease theft.
  const receiptKey=key+':'+busy.active,record={slot:slot.slot,ordinal,endpoint:slot.endpoint,params:slot.params,manifestHash:m.manifestHash,state:'reserved',reservedAt:new Date(now).toISOString(),researchEligible:false};
  const globalClaim=await q(db,"UPDATE market_history_cache SET payload=? WHERE cache_key=? AND payload='null' RETURNING cache_key",JSON.stringify({key:receiptKey}),globalKey).first();if(!globalClaim)return reply({error:'Cross-proposal concurrency stop; reservation remains consumed'},409);
  await q(db,'INSERT INTO market_history_cache VALUES(?,?,?)',receiptKey,JSON.stringify(record),now).run();
  let bytes=new Uint8Array(),http=null,complete=false;
  try{
   const rate=await q(db,"INSERT INTO market_history_cache VALUES('monitor-v1:provider-budget',json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",now,now,now-60000,now,now,now-60000).first();if(!rate)throw Error('rate_reservation_stop');
   const target=new URL('https://financialmodelingprep.com/stable/'+slot.endpoint);for(const[k,v]of Object.entries(slot.params))target.searchParams.set(k,String(v));target.searchParams.set('apikey',env.FMP_API_KEY);
   const response=await fetchImpl(target,{redirect:'manual',signal:AbortSignal.timeout(15000)});http=response.status;const parts=[],reader=response.body?.getReader();let size=0;
   while(reader){const {done,value}=await reader.read();if(done)break;const keep=Math.min(value.length,m.responseCapBytes-size);if(keep>0)parts.push(value.slice(0,keep));size+=value.length;if(size>m.responseCapBytes){await reader.cancel();break;}}
   bytes=new Uint8Array(Math.min(size,m.responseCapBytes));let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}complete=size<=m.responseCapBytes;
   const hash=await sha(bytes),chunks=[];for(let i=0;i<bytes.length;i+=65536)chunks.push({key:receiptKey+':chunk:'+chunks.length,rawBase64:base64(bytes.slice(i,i+65536))});
   let pagination=old.pagination,blocked=null,rows;try{rows=JSON.parse(new TextDecoder().decode(bytes));}catch{if(http===200)blocked='unclassified_provider_format';}
   if(http===200&&!Array.isArray(rows))blocked='unclassified_provider_format';
   if(!complete)blocked='response_size_stop';else if([401,402,403].includes(http))blocked='provider_access_denied';else if(http>=300&&!retryable(http))blocked='provider_http_stop';
   if(http===200&&slot.endpoint==='delisted-companies'&&!blocked){pagination={...paginationResult(rows,old.pagination,hash),nextPage:slot.params.page+1};blocked=pagination.blocked??null;}
   // Known temporary HTTP failures retain exact bodies; only an explicit retry
   // of this same slot may follow. Successful empty arrays are never retried.
   const retryHeader=response.headers.get('Retry-After'),retryTime=/^\d+$/.test(retryHeader??'')?now+Number(retryHeader)*1000:Date.parse(retryHeader??'');
   const retryNotBefore=retryable(http)?Math.max(clock()+60000,Number.isFinite(retryTime)?retryTime:0):0;
   const retained={...record,state:'retained',http,complete,sha256:hash,bytes:bytes.length,chunks:chunks.map(c=>c.key),retrievedAt:new Date(clock()).toISOString(),retryNotBefore,observations:Array.isArray(rows)?rows.length:null};
   const next={...busy,active:null,rawBytes:old.rawBytes+bytes.length,pagination,pendingRetry:retryable(http)?slot.slot:null,blocked:blocked??(retryable(http)&&ordinal===2?'retry_exhausted':null)};
   // A reviewed retry is a separate action; known failure blocks unrelated work.
   await db.batch([...chunks.map(c=>q(db,'INSERT INTO market_history_cache VALUES(?,?,?)',c.key,JSON.stringify({rawBase64:c.rawBase64}),now)),...(http===429?[q(db,"INSERT INTO market_history_cache VALUES('monitor-v1:provider-hold',?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_object('until',MAX(COALESCE(json_extract(market_history_cache.payload,'$.until'),0),json_extract(excluded.payload,'$.until'))),fetched_at=excluded.fetched_at",JSON.stringify({until:retryNotBefore}),now)]:[]),q(db,'UPDATE market_history_cache SET payload=? WHERE cache_key=?',JSON.stringify(retained),receiptKey),q(db,'UPDATE market_history_cache SET payload=? WHERE cache_key=? AND payload=?',JSON.stringify(next),controlKey,JSON.stringify(busy)),q(db,'UPDATE market_history_cache SET payload=? WHERE cache_key=? AND payload=?','null',globalKey,JSON.stringify({key:receiptKey}))]);
   return reply({receipt:retained,control:next,providerRequests:1},blocked?409:200);
  }catch{
   // Reserved debit, active lock and any stored evidence are deliberately retained.
   return reply({error:'Uncertain transmission or storage outcome; inspect saved receipts. Do not repeat.',providerRequests:null},503);
  }
 };
}
export const supplementalPage=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Supplemental Historical Evidence</title><h1>Supplemental Historical Evidence</h1><p>No provider work runs on page load. Read status before each action. Uncertain requests must never be repeated.</p><label>Approved Manifest<select id="proposal"><option value="supplement">Historical Security Supplement: 29 Initial / 2 Retry</option><option value="benchmark">Benchmark Feasibility: 9 Initial / 1 Retry</option></select></label><button id="status">Read Saved Status</button><label>Fixed Slot<input id="slot" type="number" min="1" max="29" value="1"></label><button id="initial" disabled>Execute Initial Slot Once</button><button id="retry" disabled>Use Controlled Retry</button><pre id="result" role="status"></pre><script src="/diagnostics/historical-supplement.js" defer></script></html>`;
export const supplementalClient=String.raw`const group=document.querySelector('#proposal'),slot=document.querySelector('#slot'),out=document.querySelector('#result'),initial=document.querySelector('#initial'),retry=document.querySelector('#retry');let saved;function disable(){saved=null;initial.disabled=retry.disabled=true;}group.onchange=disable;slot.onchange=disable;document.querySelector('#status').onclick=async()=>{disable();try{const r=await fetch('/diagnostics/historical-supplement?group='+group.value,{redirect:'error'});const data=await r.json();if(!r.ok)throw Error(data.error);saved=data;out.textContent=JSON.stringify(data,null,2);initial.disabled=retry.disabled=false;}catch(e){out.textContent='Protected status unavailable. No work started. '+e.message;}};for(const b of [initial,retry])b.onclick=async()=>{if(!saved||!confirm('Execute this fixed slot within the separately approved manifest budget? Do not repeat uncertain requests.'))return;const hash=saved.manifestHash;disable();try{const r=await fetch('/diagnostics/historical-supplement?group='+group.value,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,slot:Number(slot.value),manifestHash:hash,attempt:b===initial?'initial':'retry'})});out.textContent=JSON.stringify(await r.json(),null,2);}catch{out.textContent='Result unavailable; inspect saved receipts before any further operation. Do not repeat automatically.';}};`;
