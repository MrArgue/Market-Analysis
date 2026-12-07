import fs from "node:fs";
import { readCsv } from "./research-csv.mjs";
const root = "../../outputs/fumo-full",
  r = JSON.parse(fs.readFileSync(root + "/study-results.json")),
  curves = {};
for (const row of readCsv(root + "/monthly-wealth.csv")) {
  const k = [row.model, row.cohort, row.rebalance, row.group, row.basis].join(
    "|",
  );
  (curves[k] ??= []).push([
    row.date,
    +row.wealth,
    +row.benchmarkWealth,
    +row.cumulativeMissing,
  ]);
}
const data = {
  summary: r.summary,
  hypotheses: r.hypotheses,
  forward: r.forward,
  curves,
};
const script = `const data=JSON.parse(document.getElementById('data').textContent),el=id=>document.getElementById(id),pct=x=>Number.isFinite(x)?(100*x).toFixed(2)+'%':'N/A',num=x=>Number.isFinite(x)?x.toFixed(2):'N/A';function table(id,h,rows){el(id).innerHTML='<table><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</table>';}function render(){const m=el('model').value,c=el('cohort').value,b=el('rebalance').value,basis=el('basis').value,relative=el('measure').value==='relative',groups=el('groups').value==='quadrants'?['Q1','Q2','Q3','Q4','All']:el('groups').value==='level'?['Positive','Negative','Zero','All']:el('groups').value==='direction'?['Rising','Falling','Unchanged','Noncomparable','All']:Array.from({length:el('groups').value==='quintiles'?5:10},(_,i)=>(el('groups').value==='quintiles'?'Quintile ':'Decile ')+(i+1));const rows=data.summary.filter(x=>x.model===m&&x.cohort===c&&x.rebalance===b&&x.benchmark===basis&&groups.includes(x.group));table('summary',['Group','Gross CAGR','Net25bp','Relative CAGR','Volatility','MaxDD','Beta','Mean Holdings','Turnover','Missing Days'],rows.map(x=>[x.group,pct(x.fullPeriodCagr),pct(x.cost25bps),pct(x.relativeCagr),pct(x.annualVolatility),pct(x.maximumDrawdown),num(x.beta),num(x.averageCount),num(x.annualOneWayTurnover),x.missing]));const colors=['#28786c','#a78334','#b95c54','#455d80','#253537','#8666a1','#7a924c','#bd793c','#4a8587','#a95689'],lines=groups.map(g=>({g,p:data.curves[[m,c,b,g,basis].join('|')]})),values=lines.flatMap(l=>l.p.map(p=>relative?p[1]/p[2]:p[1])),lo=Math.min(1,...values),hi=Math.max(1,...values),x=i=>60+900*i/(lines[0].p.length-1),y=v=>285-245*(v-lo)/(hi-lo||1);el('chart').innerHTML='<svg viewBox="0 0 1000 330">'+Array.from({length:5},(_,i)=>{const v=lo+(hi-lo)*i/4;return '<text x="5" y="'+y(v)+'">'+v.toFixed(2)+'</text><line x1="60" x2="960" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e0e5df"/>';}).join('')+lines.map((l,k)=>'<path fill="none" stroke="'+colors[k]+'" stroke-width="2" d="'+l.p.map((p,i)=>(i?'L':'M')+x(i)+','+y(relative?p[1]/p[2]:p[1])).join(' ')+'"/>').join('')+'<text x="60" y="320">2016-06</text><text x="880" y="320">2026-11</text></svg>';el('legend').innerHTML=groups.map((g,i)=>'<span style="color:'+colors[i]+'">— '+g+'</span>').join(' &nbsp; ');el('warning').textContent=lines.some(l=>l.p.at(-1)[3]>0)?'Missing outcomes: chart is a paired observed-session chain, not full-calendar strategy wealth. CAGR is withheld where incomplete.':'Complete displayed holding paths for this cohort; current-member and source-vintage biases remain.';const hyp=data.hypotheses.filter(x=>x.model===m&&x.cohort===c&&x.basis===(basis==='market'?'absolute':basis));table('hyp',['Daily Primary Hypothesis','Mean bp/day','HAC p','Holm p','63-Session Block95%CI'],hyp.map(x=>[x.hypothesis,num(x.mean*10000),num(x.p),num(x.holmP),num(x.blockCI.low*10000)+' to '+num(x.blockCI.high*10000)]));const h=+el('horizon').value,forward=data.forward.filter(x=>x.model===m&&x.cohort===c&&x.horizon===h&&x.basis===(basis==='market'?'absolute':basis)&&groups.includes(x.group));table('forward',['Group','Mean Date Return','Observed Stock Mean','Median','Hit Rate','Formed','Missing','Complete Dates'],forward.map(x=>[x.group,pct(x.meanDateReturn),pct(x.meanStockReturn),pct(x.median),pct(x.hitRate),x.formed,x.missing,x.completeDates]));}for(const id of ['model','cohort','rebalance','basis','measure','groups','horizon'])el(id).addEventListener('change',render);render();`;
const select = (id, label, values) =>
  "<label>" +
  label +
  '<select id="' +
  id +
  '">' +
  values
    .map(([v, l]) => '<option value="' + v + '">' + l + "</option>")
    .join("") +
  "</select></label>";
const html =
  '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fundamental Momentum Research</title><style>*{box-sizing:border-box}body{margin:0;background:#f6f4ed;color:#203034;font:14px Arial;overflow-wrap:anywhere}header{padding:20px 3%;background:#203034;color:#ead9a3;font:25px Georgia}main{max-width:1450px;margin:auto;padding:24px 3%}h1,h2{font-family:Georgia;font-weight:400}.notice{padding:16px;background:#ebe5d3;border-left:4px solid #aa954d;line-height:1.6}.controls{display:flex;flex-wrap:wrap;gap:12px;background:#e9e9df;padding:14px;margin:20px 0}label{display:grid;gap:6px;min-width:0;font-size:12px}select{padding:7px;border:1px solid #bfc7be;max-width:100%;min-width:0}.table{overflow:auto}table{width:100%;border-collapse:collapse;white-space:nowrap;background:white}th{background:#203034;color:#eee0b8}th,td{padding:10px;text-align:right;border-bottom:1px solid #e2e6dc}th:first-child,td:first-child{text-align:left}.chart{background:white;border:1px solid #d5d9cc;padding:12px}svg{width:100%}svg text{font:12px Arial;fill:#637177}p{line-height:1.6}a{color:#286b68}.downloads{display:flex;gap:16px;flex-wrap:wrap}@media(max-width:600px){main{padding:15px 10px}.controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}</style></head><body><header>Market Analysis · Research Review</header><main><h1>Full-Universe Fundamental Momentum</h1><div class="notice"><b>No primary test is significant after the frozen144-test correction.</b> Rising FuMo and Q1 have favorable matched-sample point estimates, but this is exploratory current-member research, not a winning-model selection or formal historical strategy validation. No production deployment.</div><p>Frozen November20,2026 data. The matched universe averages338companies/day, not1,011valid daily scores. Source revisions, reporting-date limitations, historical sector mappings, excluded financials and missing terminal returns remain material.</p><div class="controls">' +
  select(
    "model",
    "Frozen Model",
    [..."ABCDEF"].map((x) => [x, x]),
  ) +
  select("cohort", "Coverage", [
    ["all-six-matched", "All-Six Matched"],
    ["model-specific", "Model-Specific"],
  ]) +
  select("rebalance", "Rebalancing", [
    ["daily", "Daily"],
    ["monthly", "Monthly"],
    ["report-driven", "Report-Driven Sensitivity"],
  ]) +
  select("basis", "Benchmark", [
    ["sector", "Matched Sector"],
    ["universe", "Eligible Universe"],
    ["market", "SPY"],
  ]) +
  select("measure", "Chart", [
    ["wealth", "Portfolio Wealth"],
    ["relative", "Relative Wealth"],
  ]) +
  select("groups", "Classification", [
    ["quadrants", "Quadrants"],
    ["level", "Positive / Negative"],
    ["direction", "Rising / Falling"],
    ["quintiles", "Quintiles"],
    ["deciles", "Deciles"],
  ]) +
  '</div><h2>Cumulative Wealth</h2><div class="chart"><div id="chart"></div><div id="legend"></div></div><p id="warning"></p><h2>Portfolio Results</h2><div id="summary" class="table"></div><p>Fees charge each gross stock-traded dollar, including funding. Relative CAGR is geometric paired wealth, not a simple arithmetic spread. N/A is not zero. Monthly weights drift between rebalances; report-driven also responds to eligibility/rank membership changes.</p><h2>Primary Hypotheses</h2><div id="hyp" class="table"></div><p>These are daily tests regardless of selected rebalance. SPY selection shows absolute hypotheses/forward returns; sector/universe selections show corresponding arithmetic excess returns. HAC21;63-session blocks;500replicates; Holm across144tests.</p><h2>Fixed-Horizon Outcomes</h2>' +
  select(
    "horizon",
    "Calendar-Month Horizon",
    [1, 3, 6, 12].map((x) => [x, x + " Months"]),
  ) +
  '<div id="forward" class="table"></div><p>Next-open entry after completed month-end, open exit at calendar-month anniversary. Incomplete outcomes remain in missing counts; observed-only means are distinct from complete-date means. Overlapping observations are not independent trades and forward means are not CAGR.</p><h2>Saved Exports</h2><div class="downloads">' +
  [
    "portfolio-summary",
    "forward-returns",
    "primary-hypotheses",
    "model-coverage-summary",
    "company-model-coverage",
    "formation-group-counts",
    "quadrant-transitions",
    "signal-duration",
    "rank-ic-summary",
    "score-change-rank-ic",
    "annual-subperiod-regimes",
    "sector-forward-returns",
    "research-exclusions",
  ]
    .map((p) => '<a href="exports/' + p + '.csv">' + p + " CSV</a>")
    .join("") +
  '</div><p>This offline review performs no provider calls, database writes, job creation or research recalculation. Read the findings and protocol alongside the CSVs.</p><script id="data" type="application/json">' +
  JSON.stringify(data).replaceAll("<", "\\u003c") +
  "</script><script>" +
  script +
  "</script></main></body></html>";
fs.writeFileSync(root + "/fundamental-momentum-preview.html", html);
console.log(
  JSON.stringify({
    htmlBytes: Buffer.byteLength(html),
    series: Object.keys(curves).length,
  }),
);
