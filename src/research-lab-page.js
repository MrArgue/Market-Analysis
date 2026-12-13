import {appNavigation, navigationStyle} from "./navigation.js";
import {studies} from "./research-lab-catalog.js";
import snapshots from "./research-lab-data.json" with {type: "json"};

const root = "/research-lab";
const byId = new Map(studies.map(study => [study.id, study]));
const repository = "https://github.com/MrArgue/Market-Analysis";
const articlePath = study => root + "/" + study.id;
const pinnedFile = (study, path) => repository + "/blob/" + study.revision + "/" + path;
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

const style = `
${navigationStyle}
:root{color-scheme:light;color:#1f2b2f;background:#f6f5ef;font:16px/1.55 system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0}main{max-width:1200px;margin:auto;padding:36px 24px 56px}
h1,h2,h3,p{margin:0}h1{font-size:clamp(2rem,5vw,3.2rem);line-height:1.12;letter-spacing:-.035em}
h2{font-size:1.35rem}h3{font-size:1.1rem}a{color:#155c54;text-underline-offset:3px}
p+p{margin-top:.65rem}.intro{color:#42534f;max-width:75ch;margin-top:12px}
.meta{margin:12px 0;color:#42534f}.back{display:inline-block;margin-bottom:14px}
.findings{border-left:4px solid #2d7567;padding:12px 16px;background:#e6efe8;margin:18px 0}
.findings dl{margin:0}
.wealth{margin:14px 0;color:#344944}.wealth svg{width:100%;max-width:800px;display:block}
.wealth text{fill:currentColor;font-size:15px}.wealth .grid{stroke:#d5dacf;stroke-width:1}
.wealth .series{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}
.wealth ul{display:flex;gap:6px 18px;flex-wrap:wrap;list-style:none;padding:0;margin:8px 0}.wealth li::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin:0 7px 1px 0}
.wealth li span{color:#1f2b2f}
.wealth .s0{color:#106357;stroke:#106357}.wealth .s1{color:#9b3a32;stroke:#9b3a32;stroke-dasharray:6 3}
.wealth .s2{color:#324d84;stroke:#324d84}.wealth .s3{color:#85521f;stroke:#85521f;stroke-dasharray:6 3}
.wealth .s4{color:#763785;stroke:#763785;stroke-dasharray:2 3}.wealth .s5{color:#4b641e;stroke:#4b641e;stroke-dasharray:2 3}
.catalog{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:14px;margin:24px 0}
.card,.panel,details{border:1px solid #d5dacf;background:#fffef9;border-radius:8px;padding:18px}
.card p{margin-top:8px}.panel,details{margin-top:20px}summary{cursor:pointer;font-weight:650}
dl{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:0}
dt{font-weight:650}dd{margin:0;color:#3d514b}.views{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}
.views a{padding:6px 12px;border:1px solid #c6d3c8;border-radius:5px}
.views [aria-current]{background:#1f4d46;color:#fff}form{display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin-bottom:16px}
.filter{display:grid;gap:4px}.filter label{font-weight:650;font-size:.9rem}select,button{font:inherit;color:inherit;padding:7px 9px;max-width:100%;border:1px solid #a7b6ae;border-radius:4px;background:white}
button{background:#1f4d46;color:white;cursor:pointer}.table{overflow-x:auto;margin:14px 0}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.9rem}
th,td{padding:8px 10px;border-bottom:1px solid #e1e5dc;text-align:left;white-space:nowrap}
thead th{background:#e6efe8;white-space:normal;min-width:95px}
tbody th{font-weight:600}tbody tr:nth-child(even){background:#f4f7f1}.note{margin-top:10px;color:#42534f}
.sources li+li{margin-top:6px}code{overflow-wrap:anywhere}a:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible,.table:focus-visible{outline:3px solid #875f21;outline-offset:3px}
@media(max-width:560px){main{padding:24px 14px 40px}dl{grid-template-columns:1fr}form>*{max-width:100%;min-width:0}.wealth text{font-size:21px}}
`;

const layout = (title, content) => `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHTML(title)} · Market Analysis</title><link rel="stylesheet" href="${root}/style.css"></head>
<body>${appNavigation("lab")}<main>${content}</main></body></html>`;

function catalog() {
  return layout("Research Lab", `<h1>Research Lab</h1>
<p class="intro">Explore saved empirical studies from frozen data. Table controls select existing results.</p>
<section class="catalog" aria-label="Completed studies">${studies.map(study => `<article class="card">
<h2><a href="${articlePath(study)}">${escapeHTML(study.title)}</a></h2>
<p>${escapeHTML(study.description)}</p><p class="meta">Data through <time>${study.cutoff}</time></p></article>`).join("")}</section>
<section class="panel"><h2>Other research tools</h2>
<p><a href="/historical-research">Historical signal outcomes</a> · <a href="/fundamental-research">Earlier frozen FuMo samples</a> · <a href="/financial-factors">Financial Factor Lab</a></p></section>
<section class="panel"><h2>Future studies and configurable backtesting</h2>
<p>Historical S&amp;P 500 membership, valuation, factors and macro-conditioned signals can use the same study format. Configurable backtesting is proposed future work.</p></section>`);
}

const displayPercent = value => (Number(value) * 100).toFixed(2) + "%";
function display(value, format, hypothesis) {
  if (value === "") return "N/A";
  if (format === "percent") return displayPercent(value);
  if (format === "number") return Number(value).toFixed(2);
  if (format === "count") return Number(value).toLocaleString("en-US");
  if (format === "multiple") return Number(value).toFixed(2) + "×";
  if (format === "pValue") return Number(value) < 0.001 ? "<0.001" : Number(value).toFixed(3);
  if (format === "technicalEffect") {
    return hypothesis.includes("semivariance") ? Number(value).toExponential(3) : displayPercent(value);
  }
  if (format === "interval" || format === "technicalInterval") {
    const {low, high} = JSON.parse(value);
    const formatBound = format === "technicalInterval" && hypothesis.includes("semivariance")
      ? number => number.toExponential(3) : displayPercent;
    return Number.isFinite(low) && Number.isFinite(high)
      ? formatBound(low) + " to " + formatBound(high) : "N/A";
  }
  if (value === "true" || value === "false") return value === "true" ? "Yes" : "No";
  return value;
}

function selection(table, rows, params) {
  const filters = Object.entries(table.filters).map(([key, filter], index) => {
    const values = [...new Set(rows.map(row => row[index]))];
    const value = params.get(key) ?? filter.initial;
    return {...filter, key, values, value};
  });
  if (filters.some(filter => !filter.values.includes(filter.value))) return null;
  return {
    filters,
    rows: rows.filter(row => filters.every(({value}, index) => row[index] === value)),
  };
}

function filterForm(view, filters) {
  if (!filters.length) return "";
  return `<form method="get" action="#saved-results"><input type="hidden" name="view" value="${view}">${filters.map(filter => `
<div class="filter"><label for="filter-${filter.key}">${filter.label}</label><select id="filter-${filter.key}" name="${filter.key}">${filter.values.map(value => `
<option value="${escapeHTML(value)}"${value === filter.value ? " selected" : ""}>${escapeHTML(filter.options[value] ?? value)}</option>`).join("")}</select></div>`).join("")}<button>Apply filters</button></form>`;
}

function results(table, selected) {
  const columns = Object.values(table.columns).map(column => typeof column === "string" ? [column] : column);
  const label = escapeHTML(table.label);
  if (!selected.rows.length) return "<p>No saved rows match these filters.</p>";
  return `<div class="table" tabindex="0" role="region" aria-label="${label} table"><table aria-label="${label}"><thead><tr>
${columns.map(([heading]) => `<th scope="col">${heading}</th>`).join("")}</tr></thead><tbody>
${selected.rows.map(row => {
    const values = row.slice(selected.filters.length);
    return "<tr>" + values.map((value, index) => {
      const cell = escapeHTML(display(value, columns[index][1], values[0]));
      return index === 0 ? `<th scope="row">${cell}</th>` : `<td>${cell}</td>`;
    }).join("") + "</tr>";
  }).join("\n")}</tbody></table></div>`;
}

function wealthChart(selected) {
  const groups = new Map();
  for (const row of selected.rows) {
    const [group, date, wealth, , missing] = row.slice(selected.filters.length);
    if (wealth === "") continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({date, time: Date.parse(date), wealth: Number(wealth), missing: Number(missing)});
  }
  const series = [...groups.values()];
  if (!series.length) return "<p>No saved chart points match these filters.</p>";
  const points = series.flat();
  const times = points.map(({time}) => time);
  const values = points.map(({wealth}) => wealth);
  const start = Math.min(...times), end = Math.max(...times);
  const low = Math.min(1, ...values), high = Math.max(1, ...values);
  const x = time => 62 + 544 * (time - start) / (end - start || 1);
  const y = value => 218 - 190 * (value - low) / (high - low || 1);
  const ticks = Array.from({length: 5}, (_, index) => low + (high - low) * index / 4);
  const dateLabel = time => new Date(time).toISOString().slice(0, 7);
  return `<figure class="wealth">
<svg viewBox="0 0 620 255" role="img" aria-label="Saved monthly gross wealth by signal group">
${ticks.map(value => `<line class="grid" x1="62" x2="606" y1="${y(value)}" y2="${y(value)}"/><text x="3" y="${y(value) + 4}">${value.toFixed(1)}×</text>`).join("")}
${series.map((points, index) => `<polyline class="series s${index}" points="${points.map(({time, wealth}) => x(time).toFixed(2) + "," + y(wealth).toFixed(2)).join(" ")}"/>`).join("")}
<text x="62" y="250">${dateLabel(start)}</text><text x="606" y="250" text-anchor="end">${dateLabel(end)}</text></svg>
<figcaption>Last saved gross wealth multiple and cumulative missing sessions</figcaption><ul>
${[...groups].map(([label, points], index) => {
    const last = points.at(-1);
    return `<li class="s${index}"><span>${escapeHTML(label)} · ${last.wealth.toFixed(2)}× · ${last.missing} missing</span></li>`;
  }).join("")}</ul></figure>`;
}

function studyPage(study, view, table, data, selected) {
  const download = new URLSearchParams({view, ...Object.fromEntries(selected.filters.map(({key, value}) => [key, value]))});
  const tabLink = (id, entry) => {
    const query = new URLSearchParams({view: id});
    for (const {key, value} of selected.filters) {
      if (Object.hasOwn(entry.filters, key)) query.set(key, value);
    }
    return `?${escapeHTML(query.toString())}#saved-results`;
  };
  return layout(study.title, `<a class="back" href="${root}">All studies</a>
<h1>${escapeHTML(study.title)}</h1><p class="intro">${escapeHTML(study.description)}</p>
<p class="meta">Frozen results · Data through <time>${study.cutoff}</time> · <a href="${repository}/pull/${study.pull}">Research PR #${study.pull}</a></p>
<section class="findings" aria-label="Findings"><dl>
<div><dt>Return generation</dt><dd>${escapeHTML(study.returnFinding)}</dd></div>
<div><dt>Risk management</dt><dd>${escapeHTML(study.riskFinding)}</dd></div>
</dl></section>
<details open><summary>Study design and limitations</summary><dl>
<div><dt>Universe</dt><dd>${escapeHTML(study.universe)}</dd></div>
<div><dt>Methodology</dt><dd>${escapeHTML(study.methodology)}</dd></div>
<div><dt>Data vintage</dt><dd>${escapeHTML(study.vintage)}</dd></div>
<div><dt>Survivorship and availability</dt><dd>${escapeHTML(study.bias)}</dd></div>
</dl></details>
<section class="panel" id="saved-results"><h2>Saved results</h2>
<p class="note">These controls select calculated results from the study freeze. Configurable backtesting is future work.</p>
<nav class="views" aria-label="Result views">${Object.entries(study.tables).map(([id, entry]) => `<a href="${tabLink(id, entry)}"${id === view ? ' aria-current="page"' : ""}>${entry.label}</a>`).join("")}${study.detailedView ? `<a href="${study.detailedView}">Wealth chart and detailed results</a>` : ""}</nav>
${filterForm(view, selected.filters)}
<p class="note">${escapeHTML(table.note)}${table.chart ? "" : " N/A indicates an unavailable or withheld result."}</p>
${table.chart ? wealthChart(selected) : results(table, selected)}<p><a href="${articlePath(study)}/table.csv?${escapeHTML(download.toString())}">Download selected rows (CSV)</a></p>

</section>
<details><summary>Canonical artifacts and provenance</summary>
<p class="note">CSV values retain saved precision. Plain-text source hashes use LF line endings. Gzip hashes cover the archived bytes.</p>
<ul class="sources">${data.sources.map(({path, sha256}) => `<li><a href="${pinnedFile(study, path)}">${path}</a> · <code>SHA-256 ${sha256}</code></li>`).join("")}
${Object.entries(study.evidence).map(([label, path]) => `<li><a href="${pinnedFile(study, path)}">${label}</a></li>`).join("")}</ul></details>`);
}

const security = {
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
};

export function researchLabResponse(request) {
  const {pathname, searchParams} = new URL(request.url);
  const respond = (body, status = 200, type = "text/html", extra = {}) => new Response(
    request.method === "HEAD" ? null : body,
    {status, headers: {...security, "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store", ...extra}},
  );
  if (!["GET", "HEAD"].includes(request.method)) return respond("Method Not Allowed", 405, "text/plain", {Allow: "GET, HEAD"});
  if (pathname === root || pathname === root + "/") return respond(catalog());
  if (pathname === root + "/style.css") return respond(style, 200, "text/css");
  const [, , id, file, ...extra] = pathname.split("/");
  const study = byId.get(id);
  if (!study || extra.length || (file && file !== "table.csv")) return respond("Study not found", 404, "text/plain");
  const view = searchParams.get("view") ?? "portfolios";
  if (!Object.hasOwn(study.tables, view)) return respond("Table not found", 404, "text/plain");
  const table = study.tables[view];
  const data = snapshots[id][view];
  const selected = selection(table, data.rows, searchParams);
  if (!selected) return respond("Unknown filter value", 400, "text/plain");
  if (file === "table.csv") {
    const fixed = Object.entries(table.where ?? {});
    const header = [...Object.keys(table.filters), ...Object.keys(table.columns), ...fixed.map(([key]) => key)];
    const rows = selected.rows.map(row => [...row, ...fixed.map(([, value]) => value)]);
    const csv = [header, ...rows].map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";
    return respond(csv, 200, "text/csv", {"Content-Disposition": `attachment; filename="${id}-${view}.csv"`});
  }
  return respond(studyPage(study, view, table, data, selected));
}
