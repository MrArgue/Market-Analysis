import manifest from './former-constituent-pilot-manifest.json' with {type:'json'};
export const manifestHash='ec0b8f85d8e8705b15b6dac1da235c38a0a2a25aa7882d27fe3db2ac4f1fe35c';
export const pilotPrefix='former-constituent-feasibility-31-v1:';
const cap=2_000_000,totalCap=50_000_000,chunkSize=65_536;
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(value,status=200)=>Response.json(value,{status,headers});
const flag=e=>e.FORMER_CONSTITUENT_PILOT_ENABLED==='approved-31-v1';
const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Former-Constituent Pilot</title><h1>Protected Former-Constituent Feasibility</h1><p>31 fixed slots; zero retries. No provider work on load. Every reservation consumes one lifetime attempt, including uncertain outcomes. Raw responses remain private and are never published into research.</p><button id="read">Read Saved Status</button><label>Fixed Request<select id="slot">${manifest.requests.map(r=>`<option value="${r.slot}">${r.slot} · ${r.params.symbol} · ${r.endpoint}${r.params.from?' · '+r.params.from+' to '+r.params.to:''}</option>`).join('')}</select></label><button id="execute" disabled>Execute Selected Slot Once</button><p><a id="download">Download Retained Slot Evidence</a></p><pre id="result" role="status"></pre><script src="/diagnostics/pilot-feasibility.js" defer></script></html>`;
const script=`const out=document.querySelector('#result'),select=document.querySelector('#slot'),run=document.querySelector('#execute');let saved;function buttons(){run.disabled=!saved?.enabled||!!saved.control?.active||!!saved.control?.blocked||saved.slots.some(s=>s.slot===Number(select.value));document.querySelector('#download').href='?download='+select.value;}select.onchange=buttons;document.querySelector('#read').onclick=async()=>{run.disabled=true;try{const r=await fetch('?status=1',{redirect:'error'});if(!r.ok)throw Error();saved=await r.json();out.textContent=JSON.stringify(saved,null,2);buttons();}catch{out.textContent='Protected status unavailable. No work started. Reopen the protected page; do not retry an uncertain slot.';}};run.onclick=async()=>{if(run.disabled||!confirm('Execute this fixed request once within the 31-attempt lifetime ceiling? Zero retries.'))return;run.disabled=true;saved=null;try{const r=await fetch('/diagnostics/pilot-feasibility',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,slot:Number(select.value),manifestHash:'${manifestHash}'})});out.textContent=JSON.stringify(await r.json(),null,2);}catch{out.textContent='Result unavailable. Read saved receipts before any further action. Never repeat an uncertain slot.';}};`;
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const load=async(db,key)=>{const r=await q(db,'SELECT payload FROM market_history_cache WHERE cache_key=?',key).first();return r?JSON.parse(r.payload):null;};
const controlKey=pilotPrefix+'control';
function validControl(c){return c&&c.manifestHash===manifestHash&&Number.isInteger(c.attempts)&&c.attempts>=0&&c.attempts<=31&&Number.isFinite(c.rawBytes)&&c.rawBytes>=0&&c.rawBytes<=totalCap;}
const encoded=bytes=>{let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);};
export async function pilotFeasibility(request,env,fetchImpl=fetch,clock=Date.now){
 const url=new URL(request.url);
 if(request.method==='GET'&&url.pathname.endsWith('.js'))return new Response(script,{headers:{...headers,'Content-Type':'text/javascript'}});
 if(request.method==='GET'&&!url.search)return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
 if(!env.DB)return reply({error:'Database required',providerRequests:0},503);
 if(request.method==='GET'){
  const control=await load(env.DB,controlKey),slots=(await q(env.DB,'SELECT payload FROM market_history_cache WHERE cache_key IN ('+manifest.requests.map(()=>'?').join(',')+')',...manifest.requests.map(r=>pilotPrefix+'slot:'+r.slot)).all()).results.map(r=>JSON.parse(r.payload));
  const download=url.searchParams.get('download');
  if(download!==null){const n=Number(download);if(!Number.isInteger(n)||n<1||n>31)return reply({error:'Fixed slot required'},400);const row=slots.find(r=>r.slot===n);if(!row)return reply({error:'No saved evidence'},404);const chunks=[];for(const key of row.chunks??[]){const c=await load(env.DB,key);if(!c)return reply({error:'Retained evidence incomplete; do not repeat provider request'},409);chunks.push(c);}return reply({...row,chunks});}
  return reply({enabled:flag(env),maximumInitial:31,retries:0,manifestHash,control,slots,providerRequests:0});
 }
 if(request.method!=='POST')return reply({error:'POST required'},405);
 if(!flag(env))return reply({error:'Separate rollout approval and execution flag required',providerRequests:0},409);
 if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply({error:'Same-origin JSON required'},403);
 let input;try{const text=await request.text();if(text.length>200)throw Error();input=JSON.parse(text);}catch{return reply({error:'Bounded confirmation required'},400);}
 if(input.confirm!==true||input.manifestHash!==manifestHash||!Number.isInteger(input.slot)||input.slot<1||input.slot>31||Object.keys(input).some(k=>!['slot','confirm','manifestHash'].includes(k)))return reply({error:'Exact manifest and fixed slot required'},400);
 if(!env.FMP_API_KEY)return reply({error:'Existing secret binding required',providerRequests:0},503);
 const key=pilotPrefix+'slot:'+input.slot,prior=await load(env.DB,key);if(prior)return reply({saved:prior,providerRequests:0});
 const storage=await env.DB.prepare('SELECT 1 AS pilot_storage_guard').run();if(!Number.isFinite(storage.meta?.size_after)||storage.meta.size_after+80_000_000>=6_000_000_000)return reply({error:'Storage safeguard',providerRequests:0},409);
 if(await env.DB.prepare("SELECT 1 n FROM maintenance_runs WHERE state IN('running','paused','blocked') UNION ALL SELECT 1 n FROM ingestion_jobs WHERE state IN('queued','running','paused') LIMIT 1").first())return reply({error:'Another job owns processing',providerRequests:0},409);
 const now=clock(),hold=await load(env.DB,'monitor-v1:provider-hold');if(hold?.until>now)return reply({error:'Existing provider rate hold; no reservation',providerRequests:0},409);
 const initial={manifestHash,attempts:0,rawBytes:0,active:null,blocked:null,blockedIssuers:[]};
 await q(env.DB,'INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?)',controlKey,JSON.stringify(initial),now).run();
 const before=await load(env.DB,controlKey);if(!validControl(before))return reply({error:'Request accounting integrity failure',providerRequests:0},409);
 if(before.active||before.blocked||before.attempts>=31||before.rawBytes+cap>totalCap)return reply({error:'Lifetime budget, retained-byte reserve or unresolved active attempt blocks execution',providerRequests:0},409);
 if((before.blockedIssuers??[]).includes(manifest.requests[input.slot-1].expectedIssuerCik))return reply({error:'Issuer-specific response conflict; remaining issuer slots not retrieved. Unrelated fixed slots may continue.',providerRequests:0},409);
 const record={...manifest.requests[input.slot-1],manifestHash,state:'reserved',attempts:1,retries:0,reservedAt:new Date(now).toISOString()},busy={...before,attempts:before.attempts+1,active:input.slot};
 const reserved=await q(env.DB,'UPDATE market_history_cache SET payload=?,fetched_at=? WHERE cache_key=? AND payload=? AND NOT EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=?) RETURNING cache_key',JSON.stringify(busy),now,controlKey,JSON.stringify(before),key).first();if(!reserved)return reply({error:'Concurrent or duplicate reservation won; inspect saved status',providerRequests:0},409);
 // The immutable slot reservation is persisted before a provider call. A crash in
 // this gap leaves the control active and blocks all further work; no lease theft.
 try{await q(env.DB,'INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?)',key,JSON.stringify(record),now).run();}catch{return reply({error:'Reservation storage failed; active attempt remains blocked',providerRequests:0},409);}
 async function settle(value,chunks=[],blocked=null){
  const blockedIssuers=[...new Set([...(before.blockedIssuers??[]),...(value.identity?.includes('conflict')?[record.expectedIssuerCik]:[])])];
  const malformedSuccesses=(before.malformedSuccesses??0)+(value.http===200&&['non-json','non-array-retained'].includes(value.application)?1:0);
  const next={...busy,rawBytes:before.rawBytes+(value.bytes??cap),active:null,blocked:blocked??(blockedIssuers.length>=3?'multiple-issuer-routing-conflicts':malformedSuccesses>=3?'repeated-malformed-successful-responses':null),blockedIssuers,malformedSuccesses},row={...record,...value,chunks:chunks.map((_,i)=>key+':chunk:'+i)};
  const statements=chunks.map((bytes,i)=>q(env.DB,'INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?)',row.chunks[i],JSON.stringify({index:i,rawBase64:encoded(bytes)}),now));
  statements.push(q(env.DB,"UPDATE market_history_cache SET payload=? WHERE cache_key=? AND json_extract(payload,'$.state')='reserved'",JSON.stringify(row),key));
  statements.push(q(env.DB,'UPDATE market_history_cache SET payload=? WHERE cache_key=? AND payload=?',JSON.stringify(next),controlKey,JSON.stringify(busy)));
  await env.DB.batch(statements);return row;
 }
 let transmitted=false;
 try{
  const rate=await q(env.DB,"INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",'monitor-v1:provider-budget',now,now,now-60000,now,now,now-60000).first();
  if(!rate){await settle({state:'not-transmitted-rate-hold',bytes:0},[],'rate-reservation-unsettled');return reply({state:'not-transmitted-rate-hold',providerRequests:0},409);}
  const target=new URL('https://financialmodelingprep.com/stable/'+record.endpoint);for(const[k,v]of Object.entries(record.params))target.searchParams.set(k,String(v));target.searchParams.set('apikey',env.FMP_API_KEY);
  transmitted=true;const response=await fetchImpl(target,{redirect:'manual',signal:AbortSignal.timeout(15000)}),reader=response.body?.getReader(),chunks=[];let size=0;
  while(reader){const r=await reader.read();if(r.done)break;const previousSize=size;size+=r.value.length;if(size>cap){await reader.cancel();chunks.push(r.value.slice(0,cap-previousSize));const prefixBytes=new Uint8Array(cap);let at=0;for(const c of chunks){prefixBytes.set(c,at);at+=c.length;}const retained=[];for(let i=0;i<cap;i+=chunkSize)retained.push(prefixBytes.slice(i,i+chunkSize));await settle({state:'oversize-incomplete',http:response.status,receivedBytes:size,bytes:cap,complete:false,prefixSha256:await hash(prefixBytes),researchEligible:false},retained,'response-size-stop');return reply({state:'oversize-incomplete',providerRequests:1},409);}chunks.push(r.value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  const retained=[];for(let i=0;i<size;i+=chunkSize)retained.push(bytes.slice(i,i+chunkSize));
  let application='non-json',observations=null,identity='unvalidated';
  try{const data=JSON.parse(new TextDecoder().decode(bytes));application=Array.isArray(data)?(data.length?'array-retained-not-validated':'empty-array'): 'non-array-retained';if(Array.isArray(data)){observations=data.length;const ciks=data.map(r=>r.cik).filter(v=>v!==undefined&&v!==null&&String(v).trim());identity=ciks.length?(ciks.every(v=>String(v).replace(/^0+/,'')===record.expectedIssuerCik)?'reported-cik-matches-not-scope-certification':'reported-cik-conflict-quarantined-evidence'):'no-issuer-identifiers';}}catch{}
  const row=await settle({state:response.ok?'retained':'provider-http-failure',http:response.status,application,observations,identity,bytes:size,sha256:await hash(bytes),retrievedAt:new Date(clock()).toISOString(),researchEligible:false},retained,response.status===429?'provider-rate-limit-stop':null);
  return reply({...row,providerRequests:1,download:'?download='+input.slot});
 }catch{
  await settle({state:'uncertain-provider-or-storage-outcome',bytes:cap},[],'uncertain-attempt-stop').catch(()=>{});
  return reply({state:'uncertain-provider-or-storage-outcome',providerRequests:transmitted?1:0,error:'Do not repeat. Inspect retained control, slot and chunk receipts.'},503);
 }
}
