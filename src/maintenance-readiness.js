import { fingerprint } from './maintenance-core.js';
import { milestoneFullManifest, hashManifest } from './ingestion-milestones.js';
import { returnHistoryKey } from './fundamental-return-basis.js';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
export const catchupFlag='approved-7012-141-v2';
export const catchupLimits=Object.freeze({prices:1012,financial:5000,profiles:1000,initial:7012,retries:141,total:7153});
const financialEndpoints=new Set(['income-statement','balance-sheet-statement','cash-flow-statement','key-metrics','earnings']);
export function catchupCounts(plan){
 const counts={prices:0,financial:0,profiles:0};
 for(const u of plan.units??[]){if(u.repairPartition||u.receiptRef)throw Error('Repairs and receipt substitution are outside this catch-up authorization');if(u.endpoint==='historical-price-eod/dividend-adjusted')counts.prices++;else if(financialEndpoints.has(u.endpoint))counts.financial++;else if(u.endpoint==='profile')counts.profiles++;else throw Error('Unapproved catch-up endpoint');}
 return {...counts,initial:plan.units.length,retries:plan.retryReserve,total:plan.units.length+plan.retryReserve};
}
export function catchupViolations(plan){
 let c;try{c=catchupCounts(plan);}catch(e){return [e.message];}
 const errors=Object.keys(catchupLimits).filter(k=>!Number.isSafeInteger(c[k])||c[k]<0||c[k]>catchupLimits[k]).map(k=>k+' exceeds approved '+catchupLimits[k]);
 if(plan.initial!==c.initial||plan.total!==c.total)errors.push('Plan accounting mismatch');
 return errors;
}
export async function verifyCatchupBinding(env,plan){
 const {id,...value}=plan;
 return env.MAINTENANCE_CATCHUP_ENABLED===catchupFlag&&env.MAINTENANCE_CATCHUP_PLAN_HASH===id&&await fingerprint(value)===id&&catchupViolations(plan).length===0;
}
const dateBefore=(date,days)=>new Date(Date.parse(date)-days*86400000).toISOString().slice(0,10);
export class CatchupWindowExceeded extends Error {
  constructor({symbol,last}) {
    super('Gap exceeds bounded one-year catch-up window');
    this.symbol=symbol;
    this.last=last;
  }
}
export function gapWindow({first,last,session,symbol}){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(first??'')||!/^\d{4}-\d{2}-\d{2}$/.test(last??'')||last>session)throw Error('Validated baseline dates required');
  const from=[dateBefore(session,14),dateBefore(last,7)].sort()[0];
  if(Date.parse(session)-Date.parse(from)>366*86400000)throw new CatchupWindowExceeded({symbol,last});
  return from<first?first:from;
}
export async function priceWindows(db,session){
  const prefix=returnHistoryKey('', 'total');
  const base=(await q(db,"SELECT substr(cache_key,?) symbol,json_extract(payload,'$.rows[0][0]') first,json_extract(payload,'$.rows[#-1][0]') last FROM market_history_cache WHERE cache_key>=? AND cache_key<?",prefix.length+1,prefix,prefix+'\uffff').all()).results;
  const heads=(await q(db,"SELECT h.symbol,coalesce(json_extract(v.payload,'$.lastObservation'),json_extract(v.payload,'$.accepted[#-1].date')) last FROM maintenance_heads h JOIN maintenance_versions v USING(symbol,dataset,version_hash) WHERE h.dataset='prices'").all()).results;
  const current=new Map(heads.map(r=>[r.symbol,r.last]));
  return new Map(base.map(r=>[r.symbol,{...r,last:current.get(r.symbol)??r.last}]));
}
export async function catchupPreview(env,session){
  const engineRow=await q(env.DB,"SELECT payload FROM market_history_cache WHERE cache_key='fundamental-milestone-full-queue-v1:job'").first();
  const e=engineRow&&JSON.parse(engineRow.payload);if(e?.state!=='ready')throw Error('Completed frozen universe required');
  const financial=new Set([...(e.reusedCompanies??[]),...(e.completedCompanies??[])]),prices=new Set([...(e.reusedPrices??[]),...(e.completedPrices??[])]);
  if([...financial].some(s=>!milestoneFullManifest.members.some(m=>m.representative===s))||[...prices].some(s=>!milestoneFullManifest.assets.includes(s)))throw Error('Unsafe frozen universe mapping');
  const active=(await q(env.DB,"SELECT DISTINCT e.symbol,e.dataset FROM maintenance_exceptions e WHERE NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key)").all()).results;
  const denied=(symbol,dataset)=>active.some(e=>e.symbol===symbol&&e.dataset===dataset);
  const members=milestoneFullManifest.members.filter(m=>financial.has(m.representative)&&!denied(m.representative,'financials'));
  const metadata=await priceWindows(env.DB,session),reuse=[],units=[],gaps=[];
  for(const symbol of [...prices].sort((a,b)=>a==='SPY'?-1:b==='SPY'?1:a.localeCompare(b))){
    if(denied(symbol,'prices'))continue;
    const m=metadata.get(symbol);if(!m)throw Error('Missing validated price metadata');
    if(m.last===session){reuse.push(symbol);continue;}
    const from=gapWindow({...m,session});
    units.push({symbol,endpoint:'historical-price-eod/dividend-adjusted',params:{symbol,from,to:session}});gaps.push({symbol,last:m.last,from,to:session});
  }
  for(const m of members)for(const endpoint of ['income-statement','balance-sheet-statement','cash-flow-statement','key-metrics','earnings'])units.push({symbol:m.representative,companyId:m.companyId,sector:m.sector,endpoint,params:{symbol:m.representative,limit:8,...(endpoint==='earnings'?{}:{period:'quarter'})}});
  for(const m of members)units.push({symbol:m.representative,companyId:m.companyId,sector:m.sector,endpoint:'profile',params:{symbol:m.representative}});
  const initial=units.length,financialRequests=members.length*5,profileRequests=members.length;
  const plan={kind:'catch-up',session,manifestHash:await hashManifest(milestoneFullManifest),units,initial,retryReserve:141,total:initial+141,executionEnabled:false,reusedPrices:reuse,authorization:{version:catchupFlag,limits:catchupLimits,counts:{prices:initial-financialRequests-profileRequests,financial:financialRequests,profiles:profileRequests}}};
  plan.id=await fingerprint(plan);
  const violations=catchupViolations(plan),bound=await verifyCatchupBinding(env,plan);
  const existing=await q(env.DB,"SELECT id FROM maintenance_runs WHERE schedule_key='catch-up:full-universe-maintenance-v1'").first();
  return {plan,summary:{planHash:plan.id,session,companies:members.length,eligiblePriceSeries:[...prices].filter(s=>!denied(s,'prices')).length,reusedPrices:reuse,priceRequests:initial-financialRequests-profileRequests,financialRequests,profileRequests,calendarRequests:0,initial,retries:141,total:initial+141,withinProposedCeiling:violations.length===0,approved:bound,creationEnabled:bound&&!existing,existingJobId:existing?.id??null,authorizationEnabled:env.MAINTENANCE_CATCHUP_ENABLED===catchupFlag,violations,gaps,exclusions:active,providerRequests:0}};
}
