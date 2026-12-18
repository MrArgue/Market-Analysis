import {verifyAccess} from './access.js';
import {createHistoricalService,historicalService,historicalSecurityService} from './historical-runtime.js';
import {isManifestHash,loadBulkManifest,maxManifestBytes,registerBulkManifest} from './historical-manifest.js';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
export const historicalPanel=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Historical Data Staging</title><h1>Historical Data Staging</h1><p>Fixed retained benchmark validation only. Zero new provider requests. This does not authorize broad stock acquisition or certify historical membership.</p><p><a href="/diagnostics/historical-ingestion?scope=security">Bounded security acquisition</a></p><button id="read">Read Saved Status</button><label>Creation Key<input id="creation" placeholder="historical-your-unique-key"></label><label>D1 Recovery Bookmark<input id="bookmark"></label><button data-action="create" disabled>Create Fixed Staging Job</button><button data-action="pause" disabled>Pause</button><button data-action="resume" disabled>Resume</button><button data-action="cancel" disabled>Cancel</button><p><a href="?export=exceptions">Exception CSV</a> · <a href="?export=coverage">Coverage CSV</a> · <a href="/diagnostics/data-management">Data Management</a></p><pre id="status" role="status"></pre><script src="/diagnostics/historical-ingestion.js" defer></script></html>`;
export const historicalClient=String.raw`const out=document.querySelector('#status'),buttons=[...document.querySelectorAll('[data-action]')];let saved;const scope=new URLSearchParams(location.search).get('scope');const parameters=new URLSearchParams(location.search);const query=scope==='security'?'?scope=security':scope==='bulk'?'?scope=bulk&manifest='+encodeURIComponent(parameters.get('manifest')||''):'';function disable(){buttons.forEach(b=>b.disabled=true);}document.querySelector('#read').onclick=async()=>{disable();try{const r=await fetch(query?query+'&status=1':'?status=1',{redirect:'error'}),d=await r.json();if(!r.ok)throw Error(d.error);saved=d;out.textContent=JSON.stringify(d,null,2);for(const b of buttons)b.disabled=!d.enabled||(b.dataset.action==='create'?!!d.id:b.dataset.action==='pause'?!['queued','running'].includes(d.state):b.dataset.action==='resume'?d.state!=='paused'||d.unsettled>0:!['queued','running','paused'].includes(d.state));}catch(e){out.textContent='Protected status unavailable; no work started. '+e.message;}};for(const b of buttons)b.onclick=async()=>{if(!saved||!confirm('Confirm fixed historical job action: '+b.dataset.action+'? No budget reset or new provider authorization.'))return;disable();try{const r=await fetch(location.pathname+query,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:b.dataset.action,confirm:true,manifestHash:saved.manifestHash,id:saved.id,creationKey:document.querySelector('#creation').value,recoveryBookmark:document.querySelector('#bookmark').value})});out.textContent=JSON.stringify(await r.json(),null,2);saved=null;}catch{out.textContent='Result unavailable. Inspect saved checkpoint before repeating any operation.';}};`;
async function readJson(request, maxBytes){
 const reader=request.body?.getReader();
 if(!reader)throw Error('JSON required');
 const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  size+=value.byteLength;
  if(size>maxBytes){await reader.cancel();throw Error('Payload too large');}
  text+=decoder.decode(value,{stream:true});
 }
 return JSON.parse(text+decoder.decode());
}

export function createHistoricalRoutes({authenticate=verifyAccess,service:fixedService=historicalService,bulk=false}={}){return async(request,env,ctx)=>{
 const auth=await authenticate(request,env,ctx);const reply=(data,status=200)=>Response.json(data,{status,headers});if(auth.status!==200)return reply({error:auth.error??'Trusted authorization required'},auth.status);
 const url=new URL(request.url);
 const sameOrigin=request.headers.get('Origin')===url.origin&&request.headers.get('Content-Type')?.split(';')[0]==='application/json';
 const safeError=e=>reply({error:/^[a-z_]+$/.test(e.code??'')?e.code:'storage_or_control_unavailable',providerRequests:0},409);
 let service=fixedService;
 if(bulk){
  const hash=url.searchParams.get('manifest');
  if(!isManifestHash(hash))return reply({error:'Approved manifest hash required'},400);
  if(request.method==='POST'&&url.searchParams.get('action')==='register'){
   if(!sameOrigin)return reply({error:'Same-origin JSON confirmation required'},403);
   let input;try{
    input=await readJson(request,maxManifestBytes+512);
    if(!input||Object.keys(input).some(key=>!['confirm','manifestHash','manifest','approvalSignature'].includes(key))||input.manifestHash!==hash)throw Error();
   }catch{return reply({error:'Invalid historical manifest submission'},400);}
   try{return reply(await registerBulkManifest(env,input,env.DIAGNOSTICS_AUTHORIZED_EMAIL));}catch(error){return safeError(error);}
  }
  try{
   const plan=await loadBulkManifest(env,hash);
   if(!plan)return reply({error:'Historical manifest is not registered'},404);
   service=createHistoricalService(plan);
  }catch(error){return safeError(error);}
 }
 if(request.method==='GET'){
  if(url.pathname.endsWith('.js'))return new Response(historicalClient,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
  if(!url.searchParams.has('status')&&!url.searchParams.has('export'))return new Response(bulk ? approvedBulkPanel(url.searchParams.get('manifest')) : service.plan?.id==='historical-security-acquisition-v1' ? historicalSecurityPanel : historicalPanel,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  const state=await service.status(env),kind=url.searchParams.get('export');if(kind){if(!['exceptions','coverage'].includes(kind))return reply({error:'Fixed export required'},400);const rows=kind==='exceptions'?[...state.exceptions,...state.skipped]:[{scope:state.scope,units:state.units,completed:state.completed,state:state.state,initialCeiling:state.initialCeiling,retryCeiling:state.retryCeiling,providerAttempts:state.providerAttempts,signalEligible:false,membershipEligible:false,investmentReturnEligible:false}],fields=[...new Set(rows.flatMap(Object.keys))];const quote=v=>'"'+String(typeof v==='object'?JSON.stringify(v):v??'').replaceAll('"','""')+'"';return new Response([fields.map(quote).join(','),...rows.map(r=>fields.map(k=>quote(r[k])).join(','))].join('\r\n'),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="historical-'+kind+'.csv"'}});}return reply(state);
 }
 if(request.method!=='POST')return reply({error:'POST required'},405);if(!sameOrigin)return reply({error:'Same-origin JSON confirmation required'},403);
 let input;try{
  input=await readJson(request,512);
  const recovering=bulk&&input.action==='recover-unavailable';
  const keys=recovering?['action','confirm','manifestHash','id','cursor','evidenceHash']:
   ['action','confirm','manifestHash','id','creationKey','recoveryBookmark','retryProvider'];
  if(input.confirm!==true||Object.keys(input).some(k=>!keys.includes(k))||
   (recovering?(!Number.isSafeInteger(input.cursor)||input.cursor<0||!isManifestHash(input.evidenceHash)):
    !['create','pause','resume','cancel'].includes(input.action)))throw Error();
 }catch{return reply({error:'Invalid bounded fixed-job action'},400);}
 try{return reply(await (input.action==='create'?service.create:service.control)(env,input,env.DIAGNOSTICS_AUTHORIZED_EMAIL));}catch(e){return safeError(e);}
};}
const historicalSecurityPanel=historicalPanel
 .replaceAll('Historical Data Staging','Historical Security Acquisition')
 .replace('Fixed retained benchmark validation only. Zero new provider requests. This does not authorize broad stock acquisition or certify historical membership.','Four fixed initial requests, zero retries. The exact manifest must be separately approved before job creation. Acquired evidence remains in staging.')
 .replace('<a href="/diagnostics/historical-ingestion?scope=security">Bounded security acquisition</a>','<a href="/diagnostics/historical-ingestion">Retained benchmark staging</a>')
 .replaceAll('?export=', '?scope=security&export=')
 .replace('Create Fixed Staging Job','Create Fixed Acquisition Job');

const approvedBulkPanel=hash=>historicalPanel
 .replaceAll('Historical Data Staging','Approved Historical Acquisition')
 .replace('Fixed retained benchmark validation only. Zero new provider requests. This does not authorize broad stock acquisition or certify historical membership.',
  'Read the immutable scope and provider budget before starting the approved job. Output stays in staging.')
 .replace('Create Fixed Staging Job','Create Approved Acquisition Job')
 .replaceAll('?export=', '?scope=bulk&amp;manifest='+hash+'&amp;export=');
const retainedOperator=createHistoricalRoutes();
const securityOperator=createHistoricalRoutes({service:historicalSecurityService});
const bulkOperator=createHistoricalRoutes({bulk:true});
export const handleHistoricalOperator=(request,env,ctx)=>{
 const scope=new URL(request.url).searchParams.get('scope');
 return (scope==='bulk'?bulkOperator:scope==='security'?securityOperator:retainedOperator)(request,env,ctx);
};
