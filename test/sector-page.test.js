import { ownerFetch } from "./research-access-fixture.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../src/index.js';
import {chartPage} from '../src/chart-page.js';
import {sectorPage,sectorScript} from '../src/sector-page.js';
test('both pages expose the same navigation with distinct active links',async()=>{
 assert.match(chartPage,/<a href="\/" aria-current="page">Tech Chart/);
 assert.match(sectorPage,/<a href="\/sectors" aria-current="page">US Sectors\/Industries/);
 const page=await ownerFetch(worker, new Request('https://example.com/sectors'));
 assert.equal(page.status,200);assert.match(await page.text(),/Reload Saved Data/);
 assert.match(page.headers.get('Content-Security-Policy'),/script-src 'self'/);
});
test('table ranks only industry rows per column and renders names as text',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';this.disabled=false;}setAttribute(k,v){this[k]=String(v);}append(...children){this.children.push(...children);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));
 const returns=n=>Object.fromEntries(['day','five','mtd','fourWeeks','threeMonths','ytd','year'].map(k=>[k,n]));
 const data={state:'ready',sourceLabel:'TEST',methodology:'TEST',status:'TEST',groups:[{name:'One',returns:returns(100),industries:Array.from({length:5},(_,i)=>({name:i===0?'<script>bad</script>':'Industry '+i,returns:returns(i-2)}))},{name:'Two',returns:returns(-100),industries:Array.from({length:5},(_,i)=>({name:'Other '+i,returns:returns(i+3)}))}],benchmark:{name:'S&P 500',returns:returns(1000)}};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>({ok:true,json:async()=>data})});
 await nodes['load-sectors'].onclick();
 const all=n=>n.children.flatMap(c=>[c,...all(c)]),elements=all(nodes['sector-results']);
 assert.equal(nodes['sector-results'].children.length,2);
 assert.equal(elements.filter(n=>n.className==='return-best').length,14);
 assert.equal(elements.filter(n=>n.className==='return-worst').length,14);
 assert.ok(elements.some(n=>n.textContent==='<script>bad</script>'));
 assert.equal(nodes['load-sectors'].disabled,false);
});
test('manual reload reads a saved report once and renders it',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));let calls=0;
 const ready={state:'ready',sourceLabel:'Approximate',methodology:'Method',status:'Loaded',groups:[{name:'Sector',returns:{day:1},industries:[]}],benchmark:{name:'S&P 500',returns:{day:2}},coverage:{},issues:[]};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async(url,options)=>{assert.equal(url,'/api/monitor?universe=iwb');assert.equal(options?.method||'GET','GET');calls++;return{ok:true,json:async()=>ready};}});
 await nodes['load-sectors'].onclick();assert.equal(calls,1);assert.equal(nodes['sector-status'].textContent,'Loaded');assert.equal(nodes['load-sectors'].disabled,false);assert.equal(nodes['sector-results'].children.length,1);
});
test('S&P 500 is first in the left table and column split minimizes row imbalance without splitting sectors',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));
 const groups=[20,18,14,4,8,4,5,3,12,4,5].map((n,i)=>({name:'Sector '+i,industries:Array.from({length:n},(_,j)=>({name:'Industry '+i+' '+j,returns:{day:j}}))}));
 const data={state:'ready',groups,benchmark:{name:'S&P 500',returns:{day:1}},sourceLabel:'TEST',methodology:'TEST',status:'TEST'};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>({ok:true,json:async()=>data})});await nodes['load-sectors'].onclick();
 const all=n=>n.children.flatMap(c=>[c,...all(c)]),cards=nodes['sector-results'].children;
 const rows=cards.map(c=>all(c).filter(n=>['sector-total','market-total','industry'].includes(n.className)));
 assert.equal(rows[0][0].className,'market-total');assert.equal(rows[0][0].children[0].textContent,'S&P 500');assert.equal(rows[1].filter(n=>n.className==='market-total').length,0);
 const difference=Math.abs(rows[0].length-rows[1].length),total=groups.reduce((n,g)=>n+1+g.industries.length,0);let left=1;
 for(let i=1;i<groups.length;i++){left+=1+groups[i-1].industries.length;assert.ok(difference<=Math.abs(left-(total-left+1)));}
});
test('a slow saved snapshot cannot replace a newer manual reload',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));let resolveSaved,calls=0;
 const report=status=>({state:'ready',groups:[{name:'Sector',industries:[]}],sourceLabel:'TEST',methodology:'TEST',status});
 vm.runInNewContext(sectorScript,{window:{},document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>calls++?{ok:true,json:async()=>report('Fresh prices')}:new Promise(resolve=>{resolveSaved=resolve;})});
 await nodes['load-sectors'].onclick();resolveSaved({ok:true,json:async()=>report('Older saved prices')});await new Promise(resolve=>setImmediate(resolve));assert.equal(nodes['sector-status'].textContent,'Fresh prices');
});
test('industry stocks are collapsed by default, created lazily and toggled with no network calls',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));let calls=0;
 const data={state:'ready',groups:[{name:'Industrials',industries:[{name:'Aerospace & Defense',returns:{day:1},stocks:[{symbol:'RTX',name:'RTX · RTX Corp',returns:{day:2}},{symbol:'GE',name:'GE · GE Aerospace',returns:{day:3}}]}]}],sourceLabel:'TEST',methodology:'TEST',status:'TEST'};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>{calls++;return{ok:true,json:async()=>data};}});await nodes['load-sectors'].onclick();
 const all=n=>n.children.flatMap(c=>[c,...all(c)]),find=cls=>all(nodes['sector-results']).filter(n=>n.className===cls);assert.equal(find('stock').length,0);
 let toggle=find('industry-toggle')[0];assert.equal(toggle['aria-expanded'],'false');toggle.onclick();assert.equal(toggle['aria-expanded'],'true');assert.equal(find('stock').length,2);assert.ok(find('stock').every(n=>n.hidden===false));assert.equal(calls,1);
 toggle.onclick();assert.ok(find('stock').every(n=>n.hidden===true));assert.equal(calls,1);toggle.onclick();await nodes['load-sectors'].onclick();assert.ok(find('stock').every(n=>n.hidden===false));assert.equal(calls,2);
});
test('navigating to the page displays saved returns without automatically refreshing the entire universe',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()])),methods=[];
 const data=status=>({state:'ready',groups:[{name:'Industrials',industries:[]}],sourceLabel:'TEST',methodology:'TEST',status});
 vm.runInNewContext(sectorScript,{window:{},document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async(url,options)=>{methods.push(options?.method||'GET');return{ok:true,json:async()=>data(options?'Fresh returns':'Saved returns')};}});await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(methods,['GET']);assert.equal(nodes['sector-status'].textContent,'Saved returns');
});
test('Returns / Technicals swaps columns locally, preserves expansion and uses two compact technical tables',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method','view-returns','view-technicals'].map(k=>[k,new Node()]));let calls=0;
 const data={state:'ready',groups:[{name:'Industrials',technical:{score:4.25,strong:75},technicalCoverage:{score:{included:3,total:4}},industries:[{name:'Aerospace & Defense',technical:{score:4},stocks:[{name:'RTX',technical:{score:6,strong:1}}]}]},{name:'Financials',industries:[]}],overall:{name:'Universe breadth',technical:{score:3.5}},sourceLabel:'TEST',methodology:'TEST',status:'TEST'};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>{calls++;return{ok:true,json:async()=>data};}});await nodes['load-sectors'].onclick();
 const all=n=>n.children.flatMap(c=>[c,...all(c)]);all(nodes['sector-results']).find(n=>n.className==='industry-toggle').onclick();nodes['view-technicals'].onchange();const elements=all(nodes['sector-results']);assert.equal(nodes['sector-results'].children.length,2);assert.ok(elements.some(n=>n.textContent==='4.25'));assert.ok(!elements.some(n=>String(n.textContent).includes(' / 6')));assert.ok(elements.some(n=>n.textContent==='Universe breadth'));assert.ok(elements.some(n=>n.className==='stock'&&n.hidden===false));assert.ok(elements.some(n=>n.textContent==='-/-'));assert.equal(calls,1);nodes['view-returns'].onchange();assert.equal(calls,1);
});
test('universe selector fetches its own saved snapshot without running provider requests',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method','monitor-universe'].map(k=>[k,new Node()])),calls=[];
 const data={state:'ready',groups:[{name:'Sector',industries:[]}],sourceLabel:'S&P source',methodology:'TEST',status:'TEST'};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async(url,options)=>{calls.push([url,options?.method||'GET']);return{ok:true,json:async()=>data};}});nodes['monitor-universe'].value='sp500';await nodes['monitor-universe'].onchange();assert.deepEqual(calls,[['/api/monitor?universe=sp500','GET']]);assert.equal(nodes['source-label'].textContent,'S&P source');
});
test('a failed saved report read can be reloaded explicitly without parsing HTML',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));let calls=0;
 const ready={state:'ready',groups:[{name:'Sector',industries:[]}],sourceLabel:'TEST',methodology:'TEST',status:'Recovered'};
 vm.runInNewContext(sectorScript,{setTimeout:callback=>callback(),document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>{calls++;return calls===1?{status:503,headers:{get:()=> 'text/html'},json:async()=>{throw new Error('Must not parse HTML');}}:{ok:true,headers:{get:()=> 'application/json'},json:async()=>ready};}});await nodes['load-sectors'].onclick();assert.equal(calls,1);assert.match(nodes['sector-status'].textContent,/Saved report unavailable/);await nodes['load-sectors'].onclick();assert.equal(calls,2);assert.equal(nodes['sector-status'].textContent,'Recovered');
});
test('a server failure leaves the saved results available without a retry',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));let calls=0;
 vm.runInNewContext(sectorScript,{setTimeout:callback=>callback(),document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>{calls++;return{status:503,headers:{get:()=> 'text/html'}};}});await nodes['load-sectors'].onclick();assert.equal(calls,1);assert.match(nodes['sector-status'].textContent,/saved results remain visible/i);assert.equal(nodes['load-sectors'].disabled,false);
});


test('review buckets are unranked and missing stock values render a dash',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method'].map(k=>[k,new Node()]));
 const returns=n=>Object.fromEntries(['day','five','mtd','fourWeeks','threeMonths','ytd','year'].map(k=>[k,n]));
 const data={state:'ready',groups:[{name:'Industrials',industries:[...Array.from({length:5},(_,i)=>({name:'Industry '+i,returns:returns(i)})),{name:'Industry under review',rankable:false,returns:returns(1000),stocks:[{name:'Young stock',returns:{day:1,year:null}}]}]}],status:'Ready'};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>({ok:true,json:async()=>data})});await nodes['load-sectors'].onclick();
 const all=n=>n.children.flatMap(c=>[c,...all(c)]),elements=all(nodes['sector-results']),review=elements.find(n=>n.className==='industry'&&n.children[0]?.textContent==='Industry under review');assert.ok(review);assert.ok(review.children.slice(1).every(n=>!n.className));assert.ok(elements.some(n=>n.textContent==='-'));assert.equal(elements.filter(n=>n.className==='return-best').length,7);
});


test('sector collapse hides industries and stocks, survives mode changes, and preserves industry expansion without fetching',async()=>{
 class Node{constructor(){this.children=[];this.textContent='';}setAttribute(k,v){this[k]=String(v);}append(...n){this.children.push(...n);}replaceChildren(){this.children=[];}}
 const nodes=Object.fromEntries(['load-sectors','sector-status','sector-results','source-label','sector-method','view-returns','view-technicals'].map(k=>[k,new Node()]));let calls=0;
 const data={state:'ready',groups:[{name:'Industrials',technical:{score:4,percentile:64.3,above50:75,above100:null,advancing:60,declining:30,high20:10,low20:5},industries:[{name:'Machinery',stocks:[{name:'TEST',percentile:91.2,technical:{score:6,above50:1,above100:0,advancing:0,declining:1}}]}]},{name:'Financials',industries:[]}],status:'Ready'};
 vm.runInNewContext(sectorScript,{document:{getElementById:id=>nodes[id],createElement:()=>new Node()},fetch:async()=>{calls++;return{ok:true,json:async()=>data};}});await nodes['load-sectors'].onclick();
 const all=n=>n.children.flatMap(c=>[c,...all(c)]),elements=()=>all(nodes['sector-results']);
 elements().find(n=>n.className==='industry-toggle').onclick();let toggle=elements().find(n=>n.className==='sector-toggle');assert.equal(toggle['aria-expanded'],'true');toggle.onclick();assert.equal(toggle['aria-expanded'],'false');assert.equal(elements().find(n=>n.className==='industry-block').hidden,true);
 nodes['view-technicals'].onchange();assert.equal(elements().find(n=>n.className==='industry-block').hidden,true);toggle=elements().find(n=>n.className==='sector-toggle');toggle.onclick();assert.equal(elements().find(n=>n.className==='industry-block').hidden,false);assert.equal(elements().find(n=>n.className==='stock').hidden,false);
 const text=elements().map(n=>n.textContent);for(const expected of ['64.3%','75%/-','60%/30%','10%/5%','91.2%','100%/0%','0%/100%'])assert.ok(text.includes(expected),expected);assert.equal(calls,1);
});

test('desktop headers stick to the page while narrow screens retain bounded horizontal scrolling',()=>{
 assert.match(sectorPage,/position:sticky;top:0;z-index:5/);assert.match(sectorPage,/\.return-scroll\{overflow:visible\}/);assert.match(sectorPage,/overflow:auto;max-height:75vh/);assert.doesNotMatch(sectorPage,/\.technical-grid\{grid-template-columns:1fr\}/);
});
