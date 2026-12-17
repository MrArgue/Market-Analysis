import {monitorOperator} from './monitor-budget.js';
import {createSupplementalHandler,supplementalPage,supplementalClient} from './supplemental-helper.js';
import { pilotFeasibility } from './pilot-feasibility.js';
import { membershipValidation } from './membership-validation.js';
import {milestone100Members} from './fundamental-expansion-manifest.js';
import {milestone100Operator} from './fundamental-expansion.js';
import {valuationProbe,valuationProbes} from './valuation-probe.js';
import {adjustedHistoryOperator} from './fundamental-adjusted-data.js';
import {priceAdjustmentProbe} from './fundamental-price-probe.js';
import {studyOperator,sampleIngestionOperator} from './fundamental-study-data.js';
import { fundamentalOperator, fundamentalProbeKinds, pilot } from './fundamental-data.js';
import { verifyAccess } from './access.js';
import { logDiagnosticAuth } from './diagnostics-auth-observability.js';
import {ingestionOperator} from './ingestion-jobs.js';
import {ingestionControls,ingestionClient} from './ingestion-controls.js';
import { labels, verifyInfrastructure } from './infrastructure.js';
import {maintenancePreview,maintenanceControls,maintenanceClient} from './maintenance-controls.js';
import {maintenanceOperator} from './maintenance-runtime.js';
import {maintenanceValidation,validationControls,validationClient} from './maintenance-validation.js';
import {maintenanceAdminControls,maintenanceAdminClient} from './maintenance-admin-ui.js';
import {dataManagementPage,dataManagementCss,dataManagementStatus,dataManagementCsv} from './data-management.js';
import {operatorGuidePage} from './data-management-guide.js';
import {dataManagementClient} from './data-management-client.js';

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Infrastructure checks</title></head><body>
<h1>Infrastructure checks</h1>
<p><a href="/diagnostics/data-management">Open Data Management Dashboard</a> for readable status, approved budgets and maintenance controls.</p>
${ingestionControls}
${validationControls}
${maintenanceControls}
${maintenanceAdminControls}
<p>Each click runs one test. Do not repeat a test unless you intend another operation. Nothing runs automatically.</p>
<fieldset><legend>Read-Only Access Diagnostics</legend><p>Verify this request's trusted identity without database or provider operations.</p><button type="button" data-auth-check="GET">Check Protected GET</button><button type="button" data-auth-check="POST">Check Protected POST</button></fieldset>
<button type="button" data-test="d1">Insert and read one D1 test record</button>
<button type="button" data-test="fmp">Make one AAPL company profile request</button>
<fieldset><legend>Fundamental Momentum pilot</legend>
<label>Ticker <select id="fundamental-symbol">${Object.keys(pilot).map(symbol => '<option>' + symbol + '</option>').join('')}</select></label>
<label>FMP endpoint <select id="fundamental-kind">${fundamentalProbeKinds.map(kind => '<option>' + kind + '</option>').join('')}</select></label>
<button type="button" data-test="fundamentals/probe">Probe one endpoint</button>
<button type="button" data-test="fundamentals/step">Run one ingestion step</button>
</fieldset>
<fieldset><legend>Frozen Fundamental Research</legend><label>Dataset <select id="study-dataset"><option value="pilot">Nine-company pilot</option><option value="sample50">Frozen stratified sample (requires stored fundamentals)</option></select></label><label>Return Dataset <select id="study-price-mode"><option value="price">Original Price Returns</option><option value="total">Dividend-Adjusted (Frozen 50 Only)</option></select></label><button type="button" data-study="adjusted">Load/Resume Bounded Adjusted Histories</button><button type="button" data-study="build">Build/Resume Cached Study (No FMP)</button><button type="button" data-study="restart">Restart From Current Cache (No FMP)</button><p>Separate sample ingestion: maximum 300 provider attempts across this frozen study; one endpoint per click. Do not run before access and budget review.</p><label>Frozen Sample Ticker <select id="study-symbol"><option>IRDM</option><option>CMCSA</option><option>SPOT</option><option>APP</option><option>PPLI</option><option>CZR</option><option>CHWY</option><option>DRI</option><option>BBWI</option><option>BFAM</option><option>ADM</option><option>PM</option><option>EL</option><option>STZ</option><option>CART</option><option>TPL</option><option>KMI</option><option>MTDR</option><option>RRC</option><option>FTI</option><option>MDT</option><option>IDXX</option><option>CNC</option><option>HOLX</option><option>UNH</option><option>DCI</option><option>OSK</option><option>VICR</option><option>KEX</option><option>LSTR</option><option>CCC</option><option>DELL</option><option>JBL</option><option>APPF</option><option>BSY</option><option>CTVA</option><option>AMCR</option><option>CDE</option><option>MOS</option><option>WLK</option><option>JAN</option><option>MAA</option><option>REXR</option><option>CCI</option><option>RYN</option><option>WEC</option><option>AES</option><option>NI</option><option>SO</option><option>PPL</option></select></label><button type="button" data-study="ingest">Run One Sample Ingestion Step</button><button type="button" data-study="batch">Run/Resume Approved 50-Company Ingestion</button><p>Fixed adjustment probes (three attempts maximum):</p><select id="price-probe-symbol"><option>AAPL</option><option>XLK</option><option>SPY</option></select><button type="button" data-study="probe">Run One Price Adjustment Probe</button></fieldset>
<fieldset><legend>Approved Valuation Feasibility (Nine Fixed Attempts Maximum)</legend><label>Fixed Probe<select id="valuation-probe">${valuationProbes.map((p,i)=>'<option value="'+i+'">'+i+' · '+p.symbol+' · '+p.endpoint+'</option>').join('')}</select></label><button type="button" id="valuation-run">Run Selected Valuation Probe</button></fieldset><fieldset><legend>Approved Frozen 100-Company Milestone</legend><p>100 frozen IWB-proxy companies. At most 399 additional provider attempts, shared across financial and adjusted-price work. Existing sources are reused. No valuation endpoint or cleanup is included. Prices retain the existing November 20 cutoff.</p><label>D1 Time Travel Bookmark<input id="milestone-bookmark" maxlength="160" autocomplete="off"></label><button type="button" id="milestone-status">Read Saved Milestone Status</button><button type="button" id="milestone-start">Start Approved Milestone</button><button type="button" id="milestone-run">Run/Resume Saved Milestone</button><button type="button" id="milestone-retry">Retry After Reviewing Error</button><button type="button" id="milestone-stop">Stop After Current Saved Step</button><label>Stored Company Coverage<select id="milestone-company">${milestone100Members.map(c=>'<option>'+c.representative+'</option>').join('')}</select></label><button type="button" id="milestone-coverage">Read Company Coverage</button><button type="button" id="milestone-summary">Read Sector and Metric Summary</button></fieldset><pre id="result" aria-live="polite"></pre><script src="/diagnostics/client.js" defer></script></body></html>`;
const client = `let running = false;
for (const button of document.querySelectorAll('[data-test]')) button.addEventListener('click', async () => {
  const fundamental = button.dataset.test.startsWith('fundamentals/');
  if (running || !confirm(fundamental ? 'Run one bounded Fundamental Momentum operation?' : button.dataset.test === 'd1' ? 'Insert and read exactly one harmless test record? No table will be created.' : 'Make exactly one live FMP AAPL profile request?')) return;
  running = true;
  for (const item of document.querySelectorAll('button')) item.disabled = true;
  const output = document.querySelector('#result');
  output.textContent = 'Running once. Do not reload or retry until the result is known.';
  try {
    const response = await fetch('/diagnostics/' + button.dataset.test, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fundamental ? { confirm: true, symbol: document.querySelector('#fundamental-symbol').value,
        kind: document.querySelector('#fundamental-kind').value } : { confirm: true }), redirect: 'error',
    });
    const data = await response.json();
    output.textContent = JSON.stringify(data, null, 2);
  } catch { output.textContent = 'Result unavailable. The operation may have completed. Do not retry automatically.'; }
  if (fundamental) {
    running = false;
    for (const item of document.querySelectorAll('button')) item.disabled = false;
  }
  // Keep existing infrastructure buttons disabled after an attempt to avoid accidental duplicate requests.
});`;
const studyClient = String.raw`
for(const button of document.querySelectorAll('[data-study]:not([data-study=batch]):not([data-study=probe]):not([data-study=adjusted])'))button.addEventListener('click',async()=>{
 if(running)return;const ingest=button.dataset.study==='ingest',restart=button.dataset.study==='restart';
 if(!confirm(ingest?'Run one frozen-sample ingestion step, at most one FMP request, within the reviewed 300-attempt budget?':restart?'Restart this cache-only research build from current stored inputs? Previous published results remain intact.':'Build/resume the selected frozen study using stored data only? No FMP requests will be made.'))return;
 running=true;const output=document.getElementById('result');for(const b of document.querySelectorAll('button'))b.disabled=true;
 try{let body=ingest?{confirm:true,symbol:document.getElementById('study-symbol').value}:{confirm:true,action:restart?'restart':'start',dataset:document.getElementById('study-dataset').value,priceMode:document.getElementById('study-price-mode').value};
 do{const r=await fetch('/diagnostics/fundamental-study/'+(ingest?'ingest':'build'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();output.textContent=JSON.stringify(data,null,2);if(!r.ok||ingest||data.state==='ready')break;body={confirm:true,action:'step',dataset:document.getElementById('study-dataset').value,id:data.id};}while(true);
 }catch{output.textContent='Build interrupted; use Build/Resume to continue the saved checkpoint.';}finally{running=false;for(const b of document.querySelectorAll('button'))b.disabled=false;}
});`;
const batchClient=String.raw`
for(const button of document.querySelectorAll('[data-study=batch],[data-study=probe]'))button.addEventListener('click',async()=>{
 if(running)return;const probe=button.dataset.study==='probe';if(!confirm(probe?'Run this fixed price-adjustment probe (maximum three provider attempts total)?':'Run/resume the approved frozen 50-company sample, stopping on errors and at the server-enforced 300-attempt ceiling?'))return;
 running=true;for(const b of document.querySelectorAll('button'))b.disabled=true;const output=document.getElementById('result');
 try{const symbols=probe?[document.getElementById('price-probe-symbol').value]:Array.from(document.getElementById('study-symbol').options,o=>o.value);let total=0;
 for(let i=0;i<symbols.length;i++){let ready=false;for(let step=0;step<8&&!ready;step++){const response=await fetch('/diagnostics/fundamental-study/'+(probe?'price-probe':'ingest'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,symbol:symbols[i]})});const data=await response.json();total+=data.calls??0;output.textContent=JSON.stringify({company:i+1,totalCompanies:symbols.length,sessionProviderAttempts:total,...data},null,2);if(!response.ok)throw Error('Stopped at '+symbols[i]+'; saved progress retained. '+(data.error??''));ready=probe||data.state==='ready';}
 if(!ready)throw Error('Step limit reached; resume saved progress');}
 output.textContent+='\nApproved batch complete. Session provider attempts: '+total;
 }catch(error){output.textContent+='\n'+error.message;}finally{running=false;for(const b of document.querySelectorAll('button'))b.disabled=false;}
});`;
const adjustedClient=String.raw`
document.querySelector('[data-study=adjusted]').addEventListener('click',async()=>{if(running||!confirm('Load/resume only the 50 frozen stocks, ten sector ETFs and SPY, at most 183 provider attempts total? Original histories remain intact.'))return;running=true;for(const b of document.querySelectorAll('button'))b.disabled=true;const output=document.getElementById('result');let body={confirm:true,action:'start'},attempts=0;try{for(let step=0;step<200;step++){const response=await fetch('/diagnostics/fundamental-study/adjusted',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();attempts+=data.calls??0;output.textContent=JSON.stringify({...data,sessionAttempts:attempts},null,2);if(!response.ok||data.state==='ready')break;body={confirm:true,action:'step',id:data.id};}}catch{output.textContent+='\nInterrupted; saved checkpoint retained.';}finally{running=false;for(const b of document.querySelectorAll('button'))b.disabled=false;}});
`;
const json = (value, status = 200) => Response.json(value, { status, headers });

export function createDiagnosticsHandler({ authenticate = verifyAccess, fetchImpl = fetch, authLogger = console.info } = {}) {
  return async function diagnostics(request, env = {}, ctx) {
    // Authentication precedes every diagnostic route, method, and operation.
    const auth = await authenticate(request, env, ctx);
    logDiagnosticAuth(request, env, auth, authLogger);
    if (auth.status !== 200) return json({ status: 'FAIL', error: auth.error }, auth.status);
    const path = new URL(request.url).pathname;
    if(['/diagnostics/historical-supplement','/diagnostics/historical-supplement.js'].includes(path)){
      if(request.method==='GET'&&(path.endsWith('.js')||!new URL(request.url).search))return new Response(path.endsWith('.js')?supplementalClient:supplementalPage,{headers:{...headers,'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8'}});
      return createSupplementalHandler({authorize:async()=>auth,fetchImpl})(request,env);
    }
    if(path==='/diagnostics/monitor-refresh')return monitorOperator(request,env);
    if(path.startsWith('/diagnostics/data-management')) {
      if(request.method!=='GET')return json({error:'GET required'},405);
      try {
        if(path==='/diagnostics/data-management/status')return await dataManagementStatus(env,request);
        if(path==='/diagnostics/data-management.csv')return await dataManagementCsv(env,request);
        const asset=path==='/diagnostics/data-management/help'?['text/html',operatorGuidePage()]:path==='/diagnostics/data-management'?['text/html',dataManagementPage]:path==='/diagnostics/data-management.css'?['text/css',dataManagementCss]:path==='/diagnostics/data-management.js'?['text/javascript',dataManagementClient]:null;
        if(asset)return new Response(asset[1],{headers:{...headers,'Content-Type':asset[0]+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
        return json({error:'Not found'},404);
      }catch{return json({error:'Saved status could not be read. No action was submitted by this read; check database availability before retrying.'},503);}
    }
    if(['/diagnostics/pilot-feasibility','/diagnostics/pilot-feasibility.js'].includes(path))return pilotFeasibility(request,env,fetchImpl);
    if(['/diagnostics/membership-validation','/diagnostics/membership-validation.js'].includes(path))return membershipValidation(request,env,fetchImpl);
    if(path==='/diagnostics/maintenance-validation')return maintenanceValidation(request,env,fetchImpl);
    if(path==='/diagnostics/maintenance-control')return maintenanceOperator(request,env,env.DIAGNOSTICS_AUTHORIZED_EMAIL);
    if(path==='/diagnostics/maintenance')return maintenancePreview(request,env);
    if(request.method==='GET'&&path==='/diagnostics/ingestion')return ingestionOperator(env,{action:'status'});
    if (request.method === 'GET' && path === '/diagnostics/auth-check') return json({status:'PASS',method:'GET',trustedIdentity:'verified',providerRequests:0,databaseOperations:0});
    if(request.method==='GET'&&path==='/diagnostics/milestone-100'){const q=new URL(request.url).searchParams;const input=q.get('view')==='coverage'?{action:'coverage',symbol:q.get('symbol')}:q.get('view')==='summary'?{action:'coverage-summary'}:{action:'status'};return milestone100Operator(env,input,fetchImpl);}
    if (request.method === 'GET' && path === '/diagnostics') return new Response(page, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
    if (request.method === 'GET' && path === '/diagnostics/client.js') return new Response(client+studyClient+batchClient+adjustedClient+valuationClient+milestoneClient+authCheckClient+ingestionClient+validationClient+maintenanceClient+maintenanceAdminClient, { headers: { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' } });
    const study = ['/diagnostics/fundamental-study/build','/diagnostics/fundamental-study/ingest','/diagnostics/fundamental-study/price-probe','/diagnostics/fundamental-study/adjusted'].includes(path);
    const fundamental = ['/diagnostics/fundamentals/probe', '/diagnostics/fundamentals/step'].includes(path);
    const milestone=path==='/diagnostics/milestone-100';
    const authCheck=path==='/diagnostics/auth-check';
    const quarantine=path==='/diagnostics/ingestion-quarantine';
    const ingestion=path==='/diagnostics/ingestion'||quarantine;
    const valuation=path==='/diagnostics/valuation-probe';
    if (!ingestion && !authCheck && !milestone && !valuation && !study && !fundamental && path !== '/diagnostics/d1' && path !== '/diagnostics/fmp') return json({ error: 'Not found.' }, 404);
    if (request.method !== 'POST') return json({ error: 'Explicit POST action required.' }, 405);
    // JWT authentication alone does not prevent cross-site requests using Access cookies.
    if (request.headers.get('Origin') !== new URL(request.url).origin
      || request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
      return json({ error: 'Same-origin JSON confirmation required.' }, 403);
    }
    const bodyLimit=quarantine?1024:milestone||ingestion?512:128;
    if (Number(request.headers.get('Content-Length')) > bodyLimit) return json({ error: 'Invalid confirmation.' }, 400);
    let input;
    try {
      const text = await request.text();
      if (text.length > bodyLimit || (input = JSON.parse(text))?.confirm !== true) return json({ error: 'Explicit confirmation required.' }, 400);
    } catch { return json({ error: 'Explicit confirmation required.' }, 400); }

    if(authCheck)return json({status:'PASS',method:'POST',trustedIdentity:'verified',providerRequests:0,databaseOperations:0});
    if(quarantine){if(input.action!=='quarantine')return json({error:'Rejection-only quarantine action required.'},400);return ingestionOperator(env,input,Date.now,env.DIAGNOSTICS_AUTHORIZED_EMAIL);}
    if(ingestion)return ingestionOperator(env,input);
    if(['approved-v1','validation-27','disabled'].includes(env.INGESTION_ENABLED) && (fundamental||study||milestone||valuation||path==='/diagnostics/fmp')){
      try{if(await env.DB.prepare("SELECT 1 n FROM ingestion_jobs WHERE state IN('queued','running','paused') LIMIT 1").first())return json({error:'A server ingestion job owns bulk processing. Inspect or cancel that job first.'},409);}catch{return json({error:'Ingestion coordination unavailable.'},503);}
    }
    if(milestone)return milestone100Operator(env,input,fetchImpl);
    if(valuation)return valuationProbe(env,input,fetchImpl);
    if(study) return path.endsWith('/build') ? studyOperator(env,input) : path.endsWith('/adjusted') ? adjustedHistoryOperator(env,input,fetchImpl) : path.endsWith('/price-probe') ? priceAdjustmentProbe(env,input,fetchImpl) : sampleIngestionOperator(env,input,fetchImpl);
    if (fundamental) return fundamentalOperator(env, path, input, fetchImpl);
    if (path === '/diagnostics/d1') {
      if (!env.DB || typeof env.DB.prepare !== 'function') return json({ status: 'FAIL', error: 'DB binding is unavailable.' }, 503);
      try {
        const table = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'infrastructure_test'").first();
        if (!table) return json({ status: 'MIGRATION_REQUIRED', error: 'Apply the reviewed infrastructure_test migration before running this test.' }, 409);
      } catch { return json({ status: 'FAIL', error: 'Could not check the test table. Check the D1 binding.' }, 503); }
      const results = await verifyInfrastructure({ DB: env.DB }, { approveD1Write: true });
      return json({ [labels[1]]: results[labels[1]], [labels[2]]: results[labels[2]] });
    }
    const results = await verifyInfrastructure({ FMP_API_KEY: env.FMP_API_KEY }, { approveFmpRequest: true, fetchImpl });
    return json(Object.fromEntries(labels.slice(3).map(label => [label, results[label]])));
  };
}
export const handleDiagnostics = createDiagnosticsHandler();

const authCheckClient=String.raw`for(const button of document.querySelectorAll('[data-auth-check]'))button.addEventListener('click',async()=>{if(running)return;running=true;const out=document.getElementById('result');out.textContent='Checking identity only…';try{const method=button.dataset.authCheck;const response=await fetch('/diagnostics/auth-check',{method,redirect:'error',...(method==='POST'?{headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true})}:{})});const data=await response.json();out.textContent=JSON.stringify({httpStatus:response.status,...data},null,2);}catch{out.textContent='Read-only check failed: possible authentication redirect or network interruption. No provider or database operation was requested.';}finally{running=false;}});`;

const valuationClient=`document.getElementById('valuation-run').addEventListener('click',async()=>{if(running)return;running=true;const button=document.getElementById('valuation-run');button.disabled=true;try{const response=await fetch('/diagnostics/valuation-probe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,probe:Number(document.getElementById('valuation-probe').value)})});document.getElementById('result').textContent=JSON.stringify({httpStatus:response.status,...await response.json()},null,2);}catch{document.getElementById('result').textContent='Request interrupted. Inspect saved status before continuing.';}finally{running=false;button.disabled=false;}});`;

const milestoneClient=String.raw`let milestoneStop=false;async function milestoneRequest(body){const r=await fetch('/diagnostics/milestone-100',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,...body})}:{}),d=await r.json();document.getElementById('result').textContent=JSON.stringify(d,null,2);if(!r.ok)throw Error(d.error||'Milestone paused');return d;}async function readMilestoneCoverage(summary){const q=summary?'view=summary':'view=coverage&symbol='+encodeURIComponent(document.getElementById('milestone-company').value);try{const r=await fetch('/diagnostics/milestone-100?'+q);document.getElementById('result').textContent=JSON.stringify(await r.json(),null,2);}catch{}}document.getElementById('milestone-coverage').addEventListener('click',()=>readMilestoneCoverage(false));document.getElementById('milestone-summary').addEventListener('click',()=>readMilestoneCoverage(true));document.getElementById('milestone-status').addEventListener('click',()=>milestoneRequest().catch(()=>{}));document.getElementById('milestone-stop').addEventListener('click',()=>{milestoneStop=true;});document.getElementById('milestone-start').addEventListener('click',async()=>{if(running)return;running=true;try{await milestoneRequest({action:'start',recoveryBookmark:document.getElementById('milestone-bookmark').value});}catch{}finally{running=false;}});async function runMilestone(retry){if(running)return;running=true;milestoneStop=false;try{let d=await milestoneRequest();if(!d.job)throw Error('Start the reviewed milestone first');if(retry)d=await milestoneRequest({action:'retry',id:d.job.id});while(!milestoneStop&&d.job.state==='loading'){d=await milestoneRequest({action:'step',id:d.job.id});}}catch(e){document.getElementById('result').textContent+='\nStopped: '+e.message;}finally{running=false;}}document.getElementById('milestone-run').addEventListener('click',()=>runMilestone(false));document.getElementById('milestone-retry').addEventListener('click',()=>runMilestone(true));`;
