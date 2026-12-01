export const ingestionControls = `<fieldset><legend>Server-Side Ingestion — Frozen 250-Company Milestone</legend>

<p>Read saved progress without provider requests. Job creation starts background processing and requires separate rollout and ingestion authorization. Existing recovery controls below remain available.</p>

<button type="button" data-ingestion="status">Read Server Job Status</button>

<dl id="ingestion-progress" aria-live="polite"><dt>Server Job</dt><dd>Not Read</dd></dl>

<section id="ingestion-exceptions" aria-live="polite"><h2>Dataset Exceptions</h2><p>Read saved status to view quarantines and warnings.</p></section>

<label>Creation Key <input id="ingestion-key" autocomplete="off" maxlength="80" placeholder="Unique approval reference (16+ characters)"></label>

<label>Private Recovery Bookmark <input id="ingestion-bookmark" type="password" autocomplete="off" maxlength="160"></label>

<label><input type="checkbox" id="ingestion-create-confirm"> I am authorized to start the fixed 250-company job with a lifetime maximum of 1,350 additional attempts.</label>

<button type="button" data-ingestion="create">Create Approved Job</button>

<button type="button" data-ingestion="pause">Pause Server Job</button>

<button type="button" data-ingestion="resume">Resume Server Job</button>

<label><input type="checkbox" id="ingestion-retry"> Authorize one retry of a known failed HTTP request, within the unchanged budget.</label>

<label><input type="checkbox" id="ingestion-cancel-confirm"> Confirm terminal cancellation; data and consumed attempts are retained.</label>

<button type="button" data-ingestion="cancel">Cancel Server Job</button></fieldset>`;

export const ingestionClient = String.raw`function renderIngestionExceptions(data){const box=document.getElementById('ingestion-exceptions');box.replaceChildren();const heading=document.createElement('h2');heading.textContent='Dataset Exceptions';box.append(heading);const note=document.createElement('p');note.textContent='Validated Price Histories: '+(data.validatedPriceHistories??'Read Status')+' | Quarantined Datasets: '+(data.exceptions?.length??0);box.append(note);for(const item of [...(data.exceptions??[]),...(data.warnings??[])]){const p=document.createElement('p');p.textContent=[item.symbol,item.severity??'warning',item.dataset??item.endpoint??'financial source',item.source??'Stored FMP inputs',(item.dates??[]).join(', ')||'Date not specified',item.rule??item.flag,item.status??'warning',item.resolution??'Original values retained; review classification/quality flags.'].join(' | ');box.append(p);}}

let serverJob=null;for(const button of document.querySelectorAll('[data-ingestion]'))button.addEventListener('click',async()=>{if(running)return;const action=button.dataset.ingestion,out=document.getElementById('result');if(action==='create'&&!document.getElementById('ingestion-create-confirm').checked){out.textContent='Confirm the separate job-start authorization first.';return;}if(action==='cancel'&&!document.getElementById('ingestion-cancel-confirm').checked){out.textContent='Confirm terminal cancellation first.';return;}if(!['status','create'].includes(action)&&!serverJob){out.textContent='Read the saved server job first.';return;}running=true;try{const body={action,confirm:true,...(action==='create'?{creationKey:document.getElementById('ingestion-key').value,recoveryBookmark:document.getElementById('ingestion-bookmark').value}:{id:serverJob?.id}),...(action==='resume'?{retryProvider:document.getElementById('ingestion-retry').checked}:{})};const response=await fetch('/diagnostics/ingestion',{redirect:'error',...(action==='status'?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}),data=await response.json();out.textContent=JSON.stringify({httpStatus:response.status,...data},null,2);if(response.ok){renderIngestionExceptions(data);serverJob=data.job;const box=document.getElementById('ingestion-progress');box.replaceChildren();const fields={'Active Job':serverJob?.id??'None','Target Universe':serverJob?.universe??'Frozen 250 Companies','Financial Datasets Complete':data.companiesCompleted??'Read Status','Company Slots Processed':data.companiesProcessed??'Read Status','Provider Attempts':serverJob?.providerAttempts??0,'Attempts Remaining':serverJob?.providerRemaining??1350,'State':serverJob?.state??'Not Created','Last Checkpoint':serverJob?.lastCheckpoint?new Date(serverJob.lastCheckpoint).toISOString():'None','Error':serverJob?.error??'None','Retry Not Before':serverJob?.retryNotBefore?new Date(serverJob.retryNotBefore).toISOString():'None'};for(const [label,value]of Object.entries(fields)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=String(value);box.append(dt,dd);}}}catch{out.textContent='Request interrupted or redirected. Read saved status before retrying; do not create a second job.';}finally{running=false;document.getElementById('ingestion-bookmark').value='';}});`;
