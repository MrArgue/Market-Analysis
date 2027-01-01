export function responseProblem(status, json, redirected = false) {
  if (status === 401 || status === 403 || redirected)
    return 'Authentication failed or needs renewal. Reopen the protected page, then read saved status. Do not resubmit an interrupted action.';
  if (!json) return 'Status retrieval failed: the server did not return JSON. Reopen the protected page and read saved status before another action.';
  if (status >= 400) return 'Operation blocked: '+(typeof json.error === 'string' ? json.error : 'server prerequisites or budget require review.');
  return null;
}
export function allowedActions(s, id, initialCost = 1) {
  const none={enable:false,disable:false,start:false,pause:false,resume:false,cancel:false};
  if(s?.state!=='configured')return none;
  const p=s.policy, job=s.jobs?.find(j=>j.id===id), month=s.months?.find(m=>m.month===s.observedAt?.slice(0,7));
  const remaining=month ? month.initial_ceiling-month.initial_used : p?.options.monthlyInitial ?? 0;
  const active=s.jobs?.some(j=>j.state==='running');
  const costCovered=remaining>=initialCost;
  return {enable:!!s.executionEnabled&&!!p&&!p.enabled&&(remaining>0||initialCost===0||s.catchup?.authorizationEnabled),disable:!!p?.enabled,
    start:!!s.executionEnabled&&!!p?.enabled&&!active&&costCovered,
    pause:job?.state==='running',
    resume:!!s.executionEnabled&&!!p?.enabled&&(job?.state==='paused'||job?.state==='blocked'&&job.recoveryAllowed)&&!active&&(job.kind==='catch-up'?s.catchup?.authorizationEnabled&&job.initial_used<job.initial_ceiling:remaining>0||job.initial_ceiling===0),
    cancel:!!job&&['running','paused','blocked'].includes(job.state)};
}
function boot(){
  const el=id=>document.getElementById(id);let saved=null,busy=false;
  const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=v=>v?new Date(v).toISOString().replace('T',' ').replace('.000Z',' UTC'):'Not recorded';
  const say=(text,error=false)=>{el('feedback').textContent=text;el('feedback').dataset.error=String(error);el('signin').hidden=!error;};
  const table=(id,headers,rows)=>{el(id).innerHTML='<table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';};
  const symbols=()=>el('companies').value.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
  const errorText=code=>({storage_guard:'Storage safeguard reached; operator review required.',awaiting_reference_repair:'Shared reference price history is held; approved repair required.',provider_http_failure:'Provider request failed; review saved receipt and retry budget.',provider_rate_hold:'Provider rate limit; wait until the saved retry time.',engine_validation_failed:'Validation blocked; inspect Exceptions and saved Diagnostics.'}[code]??(code?'Unclassified error: '+code+'. Review Advanced Diagnostics.':'None'));
  const cost=()=>{const n=symbols().length;return el('kind').value==='metrics'?0:el('kind').value==='financial-reconciliation'?n*5:el('kind').value==='prices'?n+1:n;};
  function controls(){const a=allowedActions(saved,el('job').value,cost()), valid=symbols().length>=1&&symbols().length<=3&&new Set(symbols()).size===symbols().length&&symbols().every(s=>saved?.symbols.includes(s));
    for(const b of document.querySelectorAll('[data-action]'))b.disabled=busy||!a[b.dataset.action]||(b.dataset.action==='start'&&(!valid||!saved?.policy?.options.kinds.includes(el('kind').value)));
    el('read').disabled=busy;el('filter-read').disabled=busy;
    el('catchup-start').disabled=busy||!saved?.catchup?.creationEnabled||!saved?.catchup?.withinProposedCeiling||!saved?.policy?.enabled||!saved?.policy?.options.manualOnly||!el('bandwidth-confirm').checked;
    el('volume-resolve').disabled=busy||!saved?.executionEnabled||!el('volume-hold').value||saved.jobs.some(j=>['paused','running','blocked'].includes(j.state));
  }
  async function api(path,body){
    let r;try{r=await fetch(path,{redirect:'error',credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});}
    catch{throw Error(body?'Action response unavailable. The action may have completed. Read saved status before retrying; nothing will be resubmitted automatically.':'Status retrieval failed: network, redirect or session renewal may be involved. Reopen the protected page and read again.');}
    let d=null;try{d=await r.json();}catch{}
    const problem=responseProblem(r.status,d,r.redirected);if(problem)throw Error(problem);return d;
  }
  function render(s){
    el('raw').textContent=JSON.stringify(s,null,2);
    if(s.state!=='configured')throw Error('Maintenance is unavailable: '+s.state+'. No work started by this status read.');
    saved=s;const o=s.overview,f=o.frozen;
    if(s.catchup?.state==='blocked')el('catchup-plan').textContent='Creation blocked: '+s.catchup.violations.join('; ')+'. '+s.catchup.symbol+' was validated through '+s.catchup.lastValidatedThrough+'; expected session '+s.catchup.session+'.';
    else if(s.catchup)el('catchup-plan').textContent='Proposed plan '+s.catchup.planHash.slice(0,12)+' · Through '+s.catchup.session+' · '+s.catchup.companies+' financial companies · '+s.catchup.priceRequests+' price requests, '+s.catchup.financialRequests+' financial requests, '+s.catchup.profileRequests+' profiles · '+s.catchup.reusedPrices.length+' current price series reused · '+s.catchup.initial+' initial + '+s.catchup.retries+' retries = '+s.catchup.total+' maximum. '+(s.catchup.existingJobId?'Existing job '+s.catchup.existingJobId+'; use Job History controls.':s.catchup.creationEnabled?'Approved bound plan; creation enabled.':'Creation blocked: '+(s.catchup.violations?.join('; ')||'plan is not bound to the active authorization')+'.');
    const card=(title,value)=>'<div class="card">'+esc(title)+'<strong>'+esc(value)+'</strong></div>';
    el('cards').innerHTML=card('Database Health',o.health)+card('Complete Financial Datasets',f.financial+' / '+f.target)+card('Validated Stock Histories',f.validatedStockHistories??'Unavailable')+card('Companies With Both',f.both)+card('Storage / 6 GB Safeguard',o.bytes==null?'Unavailable':(o.bytes/1e9).toFixed(3)+' / 6.000 GB')+card('Maintenance Policy',s.policy?.enabled?'Enabled':'Disabled')+card('Outstanding Exceptions',o.quarantines.length+s.exceptions.filter(e=>!e.resolved).length)+card('Last Checkpoint',date(s.jobs[0]?.last_checkpoint));
    el('eligibility').textContent=o.eligibility+' Frozen price cutoff: '+(f.cutoff??'Unavailable')+'. Live head counts: '+o.liveHeadCounts.map(r=>r.dataset+' '+r.count).join(';')+'.';
    el('policy').textContent=s.policy?'Saved policy '+s.policy.hash.slice(0,12)+' · '+(s.policy.enabled?'Enabled':'Disabled')+' · '+(s.policy.options.manualOnly?'Manual Only':'Recurring Policy')+'.':'No approved policy.';
    el('scheduled').textContent=s.schedulesEnabled?'Recurring schedules are enabled under the saved policy.':'Recurring schedules are disabled. Enabling a manual-only policy does not activate recurring schedules.';
    table('budgets',['Allocation / Period','Initial Approved','Initial Used','Initial Remaining','Retry Approved','Retry Used','Retry Remaining'],s.months.map(m=>[m.month,m.initial_ceiling,m.initial_used,m.initial_ceiling-m.initial_used,m.retry_ceiling,m.retry_used,m.retry_ceiling-m.retry_used]));
    if(s.bandwidth)el('budgets').insertAdjacentHTML('beforeend','<p>'+esc('Last 30 days measured maintenance response bodies: '+s.bandwidth.decodedBodyBytes+' bytes across '+s.bandwidth.measuredResponses+' responses. '+s.bandwidth.scope)+'</p>');
    if(!s.months.length)el('budgets').textContent='No monthly allocation has been created. Saved policy limits: '+(s.policy?.options.monthlyInitial??'—')+' initial / '+(s.policy?.options.monthlyRetry??'—')+' retries. No consumed allocation is assumed.';
    const selected=el('job').value;el('job').innerHTML='<option value="">Choose A Job</option>'+s.jobs.map(j=>'<option value="'+esc(j.id)+'">'+esc(j.kind+' · '+j.state+' · '+j.id.slice(0,10))+'</option>').join('');if(s.jobs.some(j=>j.id===selected))el('job').value=selected;
    el('companies-list').innerHTML=s.symbols.map(v=>'<option value="'+esc(v)+'"></option>').join('');
    table('job-table',['Job','Dataset','Status','Progress','Initial / Retry Used','First Request (UTC)','Completed / Last Checkpoint (UTC)','Error / Retry'],s.jobs.map(j=>[j.id,j.kind,j.state==='ready'?'Completed (Review Exceptions)':j.state,j.cursor+' / '+j.total_units+' ('+Math.round(100*j.cursor/Math.max(j.total_units,1))+'%)',j.initial_used+' / '+j.retry_used,date(j.first_request_at),date(j.last_checkpoint),errorText(j.error_code)+(j.recovery?' · '+[j.recovery.symbol,j.recovery.endpoint,j.recovery.validationRule,j.recovery.action].filter(Boolean).join(' · '):'')+(j.retry_not_before?' Retry not before: '+date(j.retry_not_before):'')]));
    table('freshness-table',['Ticker','Dataset','Latest Price Session','Price Freshness','Latest Financial Period','Metric Content Date','Last Validation (UTC)'],s.freshness.map(r=>[r.symbol,r.dataset,r.lastPriceObservation,r.dataset!=='prices'?'Not a price dataset':!r.lastPriceObservation?'Missing':!s.expectedSession?'Expected session unavailable':r.lastPriceObservation<s.expectedSession?'Stale / Held':'Current',r.lastFinancialPeriod,r.metricCutoff,date(r.validated_at)]));
    el('freshness-note').textContent='Showing '+s.freshness.length+' current heads (limit '+s.limits.freshnessRows+'). Filter by security to check missing or stale heads. Missing live heads do not mean missing frozen history. Dataset availability does not certify valid historical signals.';
    const exceptions=[...o.quarantines.map(q=>[q.symbol,q.dataset,q.rule,q.source,(q.dates??[]).join(', '),q.resolution]),...s.exceptions.map(q=>[q.symbol,q.dataset,q.rule,q.endpoint,q.dates.join(', '),q.resolution+(q.previousValidatedThrough?' · Previous validated through '+q.previousValidatedThrough+'; requested through '+q.requestedThrough:'')])];
    table('exception-table',['Ticker','Dataset','Validation Rule','Source','Affected Dates','Reconciliation Status'],exceptions);
    el('volume-hold').innerHTML='<option value="">Choose A Stored Hold</option>'+s.exceptions.filter(e=>!e.resolved&&e.rule==='historical_adjustment_or_revision').map(e=>'<option value="'+esc(e.run_id+'|'+e.symbol)+'">'+esc(e.symbol+' · '+e.run_id.slice(0,12))+'</option>').join('');
    if(s.limits.maintenanceExceptionTotal>s.exceptions.length)el('exception-table').insertAdjacentHTML('beforeend','<p>Showing the latest 100 maintenance exceptions. Full reconciliation export includes frozen-universe retrieval gaps.</p>');
    controls();
  }
  async function read(){const filter=el('filter').value.trim().toUpperCase();return api('/diagnostics/data-management/status'+(filter?'?symbol='+encodeURIComponent(filter):''));}
  async function refresh(){if(busy)return;busy=true;saved=null;controls();say('Reading saved status. No provider requests.');try{render(await read());say('Saved status verified. This read submitted no work.');}catch(e){saved=null;say(e.message,true);}finally{busy=false;controls();}}
  el('read').addEventListener('click',refresh);el('filter-read').addEventListener('click',refresh);
  for(const id of ['job','companies','kind'])el(id).addEventListener('input',controls);
  el('bandwidth-confirm').addEventListener('change',controls);
  el('volume-hold').addEventListener('change',controls);
  el('volume-resolve').addEventListener('click',async()=>{
    if(busy||el('volume-resolve').disabled)return;const selected=el('volume-hold').value;busy=true;controls();let submitted=false;
    try{render(await read());const [id,symbol]=selected.split('|');if(!saved.exceptions.some(e=>e.run_id===id&&e.symbol===symbol&&!e.resolved&&e.rule==='historical_adjustment_or_revision'))throw Error('Stored hold changed; review current exceptions.');
      if(!confirm('Validate and version '+symbol+' from the checked stored response, with zero FMP requests? Only volume-only revisions may pass. Preserve all original data and budgets?'))return;
      submitted=true;const result=await api('/diagnostics/maintenance-control',{action:'resolve-volume-revision',confirm:true,id,symbol});render(await read());say('Stored '+symbol+' revision '+result.state+'. Provider requests: 0. Frozen history and request accounting retained.');
    }catch(e){saved=null;say((submitted?'Recovery may have completed; read saved status before retrying. ':'')+e.message,true);}finally{busy=false;controls();}
  });
  el('catchup-start').addEventListener('click',async()=>{
    if(busy||el('catchup-start').disabled)return;busy=true;controls();let submitted=false;
    try{render(await read());const p=saved.catchup;if(!p?.creationEnabled||!p.withinProposedCeiling||!saved.policy?.enabled||!saved.policy.options.manualOnly||!el('bandwidth-confirm').checked)throw Error('Separate catch-up authorization, bandwidth review and enabled manual policy required.');
      if(!confirm('Create the approved frozen catch-up through '+p.session+' for '+p.companies+' financial companies, with '+p.initial+' initial and '+p.retries+' controlled retries? This starts independent server-side processing; existing validation debits remain intact.'))return;
      submitted=true;const result=await api('/diagnostics/maintenance-control',{action:'create-catch-up',confirm:true,planHash:p.planHash,bandwidthConfirmed:true});render(await read());el('job').value=result.id;say('Saved catch-up job '+result.id+'. Cloudflare continues independently. Do not create another job; read its saved status later.');
    }catch(e){saved=null;say((submitted?'Job may have been created. Read saved status before retrying. ':'')+e.message,true);}finally{busy=false;controls();}
  });
  for(const button of document.querySelectorAll('[data-action]'))button.addEventListener('click',async()=>{
    if(busy||button.disabled)return;busy=true;controls();const action=button.dataset.action;let submitted=false;
    try{
      render(await read());const actions=allowedActions(saved,el('job').value,cost());
      if(!actions[action])throw Error(action==='start'?'Work blocked: policy disabled, budget exhausted or a job is already running.':'Selected action is unavailable in the verified server state.');
      if(action==='start'&&(!symbols().length||symbols().length>3||new Set(symbols()).size!==symbols().length||symbols().some(s=>!saved.symbols.includes(s))))throw Error('Invalid input: choose one to three distinct frozen company symbols.');
      const scope=action==='start'?'Refresh '+el('kind').value+' for '+symbols().join(', ')+(el('kind').value==='prices'?' plus SPY':'')+'. Maximum initial requests: '+cost()+'.':action+' '+(el('job').value||'the saved policy')+'.';
      if(!confirm(scope+' Existing data and consumed budgets are retained. Proceed?')){say('Cancelled before submission. No action sent.');return;}
      submitted=true;say('Submitting once. Do not repeat while the result is unknown.');
      const response=await api('/diagnostics/maintenance-control',{action,confirm:true,id:el('job').value,kind:el('kind').value,...(action==='start'?{canaryTargets:symbols()}:{})});
      if(action==='start'&&!response.id)throw Error('No job created. Verify policy, runtime and prerequisites.');
      const id=response.id;render(await read());
      if(id)el('job').value=id;
      const j=saved.jobs.find(j=>j.id===(id||el('job').value));
      say(action==='start'?'Saved job '+id+' · '+(j?.state==='ready'?'already completed; duplicate creation reused the existing job':j?.state??'created; awaiting server dispatch')+'. Cloudflare continues independently.':action==='disable'?'Maintenance disabled. Running work is paused; budgets and data retained.':action==='enable'?'Approved policy enabled. Schedule mode: '+(saved.schedulesEnabled?'recurring':'manual only')+'.':'Job '+(j?.state??action)+'; saved checkpoint retained.');
    }catch(e){saved=null;say((submitted?'Action may have completed. Read saved status before any retry. ':'')+e.message,true);}
    finally{busy=false;controls();}
  });
  controls();
}
// Wrangler's keep-names transform annotates serialized nested functions with
// __name. Supply its identity operation in the standalone browser asset too.
export const dataManagementClient = 'const __name=(fn)=>fn;\n'+responseProblem.toString()+'\n'+allowedActions.toString()+'\n('+boot.toString()+')();';
