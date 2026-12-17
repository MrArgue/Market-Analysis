import {recoveryReferences} from '../src/monitor-recovery.js';
import {sitmRepair,sitmRepairPrefix,sitmRepairRanges} from '../src/monitor-sitm-repair.js';
import {sitmFixture} from './sitm-repair-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {calculate} from '../src/technical.js';
import {holdingsUrl} from '../src/iwb-universe.js';
import {prepareStock,liveTechnicals,aggregateMonitor,technicalColumns} from '../src/monitor-math.js';
import {handleMonitorStep as handleMonitor,handleMonitor as publicMonitor,consumeMonitor,packHistory,unpackHistory} from '../src/monitor-data.js';
import {monitorOperator,monitorMembershipHash,readMonitorRun,repairMonitorDispatch} from '../src/monitor-budget.js';
const now=Date.parse('2026-10-28T18:00:00Z');
function rows(from='2015-10-28',to='2026-10-28'){
 const result=[];for(let t=Date.parse(from+'T12:00:00Z'),i=0;t<=Date.parse(to+'T12:00:00Z');t+=86400000){const date=new Date(t);if([0,6].includes(date.getUTCDay()))continue;const close=100+i*.02+Math.sin(i/17)*3;result.push({date:date.toISOString().slice(0,10),open:close,high:close+1,low:close-1,close,volume:1000+i});i++;}return result;
}
test('prepared intraday technicals match full chart calculation without inserting the current bar twice',()=>{
 const history=rows(),sector=history.map((r,i)=>({...r,close:100+i*.01})),market=history.map((r,i)=>({...r,close:100+i*.015})),date='2026-10-28',last=history.at(-1),previous=history.at(-2),q={price:last.close,previousClose:previous.close,volume:last.volume};
 const state=prepareStock(history,sector,market,date),live=liveTechnicals(state,q,{price:sector.at(-1).close},{price:market.at(-1).close}),chart=calculate(history,sector,market).rows.at(-1);
 assert.equal(live.values.score,chart.score);assert.ok(Math.abs(live.percentile-chart.percentile)<1e-9);assert.equal(live.values.overbought,Number(chart.signal==='overbought'));assert.equal(live.values.oversold,Number(chart.signal==='oversold'));assert.equal(state.distances.length,2511);assert.ok(Number.isFinite(state.sums.sectorRatio200));assert.equal(live.values.above100,Number(last.close>((99*state.prices[100].meanPrior+last.close)/100)));
 assert.deepEqual(liveTechnicals(state,q,{price:sector.at(-1).close},{price:market.at(-1).close}),live);assert.equal(state.previousClose,previous.close);
});
test('missing volume suppresses score but preserves independent closing-price and percentile indicators',()=>{
 const history=rows();history[10].volume=null;const state=prepareStock(history,history,history,'2026-10-28'),q={price:110,previousClose:history.at(-2).close,volume:1000};const live=liveTechnicals(state,q,{price:110},{price:110});assert.equal(live.values.score,null);assert.equal(live.percentile,50);assert.ok(Number.isFinite(live.values.above50));
});
test('missing recent sessions and price-basis mismatch cannot create false long-window technicals',()=>{
 const history=rows();history.splice(-3,1);const calendar=rows(),state=prepareStock(history,calendar,calendar,'2026-10-28'),q={price:110,previousClose:calendar.at(-2).close,volume:1000};const live=liveTechnicals(state,q,{price:110},{price:110});assert.equal(live.values.score,null);assert.equal(live.values.above100,null);assert.equal(live.values.high252,null);assert.equal(live.values.advancing,0);
 const split=liveTechnicals(state,{...q,previousClose:q.previousClose/2},{price:110},{price:110});assert.equal(split.percentile,null);assert.equal(split.values.advancing,1);
});
test('closing highs compare prior N closes including ties; unchanged quotes are neither advance nor decline',()=>{
 const history=rows().map(r=>({...r,close:100})),state=prepareStock(history,history,history,'2026-10-28'),live=liveTechnicals(state,{price:100,previousClose:100,volume:0},{price:100},{price:100});
 assert.equal(live.values.high20,1);assert.equal(live.values.low20,1);assert.equal(live.values.high252,1);assert.equal(live.values.advancing,0);assert.equal(live.values.declining,0);assert.equal(live.values.above50,0);
});
test('sector breadth averages company votes directly; multiple classes split one vote and missing metrics have their own denominator',()=>{
 const make=(symbol,cik,industry,score)=>({symbol,cik,name:symbol,sector:'Information Technology',industry,marketValue:100,holdingPrice:10,price:10,bases:Object.fromEntries(['day','five','mtd','fourWeeks','threeMonths','ytd','year'].map(k=>[k,10])),technical:{score,strong:score===6?1:0,weak:0}});
 const records=[make('A','1','Large',6),make('B','1','Large',0),make('C','2','Small',6)],members=records.map(r=>({...r}));records[1].technical.weak=null;
 const result=aggregateMonitor(records,members,{},rows(),'2026-10-28','iwb'),sector=result.groups[0];assert.equal(sector.technical.score,4.5);assert.equal(sector.technical.strong,75);assert.equal(sector.technicalCoverage.weak.included,2);assert.equal(result.overall.technical.score,4.5);assert.equal(sector.returns.day,0);
});
test('stored compact OHLCV roundtrips without losing fields',()=>{const r=rows().slice(0,3);assert.deepEqual(unpackHistory(packHistory(r)),r);});

test('group percentiles average companies directly, sharing one vote across classes and excluding missing values',()=>{
 const make=(symbol,cik,industry,percentile)=>({symbol,cik,industry,percentile,name:symbol,sector:'Industrials',technical:{},bases:{}});
 const records=[make('A','1','One',10),make('B','1','One',30),make('C','2','Two',80),make('D','3','Two',null)];
 const result=aggregateMonitor(records,records,{},rows(),'2026-10-28','iwb');
 assert.equal(result.groups[0].technical.percentile,50);
 assert.equal(result.groups[0].industries[0].technical.percentile,20);
 assert.equal(result.overall.technical.percentile,50);
 assert.deepEqual(result.overall.technicalCoverage.percentile,{included:2,total:3});
});
function setup(n=3){
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE market_history_cache(cache_key TEXT PRIMARY KEY,payload TEXT NOT NULL,fetched_at INTEGER NOT NULL)');let queries=0,time=now;
 const calls=[],history=rows('2023-01-01','2026-12-31'),members=Array.from({length:n},(_,i)=>({symbol:'T'+i,name:'Company '+i,cik:String(i+1),sector:'Information Technology',industry:'Software',marketValue:100000,holdingPrice:100}));
 const env={FMP_API_KEY:'private-secret',DB:{prepare(sql){queries++;const statement=db.prepare(sql);return{bind(...args){return{first:async()=>statement.get(...args)||null,all:async()=>({results:statement.all(...args)}),run:async()=>({...statement.run(...args),meta:{size_after:1000000}})}}};}}};
 const seed=(key,data)=>db.prepare('INSERT OR REPLACE INTO market_history_cache VALUES(?,?,?)').run(key,JSON.stringify(data),time);
 seed('monitor-v1:members:iwb:2026-10',{members,holdingsAsOf:'2026-10-27',issues:[]});
 const fetcher=async input=>{
  const url=new URL(input);calls.push({path:url.pathname,symbol:url.searchParams.get('symbol'),from:url.searchParams.get('from'),to:url.searchParams.get('to')});
  if(url.pathname.endsWith('/batch-quote'))return Response.json(url.searchParams.get('symbols').split(',').filter(s=>s!=='^GSPC').map(symbol=>({symbol,price:130,previousClose:history.findLast(r=>r.date<new Date(time).toISOString().slice(0,10))?.close||120,volume:5000,marketCap:100000,timestamp:time/1000})));
  if(url.pathname.endsWith('/quote'))return Response.json([{symbol:'^GSPC',price:130,previousClose:129,timestamp:time/1000}]);
  if(url.pathname.endsWith('/sp500-constituent'))return Response.json(Array.from({length:503},(_,i)=>({symbol:'T'+i,name:'Company '+i,cik:String(i+1),sector:'Technology',subSector:'Software'})));
  if(url.pathname.endsWith('/profile'))return Response.json([{symbol:url.searchParams.get('symbol'),cik:'9999',sector:'Technology',industry:'Software'}]);
  return Response.json(history.filter(r=>r.date>=url.searchParams.get('from')&&r.date<=url.searchParams.get('to')));
 };
 const request=(body,universe='iwb')=>new Request('https://example.com/api/monitor?universe='+universe,body?{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
 const invoke=async(body,fetchImpl=fetcher)=>{queries=0;const response=await handleMonitor(request(body),env,fetchImpl,time);assert.ok(queries<150,'Paid-plan batch D1 operations <150, actual '+queries);return{status:response.status,data:await response.json()};};
 async function run(fetchImpl=fetcher){let r=await invoke({action:'start'},fetchImpl),steps=0;while(r.data.state==='loading'){if(r.data.retryAfter)time+=r.data.retryAfter*1000;r=await invoke({action:'step',id:r.data.id},fetchImpl);assert.ok(++steps<10000);if(r.status>=400)throw new Error(JSON.stringify(r));}return r;}
 return{db,env,calls,history,members,seed,fetcher,request,invoke,run,setTime(t){time=t;},get time(){return time;},close(){db.close();}};
}
test('resumable build retains OHLCV, handles omitted index quote, publishes both views and performs no calls on GET',async()=>{
 const s=setup();try{const r=await s.run();assert.equal(r.status,200);assert.equal(r.data.state,'ready');assert.equal(r.data.groups[0].industries[0].stocks.length,3);assert.ok(s.calls.some(c=>c.path.endsWith('/quote')));assert.equal(s.calls.filter(c=>c.path.endsWith('/historical-price-eod/full')).length,45);
  const raw=JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get('monitor-v1:history:T0').payload);assert.equal(raw.rows[0].length,6);assert.equal(raw.pending,undefined);
  const count=s.calls.length,report=await s.invoke();assert.equal(report.data.state,'ready');assert.equal(s.calls.length,count);assert.ok(!JSON.stringify(report).includes('private-secret'));
  assert.equal(s.db.prepare("SELECT count(*) AS n FROM market_history_cache WHERE cache_key LIKE 'monitor-v1:records:%'").get().n,0);
 }finally{s.close();}
});
test('same-day refresh reuses prepared states and histories; toggling views needs no API work',async()=>{
 const s=setup();try{await s.run();const count=s.calls.length;s.setTime(now+61000);const report=await s.run(),added=s.calls.slice(count);assert.equal(report.data.state,'ready');assert.ok(added.some(c=>c.path.endsWith('/batch-quote')));assert.equal(added.filter(c=>c.path.endsWith('/historical-price-eod/full')).length,0);}finally{s.close();}
});
test('new session appends recent history rather than downloading eleven years again',async()=>{
 const s=setup();try{await s.run();const count=s.calls.length;s.setTime(Date.parse('2026-10-29T18:00:00Z'));await s.run();const added=s.calls.slice(count).filter(c=>c.path.endsWith('/historical-price-eod/full'));assert.equal(added.length,15);assert.ok(added.every(c=>c.from>='2026-10-01'));}finally{s.close();}
});
test('429 Retry-After pauses without losing checkpoint or exposing provider data',async()=>{
 const s=setup();try{let once=true;const fetcher=async url=>{if(once){once=false;return new Response('private-secret',{status:429,headers:{'Retry-After':'17'}});}return s.fetcher(url);};let r=await s.invoke({action:'start'});r=await s.invoke({action:'step',id:r.data.id},fetcher);assert.equal(r.data.retryAfter,17);s.setTime(s.time+18000);r=await s.run(fetcher);assert.equal(r.data.state,'ready');assert.ok(!JSON.stringify(r).includes('private-secret'));}finally{s.close();}
});
test('shared rolling budget blocks the 551st call in any 60-second window and resumes after expiry',async()=>{
 const s=setup();try{s.seed('monitor-v1:provider-budget',Array(550).fill(now));let r=await s.invoke({action:'start'});r=await s.invoke({action:'step',id:r.data.id});assert.equal(r.data.retryAfter,10);assert.equal(s.calls.length,0);s.setTime(now+61000);r=await s.run();assert.equal(r.data.state,'ready');}finally{s.close();}
});
test('concurrent tabs share a job lease; bad origins/universes cannot fetch',async()=>{
 const s=setup();try{const replies=await Promise.all([handleMonitor(s.request({action:'start'}),s.env,s.fetcher,now),handleMonitor(s.request({action:'start'}),s.env,s.fetcher,now)]);assert.ok(replies.every(r=>r.status===200));assert.equal((await replies[1].json()).state,'loading');
  const count=s.calls.length;const bad=new Request('https://example.com/api/monitor?universe=other',{method:'POST',body:'{}'});assert.equal((await handleMonitor(bad,s.env,s.fetcher,now)).status,400);assert.equal(s.calls.length,count);
 }finally{s.close();}
});
test('monthly membership refresh keeps healthy symbol histories and only appends recent dates',async()=>{
 const s=setup();try{await s.run();const count=s.calls.length;s.setTime(Date.parse('2026-11-02T18:00:00Z'));s.seed('monitor-v1:members:iwb:2026-11',{members:s.members,holdingsAsOf:'2026-10-30',issues:[]});await s.run();const added=s.calls.slice(count).filter(c=>c.path.endsWith('/historical-price-eod/full'));assert.equal(added.length,15);assert.ok(added.every(c=>c.from>='2026-10-01'));}finally{s.close();}
});
test('new issuer market-weight export completes the December membership step and retains the saved report',async()=>{
 const s=setup();
 try{
  const reportKey='monitor-v1:report-50-100-extreme200:iwb';
  const oldReport={state:'ready',asOf:'2026-11-27',status:'Saved report',groups:[]};
  s.setTime(Date.parse('2026-11-29T17:00:00Z'));
  s.seed(reportKey,oldReport);
  s.setTime(Date.parse('2026-12-13T17:57:57Z'));
  const issuerRows=Array.from({length:1000},(_,i)=>'T'+i+',Company '+i+',Information Technology,Equity,1000,United States,USD,10,.2,'+(i===0?'-':'.1'));
  const headers='Ticker,Name,Sector,Asset Class,Market Value,Location,Currency,Price,Notional Weight,Market Weight';
  const csv=['iShares Russell 1000 ETF','Fund Holdings as of,"Dec 10, 2026"',headers,...issuerRows].join('\r\n');
  let issuerCalls=0;
  const fetcher=async url=>{
   if(String(url)!==holdingsUrl)return s.fetcher(url);
   issuerCalls++;
   return new Response(csv);
  };

  const result=await s.invoke({action:'start',membershipOnly:true},fetcher);
  assert.equal(result.status,200);
  assert.equal(result.data.phase,'quotes');
  const blocked=await s.invoke({action:'start',membershipOnly:true},fetcher);
  assert.equal(blocked.status,409);
  assert.equal(blocked.data.phase,'quotes');
  assert.equal(result.data.total,1000);
  assert.equal(issuerCalls,1);
  assert.deepEqual(s.calls.map(call=>call.path),['/stable/sp500-constituent']);
  const saved=(key)=>JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get(key).payload);
  const membership=saved('monitor-v1:members:iwb:2026-12');
  assert.equal(membership.holdingsAsOf,'2026-12-10');
  assert.equal(membership.members[0].weight,null);
  assert.equal(membership.members[0].equityNormalizedWeight,0.1);
  assert.equal(membership.holdingsWeights.eligibleEquityMarketValue,1000000);
  assert.deepEqual(saved(reportKey),oldReport);
 }finally{s.close();}
});
test('1023-security build respects per-invocation D1 bounds and sliding budget, then reuses all healthy histories',async()=>{
 const s=setup(1023);try{const report=await s.run();assert.equal(report.data.coverage.processed,1023);assert.equal(report.data.overall.technicalCoverage.score.total,1023);const count=s.calls.length;s.setTime(s.time+61000);await s.run();assert.equal(s.calls.slice(count).filter(c=>c.path.endsWith('/historical-price-eod/full')).length,0);const sizes=s.db.prepare('SELECT max(length(payload)) AS n FROM market_history_cache').get();assert.ok(sizes.n<1800000);}finally{s.close();}
});
test('temporary stock-history failure is repaired on later refresh without downloading healthy histories',async()=>{
 const s=setup();try{let fail=true;const fetcher=async url=>fail&&new URL(url).searchParams.get('symbol')==='T1'?new Response('private-secret',{status:503}):s.fetcher(url);const first=await s.run(fetcher);assert.equal(first.data.coverage.processed,2);fail=false;const before=s.calls.length;s.setTime(s.time+61000);const second=await s.run(fetcher);assert.equal(second.data.coverage.processed,3);const calls=s.calls.slice(before).filter(c=>c.path.endsWith('/historical-price-eod/full'));assert.ok(calls.length>0&&calls.every(c=>c.symbol==='T1'));}finally{s.close();}
});
test('split-basis change performs targeted full repair and never mixes old/new prices',async()=>{
 const s=setup();try{await s.run();s.setTime(s.time+61000);const count=s.calls.length;const fetcher=async url=>{const response=await s.fetcher(url),u=new URL(url),raw=await response.json();if(u.pathname.endsWith('/batch-quote'))return Response.json(raw.map(q=>q.symbol==='T0'?{...q,price:q.price/2,previousClose:q.previousClose/2,volume:q.volume*2}:q));if(u.pathname.endsWith('/historical-price-eod/full')&&u.searchParams.get('symbol')==='T0')return Response.json(raw.map(r=>({...r,close:r.close/2,volume:r.volume*2})));return Response.json(raw);};const result=await s.run(fetcher),added=s.calls.slice(count).filter(c=>c.path.endsWith('/historical-price-eod/full'));assert.equal(added.length,3);assert.ok(added.every(c=>c.symbol==='T0'));const stock=result.data.groups[0].industries[0].stocks.find(s=>s.symbol==='T0');assert.ok(Number.isFinite(stock.technical.score));}finally{s.close();}
});
test('unresolved aerospace industry is retained in a review bucket rather than displayed under Technology',async()=>{
 const s=setup();try{const list=s.members.map(m=>m.symbol==='T0'?{...m,industry:'Aerospace & Defense'}:m);s.seed('monitor-v1:members:iwb:2026-10',{members:list,issues:[]});const report=await s.run();assert.equal(report.data.coverage.processed,3);assert.equal(report.data.groups[0].industries.some(i=>i.name==='Aerospace & Defense'),false);const review=report.data.groups[0].industries.find(i=>i.name==='Industry under review');assert.equal(review.rankable,false);assert.equal(review.stocks[0].symbol,'T0');}finally{s.close();}
});
test('Paid batches remain bounded and immutable metadata stays outside rewritten checkpoints',async()=>{
 const s=setup();try{let r=await s.invoke({action:'start'}),steps=0;
  while(r.data.state==='loading'){const count=s.calls.length;r=await s.invoke({action:'step',id:r.data.id});const historyCalls=s.calls.slice(count).filter(c=>c.path.endsWith('/historical-price-eod/full'));assert.ok(historyCalls.length<=12,'at most four cold stocks / twelve ranges per invocation');assert.ok(++steps<200);}
  assert.equal(r.data.state,'ready');const job=JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get('monitor-v1:job:iwb').payload);assert.equal(job.members,undefined);assert.equal(job.quotes,undefined);assert.equal(job.total,3);assert.ok(job.staticKey);
 }finally{s.close();}
});
test('an original-format in-progress job migrates without losing its cursor or redownloading completed stocks',async()=>{
 const s=setup();try{let r=await s.invoke({action:'start'});while(r.data.loaded<1)r=await s.invoke({action:'step',id:r.data.id});
  const stored=JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get('monitor-v1:job:iwb').payload),metadata=JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get(stored.staticKey).payload),legacy={...stored,...metadata};delete legacy.staticKey;
  s.seed('monitor-v1:job:iwb',legacy);const before=s.calls.length;r=await s.run();assert.equal(r.data.coverage.processed,3);assert.equal(s.calls.slice(before).filter(c=>c.symbol==='T0'&&c.path.endsWith('/historical-price-eod/full')).length,0);
 }finally{s.close();}
});
test('housekeeping failure cannot hide a published report or block a later refresh',async()=>{
 const s=setup(),original=s.env.DB.prepare;try{
  s.env.DB.prepare=sql=>{if(sql.startsWith('DELETE'))throw new Error('private-secret');return original(sql);};
  const report=await s.run();assert.equal(report.data.state,'ready');assert.equal((await s.invoke()).data.state,'ready');assert.ok(!JSON.stringify(report).includes('private-secret'));
  s.setTime(s.time+61000);assert.equal((await s.run()).data.state,'ready');
 }finally{s.close();}
});
test('prefix cleanup is indexed and does not delete neighboring keys',async()=>{
 const s=setup();try{s.seed('monitor-v1:records:unrelated:0',{keep:true});await s.run();assert.ok(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get('monitor-v1:records:unrelated:0'));assert.equal(s.db.prepare("SELECT count(*) AS n FROM market_history_cache WHERE cache_key LIKE 'monitor-v1:partition:%'").get().n,0);}finally{s.close();}
});


test('IWB issuer sector wins over FMP and review classification persists without repeated profiles',async()=>{
 const s=setup();try{
  s.seed('monitor-v1:members:iwb:2026-10',{members:s.members.map(m=>m.symbol==='T0'?{...m,sector:'Industrials',industry:null,cik:null}:m),issues:[]});
  const first=await s.run(),g=first.data.groups.find(g=>g.name==='Industrials'),i=g.industries[0];
  assert.equal(first.data.coverage.processed,3);assert.equal(i.name,'Industry under review');assert.equal(i.rankable,false);assert.equal(i.stocks[0].classificationReview.providerSector,'Information Technology');
  const before=s.calls.length;s.setTime(s.time+61000);const second=await s.run();assert.equal(second.data.coverage.processed,3);assert.equal(s.calls.slice(before).filter(c=>c.path.endsWith('/profile')).length,0);
 }finally{s.close();}
});

test('short-history stocks retain available metrics and leave longer windows unavailable',async()=>{
 const s=setup();try{
  const fetcher=async input=>{const u=new URL(input);if(u.pathname.endsWith('/historical-price-eod/full')&&u.searchParams.get('symbol')==='T0')return Response.json(s.history.filter(r=>r.date>='2026-09-01'&&r.date>=u.searchParams.get('from')&&r.date<=u.searchParams.get('to')));return s.fetcher(input);};
  const report=await s.run(fetcher),stock=report.data.groups[0].industries[0].stocks.find(r=>r.symbol==='T0');
  assert.equal(report.data.coverage.processed,3);assert.ok(Number.isFinite(stock.returns.day));assert.equal(stock.returns.year,null);assert.equal(stock.technical.score,null);assert.equal(stock.technical.overbought,null);assert.equal(stock.technical.above100,null);assert.equal(stock.technical.high252,null);assert.ok(Number.isFinite(stock.technical.high20));
  assert.equal(report.data.overall.technicalCoverage.score.included,2);assert.equal(report.data.overall.technicalCoverage.score.total,3);
 }finally{s.close();}
});

test('monitor score uses 100-day SMA while extreme percentile requires 200-day ratio history',()=>{
 const all=rows('2025-01-01','2026-04-30'), sector=all.map((r,i)=>({...r,close:100+i*.012})),market=all.map((r,i)=>({...r,close:100+i*.02}));
 const before=all.slice(0,150),date=before.at(-1).date,last=before.at(-1),previous=before.at(-2);
 const state=prepareStock(before,sector,market,date),q={price:last.close,previousClose:previous.close,volume:last.volume};
 const live=liveTechnicals(state,q,{price:sector.find(r=>r.date===date).close},{price:market.find(r=>r.date===date).close});
 assert.ok(Number.isInteger(live.values.score));assert.equal(live.percentile,null);assert.equal(state.sums.sectorRatio200,null);
 const full=calculate(before,sector,market).rows.at(-1);
 assert.equal(full.score,live.values.score);assert.equal(full.distance,null);
});

test('outdated benchmark quote cannot publish an apparently current monitor report',async()=>{
 const s=setup();try{
  const morning=Date.parse('2026-11-20T10:30:00Z');
  s.setTime(morning);
  s.seed('monitor-v1:members:iwb:2026-11',{members:s.members,holdingsAsOf:'2026-11-19',issues:[]});
  const fetcher=async url=>{
   const response=await s.fetcher(url);
   if(new URL(url).pathname.endsWith('/quote'))return Response.json([{
    symbol:'^GSPC',price:130,previousClose:129,timestamp:Date.parse('2026-11-18T21:00:00Z')/1000
   }]);
   return response;
  };
  let current=await s.invoke({action:'start'},fetcher),steps=0;
  while(current.data.state==='loading'){
   current=await s.invoke({action:'step',id:current.data.id},fetcher);
   assert.ok(++steps<15);
  }
  assert.equal(current.status,502);
  assert.match(current.data.error,/Benchmark quote stale/);
  const saved=await s.invoke();
  assert.equal(saved.data.state,'not-loaded');
 }finally{s.close();}
});

async function approvedFixture(s,{limit=60,sendFailure=false}={}){
 const messages=[];let deliveryTime=now;
 s.env.INGESTION_QUEUE={send:async body=>{if(sendFailure)throw Error('dispatch unavailable');messages.push(body);}};
 const membership=JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get('monitor-v1:members:iwb:2026-10').payload);
 const approval=async(overrides={})=>monitorOperator(new Request('https://example.com/diagnostics/monitor-refresh',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({session:'2026-10-28',membershipHash:await monitorMembershipHash(membership),normalLimit:limit,bandwidthConfirmed:true,...overrides})}),s.env,now);
 const deliver=async(body,fetchImpl=s.fetcher)=>{
  let outcome;
  await consumeMonitor({messages:[{body,ack(){outcome='ack';},retry(){outcome='retry';}}]},s.env,{now:deliveryTime+=1000,fetchImpl});
  assert.equal(outcome,'ack');
 };
 return {messages,approval,deliver};
}
test('public refresh cannot allocate or execute provider work',async()=>{
 const s=setup();try{
  assert.equal((await publicMonitor(s.request({action:'start',normalLimit:2753}),s.env)).status,403);
  assert.equal((await publicMonitor(s.request({action:'step',id:'known'},'sp500'),s.env)).status,403);
  assert.equal(await readMonitorRun(s.env.DB),null);
  assert.equal(s.calls.length,0);
 }finally{s.close();}
});
test('concurrent approvals and queue deliveries share one allocation and preserve saved report at exhaustion',async()=>{
 const s=setup();try{
  const f=await approvedFixture(s,{limit:1});
  s.seed('monitor-v1:report-50-100-extreme200:iwb',{state:'ready',asOf:'2026-10-26',groups:[],status:'Old saved report'});
  assert.deepEqual((await Promise.all([f.approval(),f.approval()])).map(r=>r.status).sort(),[202,409]);
  assert.equal(f.messages.length,1);
  await f.deliver(f.messages[0]);
  const quotes=f.messages.at(-1);
  const observe=async url=>{
   const run=await readMonitorRun(s.env.DB);
   assert.equal(run.dirty,1);
   assert.equal(run.normalUsed,1);
   return s.fetcher(url);
  };
  await Promise.all([f.deliver(quotes,observe),f.deliver(quotes,observe)]);
  await f.deliver(f.messages.at(-1));
  const final=await readMonitorRun(s.env.DB);
  assert.equal(final.code,'acquisition_budget_exhausted');
  assert.equal(final.state,'blocked');
  assert.equal(final.normalUsed,1);
  assert.equal(final.fallbackUsed,1);
  assert.equal(s.calls.length,2);
  assert.equal((await f.approval({normalLimit:2753})).status,409);
  assert.equal((await (await publicMonitor(s.request(),s.env)).json()).asOf,'2026-10-26');
 }finally{s.close();}
});
test('queue recovery discovers a persisted checkpoint without repeating its provider calls',async()=>{
 const s=setup();try{
  const f=await approvedFixture(s,{sendFailure:true});
  assert.equal((await f.approval()).status,202);
  assert.equal(f.messages.length,0);
  s.env.INGESTION_QUEUE.send=async body=>f.messages.push(body);
  await repairMonitorDispatch(s.env,now);
  await f.deliver(f.messages.at(-1));
  const quotes=f.messages.at(-1);
  await f.deliver(quotes);
  const state=await readMonitorRun(s.env.DB);
  s.seed('monitor-v1:approved-run:iwb',{...state,turn:quotes.turn,dirty:1});
  await f.deliver(quotes);
  assert.equal((await readMonitorRun(s.env.DB)).turn,state.turn);
  assert.equal(s.calls.length,2);
  while((await readMonitorRun(s.env.DB)).state==='running')await f.deliver(f.messages.at(-1));
  assert.equal((await readMonitorRun(s.env.DB)).state,'done');
  assert.equal((await (await publicMonitor(s.request(),s.env)).json()).asOf,'2026-10-28');
 }finally{s.close();}
});
test('uncertain transmission and 429 stop without retry after interruption',async()=>{
 for(const transport of ['crash','timeout','429']){
  const s=setup();try{
   const f=await approvedFixture(s);
   assert.equal((await f.approval()).status,202);
   await f.deliver(f.messages.at(-1));
   const message=f.messages.at(-1);
   let attempts=0;
   if(transport==='crash'){
    const run=await readMonitorRun(s.env.DB);
    s.seed('monitor-v1:approved-run:iwb',{...run,dirty:1,normalUsed:1});
    await f.deliver(message,()=>{throw Error('must not send');});
    assert.equal(attempts,0);
   }else{
    await f.deliver(message,async()=>{
     attempts++;
     if(transport==='timeout')throw Error('network');
     return new Response(null,{status:429});
    });
    await f.deliver(message,async()=>{attempts++;throw Error('must not resend');});
    assert.equal(attempts,1);
   }
   const final=await readMonitorRun(s.env.DB);
   assert.equal(final.state,'blocked');
   assert.equal(final.normalUsed,1);
   assert.equal(final.code,transport==='429'?'provider_throttled_no_retry':'ambiguous_provider_attempt');
  }finally{s.close();}
 }
});
test('budgeted monitor rejects membership drift and never books automatic overlap repairs',async()=>{
 const s=setup();try{
  const f=await approvedFixture(s);
  assert.equal((await f.approval({membershipHash:'stale'})).status,409);
  assert.equal((await f.approval({normalLimit:2754})).status,400);
  assert.equal((await f.approval()).status,202);
  await f.deliver(f.messages.at(-1));
  await f.deliver(f.messages.at(-1));
  const old={rows:packHistory([{date:'2026-10-27',close:10,volume:1}]),until:'2026-10-27'};
  s.seed('monitor-v1:history:^GSPC',old);
  await f.deliver(f.messages.at(-1));
  assert.equal((await readMonitorRun(s.env.DB)).code,'history_repair_requires_approval');
  assert.equal(s.calls.filter(c=>c.path.endsWith('/historical-price-eod/full')).length,1);
  const cached=JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get('monitor-v1:history:^GSPC').payload);
  assert.deepEqual(cached.rows,old.rows);
  assert.equal(cached.pending.ranges.length,1);
 }finally{s.close();}
});

test('protected SITM repair spends only its separate allocation and continues the same staged job',async()=>{
 const s=setup(0);
 try{
  const {benchmark,original,responses,bars,quote}=sitmFixture(),t=Date.parse('2026-12-14T20:00:00Z');
  s.setTime(t-1000);
  const later=Date.parse('2026-12-16T20:00:00Z');
  const messages=[];
  s.env.INGESTION_QUEUE={send:async body=>messages.push(body)};
  const member={symbol:'SITM',name:'SiTime',sector:'Information Technology',holdingPrice:141,marketValue:1000};
  const members=Array.from({length:583},(_,i)=>({symbol:'T'+i,cik:String(i+1),sector:member.sector,industry:'Software'})).concat(member);
  const membership={members,holdingsAsOf:'2026-12-11'},hash=await monitorMembershipHash(membership);
  const run={id:sitmRepair.runId,session:sitmRepair.session,month:'2026-12',membershipHash:hash,normalLimit:2753,fallbackLimit:1,normalUsed:790,fallbackUsed:1,dirty:0,state:'blocked',turn:167,dueAt:t-1,code:sitmRepair.stop};
  const jobKey='monitor-v1:budget-job:'+run.id,staticKey='monitor-v1:metadata:'+sitmRepair.checkpointId;
  const oldReport={state:'ready',asOf:'2026-11-27',groups:[],status:'saved'};
  s.seed('monitor-v1:approved-run:iwb',run);
  s.seed('monitor-v1:members:iwb:2026-12',membership);
  s.seed(jobKey,{id:sitmRepair.checkpointId,universe:'iwb',asOf:sitmRepair.session,day:sitmRepair.session,month:'2026-12',staticKey,phase:'failed',failure:{stage:'stocks',code:sitmRepair.stop},cursor:583,quoteCursor:584,refCursor:12,issues:[],chunks:['staged-marker'],buffer:[],completedTurn:166,memberUpdates:{SITM:{cik:'0001451809',industry:'Semiconductors'}}});
  s.seed(staticKey,{members,symbols:members.map(r=>r.symbol),quotes:{SITM:quote,'^GSPC':quote}});
  for(const symbol of recoveryReferences)s.seed('monitor-v1:reference-close:'+symbol,{until:sitmRepair.session,rows:benchmark.map(r=>[r.date,r.close])});
  s.seed('monitor-v1:history:SITM',original);
  s.seed('monitor-v1:report-50-100-extreme200:iwb',oldReport);
  const approve=(runId=sitmRepair.runId,time=later)=>monitorOperator(new Request('https://example.com/diagnostics/monitor-refresh',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({action:'repair-sitm',runId,bandwidthConfirmed:true})}),s.env,time);
  assert.equal((await approve('different')).status,409);
  assert.deepEqual((await Promise.all([approve(),approve()])).map(r=>r.status).sort(),[202,409]);
  assert.equal(messages.length,1);
  const requested=[];
  const fetchImpl=async url=>{
   const u=new URL(url),i=requested.length,range=sitmRepairRanges()[i];
   assert.equal(u.pathname,'/stable/historical-price-eod/full');
   assert.equal(u.searchParams.get('symbol'),'SITM');
   assert.equal(u.searchParams.get('from'),range.from);assert.equal(u.searchParams.get('to'),range.to);
   requested.push(range);
   assert.equal((await readMonitorRun(s.env.DB)).repair.used,i+1);
   return Response.json(responses[i]);
  };
  const drive=async (body,i)=>consumeMonitor({messages:[{body,ack(){},retry(){assert.fail('Retry is unexpected');}}]},s.env,{fetchImpl,now:later+i*1000});
  await drive(messages[0],1);await drive(messages[0],2);
  await drive(messages[1],3);
  const row=k=>JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get(k).payload);
  const resumed=row(jobKey);
  assert.equal(resumed.phase,'stocks');
  assert.equal(resumed.cursor,583);
  assert.deepEqual(resumed.chunks,['staged-marker']);
  assert.equal(resumed.id,sitmRepair.checkpointId);
  assert.deepEqual(row(sitmRepairPrefix+'original'),original);
  assert.deepEqual(row(sitmRepairPrefix+'replacement').rows,bars);
  assert.deepEqual(row('monitor-v1:history:SITM'),original);
  const after=await readMonitorRun(s.env.DB);
  assert.deepEqual([after.id,after.normalUsed,after.fallbackUsed,after.repair.used],[run.id,790,1,2]);
  await drive(messages[2],4);
  assert.deepEqual(row('monitor-v1:history:SITM'),original);
  assert.equal(row(jobKey).cursor,584);
  assert.equal(requested.length,2);
  assert.deepEqual(row('monitor-v1:report-50-100-extreme200:iwb'),oldReport);
  assert.equal((await approve()).status,409);
 }finally{s.close();}
});

async function lateRecoveryFixture(s,{cutoff='2026-12-23',later='2026-12-28',limit=2,unknown=false,spentRepair=false,rewritten=false}={}){
 const time=Date.parse(later+'T20:00:00Z'),observed=Date.parse(cutoff+'T20:00:00Z');
 s.setTime(observed);
 const id=crypto.randomUUID(),jobId=crypto.randomUUID(),month=cutoff.slice(0,7),key='monitor-v1:budget-job:'+id,staticKey=key+':static';
 const members=[{symbol:'SAVED',cik:'1',industry:'Software',sector:'Information Technology'},
  {symbol:'NEW',cik:unknown?null:'2',industry:unknown?null:'Software',sector:'Information Technology',marketValue:1000,holdingPrice:90}];
 const membership={members,holdingsAsOf:cutoff},messages=[];
 const historical=rows('2025-01-01',cutoff).slice(0,-1);
 const stored=historical.slice(0,-1);
 const quote={price:110,previousClose:historical.at(-1).close,volume:500,timestamp:observed/1000};
 const stagedKey='monitor-v1:records:'+jobId+':0';
 const staged=[{...members[0],technical:{score:6,percentile:99},bases:{day:81},price:87}];
 const report={state:'ready',asOf:'2026-11-27',groups:[],status:'saved'};
 s.env.INGESTION_QUEUE={send:async body=>messages.push(body)};
 const seed=s.seed;
 seed('monitor-v1:members:iwb:'+month,membership);
 seed('monitor-v1:approved-run:iwb',{id,session:cutoff,month,membershipHash:await monitorMembershipHash(membership),normalLimit:limit,normalUsed:1,fallbackLimit:1,fallbackUsed:1,dirty:0,state:'blocked',turn:5,dueAt:rewritten?time-1:observed,code:'approved_session_changed',...(spentRepair?{repair:{symbol:'ARCHIVED',used:2,limit:2}}:{})});
 seed(key,{id:jobId,asOf:cutoff,staticKey,phase:'failed',failure:{stage:'stocks',code:'approved_session_changed'},cursor:1,quoteCursor:2,refCursor:12,completedTurn:4,issues:[],chunks:[stagedKey],buffer:[],...(spentRepair?{sitmRepair:{windows:2}}:{})});
 seed(stagedKey,staged);
 seed(staticKey,{members,symbols:members.map(m=>m.symbol),quotes:{NEW:quote,SAVED:quote,'^GSPC':quote,XLK:quote}});
 for(const symbol of recoveryReferences)seed('monitor-v1:reference-close:'+symbol,{until:cutoff,rows:historical.map(r=>[r.date,r.close])});
 seed('monitor-v1:history:NEW',{identity:'2',until:stored.at(-1).date,rows:packHistory(stored)});
 seed('monitor-v1:report-50-100-extreme200:iwb',report);
 if(rewritten)s.db.prepare('UPDATE market_history_cache SET fetched_at=? WHERE cache_key=?').run(time-1000,'monitor-v1:history:NEW');
 const approve=()=>monitorOperator(new Request('https://example.com/diagnostics/monitor-refresh',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({action:'resume-pinned',runId:id,bandwidthConfirmed:true})}),s.env,time);
 const fetchImpl=async input=>{
  const url=new URL(input);
  assert.equal(url.pathname,'/stable/historical-price-eod/full');
  assert.equal(url.searchParams.get('symbol'),'NEW');
  assert.equal(url.searchParams.get('to'),cutoff);
  f.requested++;
  return Response.json(historical.filter(r=>r.date>=url.searchParams.get('from')).map((r,i)=>({...r,symbol:'NEW',volume:r.volume+(f.revised&&i===0?1:0)})));
 };
 let turnTime=time;
 const drive=async message=>consumeMonitor({messages:[{body:message,ack(){},retry(){assert.fail('Unexpected retry');}}]},s.env,{now:turnTime+=1000,fetchImpl});
 const get=k=>JSON.parse(s.db.prepare('SELECT payload FROM market_history_cache WHERE cache_key=?').get(k).payload);
 const f={approve,drive,messages,cutoff,key,jobId,staged,stagedKey,get,report,requested:0,revised:false};
 return f;
}

test('pinned recovery uses the approved date across a trading session, weekend and holiday',async()=>{
 for(const dates of [
  {cutoff:'2026-12-14',later:'2026-12-16'},
  {cutoff:'2026-12-18',later:'2026-12-21'},
  {cutoff:'2026-12-24',later:'2026-12-28',spentRepair:true},
 ]){
  const s=setup(0);
  try{
   const f=await lateRecoveryFixture(s,dates);
   assert.deepEqual((await Promise.all([f.approve(),f.approve()])).map(r=>r.status).sort(),[202,409]);
   await f.drive(f.messages[0]);await f.drive(f.messages[0]);
   const job=f.get(f.key),run=await readMonitorRun(s.env.DB);
   assert.equal(job.id,f.jobId);assert.equal(job.asOf,f.cutoff);assert.equal(job.cursor,2);
   assert.deepEqual(f.get(f.stagedKey),f.staged);
   assert.equal(run.normalUsed,2);assert.equal(run.fallbackUsed,1);assert.equal(f.requested,1);
   assert.equal(run.recovery.cutoff,f.cutoff);
   if(dates.spentRepair)assert.deepEqual(run.repair,{symbol:'ARCHIVED',used:2,limit:2});
   assert.deepEqual(f.get('monitor-v1:report-50-100-extreme200:iwb'),f.report);
   for(let i=0;i<8&&(await readMonitorRun(s.env.DB)).state==='running';i++)await f.drive(f.messages.at(-1));
   assert.equal((await readMonitorRun(s.env.DB)).state,'done');
   assert.equal(f.get('monitor-v1:report-50-100-extreme200:iwb').asOf,f.cutoff);
   assert.deepEqual(f.get(f.stagedKey),f.staged);
  }finally{s.close();}
 }
});

test('pinned recovery holds incompatible volume revisions and retains the provider response',async()=>{
 const s=setup(0);
 try{
  const f=await lateRecoveryFixture(s);
  const old=f.get('monitor-v1:history:NEW');
  f.revised=true;
  assert.equal((await f.approve()).status,202);
  await f.drive(f.messages[0]);
  const run=await readMonitorRun(s.env.DB);
  assert.equal(run.code,'incompatible_pinned_history');assert.equal(f.requested,1);
  assert.ok(f.get('monitor-v1:recovery-history:'+run.id+':NEW:response').length);
  assert.deepEqual(f.get('monitor-v1:history:NEW'),old);
  assert.deepEqual(f.get(f.stagedKey),f.staged);
  assert.equal(f.get(f.key).cursor,1);
 }finally{s.close();}
});

test('pinned recovery respects exhausted budgets and refuses unpinned classifications before reserving',async()=>{
 for(const opts of [{limit:1},{unknown:true},{rewritten:true}]){
  const s=setup(0);
  try{
   const f=await lateRecoveryFixture(s,opts);
   const response=await f.approve();
   if(opts.unknown||opts.rewritten){
    assert.equal(response.status,409);assert.equal((await response.json()).error,opts.unknown?'pinned_classification_unavailable':'pinned_history_unavailable');
    assert.equal(f.messages.length,0);
   }else{
    assert.equal(response.status,202);await f.drive(f.messages[0]);
    assert.equal((await readMonitorRun(s.env.DB)).code,'acquisition_budget_exhausted');
   }
   assert.equal(f.requested,0);
   assert.equal((await readMonitorRun(s.env.DB)).normalUsed,1);
  }finally{s.close();}
 }
});

test('pinned recovery preserves a newer report that arrives after authorization',async()=>{
 const s=setup(0);
 try{
  const f=await lateRecoveryFixture(s);
  assert.equal((await f.approve()).status,202);
  const newer={...f.report,asOf:'2026-12-29'};
  s.seed('monitor-v1:report-50-100-extreme200:iwb',newer);
  await f.drive(f.messages[0]);
  assert.equal((await readMonitorRun(s.env.DB)).code,'newer_snapshot_published');
  assert.deepEqual(f.get('monitor-v1:report-50-100-extreme200:iwb'),newer);
  assert.equal(f.requested,0);
 }finally{s.close();}
});
