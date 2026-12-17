import {exchangeDate} from './current-quote.js';
import {companyId} from './monitor-math.js';
import {sectorEtfs} from './sectors.js';
import {validDate} from './technical.js';

export const recoveryReferences=['^GSPC',...Object.values(sectorEtfs)];
export const recoveryPhases=['stocks','assemble','partition','sector-read','sector-calculate','publish'];

const select=(db,key)=>db.prepare('SELECT payload,fetched_at FROM market_history_cache WHERE cache_key=?').bind(key).first();
export function isRecoveryVintage(observedAt,cutoff,observedThrough){
 return Number.isFinite(observedAt)&&observedAt<=observedThrough&&exchangeDate(observedAt)<=cutoff;
}

export async function readRecoveryReference(db,symbol,cutoff,observedThrough){
 for(const suffix of ['reference-close:','history:']){
  const row=await select(db,'monitor-v1:'+suffix+symbol);
  if(!isRecoveryVintage(row?.fetched_at,cutoff,observedThrough))continue;
  const data=JSON.parse(row.payload);
  if(data.until!==cutoff||!Array.isArray(data.rows)||!data.rows.length)continue;
  const rows=data.rows.map(r=>({date:r[0],close:r[suffix==='history:'?4:1]}));
  if(rows.every((r,i)=>validDate(r.date)&&r.date<=cutoff&&r.close>0&&(!i||r.date>rows[i-1].date)))return rows;
 }
 return null;
}

export async function checkRecoveryStocks(db,members,quotes,cutoff,observedThrough,repairSymbol){
 const scope=members.filter(member=>member.symbol!==repairSymbol);
 if(scope.some(member=>!companyId(member)||!member.industry))return 'pinned_classification_unavailable';
 if(!scope.length)return null;
 const {results}=await db.prepare(
  "SELECT j.value AS symbol,h.fetched_at,json_extract(h.payload,'$.identity') AS identity,json_extract(h.payload,'$.until') AS cutoff,json_extract(h.payload,'$.rows[#-1][0]') AS last FROM json_each(?) j LEFT JOIN market_history_cache h ON h.cache_key='monitor-v1:history:'||j.value"
 ).bind(JSON.stringify(scope.map(member=>member.symbol))).all();
 const histories=new Map(results.map(history=>[history.symbol,history]));
 for(const member of scope){
  const history=histories.get(member.symbol);
  if(!validDate(history?.last)||!validDate(history.cutoff)||history.last>history.cutoff||history.identity!==companyId(member)||!isRecoveryVintage(history.fetched_at,cutoff,observedThrough)
   ||history.cutoff>cutoff||history.last>cutoff)return 'pinned_history_unavailable';
  if(history.cutoff!==cutoff&&!quotes[member.symbol])return 'pinned_quote_anchor_unavailable';
 }
 return null;
}

export function recoveryQuotesMatch(metadata,cutoff){
 return !!metadata?.quotes?.['^GSPC']&&Object.values(metadata.quotes).every(q=>
  Number.isFinite(q.timestamp)&&exchangeDate(q.timestamp*1000)===cutoff);
}

export function compatiblePinnedAppend(oldRows,rows,range,cutoff,calendar,quote){
 const byDate=new Map(rows.map(row=>[row[0],row]));
 const overlap=oldRows.filter(row=>row[0]>=range.from&&row[0]<cutoff);
 if(!overlap.length||!overlap.every(old=>old.every((value,i)=>byDate.get(old[0])?.[i]===value)))return false;
 const completed=calendar.filter(r=>r.date<cutoff);
 const lastOld=overlap.at(-1)[0];
 const incoming=rows.filter(r=>r[0]<cutoff&&r[0]>lastOld);
 const expected=completed.filter(r=>r.date>lastOld);
 const anchor=byDate.get(completed.at(-1)?.date);
 return incoming.length===expected.length&&incoming.every((r,i)=>{
  const [date,open,high,low,close,volume]=r;
  return date===expected[i].date&&[open,high,low,close].every(p=>Number.isFinite(p)&&p>0)
   &&high>=Math.max(open,low,close)&&low<=Math.min(open,high,close)&&Number.isFinite(volume)&&volume>=0;
 })&&!!anchor&&Number.isFinite(quote?.previousClose)&&Math.abs(anchor[4]-quote.previousClose)<=0.00500001;
}
