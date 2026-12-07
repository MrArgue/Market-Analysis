import study from "../docs/technical-score-results.json" with { type: "json" };
import { technicalCoverageCsv } from "./technical-study-coverage.js";
export const technicalResearchPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Technical Score Portfolio Research | Market Analysis</title><style>
*{box-sizing:border-box}body{overflow-wrap:anywhere;margin:0;background:#f6f4ed;color:#202d30;font:13px Arial,sans-serif}header{padding:20px 3%;background:#202d30;color:#f5e4b2;border-bottom:3px solid #c7bd91}header a{color:inherit;text-decoration:none;font:25px Georgia,serif}nav{display:flex;flex-wrap:wrap;gap:20px;padding:12px 3%;border-bottom:1px solid #d9dacd}a{color:#28646a}main{max-width:1500px;margin:auto;padding:25px 3%}h1,h2,h3{font-family:Georgia,serif;font-weight:400}h1{font-size:30px;margin:5px 0 16px}h2{font-size:23px}p,li{line-height:1.6}small,.muted{color:#68777a}.notice{background:#eee8d4;border-left:4px solid #b29c54;padding:14px 18px;margin:15px 0}.controls{display:flex;flex-wrap:wrap;gap:14px;background:#eaeae2;padding:14px;margin:18px 0}label{min-width:0;display:grid;gap:6px;font-size:11px;text-transform:uppercase;letter-spacing:.6px}select{min-width:0;max-width:100%;font:13px Arial;padding:7px;border:1px solid #bbc4be;background:white;color:#202d30;border-radius:2px}section{padding:15px 0}.chart{background:#fff;border:1px solid #d5d9cf;padding:14px}svg{width:100%;height:auto;min-height:220px}svg text{font:12px Arial;fill:#53656a}.legend{display:flex;flex-wrap:wrap;gap:18px}.table{overflow-x:auto;border:1px solid #d5d9cf}table{border-collapse:collapse;width:100%;background:white;white-space:nowrap}th{background:#202d30;color:#f5e8c0;text-align:right;padding:10px 9px}th:first-child,td:first-child{text-align:left}td{text-align:right;padding:9px;border-bottom:1px solid #e8eae1}tr.grouped td{background:#e7e5d8;font-weight:bold}details{margin:18px 0;background:#efefe7;padding:12px}summary{font-weight:bold;cursor:pointer}.downloads{display:flex;flex-wrap:wrap;gap:14px}footer{border-top:1px solid #d5d9cf;padding:20px 0;color:#67787a}@media(max-width:650px){main{padding:18px 12px}.controls{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}h1{font-size:25px}header{padding:18px 12px}nav{gap:12px;font-size:11px}.table{font-size:11px}}</style></head><body><header><a href="/">Market Analysis</a> &nbsp; · &nbsp; Exploratory Research</header><nav><a href="/">Tech Chart</a><a href="/sectors">US Sectors/Industries</a><a href="/fundamental-research">Fundamental Research</a><a href="/financial-factors">Factor Research Lab</a></nav><main><small>FROZEN CURRENT-MEMBER UNIVERSE · NOVEMBER 20, 2026 CUTOFF</small><h1>Technical Score Portfolio Research</h1><div class="notice"><strong>Strong scores did not outperform weak scores in this exploratory sample.</strong> Weak portfolios had higher downside risk. This is not historical-index or live-strategy validation. No model or production defaults were selected.</div><p>Compare fixed-horizon outcomes with daily equal-weight portfolios. Signals preserve the existing six indicators, 50/100-session averages and OBV flat-day subtraction. The 200-session ratio average remains part of the separate overbought/oversold calculation.</p>
<div class="controls"><label>Research Cohort<select id="cohort"><option value="unrestricted">Unrestricted Frozen Universe (1004)</option><option value="aligned">Coverage-Screened Sensitivity (998)</option></select></label><label>Execution Timing<select id="timing"><option value="cc">Prior-Close Diagnostic</option><option value="oo">Following-Open Sensitivity</option></select></label><label>Benchmark<select id="basis"><option value="sector">Matched Sector Exposure</option><option value="market">SPY Total-Return Proxy</option><option value="universe">Eligible Equal-Weight Universe</option></select></label><label>Chart Measure<select id="measure"><option value="wealth">Portfolio Wealth</option><option value="relative">Relative Wealth</option></select></label><label>Chart Groups<select id="groups"><option value="grouped">Grouped Scores</option><option value="individual">Individual Scores 0–6</option></select></label></div><p id="status" role="status">Loading saved research only. No market-data requests or recalculation.</p>
<section><h2 id="chart-title">Cumulative Wealth</h2><div class="chart"><div id="chart"></div><div id="legend" class="legend"></div></div><p id="chart-note" class="muted"></p></section>
<section><h2>Daily Portfolio Results</h2><div id="summary" class="table"></div><p class="muted">CAGR uses actual holding endpoints. Conditional annualization uses 252 observed invested sessions. Relative CAGR compounds paired portfolio/benchmark wealth; it is not an arithmetic return spread. Cost scenarios charge each gross stock-traded dollar, including initial funding. N/A is not zero.</p></section>
<section><h2>Fixed-Horizon Versus Daily Results</h2><label>Forward Horizon<select id="horizon"><option value="21">1 Month / 21 Sessions</option><option value="63">3 Months / 63 Sessions</option><option value="126">6 Months / 126 Sessions</option></select></label><p>Forward outcomes enter at the next open and exit at the horizon close. Total-return stock/sector outcomes use the same completed score formations. Overlapping forward means are not strategy CAGR; the daily comparison uses the corresponding formation-date window.</p><div id="forward" class="table"></div></section>
<details><summary>Risk, Turnover And Statistical Uncertainty</summary><div id="risk" class="table"></div><h3>Prespecified Hypotheses</h3><div id="hypotheses" class="table"></div><p>HAC uses 21 trading-session lags. Moving date blocks use 63 sessions and 500 deterministic replicates. Missing observations retain calendar positions. The primary two numerical tests use a conservative three-test Holm family; the timing/cohort screen is a sensitivity, not an untouched holdout. Score-versus-universe tests have a separate BH family. These adjustments do not remove selection, membership or restatement bias.</p></details>
<details><summary>Annual, Subperiod And Market-Regime Results</summary><label>Period<select id="period"><option>2016-2019</option><option>2020-2022</option><option>2023-2026</option><option>All Sectors Available 2019+</option><option>Prior SPY above 200DMA</option><option>Prior SPY below 200DMA</option></select></label><div id="subperiod" class="table"></div><p>Regimes use the prior session's SPY close versus its trailing 200-session average. Regime results are conditional annualized returns, not continuous calendar strategies.</p></details>
<details><summary>Preserved Nine-Box Forward Study — Original Price Basis</summary><label>Sampling<select id="legacy-mode"><option value="episodes">Episodes</option><option value="days">All Days</option></select></label><p>The existing strength/percentile cells, next-open timing, 21/63/126 horizons and original signal-price outcome basis are retained separately. These are price returns, not silently substituted total returns.</p><div id="legacy" class="table"></div></details>
<details open><summary>Coverage, Frozen Sources And Limitations</summary><p id="coverage"></p><ul id="limitations"></ul><p id="freeze" class="muted"></p></details><section><h2>Download Saved Results</h2><div id="downloads" class="downloads"></div><p>Downloads are derived research CSVs. Original company histories and expensive intermediate calculations are retained privately in the reproducible research snapshot. This page never initiates provider calls, database writes or research jobs.</p></section><footer>Exploratory current-member research. Full-universe FuMo Models A–F and 30-metric research remain a subsequent assignment.</footer></main><script type="module" src="/technical-research.js"></script></body></html>`;
export const technicalResearchScript = String.raw`
const el=id=>document.getElementById(id),pct=x=>Number.isFinite(x)?(100*x).toFixed(2)+'%':'N/A',num=x=>Number.isFinite(x)?x.toFixed(2):'N/A',pval=x=>Number.isFinite(x)?x<.001?'<0.001':x.toFixed(3):'N/A',esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let study;
function table(id,headers,rows){el(id).innerHTML='<table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr class="'+(String(r[0]).includes(' ')||r[0]==='All Eligible'?'grouped':'')+'">'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
function render(){const d=study.dataSets.find(x=>x.id===el('cohort').value),timing=el('timing').value,basis=el('basis').value,summary=d.summaries.filter(x=>x.timing===timing&&x.benchmark===basis),h=+el('horizon').value;el('status').textContent=d.label+' · '+(timing==='cc'?'Nonimplementable closing-fill diagnostic.':'Prior-close signal, next-open entry and following-open exit sensitivity; actual fills unverified.')+' '+(d.id==='unrestricted'?'Full-calendar CAGR is withheld where outcomes are missing.':'The ex-post availability screen adds survivorship/terminal-return bias.');
 table('summary',['Score','Full-Period CAGR','Conditional Ann.','Relative CAGR','Volatility','Max Drawdown','Avg N','Min N','Turnover / Year','CAGR @25bp'],summary.map(x=>[x.group,pct(x.fullPeriodCagr),pct(x.conditionalAnnualized),pct(x.relativeCagr),pct(x.annualVolatility),pct(x.maximumDrawdown),num(x.averageCount),x.minimumCount,num(x.annualOneWayTurnover),pct(x.cost25bps)]));
 table('risk',['Score','Information Ratio','Monthly Outperformance','Upside Capture','Downside Capture','Mean Signal Duration','Median Duration','Missing Days'],summary.map(x=>[x.group,num(x.informationRatio),pct(x.monthlyOutperformance),num(x.upsideCapture),num(x.downsideCapture),num(x.meanSignalDuration),num(x.medianSignalDuration),x.missing]));
 table('forward',['Score','Outcomes','Mean Absolute','Median Absolute','Mean Sector Excess','Sector Hit Rate','Matched Daily CAGR','Matched Daily Relative CAGR'],d.forwards.filter(x=>x.horizon===h).map(x=>{const m=d.matchedForward.find(y=>y.timing===timing&&y.group===x.group&&y.horizon===h);return[x.group,x.n,pct(x.meanAbsolute),pct(x.medianAbsolute),pct(x.meanSectorExcess),pct(x.hitRate),pct(m?.fullPeriodCagr),pct(m?.relativeCagr)];}));
 table('hypotheses',['Question','Mean Effect','HAC p','Holm p','63-Day Block 95% Interval'],d.hypotheses.filter(x=>x.timing===timing).map(x=>[x.hypothesis,x.hypothesis.startsWith('Strong')?(x.mean*10000).toFixed(3)+' bp/day':x.mean.toExponential(4),pval(x.p),pval(x.holmP),x.blockCI.low.toExponential(3)+' to '+x.blockCI.high.toExponential(3)]));
 table('subperiod',['Score','Period CAGR','Conditional Ann.','Sector Relative CAGR','Volatility','Max Drawdown','Observed / Missing'],d.subperiods.filter(x=>x.timing===timing&&x.period===el('period').value).map(x=>[x.group,pct(x.fullPeriodCagr),pct(x.conditionalAnnualized),pct(x.relativeCagr),pct(x.annualVolatility),pct(x.maximumDrawdown),x.observed+' / '+x.missing]));
 const legacy=(el('legacy-mode').value==='episodes'?d.legacyEpisodes:d.legacy).filter(x=>x.horizon===h);table('legacy',['Strength / Extension Cell','N','Mean Stock Price Return','Mean Sector Excess','Median Sector Excess'],legacy.map(x=>[['Strong','Neutral','Weak'][Math.floor(x.cell/3)]+' / '+['Oversold','Middle','Overbought'][x.cell%3],x.n,pct(x.meanAbsolute),pct(x.meanSectorExcess),pct(x.medianSectorExcess)]));
 const selected=el('groups').value==='individual'?['0','1','2','3','4','5','6']:['Weak 0-1','Neutral 2-4','Strong 5-6','All Eligible'],colors=['#b7524c','#9b8d65','#26766c','#263b49','#8467a2','#688342','#bb833b'],curves=selected.map(group=>({group,points:d.curves.find(c=>c.key===[timing,group,basis].join('|')).points.map(p=>el('measure').value==='relative'?p[0]/p[1]:p[0])}));const all=curves.flatMap(c=>c.points),lo=Math.min(1,...all),hi=Math.max(1,...all),x=i=>60+i/(study.months.length-1)*900,y=v=>285-(v-lo)/(hi-lo||1)*245;el('chart').innerHTML='<svg viewBox="0 0 1000 330" role="img" aria-label="Saved monthly cumulative portfolio wealth">'+Array.from({length:5},(_,i)=>{const v=lo+(hi-lo)*i/4;return'<line x1="60" x2="960" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e1e6df"/><text x="10" y="'+(y(v)+4)+'">'+v.toFixed(2)+'</text>';}).join('')+curves.map((c,k)=>'<path d="'+c.points.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ')+'" fill="none" stroke="'+colors[k]+'" stroke-width="2"/>').join('')+'<text x="60" y="315">'+study.months[0]+'</text><text x="880" y="315">'+study.months.at(-1)+'</text></svg>';el('legend').innerHTML=selected.map((s,i)=>'<span style="color:'+colors[i]+'">— '+esc(s)+'</span>').join('');el('chart-note').textContent=(d.id==='unrestricted'?'Observed-session chain only: missing portfolio/benchmark sessions are omitted together. Each curve can have a different observed-session set; this is not comparable full-calendar strategy wealth. ':'Complete observed calendar in the 998-company sensitivity; not a historically representative index. ')+(el('measure').value==='relative'?'Relative wealth is the ratio of paired compounded wealth, not accumulated arithmetic spreads.':'Wealth starts at 1; monthly endpoints are shown.');
 el('coverage').textContent='1011 frozen companies; 1004 eligible source histories; seven existing price quarantines excluded. Six securities have missing formed-position outcomes: BMNR, GLXY, HOLX, KVUE, ROKU and GH. The 998-company sensitivity excludes all six by a date-coverage rule, not a return threshold. IPOs enter only after valid score history. Current sector mappings are retrospective.';el('limitations').innerHTML=study.limitations.map(x=>'<li>'+esc(x)+'</li>').join('');el('freeze').textContent='Input freeze '+study.freeze.version+' · Source digest '+study.freeze.dataHash+' · Research cutoff '+study.freeze.cutoff;el('downloads').innerHTML=['summary','forward','monthly','subperiods','legacy','legacyEpisodes','hypotheses','uncertainty','matchedForward','coverage'].map(t=>'<a href="/technical-research.csv?table='+t+'&cohort='+d.id+'">'+esc(t)+' CSV</a>').join('');}
try{const r=await fetch('/technical-research-data.json');if(!r.ok)throw Error('Saved research unavailable');study=await r.json();for(const id of ['cohort','timing','basis','measure','groups','horizon','period','legacy-mode'])el(id).addEventListener('change',render);render();}catch(e){el('status').textContent='Saved research could not be loaded. No work was started.';}
`;
const encode = (rows) => {
  const keys = [...new Set(rows.flatMap(Object.keys))];
  return [keys, ...rows.map((r) => keys.map((k) => r[k] ?? ""))]
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            String(typeof v === "object" ? JSON.stringify(v) : v).replaceAll(
              '"',
              '""',
            ) +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
};
export function technicalResearchResponse(request) {
  const url = new URL(request.url),
    p = url.pathname;
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  };
  if (!["GET", "HEAD"].includes(request.method))
    return new Response("GET required", { status: 405, headers });
  let body, type;
  if (p === "/technical-research") {
    body = technicalResearchPage;
    type = "text/html";
  } else if (p === "/technical-research.js") {
    body = technicalResearchScript;
    type = "text/javascript";
  } else if (p === "/technical-research-data.json") {
    body = JSON.stringify(study);
    type = "application/json";
  } else if (p === "/technical-research.csv") {
    const d = study.dataSets.find(
        (x) => x.id === (url.searchParams.get("cohort") ?? "unrestricted"),
      ),
      key = url.searchParams.get("table") ?? "summary",
      mapping = {
        summary: "summaries",
        forward: "forwards",
        subperiods: "subperiods",
        legacy: "legacy",
        legacyEpisodes: "legacyEpisodes",
        hypotheses: "hypotheses",
        uncertainty: "uncertainty",
        matchedForward: "matchedForward",
      };
    if (!d) return new Response("Unknown cohort", { status: 400 });
    if (key === "coverage") body = technicalCoverageCsv;
    else if (key === "monthly")
      body = encode(
        d.curves.flatMap((c) => {
          const [timing, group, basis] = c.key.split("|");
          return c.points.map((p, i) => ({
            timing,
            group,
            basis,
            month: study.months[i],
            wealth: p[0],
            benchmarkWealth: p[1],
            relativeWealth: p[0] / p[1],
            cumulativeMissing: p[2],
          }));
        }),
      );
    else if (Object.hasOwn(mapping, key)) body = encode(d[mapping[key]]);
    else return new Response("Unknown saved table", { status: 400 });
    type = "text/csv";
    headers["Content-Disposition"] =
      'attachment; filename="technical-' + d.id + "-" + key + '.csv"';
  } else return new Response("Not found", { status: 404 });
  return new Response(request.method === "HEAD" ? null : body, {
    headers: { ...headers, "Content-Type": type + "; charset=utf-8" },
  });
}
