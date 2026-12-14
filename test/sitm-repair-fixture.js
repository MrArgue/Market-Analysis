import {sitmRepair,sitmRepairRanges} from '../src/monitor-sitm-repair.js';

export function sitmFixture(){
 const benchmark=[];
 for(let d=Date.parse(sitmRepair.listing);d<=Date.parse(sitmRepair.session);d+=86400000){
  const t=new Date(d);
  if(t.getUTCDay()>0&&t.getUTCDay()<6)benchmark.push({date:t.toISOString().slice(0,10),close:100+benchmark.length/10});
 }
 const ranges=sitmRepairRanges();
 const bars=benchmark.map(({date},i)=>{
  const price=30+i/100, v=100+i;
  return [date,price,price+1,price-1,price,v*(date<sitmRepair.firstAdjustedSession?3:1)];
 });
 const original={
  identity:sitmRepair.cik,until:'2026-11-27',
  rows:[['2019-11-20',13,13,13,13,100],...bars.filter(r=>r[0]<='2026-11-27').map(([d,o,h,l,c,v])=>[d,o*3,h*3,l*3,c*3,v/3])],
  pending:{runId:sitmRepair.runId,until:sitmRepair.session,cursor:1,ranges:[{from:sitmRepair.retainedFrom,to:sitmRepair.session}],rows:bars.filter(r=>r[0]>=sitmRepair.retainedFrom)},
 };
 const responses=ranges.map(({from,to})=>bars.filter(r=>r[0]>=from&&r[0]<=to).map(([date,open,high,low,close,volume])=>({symbol:'SITM',date,open,high,low,close,volume})));
 const price=bars.at(-1)[4],previousClose=bars.at(-2)[4];
 const quote={symbol:'SITM',price,previousClose,volume:2000,timestamp:Date.parse('2026-12-14T19:36:00Z')/1000};
 return {benchmark,original,responses,bars,quote};
}
