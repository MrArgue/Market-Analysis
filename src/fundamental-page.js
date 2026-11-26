import { appNavigation, navigationStyle } from './navigation.js';
import { components } from './fundamental-math.js';
import { pilot } from './fundamental-data.js';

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
<datalist id="pilot">${Object.entries(pilot).map(([symbol, name]) => '<option value="' + symbol + '">' + name + '</option>').join('')}</datalist>
<button>Load ticker</button></form>
<p id="status" role="status"></p>
<div id="report" hidden>
<section><h2 id="company"></h2><p id="metadata"></p><div class="summary" id="summary"></div><p id="quality"></p>
<p>Historical values may reflect provider restatements. The capped score is experimental.</p></section>
<section><h2>Historical scores</h2><div class="controls">
<label>Date axis<select id="axis"><option value="periodEnd">Fiscal period end</option><option value="available">Data available</option></select></label>
<label>Range<select id="range"><option>1Y</option><option>3Y</option><option selected>5Y</option><option>10Y</option><option>20Y</option><option>ALL</option></select></label>
<label>Series<select id="series"><option value="composite">Composite</option>${Object.entries(components).map(([key,name]) => '<option value="' + key + '">' + name + '</option>').join('')}</select></label>
<label>Scores<select id="variant"><option value="both">Capped and uncapped</option><option value="capped">Capped</option><option value="uncapped">Uncapped</option></select></label>
</div><p id="legend">Blue solid: capped · Brown dashed: uncapped</p>
<canvas id="plot" aria-label="Historical score chart" role="img"></canvas>
<label>Inspect quarter<select id="point"></select></label><p id="readout" aria-live="polite"></p></section>
<section><h2>Quarterly calculations</h2><a id="download" download>Download full CSV</a><div id="calcs"></div></section>
</div></main><script src="/fundamental-momentum.js" defer></script></body></html>`;

function fundamentalClient(components) {
  const byId = id => document.getElementById(id);
  const format = value => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumSignificantDigits: 6 }) : '—';
  const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const labels = ['Metric', 'Prior 12 average', 'Transformation', 'Historical mean', 'Population SD', 'Sample size', 'Raw z', 'Capped z', 'Legacy transform', 'Legacy z', 'Flags'];
  const listing = ['value','baseline','raw','mean','deviation','n','z','capped','legacy','legacyZ'];
  const chart = byId('plot');
  let data;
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
      ' · Capped ' + format(scores[0]) + ' · Uncapped ' + format(scores[1]);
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
    const lo = Math.min(-1, ...scores);
    const hi = Math.max(1, ...scores);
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
    ctx.fillText(visible[0][dateKey], 48, height - 8);
    if (width > 230 && start !== end) ctx.fillText(visible.at(-1)[dateKey], width - 83, height - 8);
    points = visible.map(row => ({ x: x(row), row }));
    for (const index of shown) {
      ctx.strokeStyle = ctx.fillStyle = index ? '#92551f' : '#105b76';
      ctx.lineWidth = 2;
      ctx.setLineDash(index ? [6, 4] : []);
      let prior = null;
      for (const row of visible) {
        const value = values(row)[index];
        if (!Number.isFinite(value)) { prior = null; continue; }
        if (prior && row.fiscalQuarter === prior.fiscalQuarter + 1) {
          ctx.beginPath();
          ctx.moveTo(x(prior), y(values(prior)[index]));
          ctx.lineTo(x(row), y(value));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x(row), y(value), 2.5, 0, 2 * Math.PI);
        ctx.fill();
        prior = row;
      }
    }
  }
  function render() {
    const { company, rows, symbol } = data;
    const current = rows.at(-1);
    const previous = rows.at(-2)?.fiscalQuarter === current.fiscalQuarter - 1 ? rows.at(-2) : null;
    byId('company').textContent = company.name + ' (' + symbol + ')';
    byId('metadata').textContent = [company.sector, company.industry, 'Fiscal period ' + current.periodEnd,
      'Available ' + (current.available ?? 'unknown'), 'Refreshed ' + data.refreshedAt.slice(0,10),
      data.stale ? 'Reporting history may be stale' : 'Recent fiscal period'].filter(Boolean).join(' · ');
    const metrics = [
      ['Robust composite', format(current.robust)], ['Uncapped composite', format(current.uncapped)],
      ['Legacy comparison', format(current.legacy)], ['Previous quarter', format(previous?.robust)],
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
    byId('download').href = '/api/fundamental-momentum?format=csv&symbol=' + encodeURIComponent(symbol);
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
          tr.append(element('th', label), ...listing.map(field => element('td', format(component[field]))),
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
      const response = await fetch('/api/fundamental-momentum?symbol=' + encodeURIComponent(symbol));
      const result = await response.json();
      if (request !== generation) return;
      if (!response.ok) throw Error(result.error);
      if (!result.rows.length) throw Error('No stored history for ' + symbol + ' yet.');
      data = result;
      selected = null;
      render();
      byId('status').textContent = '';
    } catch (error) {
      if (request === generation) byId('status').textContent = error.message;
    }
  }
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
