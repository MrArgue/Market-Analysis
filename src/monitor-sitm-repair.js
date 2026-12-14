import {validDate} from './technical.js';

export const sitmRepair={
 runId:'76401da0-ea28-43fe-baf0-a0d5dc62cfe9',
 checkpointId:'c1e6af4b-66fa-45c8-85ec-dd91374897c6',
 symbol:'SITM',cik:'1451809',session:'2026-12-14',
 listing:'2019-11-21',effective:'2026-12-04',firstAdjustedSession:'2026-12-07',
 retainedFrom:'2026-11-17',ratio:3,stop:'history_repair_requires_approval',
};
export const sitmRepairPrefix='monitor-v1:repair:'+sitmRepair.runId+':SITM:';
const day=86400000;
const date=t=>new Date(t).toISOString().slice(0,10);

export function sitmRepairRanges(){
 const ranges=[],end=Date.parse(sitmRepair.retainedFrom)-day;
 for(let n=Date.parse(sitmRepair.listing);n<=end;){
  const to=Math.min(n+1824*day,end);
  ranges.push({from:date(n),to:date(to)});n=to+day;
 }
 return ranges;
}
const check=(condition,rule)=>{if(!condition)throw new Error(rule);};
const priceTolerance=0.00500001;
const matchingPrice=(a,b)=>Math.abs(a-b)<=priceTolerance;
function validBar(row){
 const [d,o,h,l,c,v]=row;
 return validDate(d)&&[o,h,l,c].every(x=>Number.isFinite(x)&&x>0)
  &&h>=Math.max(o,l,c)&&l<=Math.min(o,h,c)&&Number.isSafeInteger(v)&&v>=0;
}
export function validateSitmReplacement({original,responses,benchmark,quote}){
 const {symbol,cik,session,listing,effective,firstAdjustedSession,retainedFrom,ratio}=sitmRepair;
 const ranges=sitmRepairRanges(),pending=original?.pending;
 check(original?.identity===cik&&pending?.runId===sitmRepair.runId&&pending.until===session
  &&pending.cursor===1&&pending.ranges?.length===1&&pending.ranges[0].from===retainedFrom
  &&pending.ranges[0].to===session,'sitm_retained_vintage');
 check(responses.length===ranges.length,'sitm_repair_partitions');
 const rows=responses.flatMap((raw,i)=>{
  check(Array.isArray(raw)&&raw.length>0,'sitm_empty_partition');
  return raw.map(r=>{
   check(r?.symbol===symbol&&r.date>=ranges[i].from&&r.date<=ranges[i].to,'sitm_repair_scope');
   return [r.date,r.open,r.high,r.low,r.close,r.volume];
  });
 }).concat(pending.rows).sort((a,b)=>a[0].localeCompare(b[0]));
 const byDate=new Map(rows.map(row=>[row[0],row]));
 const expected=benchmark.map(r=>r.date).filter(d=>d>=listing&&d<=session);
 check(expected[0]===listing&&expected.at(-1)===session&&new Set(expected).size===expected.length
  &&rows.length===expected.length&&byDate.size===rows.length
  &&rows.every((r,i)=>r[0]===expected[i]&&validBar(r)),'sitm_repair_calendar_or_ohlcv');

 // Compare every eligible old OHLC and share count, not only the recent overlap.
 // Retain the pre-listing IPO-price row in the original archive.
 const comparable=original.rows.filter(r=>r[0]>=listing&&r[0]<firstAdjustedSession);
 check(comparable.length>0&&comparable[0][0]===listing&&comparable.at(-1)[0]===original.until,'sitm_old_coverage');
 for(const old of comparable){
  const replacement=byDate.get(old[0]);
  check(replacement&&old.slice(1,5).every((p,i)=>Number.isFinite(p)&&matchingPrice(replacement[i+1],p/ratio)),'sitm_price_factor');
  check(Number.isSafeInteger(old[5])&&replacement[5]===old[5]*ratio,'sitm_volume_factor');
 }

 // Require price continuity over both the evidence splice and the effective split.
 // A large genuine move is a review stop too. Never smooth or modify prices.
 for(const seam of [retainedFrom,firstAdjustedSession]){
  const i=expected.indexOf(seam),before=rows[i-1],after=rows[i];
  check(i>0&&Math.abs(after[1]/before[4]-1)<0.30&&Math.abs(after[4]/before[4]-1)<0.30,'sitm_split_continuity');
 }
 check(expected[expected.indexOf(firstAdjustedSession)-1]===effective,'sitm_split_session_calendar');
 check(quote?.symbol===symbol&&Number.isFinite(quote.previousClose)
  &&matchingPrice(rows.at(-2)[4],quote.previousClose),'sitm_quote_basis');
 return {identity:cik,until:session,rows};
}
