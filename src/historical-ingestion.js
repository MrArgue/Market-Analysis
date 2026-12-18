// Shared historical engine. All provider requests come from an approved manifest.
import {isolationStop} from './automatic-quarantine.js';
import {validDate} from './technical.js';
export const historicalGate='HISTORICAL_INGESTION_ENABLED';
export const bulkGate='HISTORICAL_BULK_INGESTION_ENABLED';
export const rawHash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export const historicalPlanHash=plan=>rawHash(new TextEncoder().encode(canonical(plan)));
export class HistoricalStop extends Error {constructor(code){super(code);this.code=code;}}
const stop=code=>{throw new HistoricalStop(code);};
const endpointKinds={'income-statement':'financial','balance-sheet-statement':'financial','cash-flow-statement':'financial','key-metrics':'financial','earnings':'financial','profile':'identity','historical-price-eod/dividend-adjusted':'prices'};
export function validateHistoricalPlan(plan){
 if(plan?.schema!=='historical-ingestion-plan-v1'||!/^historical-[a-z0-9-]+$/.test(plan.id??'')||!Array.isArray(plan.identities)||!Array.isArray(plan.units)||plan.units.length>3000||!Number.isInteger(plan.initialCeiling)||plan.initialCeiling<0||!Number.isInteger(plan.retryCeiling)||plan.retryCeiling<0||plan.maxDatabaseBytes!==6000000000||!Number.isInteger(plan.retentionReserveBytes)||plan.retentionReserveBytes<1)stop('invalid_frozen_plan');
 const ids=new Map(),units=new Set();
 for(const i of plan.identities){if(!/^issuer:[a-zA-Z0-9:_-]+$/.test(i.issuerId??'')||!/^security:[a-zA-Z0-9:_-]+$/.test(i.securityId??'')||ids.has(i.securityId)||!/^\d+$/.test(i.cik??'')||!Array.isArray(i.tickers)||!i.tickers.length)stop('unsafe_identity_mapping');
  const sorted=[...i.tickers].sort((a,b)=>a.from.localeCompare(b.from));for(let n=0;n<sorted.length;n++){const t=sorted[n];if(!/^[A-Z0-9.^-]{1,16}$/.test(t.symbol??'')||!validDate(t.from)||!validDate(t.to)||t.from>t.to||!t.evidenceHash||n&&sorted[n-1].to>=t.from)stop('unsafe_dated_ticker_mapping');}ids.set(i.securityId,i);}
 for(const u of plan.units){if(!u.key||units.has(u.key)||!ids.has(u.securityId)||!endpointKinds[u.endpoint]||!['reuse','retrieve'].includes(u.mode)||u.dataset!==endpointKinds[u.endpoint])stop('invalid_frozen_unit');units.add(u.key);
  const identity=ids.get(u.securityId);if(!identity.tickers.some(t=>t.symbol===u.params?.symbol))stop('unsafe_identity_mapping');
  const allowed=u.dataset==='prices'?['symbol','from','to']:u.endpoint==='profile'?['symbol']:['symbol','period','limit'];if(Object.keys(u.params).some(k=>!allowed.includes(k))||u.params.period!==undefined&&u.params.period!=='quarter'||u.params.limit!==undefined&&(!Number.isInteger(u.params.limit)||u.params.limit<1||u.params.limit>120))stop('unreviewed_endpoint_parameters');
  if(u.mode==='reuse'&&(!u.evidenceKey||!u.evidenceHash))stop('unhashed_reuse');
  if(u.dataset==='prices'&&(!validDate(u.params.from)||!validDate(u.params.to)||u.params.from>u.params.to||!identity.tickers.some(t=>t.symbol===u.params.symbol&&t.from<=u.params.from&&t.to>=u.params.to)))stop('price_window_outside_listing_mapping');
  if(u.mode==='retrieve'&&!identity.mappingReviewed)stop('unreviewed_identity_retrieval');
 }
 if(plan.units.filter(u=>u.mode==='retrieve').length>plan.initialCeiling)stop('initial_budget_mismatch');return plan;
}
// No alias acceptance, filtering of financial records, price repair or ticker fallback.
export function classifyHistoricalDataset(unit,identity,rows,{bulk=false}={}){
 if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object'||r.symbol&&r.symbol!==unit.params.symbol))stop('unsafe_provider_routing');
 if(!rows.length)return {rule:'empty_dataset',dates:[],reportedCompanyIds:[]};
 const ids=[...new Set(rows.map(r=>r.cik).filter(v=>v!==undefined&&v!==null&&String(v).trim()).map(v=>String(v).replace(/^0+/,'')))];
 const foreign=ids.filter(v=>v!==identity.cik.replace(/^0+/,''));
 if(foreign.length){
  const rule=ids.length>1?'mixed_reporting_entities':bulk&&!ids[0]?'missing_issuer_identifier':'issuer_identifier_conflict';
  return {rule,dates:rows.filter(r=>foreign.includes(String(r.cik).replace(/^0+/,''))).map(r=>r.date).filter(Boolean),reportedCompanyIds:bulk?foreign.filter(Boolean):foreign};
 }
 if(unit.dataset==='prices'){
  if(unit.mode==='retrieve'&&rows.some(r=>r.symbol!==unit.params.symbol))stop('unsafe_provider_routing');
  const seen=new Set(),invalid=[];
  for(const r of rows){const values=[r.adjOpen,r.adjHigh,r.adjLow,r.adjClose];if(!validDate(r.date)||r.date<unit.params.from||r.date>unit.params.to||seen.has(r.date)||!values.every(v=>Number.isFinite(v)&&v>0)||r.adjHigh<Math.max(r.adjOpen,r.adjLow,r.adjClose)||r.adjLow>Math.min(r.adjOpen,r.adjHigh,r.adjClose)||!Number.isFinite(r.volume)||r.volume<0)invalid.push(r.date??'invalid-date');seen.add(r.date);}
  if(invalid.length)return {rule:'invalid_adjusted_price_observation',dates:invalid,reportedCompanyIds:[]};
 }
 if(unit.dataset==='financial'&&unit.endpoint!=='earnings'&&rows.some(r=>!validDate(r.date)||!/^Q[1-4]$/.test(r.period??'')))return {rule:'invalid_quarterly_financial_structure',dates:rows.filter(r=>!validDate(r.date)||!/^Q[1-4]$/.test(r.period??'')).map(r=>r.date??'invalid-date'),reportedCompanyIds:[]};
 return null;
}

// Older checkpoints already record the rule and the cursor. The approved
// manifest tells us whether that evidence came from a retrieval or a reuse.
function isUnavailable(plan,issue){
 return issue.rule==='empty_dataset'&&plan.units[issue.workCursor]?.mode==='retrieve';
}

function bulkExceptionStop(plan,exceptions,candidate){
 if(!isUnavailable(plan,candidate)){
  // Keep the existing integrity ceiling and repeated foreign-id circuit breaker.
  const byIssuer=issue=>({...issue,symbol:issue.issuerId,
   reportedCompanyIds:issue.reportedCompanyIds?.filter(Boolean)});
  const integrity=exceptions.filter(issue=>!isUnavailable(plan,issue)).map(byIssuer);
  return isolationStop(integrity,byIssuer(candidate),candidate.jobId,candidate.workCursor,plan.identities.length);
 }

 // A dated, checked 200 with an empty array is a coverage gap. Pause for
 // correlated gaps across issuers, including a single endpoint going dark.
 const recent=exceptions.filter(issue=>issue.jobId===candidate.jobId&&
  issue.workCursor>=candidate.workCursor-39&&isUnavailable(plan,issue));
 const issuersByEndpoint=new Map(),endpointsByIssuer=new Map();
 for(const {issuerId,endpoint} of [...recent,candidate]){
  if(!issuersByEndpoint.has(endpoint))issuersByEndpoint.set(endpoint,new Set());
  if(!endpointsByIssuer.has(issuerId))endpointsByIssuer.set(issuerId,new Set());
  issuersByEndpoint.get(endpoint).add(issuerId);
  endpointsByIssuer.get(issuerId).add(endpoint);
 }
 return [...issuersByEndpoint.values()].some(issuers=>issuers.size>=5)||
  [...endpointsByIssuer.values()].filter(endpoints=>endpoints.size>=2).length>=4;
}
// Runtime must bind these to existing queue guard, immutable request receipts,
// D1 atomic CAS checkpoint+outbox, raw retention and storage accounting.
// This engine never calls fetch itself, creates jobs, or approves a budget.
export function createHistoricalUnitEngine(plan,runtime){
 validateHistoricalPlan(plan);
 const bulk=plan.id.startsWith('historical-bulk-');
 for(const name of ['guard','loadCheckpoint','commitCheckpoint','readEvidence','requestUnit','retainEvidence','stageDataset','physicalBytes'])if(typeof runtime[name]!=='function')stop('missing_durable_runtime_binding');
 return async function step(env,jobId,sequence){
  const enabled=bulk?env[bulkGate]==='approved-manifests-v1':env[historicalGate]==='approved-plan-v1';
  if(!enabled)stop('historical_ingestion_disabled');
  await runtime.guard('request');const state=await runtime.loadCheckpoint(jobId);const hash=await historicalPlanHash(plan);
  if(!state||state.planHash!==hash||state.jobId!==jobId)stop('checkpoint_identity_conflict');
  if(state.sequence===sequence+1)return {duplicate:true,providerRequests:0};
  if(state.sequence!==sequence||state.cursor!==sequence)stop('checkpoint_conflict');
  if(!['queued','running','paused'].includes(state.state))stop('operator_stopped');
  const bytes=await runtime.physicalBytes();if(!Number.isFinite(bytes)||bytes+plan.retentionReserveBytes>=plan.maxDatabaseBytes)stop('storage_safeguard');
  const unit=plan.units[state.cursor];if(!unit)return {ready:state.state==='ready',providerRequests:0};
  const identity=plan.identities.find(i=>i.securityId===unit.securityId);
  const priorBlock=(state.exceptions??[]).find(e=>e.securityId===unit.securityId&&e.dataset===unit.dataset&&
   (!bulk||e.endpoint===unit.endpoint||['issuer_identifier_conflict','mixed_reporting_entities','missing_issuer_identifier'].includes(e.rule)));
  if(priorBlock){await runtime.commitCheckpoint(state,{...state,cursor:state.cursor+1,sequence:sequence+1,state:state.cursor+1===plan.units.length?'ready':'queued',skipped:[...(state.skipped??[]),{key:unit.key,endpoint:unit.endpoint,reason:priorBlock.rule,retrievalRequired:unit.mode==='retrieve'}]});return {skipped:true,providerRequests:0};}
  let evidence=await runtime.readEvidence(unit.evidenceKey??(bulk?null:unit.key),unit),providerRequests=0;
  if(!evidence){if(unit.mode==='reuse')stop('missing_reuse_evidence');
   // requestUnit must debit before transmission and replay settled receipts. A
   // reserved/uncertain receipt blocks, never silently retries or refunds.
   evidence=await runtime.requestUnit(unit.key,{...unit,issuerId:identity.issuerId,expectedCik:identity.cik});providerRequests=evidence.providerRequests??0;
  }
  if(!evidence.complete||!(evidence.bytes instanceof Uint8Array))stop('incomplete_saved_response');
  const actualHash=await rawHash(evidence.bytes);if(actualHash!==evidence.sha256||unit.mode==='reuse'&&actualHash!==unit.evidenceHash)stop('source_hash_mismatch');
  await runtime.retainEvidence(unit,evidence); // immutable original bytes, before parsing/validation
  if(evidence.http!==200)stop([401,402,403].includes(evidence.http)?'provider_access_denied':evidence.http===429?'provider_rate_hold':'provider_http_failure');
  let rows;try{rows=JSON.parse(new TextDecoder().decode(evidence.bytes));}catch{stop('unclassified_provider_format');}
  let issue=classifyHistoricalDataset(unit,identity,rows,{bulk});
  if(!issue&&unit.coverage&&!rows.some(row=>validDate(row.date)&&row.date>=unit.coverage.from&&row.date<=unit.coverage.to))
   issue={rule:'missing_reviewed_financial_window',dates:[],reportedCompanyIds:[]};const exceptions=[...(state.exceptions??[])];
  if(issue){const candidate={...issue,symbol:unit.params.symbol,securityId:identity.securityId,issuerId:identity.issuerId,dataset:unit.dataset,endpoint:unit.endpoint,evidenceHash:actualHash,jobId,workCursor:state.cursor,resolution:'unresolved; rejected; original retained',retrievalRequired:false};
   if(bulk&&isUnavailable(plan,candidate))candidate.resolution='unavailable; original retained';
   const systemic=bulk?bulkExceptionStop(plan,exceptions,candidate):
    isolationStop(exceptions,candidate,jobId,state.cursor,plan.identities.length);
   if(systemic)stop('systemic_dataset_failure_cluster');
   exceptions.push(candidate);
  }else{
   // Independent eligibility: staging never grants research publication.
   await runtime.stageDataset(unit,identity,{rows,coverage:unit.coverage,evidenceHash:actualHash,status:'validated-structure',technicalEligible:false,fundamentalEligible:false,terminalDependency:identity.terminalDependency??'unresolved',membershipStatus:identity.membershipStatus??'unresolved',membershipVerified:identity.membershipVerified===true});
  }
  await runtime.guard('commit');await runtime.commitCheckpoint(state,{...state,cursor:state.cursor+1,sequence:sequence+1,state:state.cursor+1===plan.units.length?'ready':'queued',exceptions,lastUnit:unit.key});
  return {quarantined:!!issue,providerRequests,ready:state.cursor+1===plan.units.length};
 };
}
