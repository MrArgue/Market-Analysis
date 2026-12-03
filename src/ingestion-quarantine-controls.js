export const quarantineControls = `<section id="quarantine-review" hidden>
<h2>Review Financial Dataset Quarantine</h2>
<p>This rejects the entire financial dataset. It cannot accept an issuer alias or repair values. Prices remain independently validated. The job stays paused until you select Resume.</p>
<pre id="quarantine-evidence"></pre>
<label>Review Explanation <input id="quarantine-reason" minlength="20" maxlength="240" autocomplete="off"></label>
<label>SEC Filing Reference <input id="quarantine-reference" type="url" maxlength="300" autocomplete="off"></label>
<label>Earliest Verified Trading Date (Optional) <input id="quarantine-listing" type="date"></label>
<p>A supplied trading boundary can only reject earlier prices; it never trims or repairs them. Review when-issued versus regular-way trading in the filing.</p>
<label><input id="quarantine-confirm" type="checkbox"> I reviewed this saved response and authorize exclusion of the entire financial dataset, preserving the original response, receipt and budget.</label>
<button type="button" id="quarantine-approve">Approve Financial Quarantine</button>
</section><section id="quarantine-decisions"><h2>Operator Quarantine Decisions</h2><p>Read saved status to view the immutable decision register.</p></section>`;

export const quarantineClient = String.raw`
document.getElementById('ingestion-reconciliation-export').addEventListener('click',()=>{
 let data;try{data=JSON.parse(document.getElementById('result').textContent);}catch{return;}
 if(!Array.isArray(data.datasetReconciliation)||!data.datasetReconciliation.length)return;
 const rows=data.datasetReconciliation,keys=[...new Set(rows.flatMap(Object.keys))];
 const quote=value=>{let s=typeof value==='object'?JSON.stringify(value):String(value??'');if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const text=[keys,...rows.map(row=>keys.map(key=>row[key]))].map(row=>row.map(quote).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='ingestion-dataset-reconciliation.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
let quarantineReview=null;
function renderQuarantineReview(data){
 const box=document.getElementById('quarantine-review');quarantineReview=data.quarantineReview??null;box.hidden=!quarantineReview;
 const audit=document.getElementById('quarantine-decisions');audit.replaceChildren();const title=document.createElement('h2');title.textContent='Operator Quarantine Decisions';audit.append(title);for(const d of data.quarantineDecisions??[]){const p=document.createElement('p');p.textContent=[d.symbol,d.recordedAt,d.actor,d.action,d.reason,d.reference,'Receipt SHA-256: '+d.receiptHash,'Decision: '+d.decisionId].join(' | ');audit.append(p);}
 document.getElementById('quarantine-confirm').checked=false;
 if(quarantineReview)document.getElementById('quarantine-evidence').textContent=JSON.stringify(quarantineReview,null,2);
}
document.getElementById('ingestion-milestone').addEventListener('change',()=>{quarantineReview=null;document.getElementById('quarantine-review').hidden=true;document.getElementById('quarantine-confirm').checked=false;});
document.getElementById('quarantine-approve').addEventListener('click',async()=>{
 if(running||!quarantineReview)return;
 const output=document.getElementById('result');
 if(!document.getElementById('quarantine-confirm').checked){output.textContent='Review and explicitly confirm dataset exclusion first.';return;}
 const reason=document.getElementById('quarantine-reason').value.trim(),reference=document.getElementById('quarantine-reference').value.trim(),listing=document.getElementById('quarantine-listing').value;
 if(reason.length<20||!reference){output.textContent='Provide the review explanation and SEC filing reference.';return;}
 running=true;
 try{
  const r=await fetch('/diagnostics/ingestion-quarantine',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quarantine',confirm:true,milestone:Number(document.getElementById('ingestion-milestone').value),id:quarantineReview.jobId,reviewHash:quarantineReview.reviewHash,reason,reference,...(listing?{priceListingStart:listing}:{})})});
  output.textContent=JSON.stringify({httpStatus:r.status,...await r.json()},null,2);
  if(r.ok){quarantineReview=null;document.getElementById('quarantine-review').hidden=true;document.getElementById('quarantine-confirm').checked=false;}
 }catch{output.textContent='Decision response interrupted. Read saved status before retrying. Do not restart the job.';}
 finally{running=false;}
});`;
