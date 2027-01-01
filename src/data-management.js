import { maintenanceStatus, lastCompletedSession, assessMaintenanceRecovery } from './maintenance-runtime.js';
import { ingestionSeriesCounts } from './ingestion-diagnostics.js';
import { milestoneFullManifest } from './ingestion-milestones.js';
import { ingestionOperator } from './ingestion-jobs.js';
import { catchupFlag, catchupPreview, CatchupWindowExceeded } from './maintenance-readiness.js';

// These routes run after the native diagnostics Access guard. SELECT-only;
// no provider requests, queue dispatch, policy approval or writes on page load.
export async function dataManagementStatus(env, request) {
  const url = new URL(request.url), symbol = url.searchParams.get('symbol');
  if (symbol && !milestoneFullManifest.assets.includes(symbol))
    return Response.json({ error: 'Choose a frozen security.' }, { status: 400 });
  const status = await maintenanceStatus(env, { symbol });
  if (status.state !== 'configured') return Response.json(status);
  const now=Date.now(), expectedSession=lastCompletedSession(now);
  const db = env.DB, read = sql => db.prepare(sql);
  const size = await read('SELECT 1 AS healthy').all();
  const raw = await read("SELECT payload FROM market_history_cache WHERE cache_key='fundamental-milestone-full-queue-v1:job'").first();
  const engine = raw ? JSON.parse(raw.payload) : null;
  const financial = new Set([...(engine?.reusedCompanies ?? []), ...(engine?.completedCompanies ?? [])]);
  const prices = new Set([...(engine?.reusedPrices ?? []), ...(engine?.completedPrices ?? [])]);
  const journal = (await read('SELECT state,count(*) count FROM maintenance_receipts GROUP BY state').all()).results;
  const totals = (await read('SELECT dataset,count(*) count FROM maintenance_heads GROUP BY dataset').all()).results;
  const jobs = (await read("SELECT r.id,r.kind,r.state,r.cursor,r.initial_used,r.retry_used,r.initial_ceiling,r.retry_ceiling,r.last_checkpoint,r.error_code,r.retry_not_before,json_array_length(r.plan_json,'$.units') total_units,json_extract(r.plan_json,'$.session') session,(SELECT min(observed_at) FROM maintenance_receipts a WHERE a.run_id=r.id) first_request_at FROM maintenance_runs r ORDER BY last_checkpoint DESC LIMIT 20").all()).results;
  for(const job of jobs)if(job.state==='blocked'){
    const run=await db.prepare('SELECT * FROM maintenance_runs WHERE id=?').bind(job.id).first();
    const unit=JSON.parse(run.plan_json).units[run.cursor];
    job.recovery={symbol:unit?.symbol,endpoint:unit?.endpoint,validationRule:run.error_code,...await assessMaintenanceRecovery(env,run)};job.recoveryAllowed=job.recovery.allowed;
  }
  const exceptions = (await read('SELECT e.run_id,e.symbol,e.dataset,e.rule,e.details,e.created_at,CASE WHEN r.version_hash IS NULL THEN 0 ELSE 1 END resolved FROM maintenance_exceptions e LEFT JOIN maintenance_resolutions r ON r.exception_run=e.run_id AND r.unit_key=e.unit_key AND r.symbol=e.symbol AND r.dataset=e.dataset ORDER BY e.created_at DESC LIMIT 100').all()).results.map(({details,...e}) => {
    const d = JSON.parse(details);
    return {...e, endpoint:d.endpoint, dates:d.dates ?? [], previousValidatedThrough:d.previousValidatedThrough??null, requestedThrough:d.requestedThrough??null, resolution:e.resolved ? 'Resolved with retained resolution record' : 'Held; stored response retained; review before recovery'};
  });
  const allExceptions = (await read('SELECT count(*) count FROM maintenance_exceptions').first()).count;
  const bandwidth=await read("SELECT count(*) measuredResponses,coalesce(sum(json_extract(details,'$.decodedBodyBytes')),0) decodedBodyBytes FROM maintenance_audit WHERE action='provider-response-bytes' AND at>"+(now-30*86400000)).first();
  let catchup;
  try {
    catchup=(await catchupPreview(env,expectedSession)).summary;
  } catch (error) {
    if (!(error instanceof CatchupWindowExceeded)) throw error;
    catchup={state:'blocked', reason:'catchup-window-exceeded', session:expectedSession,
      symbol:error.symbol, lastValidatedThrough:error.last, violations:[error.message],
      creationEnabled:false, withinProposedCeiling:false,
      authorizationEnabled:env.MAINTENANCE_CATCHUP_ENABLED===catchupFlag, providerRequests:0};
  }
  return Response.json({...status, jobs, exceptions, observedAt:new Date(now).toISOString(),
    expectedSession,catchup,bandwidth:{...bandwidth,scope:'Maintenance successful response bodies only; not total FMP account wire usage. Earlier receipts, other site traffic and ambiguous responses are unmetered.'},
    overview:{ health:'Database read succeeded', bytes:size.meta?.size_after ?? null, safeguardBytes:6000000000,
      frozen:{ state:engine?.state ?? 'unavailable', cutoff:engine?.priceCutoff, financial:financial.size,
        ...(engine ? ingestionSeriesCounts(engine,milestoneFullManifest.members) : {}),
        both:[...financial].filter(s=>prices.has(s)).length, target:milestoneFullManifest.members.length },
      quarantines:(engine?.quarantines ?? []).map(q=>({symbol:q.symbol,dataset:q.dataset,rule:q.rule,dates:q.dates ?? [],resolution:q.resolution ?? 'Unresolved; excluded from dependent research',source:q.source})),
      liveHeadCounts:totals, receipts:journal, maintenanceExceptionCount:allExceptions,
      eligibility:'Dataset coverage is not historical metric eligibility. Frozen research snapshots remain separate from current maintenance heads.' },
    symbols:milestoneFullManifest.members.map(m=>m.representative),
    limits:{...status.limits, maintenanceExceptionTotal:allExceptions}, providerRequests:0 }, {headers:{'Cache-Control':'no-store'}});
}

const cell = value => '"'+String(value ?? '').replaceAll('"','""').replace(/^[=+@\-\t\r]/,"'$&")+'"';
export function exceptionCsv(data) {
  const rows=[['Ticker','Dataset','Rule','Source / Endpoint','Dates','Resolution','Job','Previous Validated Through','Requested Through']];
  for(const q of data.overview.quarantines) rows.push([q.symbol,q.dataset,q.rule,q.source,(q.dates??[]).join(';'),q.resolution,'Frozen universe','','']);
  for(const q of data.exceptions) rows.push([q.symbol,q.dataset,q.rule,q.endpoint,(q.dates??[]).join(';'),q.resolution,q.run_id,q.previousValidatedThrough,q.requestedThrough]);
  return rows.map(r=>r.map(cell).join(',')).join('\r\n');
}
export async function dataManagementCsv(env, request) {
  if(new URL(request.url).searchParams.get('kind')==='reconciliation') {
    const r=await ingestionOperator(env,{action:'status',milestone:1011});
    if(!r.ok)return r;
    const data=await r.json(), rows=data.datasetReconciliation ?? [];
    const keys=[...new Set(rows.flatMap(Object.keys))];
    return csvReply([keys,...rows.map(r=>keys.map(k=>typeof r[k]==='object'?JSON.stringify(r[k]):r[k]))].map(r=>r.map(cell).join(',')).join('\r\n'),'dataset-reconciliation.csv');
  }
  const r=await dataManagementStatus(env,request);if(!r.ok)return r;
  const data=await r.json();if(!data.overview)return Response.json({error:'Status unavailable; no export created.'},{status:503});
  return csvReply(exceptionCsv(data),'dataset-exceptions.csv');
}
function csvReply(body,name){return new Response(body,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}

export const dataManagementPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Data Management | Market Analysis</title><link rel="stylesheet" href="/diagnostics/data-management.css"></head><body>
<header><a href="/">Market Analysis</a><span>Protected Administration</span></header><main>
<div class="title"><div><small>Research Infrastructure</small><h1>Data Management</h1></div><button id="read">Read Saved Status</button></div>
<p id="feedback" role="status" aria-live="polite">Read saved status to verify access, coverage and approved budgets. No work starts on page load.</p><a id="signin" href="/diagnostics/data-management" hidden>Reopen Protected Page To Sign In</a>
<nav><a href="/diagnostics/data-management/help">Operator Guide</a><a href="#overview">Overview</a><a href="#maintenance">Maintenance</a><a href="#usage">Provider Usage</a><a href="#jobs">Job History</a><a href="#freshness">Freshness</a><a href="#exceptions">Exceptions</a><a href="#advanced">Advanced</a></nav>
<section id="overview"><h2>Overview</h2><div id="cards" class="cards"><p>Database status has not been read.</p></div><p id="eligibility"></p></section>
<section id="maintenance"><h2>Maintenance And Updates</h2><p id="policy">Approved policy not yet verified.</p><div class="fields"><label>Dataset<select id="kind"><option value="prices">Adjusted Prices</option><option value="financial-detection">Financial Reporting Check</option><option value="financial-reconciliation">Five-Endpoint Financial Reconciliation</option><option value="metrics">Recalculate Stored Metrics (No FMP)</option><option value="profiles">Company Profiles</option></select></label><label>Companies (One To Three)<input id="companies" list="companies-list" placeholder="APH,CRM,MSFT" maxlength="40"><datalist id="companies-list"></datalist></label><label>Selected Job<select id="job"><option value="">Choose A Job</option></select></label></div>
<div class="actions"><button data-action="start" disabled>Refresh Selected Dataset</button><button data-action="enable" disabled>Enable Approved Policy</button><button data-action="disable" disabled>Disable Maintenance</button><button data-action="pause" disabled>Pause Selected Job</button><button data-action="resume" disabled>Resume Selected Job</button><button data-action="cancel" disabled>Cancel Selected Job</button></div><p>Manual operations use the saved policy and immutable monthly allocation. Disabling maintenance pauses running work. No automatic retry of operator actions.</p>
<h3>Scheduled Operations</h3><p id="scheduled">Schedule status not yet verified.</p><p>This dashboard cannot approve a new budget or turn a manual-only policy into recurring maintenance. Those changes require a separate reviewed authorization.</p></section>
<section id="catchup"><h2>Full-Universe Catch-Up</h2><p id="catchup-plan">Read saved status to prepare the current proposed plan. This starts no work.</p><label><input type="checkbox" id="bandwidth-confirm"> I have reviewed remaining FMP bandwidth and other account traffic for this separately approved catch-up.</label><button id="catchup-start" disabled>Start Approved Catch-Up</button><p>Creation remains disabled until separate catch-up authorization and runtime enablement. Its allocation is separate from the exhausted validation month. Recurring maintenance remains off. Duplicate creation returns the original job; use its pause/resume controls.</p></section>
<section id="usage"><h2>Provider Usage</h2><div id="budgets" class="scroll">Read saved allocations first.</div><details><summary>Proposed Configuration — Not Approved</summary><p>60,000 initial and 1,200 retry attempts per month remain a proposal. They are not the current approved allocation. Existing month ceilings cannot be reset or increased by this dashboard.</p></details></section>
<section id="jobs"><h2>Job History</h2><p>Completed means processing finished; held datasets may remain in Exceptions. First request and last checkpoint are stored timestamps; job creation time is not independently recorded.</p><div id="job-table" class="scroll"></div></section>
<section id="freshness"><h2>Data Freshness And Coverage</h2><label>Filter By Frozen Security<input id="filter" placeholder="APH" maxlength="12"></label><button id="filter-read">Read Company Freshness</button><p id="freshness-note">Current heads are separate from frozen research. A missing live head does not mean the frozen dataset is absent.</p><div id="freshness-table" class="scroll"></div></section>
<section id="exceptions"><h2>Exceptions</h2><p>Held and quarantined datasets remain excluded from dependent publication. Original observations are retained. Recovery may need separate approval and provider budget.</p><a href="/diagnostics/data-management.csv">Download Exceptions CSV</a> · <a href="/diagnostics/data-management.csv?kind=reconciliation">Download Full Dataset Reconciliation CSV</a><div id="exception-table" class="scroll"></div><label>Stored Price Revision Hold<select id="volume-hold"><option value="">Read Saved Exceptions First</option></select></label><button id="volume-resolve" disabled>Validate And Resolve Stored Volume Revision (No FMP)</button><p>Only complete checked responses with unchanged OHLC, valid volumes and verified security/session alignment can be resolved. Other price or identity conflicts remain held. Original vintages and frozen research are retained.</p></section>
<details id="advanced"><summary>Advanced Developer Diagnostics</summary><p>Existing probes, authentication tests, historical ingestion milestones and legacy controls remain available. Some legacy buttons make provider requests or write data; separate authorization is still required.</p><a href="/diagnostics">Open Infrastructure Checks</a> · <a href="/diagnostics/historical-ingestion">Historical Data Staging</a><details><summary>Raw Saved Status</summary><pre id="raw"></pre></details></details>
</main><script src="/diagnostics/data-management.js" defer></script></body></html>`;

export const dataManagementCss = `:root{font-family:'Albert Sans',Arial,sans-serif;color:#1f2b2f;background:#f7f5ed;font-size:14px}*{box-sizing:border-box}body{margin:0}header{background:#1f2b2f;color:#f0ead5;padding:18px 3%;display:flex;justify-content:space-between;border-bottom:3px solid #ded2ab}header a{font:24px Optima,Georgia,serif;color:inherit;text-decoration:none}header span,small{letter-spacing:.12em;font-size:11px}main{max-width:1450px;margin:auto;padding:24px}h1,h2,h3{font-family:Optima,Georgia,serif;font-weight:400}h1{font-size:30px;margin:5px 0 16px}h2{font-size:23px}h3{font-size:19px}.title,.actions,nav{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.title{justify-content:space-between}nav{padding:12px 0;border-bottom:1px solid #d4ccb1}a{color:#315f61}section,details#advanced{margin:24px 0;background:#fff;padding:20px;border:1px solid #d4ccb1;border-radius:4px}button,input,select{font:inherit;padding:7px 10px;min-height:36px;border:1px solid #a7aaa2;border-radius:3px;background:white;color:inherit;max-width:100%}button{cursor:pointer}button:disabled{opacity:.48;cursor:not-allowed}button:not(:disabled):hover{background:#e8e2cf}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #927942;outline-offset:2px}.fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:18px 0}label{display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:600}.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.card{padding:15px;background:#f2efdf;overflow-wrap:anywhere}.card strong{display:block;font-size:20px;margin-top:6px}.scroll{overflow-x:auto;max-width:100%}table{border-collapse:collapse;width:100%;font-size:12px}th{background:#1f2b2f;color:#f0ead5;text-align:left;white-space:nowrap}th,td{padding:10px;border-bottom:1px solid #deded4;vertical-align:top}tr:nth-child(even){background:#f7f5ed}td{max-width:260px;overflow-wrap:anywhere}progress{width:90px}#feedback{padding:13px;background:#e8e2cf;border-left:4px solid #88743d}#feedback[data-error=true]{border-color:#b44f45;background:#f8e8e4}p{line-height:1.55;color:#536064}summary{cursor:pointer;font-weight:600;padding:10px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:500px;overflow:auto}@media(max-width:760px){main{padding:14px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.fields{grid-template-columns:1fr}header span{display:none}section{padding:14px}.actions button{flex:1 1 45%}}`;
