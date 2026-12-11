import { appNavigation, navigationStyle } from './navigation.js';
import { components } from './fundamental-math.js';
import { storedResearchCompanies } from './fundamental-data.js';

export const fundamentalPage = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Fundamental Momentum</title>
<style>${navigationStyle}
*{box-sizing:border-box}body{margin:0;background:#f6f5ef;color:#1f2b2f;font:15px system-ui,sans-serif}
main{max-width:1080px;margin:auto;padding:clamp(12px,4vw,36px)}
section{background:#fff;border:1px solid #ded2ab;border-radius:6px;padding:16px;margin-block:16px}
h1,h2{font-family:Georgia,serif}h1{margin-top:0}
form,.controls{display:flex;align-items:end;flex-wrap:wrap;gap:10px}
label{display:grid;gap:4px}input,select,button{font:inherit;padding:8px;border:1px solid #6b7778;border-radius:4px;background:white;color:inherit}
button{background:#1f2b2f;color:white;cursor:pointer}a{color:#175957}
.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.summary strong{display:block;font-size:1.25rem}canvas{width:100%;height:280px;display:block}
details{padding:10px 0;border-bottom:1px solid #ded2ab}summary{cursor:pointer;padding:6px}
.scroll{overflow-x:auto}table{border-collapse:collapse;font-size:.88rem;width:100%}th,td{padding:8px;text-align:left;border-bottom:1px solid #ddd}
</style></head><body>${appNavigation('fundamental')}<main>
<h1>Fundamental Momentum</h1>
<form id="ticker-form"><label>Ticker<input id="ticker" list="pilot" value="AAPL" maxlength="12" required></label>
<datalist id="pilot">${Object.entries(storedResearchCompanies).map(([symbol, name]) => '<option value="' + symbol + '">' + name + '</option>').join('')}</datalist>
<button>Load ticker</button></form>
<details><summary>Methodology Comparisons</summary><div class="controls">
<label>Methodology<select id="method"><option value="published">Published v1</option><option value="comparison">Research Comparison v2</option></select></label>
<label>Normalization<select id="normalization"><option value="rolling">Rolling</option><option value="expanding">Expanding Legacy Window</option></select></label>
<label>Window<select id="years"><option>5</option><option>10</option><option>15</option><option selected>20</option></select></label>
<label>Historical Anchor<input id="anchor" type="date" value="2011-09-01"></label>
<label>Current Observation<select id="include"><option value="false">Exclude</option><option value="true">Include</option></select></label>
<label>Z-Score Cap<select id="cap"><option>1</option><option selected>2</option><option>3</option><option>5</option><option>10</option></select></label>
<label>ROIC Definition<select id="roic-method"><option value="provider-quarterly">FMP Quarterly (Existing)</option><option value="ttm-net-income-proxy-v1">TTM Net Income / 5-Quarter Capital (Proxy)</option><option value="ttm-nopat-v1">TTM NOPAT / 5-Quarter Capital (Candidate)</option></select></label>
<button id="apply-method" type="button">Apply Methodology</button></div>
<p>Settings apply only to Research Comparison v2. The expanding anchor is the first transformed fiscal quarter included. At least 20 valid observations are required. Historical calculations use inputs available at that quarter; provider restatements remain a limitation.</p>
<p>Candidate ROIC: four-quarter operating income × (1 − four-quarter tax / pretax income), divided by the five-quarter average of equity + debt − cash (goodwill retained). The net-income proxy uses the same capital basis; YCharts’ precise invested-capital definition remains unconfirmed.</p></details>
<p id="status" role="status"></p>
<div id="report" hidden>
<section><h2 id="company"></h2><p id="metadata"></p><div class="summary" id="summary"></div><p id="quality"></p>
<p>Historical values may reflect provider restatements. The capped score is experimental.</p></section>
<section><h2 id="chart-title">Historical scores</h2><div class="controls">
<label>Date axis<select id="axis"><option value="periodEnd">Fiscal period end</option><option value="available">Data available</option></select></label>
<label>Range<select id="range"><option>1Y</option><option>3Y</option><option selected>5Y</option><option>10Y</option><option>20Y</option><option>ALL</option></select></label>
<label>Series<select id="series"><option value="composite">Composite</option>${Object.entries(components).map(([key,name]) => '<option value="' + key + '">' + name + '</option>').join('')}</select></label>
<label>Scores<select id="variant"><option value="both">Capped and uncapped</option><option value="capped">Capped</option><option value="uncapped">Uncapped</option></select></label>
<label>Y-Axis Scale<select id="scale"><option value="auto">Auto</option><option value="shared">Shared Across Six Models</option><option value="fixed">Fixed −3 to +3</option></select></label><label><input id="overlay" type="checkbox">Overlay Six Frozen Models (Composite)</label></div><p id="legend">Blue solid: capped · Brown dashed: uncapped</p>
<canvas id="plot" aria-label="Historical score chart" role="img"></canvas>
<label>Inspect quarter<select id="point"></select></label><p id="readout" aria-live="polite"></p></section>
<section><h2>Quarterly calculations</h2><a id="download" download>Download full CSV</a> · <a id="audit-download" download>Download Statement Audit CSV</a><p id="methodology-summary"></p><div id="calcs"></div></section>
</div></main><script src="/fundamental-momentum.js" defer></script></body></html>`;

function fundamentalClient(components) {
  const modelColors=['#105b76','#92551f','#347e66','#99557d','#9c7b18','#5071b8'];
  const byId = id => document.getElementById(id);
  const format = value => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumSignificantDigits: 6 }) : '—';
  const percentage = value => Number.isFinite(value) ? format(value * 100) + '%' : '—';
  const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const labels = ['Metric', 'Prior 12 average', 'Transformation', 'Historical mean', 'Population SD', 'Sample size', 'Normalization start', 'Normalization end', 'Raw z', 'Capped z', 'Reciprocal comparison transform', 'Reciprocal comparison z', 'Flags'];
  const listing = ['value','baseline','raw','mean','deviation','n','normalizationStart','normalizationEnd','z','capped','legacy','legacyZ'];
  const chart = byId('plot');
  let data;
  let published;
  let frozen = null;
  let frozenSymbol = null;
  let activeQuery = "";
  let visible = [];
  let points = [];
  let selected = null;
  let generation = 0;
  function values(row) {
    const key = byId('series').value;
    return key === 'composite' ? [row.robust, row.uncapped] : [row.components[key].capped, row.components[key].z];
  }
  function describe(row) {
    if (!row) return 'No available observations in this range.';
    const scores = values(row);
    return 'Fiscal period ' + row.periodEnd + ' · Available ' + (row.available || 'unknown') +
      ' · Capped ' + format(scores[0]) + ' · Uncapped ' + format(scores[1]) + (byId('series').value === 'composite' ? '' : ' · n=' + row.components[byId('series').value].n + ' · Normalization ' + (row.components[byId('series').value].normalizationStart || 'See CSV') + ' to ' + (row.components[byId('series').value].normalizationEnd || 'See CSV'));
  }
  function draw() {
    if (!data || byId('report').hidden) return;
    const width = chart.clientWidth;
    const height = chart.clientHeight;
    const pixel = devicePixelRatio || 1;
    chart.width = width * pixel;
    chart.height = height * pixel;
    const ctx = chart.getContext('2d');
    ctx.scale(pixel, pixel);
    const dateKey = byId('axis').value;
    const ordered = data.rows.filter(row => row[dateKey]).sort((a,b) => a[dateKey].localeCompare(b[dateKey]));
    const last = ordered.at(-1);
    const range = byId('range').value;
    const cutoff = last && new Date(last[dateKey]);
    if (cutoff && range !== 'ALL') cutoff.setUTCFullYear(cutoff.getUTCFullYear() - parseInt(range, 10));
    visible = ordered.filter(row => range === 'ALL' || new Date(row[dateKey]) >= cutoff);
    const point = byId('point');
    point.replaceChildren(...visible.map(row => {
      const option = element('option', row.periodEnd);
      option.value = row.fiscalQuarter;
      return option;
    }));
    const active = visible.find(row => row.fiscalQuarter === selected) ?? visible.at(-1);
    point.value = active?.fiscalQuarter ?? '';
    byId('readout').textContent = describe(active);
    points = [];
    if (!visible.length) return;
    const variant = byId('variant').value;
    const shown = variant === 'both' ? [0,1] : [variant === 'capped' ? 0 : 1];
    const scores = visible.flatMap(row => shown.map(i => values(row)[i])).filter(Number.isFinite);
    const overlay = byId('overlay').checked && byId('series').value === 'composite' && frozenSymbol === data.symbol && frozen;
    const shared = (byId('scale').value === 'shared' || overlay) && frozenSymbol === data.symbol && frozen;
    const periods = new Set(visible.map(r=>r.fiscalQuarter));
    const extra = shared ? Object.values(frozen.models).flatMap(rows=>rows.filter(r=>periods.has(r.fiscalQuarter)).flatMap(r=>byId('series').value === 'composite' ? [r.score] : [r.components[byId('series').value]?.z,r.components[byId('series').value]?.capped])).filter(Number.isFinite) : [];
    const lo = byId('scale').value === 'fixed' ? -3 : Math.min(-1,...scores,...extra);
    const hi = byId('scale').value === 'fixed' ? 3 : Math.max(1,...scores,...extra);
    byId('chart-title').textContent = data.symbol + ' · ' + data.company.name + ' · ' + (overlay ? 'Six Frozen Models' : byId('series').selectedOptions[0].textContent) + ' · ' + (overlay ? frozen.spec.id : data.methodology) + (overlay ? '' : data.settings ? ' · ' + data.settings.years + 'Y ' + data.settings.mode + ' · ' + data.settings.roic + ' · Cap ±' + data.settings.cap : ' · Published Defaults');
    byId('legend').textContent = overlay ? 'A native 20Y ±2 · B NOPAT 20Y ±2 · C NOPAT 10Y ±2 · D NOPAT 5Y ±2 · E NOPAT 10Y ±3 · F NOPAT 10Y uncapped. Readout uses the active methodology.' : 'Blue solid: capped · Brown dashed: uncapped';
    const start = Date.parse(visible[0][dateKey]);
    const end = Date.parse(visible.at(-1)[dateKey]);
    const x = row => 48 + (end === start ? 0.5 : (Date.parse(row[dateKey]) - start) / (end - start)) * (width - 60);
    const y = value => 14 + (hi - value) / (hi - lo) * (height - 46);
    ctx.font = '12px system-ui';
    ctx.fillStyle = '#1f2b2f';
    ctx.strokeStyle = '#889395';
    for (const tick of [hi, 0, lo]) ctx.fillText(format(tick), 2, y(tick) + 4, 42);
    ctx.beginPath();
    ctx.moveTo(48, y(0));
    ctx.lineTo(width - 12, y(0));
    ctx.stroke();
    const years = [...new Set(visible.map(r=>r[dateKey].slice(0,4)))];
    const stride = Math.max(1,Math.ceil(years.length/Math.max(2,Math.floor((width-60)/52))));
    years.filter((year,i)=>i%stride===0||i===years.length-1).forEach(year=>{const row=visible.find(r=>r[dateKey].startsWith(year));ctx.fillText(year,Math.min(width-42,x(row)),height-8);});
    points = visible.map(row => ({ x: x(row), row }));
    const colors=modelColors;
    if(overlay){const definition=byId('legend').textContent;byId('legend').replaceChildren(...Object.keys(frozen.models).map((id,i)=>{const span=document.createElement('span');span.textContent=id+' ';span.style.color=modelColors[i];span.style.fontWeight='bold';return span;}),document.createTextNode(' · '+definition));}
    if(byId('scale').value==='fixed')byId('legend').append(document.createTextNode(' · Fixed scale clips values outside ±3.'));
    const lines=overlay ? Object.entries(frozen.models).map(([model,rows],i)=>({color:colors[i],dash:false,value:row=>rows.find(r=>r.fiscalQuarter===row.fiscalQuarter)?.score})) : shown.map(index=>({color:index?'#92551f':'#105b76',dash:!!index,value:row=>values(row)[index]}));
    ctx.save();ctx.beginPath();ctx.rect(46,10,width-56,height-42);ctx.clip();
    for(const line of lines){ctx.strokeStyle=ctx.fillStyle=line.color;ctx.lineWidth=2;ctx.setLineDash(line.dash?[6,4]:[]);let prior=null;
      for(const row of visible){const value=line.value(row);if(!Number.isFinite(value)){prior=null;continue;}
        if(prior&&row.fiscalQuarter===prior.fiscalQuarter+1){ctx.beginPath();ctx.moveTo(x(prior),y(line.value(prior)));ctx.lineTo(x(row),y(value));ctx.stroke();}
        ctx.beginPath();ctx.arc(x(row),y(value),2.5,0,2*Math.PI);ctx.fill();prior=row;
      }
    }ctx.restore();
  }
  function render() {
    const { company, rows, symbol } = data;
    const current = rows.at(-1);
    const previous = rows.at(-2)?.fiscalQuarter === current.fiscalQuarter - 1 ? rows.at(-2) : null;
    byId('company').textContent = company.name + ' (' + symbol + ')';
    byId('metadata').textContent = [company.sector, company.industry, 'Fiscal period ' + current.periodEnd,
      'Available ' + (current.available ?? 'unknown'), data.refreshedAt ? 'Baseline refreshed ' + data.refreshedAt.slice(0,10) : null,
      data.stale ? 'Reporting history may be stale' : 'Recent fiscal period', data.freshness?.source==='validated-maintenance' ? 'Validated Current Statements · '+new Date(data.freshness.validatedAt).toISOString().slice(0,10)+' · Current revisions, not original-vintage history' : 'Baseline Statements'].filter(Boolean).join(' · ');
    const metrics = [
      ['Robust composite', format(current.robust)],
      ...(current.roicCandidate ? [['Raw ROIC · FMP Quarterly', percentage(current.roicCandidate.providerQuarterly)], ['Raw ROIC · Net Income Proxy', percentage(current.roicCandidate.netIncomeProxy)], ['Raw ROIC · NOPAT Candidate', percentage(current.roicCandidate.value)]] : []), ['Uncapped composite', format(current.uncapped)],
      ['Legacy Composite (Reciprocal Interest)', format(current.legacy)], ['Published v1 Composite' + (activeQuery ? ' · Baseline' : ''), format(published?.rows.at(-1)?.robust)], ['Previous quarter', format(previous?.robust)],
      ['Quarterly change', format(current.robust != null && previous?.robust != null ? current.robust - previous.robust : null)],
      ['Valid components', current.count + ' / 5'], ['Positive z-scores', current.scoreBreadth + ' / ' + current.count],
      ['Positive transformations', current.rawBreadth + ' / ' + current.rawCount],
      ...Object.entries(components).map(([key, label]) => [label, format(current.components[key].capped)]),
    ];
    byId('summary').replaceChildren(...metrics.map(([label,value]) => {
      const cell = element('div', label);
      cell.append(element('strong', value));
      return cell;
    }));
    byId('quality').textContent = [...data.flags, ...current.flags].map(flag => flag.replaceAll('_', ' ')).join(' · ');
    byId('download').href = '/api/fundamental-momentum?format=csv&symbol=' + encodeURIComponent(symbol) + activeQuery;
    byId('audit-download').textContent = 'Download baseline statement audit CSV';
    byId('audit-download').href = '/api/fundamental-momentum?format=audit-csv&symbol=' + encodeURIComponent(symbol);
    byId('methodology-summary').textContent = data.methodology + ' · ' + (data.settings ? (data.settings.mode === 'expanding' ? 'Expanding from ' + data.settings.anchor : data.settings.years + '-Year Rolling Window') + ' · Current ' + (data.settings.includeCurrent ? 'Included' : 'Excluded') + ' · Cap ±' + data.settings.cap + ' · ROIC: ' + ({'provider-quarterly':'FMP Quarterly','ttm-net-income-proxy-v1':'TTM Net Income Proxy','ttm-nopat-v1':'TTM NOPAT Candidate'}[data.settings.roic]) : 'Published v1: 80 prior quarterly slots, current excluded, cap ±2') + ' · ' + Object.entries(current.components).map(([key,c])=>key + ': n=' + c.n + ', ' + (c.normalizationStart || 'range not stored in v1') + ' to ' + (c.normalizationEnd || '—')).join(' · ');
    byId('calcs').replaceChildren(...rows.slice().reverse().map(row => {
      const details = element('details', '');
      details.append(element('summary', row.periodEnd + ' · Available ' + (row.available || 'unknown') +
        ' · Robust ' + format(row.robust) + ' · Uncapped ' + format(row.uncapped)));
      details.addEventListener('toggle', () => {
        if (!details.open || details.children.length > 1) return;
        details.append(element('p', 'Eligible session ' + (row.eligibleSession || 'unknown') + ' · Earnings release ' +
          (row.earningsDate || 'unknown') + ' · Valid components ' + row.count + '/5 · Positive z-scores ' +
          row.scoreBreadth + '/' + row.count + ' · Positive transformations ' + row.rawBreadth + '/' + row.rawCount +
          ' · Legacy ' + format(row.legacy) + ' · ' + row.flags.map(flag => flag.replaceAll('_', ' ')).join(' · ')));
        for (const [kind, source] of Object.entries(row.sources)) {
          details.append(element('p', kind + ' · Filed ' + (source.filingDate || 'unknown') +
            ' · Accepted ' + (source.acceptedAt || 'unknown') + ' · Available ' + (source.availability || 'unknown')));
        }
        const wrapper = element('div', '');
        wrapper.className = 'scroll';
        const table = element('table', '');
        const head = table.createTHead().insertRow();
        for (const label of ['Component', ...labels]) head.append(element('th', label));
        const body = table.createTBody();
        for (const [key, label] of Object.entries(components)) {
          const component = row.components[key];
          const tr = body.insertRow();
          tr.append(element('th', label), ...listing.map(field => element('td', field.startsWith('normalization') ? component[field] || '—' : format(component[field]))),
            element('td', component.flags.map(flag => flag.replaceAll('_', ' ')).join(', ')));
        }
        wrapper.append(table);
        details.append(wrapper);
      });
      return details;
    }));
    byId('report').hidden = false;
    draw();
  }
  async function load() {
    const request = ++generation;
    const symbol = byId('ticker').value.trim().toUpperCase();
    byId('report').hidden = true;
    byId('status').textContent = 'Loading ' + symbol + '…';
    try {
      activeQuery = '';
      if (byId('method').value === 'comparison') activeQuery = '&' + new URLSearchParams({view:'comparison',mode:byId('normalization').value,years:byId('years').value,anchor:byId('anchor').value,includeCurrent:byId('include').value,cap:byId('cap').value,roic:byId('roic-method').value});
      const response = await fetch('/api/fundamental-momentum?symbol=' + encodeURIComponent(symbol) + activeQuery);
      const result = await response.json();
      if (request !== generation) return;
      if (!response.ok) throw Error(result.error);
      if (!result.rows.length) throw Error('No stored history for ' + symbol + ' yet.');
      published = activeQuery ? await (await fetch('/api/fundamental-momentum?symbol=' + encodeURIComponent(symbol) + '&view=baseline')).json() : result;
      if (request !== generation) return;
      data = result;
      selected = null;
      if(byId('scale').value==='shared'||byId('overlay').checked)await loadFrozen();
      if(request!==generation)return;
      render();
      byId('status').textContent = '';
    } catch (error) {
      if (request === generation) byId('status').textContent = error.message;
    }
  }
  async function loadFrozen(){
    if(frozenSymbol===data?.symbol&&frozen)return;
    const symbol=data?.symbol;if(!symbol)return;
    const response=await fetch('/api/fundamental-models?symbol='+encodeURIComponent(symbol));const result=await response.json();if(!response.ok)throw Error(result.error);if(data?.symbol!==symbol)return;frozen=result;frozenSymbol=symbol;
  }
  for(const id of ['scale','overlay'])byId(id).addEventListener('change',async()=>{try{if(byId('scale').value==='shared'||byId('overlay').checked)await loadFrozen();draw();}catch(error){byId('status').textContent=error.message;}});
  byId('apply-method').addEventListener('click', load);
  byId('ticker-form').addEventListener('submit', event => { event.preventDefault(); load(); });
  for (const id of ['axis','range','series','variant']) byId(id).addEventListener('change', draw);
  byId('point').addEventListener('change', event => {
    selected = Number(event.target.value);
    byId('readout').textContent = describe(visible.find(row => row.fiscalQuarter === selected));
  });
  chart.addEventListener('pointermove', event => {
    const x = event.clientX - chart.getBoundingClientRect().left;
    const nearest = points.reduce((best, point) => !best || Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best, null);
    if (nearest) {
      selected = nearest.row.fiscalQuarter;
      byId('point').value = selected;
      byId('readout').textContent = describe(nearest.row);
    }
  });
  new ResizeObserver(draw).observe(chart);
  load();
}

export const fundamentalScript = 'const __name=(fn)=>fn;\n(' + fundamentalClient.toString() + ')(' + JSON.stringify(components) + ');';
