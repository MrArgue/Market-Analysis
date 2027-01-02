import { appNavigation, navigationStyle } from "./navigation.js";
import { statementGroups, trendDefinitions } from "./stock-report-math.js";

const views = [
  ["overview", "Stock Overview"],
  ["statements", "Financial Statements"],
  ["trends", "Financial Trends"],
];
const css = `
@font-face{font-family:Albert Sans;src:url('https://seia.com/dist/assets/albert-sans-latin-variable-normal-Cum7LWcR.woff2') format('woff2');font-weight:100 900;font-display:swap}
@font-face{font-family:Optima nova;src:url('https://seia.com/dist/assets/optima-nova-regular-CmIxL1hz.woff2') format('woff2');font-display:swap}
:root{--ink:#1f2b2f;--gold:#ded2ab;--paper:#f6f5ef;--line:#dedfd9;--muted:#596669;color:var(--ink);background:var(--paper);font:14px 'Albert Sans',Arial,sans-serif}
*{box-sizing:border-box}body{margin:0}a{color:inherit}button,input,select{font:inherit}button,a,input,select,summary{outline-offset:4px}
.topbar{height:76px;background:var(--ink);color:#f0ead5;border-bottom:3px solid var(--gold);padding:0 30px;display:flex;align-items:center}
.brand,h1,h2,h3{font-family:'Optima nova',Optima,Georgia,serif;font-weight:400}.brand{font-size:25px}.brand small{font:600 10px 'Albert Sans',Arial,sans-serif;letter-spacing:.18em;margin-left:18px;color:var(--gold)}
main{max-width:1600px;margin:auto;padding:24px 28px 40px}.heading,.actions{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
h1{font-size:32px;margin:0 0 4px}h2{font-size:23px;margin:0 0 12px}h3{font-size:19px;margin:0 0 10px}p{line-height:1.45}.muted,#status,small{color:var(--muted)}
#ticker-form{display:flex;align-items:end;gap:8px}label{display:grid;gap:5px;font-size:12px;font-weight:600}input,select,button{padding:7px 10px;border:1px solid #bbc4be;border-radius:3px;background:#fff;color:var(--ink)}
#symbol{width:9rem;text-transform:uppercase}button{cursor:pointer;background:var(--ink);color:#fff}.views{display:flex;gap:3px;flex-wrap:wrap;border-bottom:1px solid #c5c9bc;margin:20px 0 12px}
.views a{padding:10px 14px;text-decoration:none;border-bottom:3px solid transparent}.views a[aria-current=page]{border-color:#977b36;font-weight:700}
main{padding-top:15px}.heading p{margin:3px 0}.views{margin:12px 0 8px}#status{font-size:12px;margin:7px 0 10px}
.grid,.stack{display:grid;gap:10px}.three{grid-template-columns:repeat(3,minmax(0,1fr))}.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.card{min-width:0;background:#fff;border:1px solid var(--line);border-radius:4px;padding:12px}.card h2{font-size:19px;margin:0 0 7px}.card h3{font-size:17px;margin:0 0 5px}
.company-summary .card{border-top:2px solid var(--gold)}.facts{margin:0;font-variant-numeric:tabular-nums}.facts div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px;border-bottom:1px solid #eff0eb;padding:3px 0;font-size:12px}.facts dt{color:var(--muted)}.facts dd{margin:0;text-align:right;font-weight:600;overflow-wrap:anywhere;text-transform:none}
@media(min-width:1101px){.company-summary .card:nth-child(2) .facts{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}}
.description{margin-top:6px;font-size:12px}.description p{margin:4px 0;max-height:8em;overflow:auto;overflow-wrap:anywhere}.chart-note{margin:4px 0;font-size:11px;color:var(--muted)}
.figure svg{display:block;width:100%;height:auto;max-height:200px;overflow:visible}.figure svg text{font:10px 'Albert Sans',Arial,sans-serif;fill:#596669}
.annual-basis{display:flex;align-items:center;gap:6px;margin:0 0 4px}.annual-basis select{padding:2px 6px}.unavailable{font-weight:600}
.legend{display:flex;gap:3px 12px;flex-wrap:wrap;font-size:10px;margin:0 0 2px}.legend span:before{content:'';display:inline-block;width:11px;height:3px;margin:0 4px 3px 0;background:var(--series)}
.figure details{margin-top:5px;font-size:11px;color:var(--muted)}summary{cursor:pointer}.scroll{overflow:auto}.table{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;font-variant-numeric:tabular-nums}.table th,.table td{padding:5px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}.table th:first-child{text-align:left}
.table thead{background:#f0ead5}.table tbody tr:nth-child(even){background:#fafaf6}.statement-card{padding:0;overflow:hidden;--label-width:11rem;--period-width:clamp(6rem,8.2vw,7.25rem)}.statement-card h3{padding:9px 10px;margin:0;background:#eee9da}
.statement-block{--period-width:clamp(5.25rem,6vw,6.5rem)}.statements .group-start{border-left:1px solid #b8c3bd}.statements th.period-annual{background:#e8dfc5}
.statement-scroll{position:relative}.statement-scroll .scroll:focus-visible{outline:2px solid #977b36;outline-offset:-2px}.statement-scroll-note,.statement-no-estimates{padding:0 10px}.statement-scroll[data-overflow=false] .statement-scroll-note{display:none}
.statements{width:calc(var(--label-width) + var(--period-width) * var(--periods));table-layout:fixed}.statements colgroup{width:var(--period-width)}.statements col.statement-label{width:var(--label-width)}
.statements th[scope=row],.statements th.statement-stub{position:sticky;left:0;z-index:1;background:#f8f7f0;border-right:1px solid var(--line);text-align:left;white-space:normal;overflow-wrap:anywhere}
.statements thead th[scope=col]{text-align:center}.statements th[scope=colgroup]{text-align:left;white-space:normal}.statements .estimate{background:#edf3f2}.statements small{font-size:10px;font-weight:600}
.statement-details{padding:7px 10px;color:var(--muted);font-size:12px}.statement-details dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;margin:8px 0 2px}.statement-details dd{margin:0;overflow-wrap:anywhere}
.primary-price{margin:0 0 6px;padding:2px 0 8px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}.primary-price strong{display:block;font-size:27px;line-height:1.1}.primary-price span{display:block;color:var(--muted);font-size:12px}
@media(max-width:690px){.statement-card{--label-width:8.25rem}.statements th,.statements td{padding-inline:5px}}
.actions h2{margin:0}.actions label{display:flex;align-items:center;gap:7px}.segmented{display:flex;flex-wrap:wrap;gap:4px}.segmented button{background:#faf9f4;color:var(--ink);padding:4px 10px}.segmented button[aria-pressed=true]{background:var(--ink);color:#fff}.empty{min-height:70px;margin:7px 0;color:var(--muted)}
@media(max-width:1100px){.three{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:690px){.topbar{height:65px;padding:0 14px}.brand small{display:none}main{padding:16px 12px}.three,.two{grid-template-columns:minmax(0,1fr)}.views a{padding:9px 7px;font-size:12px}}
`;

export const stockReportPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Stock Report · Market Analysis</title><style>${navigationStyle}${css}</style></head>
<body><header class="topbar"><div class="brand">Market Analysis <small>STOCK RESEARCH</small></div></header>
${appNavigation("stock-report")}<main>
<div class="heading"><div><h1>Stock Report</h1><p id="company" class="muted"></p></div>
<form action="/stock-report" id="ticker-form"><label>Stock ticker
<input name="symbol" id="symbol" required maxlength="20" pattern="[A-Za-z](?:[A-Za-z0-9.]|-){0,19}" list="examples" spellcheck="false" autocapitalize="characters">
</label><datalist id="examples"><option value="APH"><option value="AAPL"><option value="JPM"><option value="XOM"><option value="AMZN"></datalist>
<button>Load report</button></form></div>
<nav class="views" aria-label="Stock report views">${views.map(([id, name]) => '<a data-view="' + id + '" href="?view=' + id + '">' + name + "</a>").join("")}</nav>
<p id="status" role="status" aria-live="polite">Loading the Stock Report…</p>
<section id="report" aria-label="Stock report results"></section>
<noscript>Enable JavaScript to view the Stock Report.</noscript></main>
<script type="module" src="/stock-report.js"></script></body></html>`;

function runReport(groups, trends, views) {
  const find = (selector) => document.querySelector(selector);
  const input = find("#symbol");
  const status = find("#status");
  const report = find("#report");
  const links = [...document.querySelectorAll("[data-view]")];
  const labels = Object.fromEntries(views);
  const palette = [
    "#247957",
    "#8d6e2f",
    "#415e76",
    "#9d7240",
    "#437c9b",
    "#77717b",
  ];
  let current = null;
  let pending;
  let requested;
  let statementPeriod = "combined";
  let expanded = false;
  let trendRange = "5Y";
  let overviewRange = "5Y";
  let valuationSeries = null;
  let trendEpsBasis = null;
  let annualEpsBasis = "adjusted";
  let view;
  const esc = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  const numeric = (value, digits = 1) =>
    Number.isFinite(value)
      ? value.toLocaleString("en-US", {
          maximumFractionDigits: digits,
          minimumFractionDigits: digits,
        })
      : "—";
  function display(value, unit, currency, compact = false) {
    if (!Number.isFinite(value)) return "—";
    if (unit === "percent") return numeric(value * 100) + "%";
    if (unit === "multiple") return numeric(value) + "×";
    if (unit === "index") return numeric(value);
    if (unit === "shares") return numeric(value / 1e6);
    if (unit === "currency" && !compact) return numeric(value / 1e6);
    return new Intl.NumberFormat("en-US", {
      ...(currency ? { style: "currency", currency } : {}),
      notation: unit === "currency" ? "compact" : "standard",
      maximumFractionDigits: unit === "eps" ? 2 : 1,
      minimumFractionDigits: unit === "eps" ? 2 : 0,
    }).format(value);
  }
  const readSetting = () => {
    try {
      return localStorage.getItem("market-analysis:stock-report:ticker");
    } catch {
      return null;
    }
  };
  const saveSetting = (symbol) => {
    try {
      localStorage.setItem("market-analysis:stock-report:ticker", symbol);
    } catch {
      /* URL still persists */
    }
  };
  const valid = (symbol) => /^[A-Z][A-Z0-9.-]{0,19}$/.test(symbol);
  const address = (symbol, selected) =>
    "?" + new URLSearchParams({ symbol, view: selected });
  const reserve = (title, reason) =>
    '<section class="card"><h3>' +
    esc(title) +
    '</h3><p class="muted">' +
    esc(reason) +
    "</p></section>";

  const rangeControls = (kind, selected) =>
    `<div class="segmented" role="group" aria-label="${kind === "trend" ? "Financial trends" : "Overview"} history range">${[
      "3Y",
      "5Y",
      "10Y",
      "All",
    ]
      .map(
        (range) =>
          `<button type="button" data-range="${kind}" data-value="${range}" aria-pressed="${selected === range}">${range}</button>`,
      )
      .join("")}</div>`;

  function inRange(rows, period, end = rows.at(-1)?.date) {
    if (!end || period === "All") return rows;
    const start = presetStart(end, period);
    return rows.filter((row) => row.date >= start);
  }

  function precise(value, unit, currency) {
    if (!Number.isFinite(value)) return "—";
    if (unit === "percent") return numeric(value * 100, 2) + "%";
    if (unit === "multiple") return numeric(value, 2) + "×";
    return new Intl.NumberFormat("en-US", {
      ...(currency ? { style: "currency", currency } : {}),
      maximumFractionDigits: 4,
    }).format(value);
  }

  function axisLabels(ticks, unit, currency) {
    for (let digits = 1; digits <= 12; digits++) {
      const labels = ticks.map((value) => {
        if (unit === "percent") return numeric(value * 100, digits) + "%";
        if (unit === "multiple") return numeric(value, digits) + "×";
        if (unit === "index") return numeric(value, digits);
        return new Intl.NumberFormat("en-US", {
          ...(currency ? { style: "currency", currency } : {}),
          notation: unit === "currency" ? "compact" : "standard",
          maximumFractionDigits: digits,
        }).format(value);
      });
      if (new Set(labels).size === ticks.length) return labels;
    }
    return ticks.map((value) =>
      unit === "percent"
        ? (value * 100).toExponential() + "%"
        : value.toExponential() +
          (unit === "multiple" ? "×" : currency ? " " + currency : ""),
    );
  }

  function figure(
    title,
    definitions,
    rows,
    currency,
    note = "",
    zeroReference = false,
    controls = "",
  ) {
    const candidates = definitions.map(
      ([key, label, unit, side, style], i) => ({
        key,
        label,
        unit,
        style,
        color: palette[i],
        side: side ?? (unit === definitions[0][2] ? "left" : "right"),
      }),
    );
    const lines = candidates.filter((line) =>
      rows.some((row) => Number.isFinite(row[line.key])),
    );
    const unavailable = candidates.filter((line) => !lines.includes(line));
    const missing = unavailable.length
      ? `<p class="chart-note unavailable">Unavailable in this range: ${esc(unavailable.map(({ label }) => label).join(", "))}.</p>`
      : "";
    const heading = `<section class="card figure"><h3>${esc(title)}</h3>${controls}`;
    const caption = note ? `<p class="chart-note">${esc(note)}</p>` : "";
    if (!lines.length)
      return (
        heading +
        `<p class="empty">No validated observations for this selection.</p>${missing}${caption}</section>`
      );

    const start = Date.parse(rows[0].date);
    const span = Date.parse(rows.at(-1).date) - start;
    const x = (date) =>
      span ? 66 + (426 * (Date.parse(date) - start)) / span : 279;
    const barWidth = Math.min(24, 345 / rows.length);
    const scales = Object.fromEntries(
      ["left", "right"].map((side) => {
        const series = lines.filter((line) => line.side === side);
        if (!series.length) return [side, null];
        const values = series.flatMap(({ key }) =>
          rows.map((row) => row[key]).filter(Number.isFinite),
        );
        if (
          series.some(({ style }) => style?.startsWith("bar")) ||
          title.startsWith("Cash flow") ||
          zeroReference
        )
          values.push(0);
        const low = Math.min(...values);
        const high = Math.max(...values);
        const interval = (high - low || Math.abs(high) * 0.14 || 1) / 4;
        const base = 10 ** Math.floor(Math.log10(interval));
        const step = [1, 2, 2.5, 5, 10]
          .map((size) => size * base)
          .find((size) => size + base * 1e-12 >= interval);
        const min = Math.floor(low / step) * step;
        const max = Math.max(min + step, Math.ceil(high / step) * step);
        const y = (value) => 17 + (144 * (max - value)) / (max - min);
        return [side, { min, max, step, y, unit: series[0].unit }];
      }),
    );
    const grid = Object.entries(scales)
      .map(([side, scale]) => {
        if (!scale) return "";
        const left = side === "left";
        const ticks = Array.from(
          { length: Math.round((scale.max - scale.min) / scale.step) + 1 },
          (_, index) => {
            const value = scale.max - scale.step * index;
            return Math.abs(value) < scale.step * 1e-8 ? 0 : value;
          },
        );
        const labels = axisLabels(ticks, scale.unit, currency);
        return ticks
          .map((value, i) => {
            const y = scale.y(value);
            const zero = value === 0;
            const rule =
              left || !scales.left
                ? `<path d="M58 ${y}H500" stroke="${zero ? "#526663" : "#e9ebe4"}"${zero && zeroReference ? ' stroke-width="2" data-zero-reference="true"' : ""}/>`
                : "";
            return (
              rule +
              `<text data-axis="${side}" x="${left ? '54" text-anchor="end' : "504"}" y="${y + 4}">${esc(labels[i])}</text>`
            );
          })
          .join("");
      })
      .join("");

    const marks = lines
      .map(({ key, side, color, style }) => {
        const scale = scales[side];
        if (style?.startsWith("bar")) {
          return rows
            .map((row) => {
              if (!Number.isFinite(row[key])) return "";
              const y = scale.y(row[key]),
                zero = scale.y(0);
              return `<rect x="${x(row.date) - barWidth / 2}" y="${Math.min(y, zero)}" width="${barWidth}" height="${Math.abs(y - zero)}" fill="${color}" opacity="${style === "bar-estimate" ? ".35" : ".75"}"/>`;
            })
            .join("");
        }
        const points = rows.map((row) =>
          Number.isFinite(row[key])
            ? { x: x(row.date), y: scale.y(row[key]), gapBefore: row.gapBefore }
            : null,
        );
        const path = points
          .map((point, index) =>
            point
              ? `${points[index - 1] && !point.gapBefore ? "L" : "M"}${point.x},${point.y}`
              : "",
          )
          .join("");
        const isolated = points
          .map((point, index) =>
            point &&
            (!points[index - 1] || point.gapBefore) &&
            (!points[index + 1] || points[index + 1].gapBefore)
              ? `<circle cx="${point.x}" cy="${point.y}" r="2.5" fill="${color}"/>`
              : "",
          )
          .join("");
        return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2" ${style === "dash" ? 'stroke-dasharray="5 4"' : ""}/>${isolated}`;
      })
      .join("");

    const byYear = new Map();
    rows.forEach(({ date }) => {
      const year = date.slice(0, 4);
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(date);
    });
    const yearStride = Math.max(1, Math.ceil(byYear.size / 6));
    const ticks = [...byYear]
      .filter((_, i) => i % yearStride === 0)
      .map(
        ([year, dates]) =>
          `<text text-anchor="middle" x="${x(dates[Math.floor(dates.length / 2)])}" y="181">${esc(year)}</text>`,
      )
      .join("");
    const hover = rows
      .map((row, i) => {
        const at = x(row.date);
        const left = i ? (at + x(rows[i - 1].date)) / 2 : 58;
        const right =
          i < rows.length - 1 ? (at + x(rows[i + 1].date)) / 2 : 500;
        const values = lines
          .filter(({ key }) => Number.isFinite(row[key]))
          .map(
            ({ key, label, unit }) =>
              label + ": " + precise(row[key], unit, currency),
          );
        return values.length
          ? `<rect x="${left}" y="17" width="${right - left}" height="144" fill="transparent"><title>${esc([row.date, ...values].join("\n"))}</title></rect>`
          : "";
      })
      .join("");
    const legend = `<div class="legend">${lines
      .map(
        ({ label, side, color }) =>
          `<span style="--series:${color}">${esc(label + (scales.left && scales.right ? " · " + side : ""))}</span>`,
      )
      .join("")}</div>`;
    const table = `<details><summary>Chart data</summary><div class="scroll"><table class="table"><thead><tr><th scope="col">Date</th>${lines.map(({ label }) => `<th scope="col">${esc(label)}</th>`).join("")}</tr></thead><tbody>${[
      ...rows,
    ]
      .reverse()
      .map(
        (row) =>
          `<tr><th scope="row">${esc(row.date)}</th>${lines.map(({ key, unit }) => `<td>${esc(precise(row[key], unit, currency))}</td>`).join("")}</tr>`,
      )
      .join("")}</tbody></table></div></details>`;
    return (
      heading +
      legend +
      `<svg viewBox="0 0 560 190" role="img" aria-label="${esc(title)}">${grid}${marks}${ticks}${hover}</svg>${missing}${caption}${table}</section>`
    );
  }

  function facts(items) {
    return `<dl class="facts">${items
      .map(
        ([label, value]) =>
          `<div><dt>${esc(label)}</dt><dd>${esc(value ?? "—")}</dd></div>`,
      )
      .join("")}</dl>`;
  }

  function positioning(components) {
    if (!components?.every((value) => value === 0 || value === 1))
      return "Unavailable";
    if (components[0] && components[1])
      return "Above 50- and 100-session averages";
    if (!components[0] && !components[1]) return "At or below both averages";
    return components[0] ? "Above 50 only" : "Above 100 only";
  }

  function primaryPrice(data) {
    if (data.quote)
      return {
        amount: data.quote.price,
        currency: data.quote.currency,
        label: "Reviewed regular-session close",
        date: data.quote.session,
      };
    return {
      amount: data.price?.close,
      currency: data.price?.currency,
      label: "Retained Warehouse close",
      date: data.price?.date,
    };
  }

  function overview(data) {
    const {
      company,
      price,
      financials,
      valuation,
      summary,
      technical,
      estimates,
    } = data;
    const primary = primaryPrice(data);
    const overviewValuation = valuation.map(
      (row) =>
        data.forwardConsensusValuation?.find((consensus) => consensus.label === row.label) ??
        data.indicativeValuation?.find((indicative) => indicative.label === row.label) ??
        row,
    );
    const valuationDates = overviewValuation.filter((row) => row.estimateObservedAt);
    const valuationLabel = (row) => {
      const period = row.fiscalYear ? "FY" + row.fiscalYear : row.label;
      if (row.adjustmentDefinition)
        return "Forward Consensus P/E · " + (row.fiscalYear ? period : "4Q");
      return (row.priceQuotedAt ? "Indicative " : "") + period + " P/E";
    };
    const upsideAvailable =
      Number.isFinite(summary.upside) &&
      summary.targetObservedAt &&
      summary.upsideQuoteAt;
    const utc = (instant) => instant.replace("T", " ").replace(/Z$/, " UTC");
    const currency = financials.latestIncome?.currency;
    const annual = financials.years
      .filter((row) => row.currency === currency)
      .map((row) => ({
        date: row.date,
        revenue: row.values.revenue,
        gaapEps: row.values.gaapEps,
        adjustedEps: row.values.adjustedEps,
      }));
    const forecast = estimates.years.map((row) => ({
      date: row.date,
      expectedRevenue: row.values.revenue,
      expectedAdjusted: row.values.adjustedEps,
      expectedGaap: row.values.gaapEps,
      expectedUnclassified: row.values.unclassifiedEps,
    }));
    const years = [...annual, ...forecast].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    const valuationRows = inRange(data.valuationHistory, overviewRange);
    const chosen =
      valuationSeries ??
      (data.valuationHistory.some((row) => Number.isFinite(row.forwardPe))
        ? "forwardPe"
        : "trailingPe");
    const forward = chosen === "forwardPe";
    const selected = forward
      ? valuationRows.map((row) => ({
          date: row.date,
          adjusted: row.forwardBasis === "Adjusted" ? row.forwardPe : null,
          gaap: row.forwardBasis === "GAAP" ? row.forwardPe : null,
        }))
      : valuationRows;
    // Keep descriptive statistics on a single earnings basis. The percentile
    // compares the final valid sampled price observation with prior samples.
    const statisticKey = forward
      ? selected.findLast(
          (row) => Number.isFinite(row.adjusted) || Number.isFinite(row.gaap),
        )?.adjusted == null
        ? "gaap"
        : "adjusted"
      : "trailingPe";
    const seriesValues = selected
      .map((row) => row[statisticKey])
      .filter(Number.isFinite);
    let valuationNote = forward
      ? "Original dated consensus snapshots only."
      : "Dated earnings vintages on a reviewed share basis.";
    if (seriesValues.length >= 52) {
      const latest = seriesValues.at(-1);
      const prior = seriesValues.slice(0, -1).sort((a, b) => a - b);
      const mean = prior.reduce((sum, value) => sum + value, 0) / prior.length;
      const median =
        (prior[Math.floor((prior.length - 1) / 2)] +
          prior[Math.floor(prior.length / 2)]) /
        2;
      const rank =
        prior.reduce(
          (sum, value) =>
            sum + (value < latest ? 1 : value === latest ? 0.5 : 0),
          0,
        ) / prior.length;
      valuationNote += ` ${statisticKey === "adjusted" ? "Adjusted" : "GAAP"} · Prior ${prior.length} samples · Mean ${display(mean, "multiple")} · Median ${display(median, "multiple")} · Latest percentile ${display(rank, "percent")}.`;
    } else {
      valuationNote +=
        " Statistics require at least 52 comparable sampled observations.";
    }
    const relative = inRange(technical?.performance ?? [], overviewRange);
    const first = relative[0];
    const comparison = relative.map((row) => ({
      date: row.date,
      stock: (row.stock / first.stock) * 100,
      sector: (row.sector / first.sector) * 100,
    }));
    const growthLabels = {
      revenue: "TTM revenue growth",
      adjustedEps: "TTM adjusted EPS growth",
      gaapEps: "TTM GAAP EPS growth",
      operatingMargin: "TTM operating margin",
      roic: "ROIC (TTM NOPAT)",
    };
    return `<div class="stack">
      <div class="grid three company-summary">
        <section class="card"><h2>Company</h2>${facts([
          ["Company", company.name],
          ["Ticker", data.symbol],
          ["Sector", company.sector],
          ["Industry", company.industry],
          [
            summary.fiscalYearEnd
              ? "Fiscal year-end"
              : "Latest fiscal year-end",
            summary.fiscalYearEnd ?? data.fiscalYearEnd,
          ],
        ])}${summary.description ? `<details class="description" open><summary>Business description</summary><p>${esc(summary.description)}</p>${(summary.descriptionAsOf ?? summary.asOf) ? `<p class="chart-note">${esc(summary.descriptionSource ?? "Retained profile")} · ${esc(summary.descriptionAsOf ?? summary.asOf)}</p>` : ""}</details>` : '<p class="chart-note">Business description unavailable.</p>'}</section>
        <section class="card"><h2>Market and valuation</h2>
        <p class="primary-price"><strong>${esc(display(primary.amount, "eps", primary.currency))}</strong><span>${primary.date ? esc(primary.label + " · " + primary.date) : "Price unavailable"}</span></p>${facts(
          [
            ...(!data.quote && Number.isFinite(price?.change)
              ? [["Change at retained close", display(price.change, "percent")]]
              : []),
            [
              (summary.marketCapSource === "retained-quarter-end"
                ? "Quarter-end market cap"
                : "Retained market cap") +
                (summary.marketCap != null &&
                (summary.marketCapAsOf ?? summary.asOf)
                  ? " · " + (summary.marketCapAsOf ?? summary.asOf)
                  : ""),
              display(
                summary.marketCap,
                "currency",
                summary.marketCapCurrency ?? summary.currency,
                true,
              ),
            ],
            [
              "Dividend yield" +
                (summary.dividendYieldObservedAt
                  ? " · " + summary.dividendYieldObservedAt.slice(0, 10)
                  : ""),
              display(summary.dividendYield, "percent"),
            ],
            [
              "TTM revenue",
              display(
                financials.trailing?.values.revenue,
                "currency",
                financials.trailing?.currency,
                true,
              ),
            ],
            [
              "TTM " +
                (financials.trailing?.epsBasis ?? "adjusted") +
                " diluted EPS",
              display(
                financials.trailing?.eps,
                "eps",
                financials.trailing?.currency,
              ),
            ],
            [
              (summary.betaAsOf ?? summary.asOf) &&
              Number.isFinite(summary.beta)
                ? "Retained beta · " + (summary.betaAsOf ?? summary.asOf)
                : "Beta",
              numeric(summary.beta, 2),
            ],
            [
              summary.targetObservedAt
                ? "Consensus target · " + summary.targetObservedAt.slice(0, 10)
                : summary.asOf && Number.isFinite(summary.target)
                  ? "Retained target · " + summary.asOf
                  : "Consensus target",
              display(summary.target, "eps", summary.currency),
            ],
            [
              "Indicative upside",
              upsideAvailable ? display(summary.upside, "percent") : "Unavailable",
            ],
            ...overviewValuation.map((row) => [
              valuationLabel(row) +
                (row.adjustmentDefinition
                  ? " · Provider-adjusted EPS"
                  : row.basis ? " · " + row.basis : "") +
                (row.priceAsOf && !row.estimateObservedAt
                  ? " · close " + row.priceAsOf
                  : ""),
              display(row.multiple, "multiple"),
            ]),
          ],
        )}${
          upsideAvailable || (data.quote && price) || valuationDates.length
            ? `<details class="description"><summary>Valuation details</summary>${
                upsideAvailable
                  ? facts([
                      ["Upside target observed", utc(summary.targetObservedAt)],
                      ["Upside price as of", utc(summary.upsideQuoteAt)],
                      ["Upside price observed", utc(data.quote.observedAt)],
                    ])
                  : ""
              }${
                data.quote && price
                  ? facts([
                      [
                        "Retained Warehouse close · " + price.date,
                        display(price.close, "eps", price.currency),
                      ],
                      [
                        "Change at retained close",
                        display(price.change, "percent"),
                      ],
                    ])
                  : ""
              }${valuationDates
                .map(
                  (row) => {
                    const ends = row.fiscalPeriodEnds?.join(", ") ?? row.fiscalEnd;
                    return `<p class="chart-note">${esc(valuationLabel(row))} · period ends ${esc(ends)} · close ${esc(row.priceQuotedAt ? utc(row.priceQuotedAt) : row.priceAsOf)} · estimates observed ${esc(utc(row.estimateObservedAt))}${row.priceObservedAt ? " · quote observed " + esc(utc(row.priceObservedAt)) : ""}${row.knownAtClose === false ? " · current comparison using estimates observed at or after the close" : ""}</p>`;
                  },
                )
                .join("")}</details>`
            : ""
        }</section>
        <section class="card"><h2>Positioning and outlook</h2>${facts([
          [
            "Stock / sector" +
              (technical?.proxy ? " · " + technical.proxy : ""),
            positioning(technical?.sectorComponents),
          ],
          ["Stock / S&P 500", positioning(technical?.marketComponents)],
          [
            "Technical Score",
            Number.isFinite(technical?.score)
              ? technical.score + " / 6 · " + technical.regime
              : null,
          ],
          ["Overbought / Oversold", technical?.obos],
          [
            "Analyst recommendations" +
              (summary.recommendationsObservedAt
                ? " · " + summary.recommendationsObservedAt.slice(0, 10)
                : ""),
            summary.recommendations,
          ],
          ...(summary.recommendationCounts
            ? [
                [
                  "Strong buy / Buy / Hold / Sell / Strong sell",
                  Object.values(summary.recommendationCounts).join(" / "),
                ],
              ]
            : []),
          ["Upcoming earnings", summary.earningsDate],
          ["Reviewed summary as of", summary.asOf],
          ["DDD Score", "Reserved"],
        ])}<p class="chart-note">Positioning compares each price ratio with its 50- and 100-session averages. Equality counts as at or below.</p></section>
      </div>
      <div class="actions">
        ${rangeControls("overview", overviewRange)}
        <label>Historical valuation <select id="valuation-series">
          <option value="forwardPe"${forward ? " selected" : ""}>Forward 4Q P/E</option>
          <option value="trailingPe"${!forward ? " selected" : ""}>Trailing GAAP P/E</option>
        </select></label>
      </div>
      <div class="grid two">
        ${figure(
          forward ? "Historical Forward 4Q P/E" : "Historical trailing P/E",
          forward
            ? [
                ["adjusted", "Adjusted forward P/E", "multiple"],
                ["gaap", "GAAP forward P/E", "multiple", "left", "dash"],
              ]
            : [["trailingPe", "Trailing GAAP P/E", "multiple"]],
          selected,
          null,
          valuationNote,
        )}
        ${figure(
          "Stock versus sector performance",
          [
            ["stock", data.symbol, "index"],
            ["sector", technical?.proxy ?? "Sector ETF", "index"],
          ],
          comparison,
          null,
          "Price performance · rebased to 100 on the first shared session in view.",
        )}
        ${figure(
          "Fundamental Momentum",
          [["value", "Original Excel methodology", "index"]],
          inRange(data.momentum, overviewRange),
          null,
          "Requires a reviewed original-Excel series. Research-model results are excluded.",
          true,
        )}
        ${figure(
          "Annual revenue and diluted EPS",
          [
            ["revenue", "Revenue · actual", "currency", "left", "bar"],
            [
              "expectedRevenue",
              "Revenue · estimate",
              "currency",
              "left",
              "bar-estimate",
            ],
            ...(annualEpsBasis === "adjusted"
              ? [
                  ["adjustedEps", "Adjusted EPS · actual", "eps", "right"],
                  [
                    "expectedAdjusted",
                    "Adjusted EPS · estimate",
                    "eps",
                    "right",
                    "dash",
                  ],
                ]
              : [
                  ["gaapEps", "GAAP EPS · actual", "eps", "right"],
                  [
                    "expectedGaap",
                    "GAAP EPS · estimate",
                    "eps",
                    "right",
                    "dash",
                  ],
                ]),
            ...(forecast.some((row) => Number.isFinite(row.expectedUnclassified))
              ? [["expectedUnclassified", "Consensus EPS · basis unverified", "eps", "right", "dash"]]
              : []),
          ],
          inRange(years, overviewRange, annual[0]?.date ?? years.at(-1)?.date),
          currency,
          "Reported actuals take priority. Older compatible fiscal years may be derived. Estimates use reviewed consensus.",
          false,
          `<label class="annual-basis">Annual EPS basis <select id="annual-eps-basis">
          <option value="adjusted"${annualEpsBasis === "adjusted" ? " selected" : ""}>Adjusted</option>
          <option value="gaap"${annualEpsBasis === "gaap" ? " selected" : ""}>GAAP</option>
        </select></label>`,
        )}
      </div>
      <section class="card"><h2>Historical growth and profitability</h2>
        <div class="scroll"><table class="table"><thead><tr><th scope="col">Measure</th><th scope="col">Current TTM</th><th scope="col">5Y mean</th><th scope="col">10Y mean</th></tr></thead><tbody>
        ${financials.growth
          .map(
            ({ field, current, fiveYear, tenYear }) =>
              `<tr><th scope="row">${esc(growthLabels[field])}</th>${[
                current,
                fiveYear,
                tenYear,
              ]
                .map((value) => `<td>${esc(display(value, "percent"))}</td>`)
                .join("")}</tr>`,
          )
          .join("")}
        </tbody></table></div>
        <p class="chart-note">Means use the prior 20 or 40 consecutive fiscal-quarter observations. Incomplete windows stay unavailable.</p>
      </section>
    </div>`;
  }

  function statements(data) {
    const { quarters, years, trailing } = data.financials;
    const combined = statementPeriod === "combined";
    const quarterLimit = 8;
    const yearLimit = 5;
    const quarterRows = (
      expanded ? quarters.slice() : quarters.slice(0, quarterLimit)
    ).sort((a, b) => b.id - a.id);
    const yearRows = (
      expanded ? years.slice() : years.slice(0, yearLimit)
    ).sort((a, b) => b.id - a.id);
    const periods = [
      ["combined", "Combined"],
      ["quarterly", "Quarterly actuals"],
      ["annual", "Annual actuals"],
      ["trailing", "Trailing four quarters"],
    ];

    const shortMonths = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    function periodLabel(row, annual) {
      if (statementPeriod === "trailing") return "TTM";
      if (!row.fiscalYear) return "—";
      if (annual) return String(row.fiscalYear);
      const month = row.date && new Date(row.date).getUTCMonth();
      if (Number.isInteger(month))
        return shortMonths[month] + "-" + row.date.slice(2, 4);
      return "Q" + row.quarter + " ’" + String(row.fiscalYear).slice(-2);
    }

    function periodBasis(row) {
      if (row.estimate) return "Estimate";
      return (
        row.annualBasis ??
        (statementPeriod === "trailing" ? "Derived" : "Actual")
      );
    }

    function periodDetails(row, annual) {
      const epsBasis =
        row.basis ??
        (row.estimate && Number.isFinite(row.values.gaapEps)
          ? "GAAP"
          : row.estimate && Number.isFinite(row.values.adjustedEps)
            ? "Adjusted"
            : null);
      const available = row.annualAvailable ?? row.incomeAvailable;
      const observed = row.observedAt ?? row.asOf ?? row.incomeObserved;
      let source = "Warehouse financial statements";
      if (row.estimate)
        source = row.observedAt
          ? "Reviewed publication"
          : "Reviewed Warehouse forecast";
      if (annual && row.annualBasis === "Derived")
        source = "Four compatible Warehouse quarters";
      if (statementPeriod === "trailing")
        source = "Four consecutive Warehouse quarters";
      return [
        row.date && "Fiscal end " + row.date,
        row.currency,
        available && "Filed or available " + available,
        observed && "Observed " + observed,
        row.annualShareBasis,
        row.adjustmentDefinition === "fmp-analyst-estimates-non-gaap"
          ? "FMP provider-adjusted EPS consensus"
          : epsBasis && epsBasis + " diluted EPS",
        row.revenueGrowthPrior &&
          "Revenue growth compares with " + (row.revenueGrowthPriorEstimated ? "estimated " : "actual ") + row.revenueGrowthPrior,
        row.adjustedEpsGrowthPrior &&
          "Adjusted EPS growth compares with actual " + row.adjustedEpsGrowthPrior,
        row.adjustedSource && "Issuer reconciliation: " + row.adjustedSource,
        Number.isFinite(row.values.unclassifiedEps) && "Consensus EPS accounting basis unverified",
        Number.isFinite(row.epsAnalysts) && "EPS analysts " + row.epsAnalysts,
        Number.isFinite(row.revenueAnalysts) &&
          "Revenue analysts " + row.revenueAnalysts,
        row.annualSource ?? source,
      ]
        .filter(Boolean)
        .join(" · ");
    }

    function statementTable(label, fields, periodGroups, estimatesMissing) {
      const columnGroups = periodGroups.filter(({ entries }) => entries.length);
      const rows = columnGroups.flatMap(({ entries, annual, kind }) =>
        entries.map((row, index) => ({
          row,
          annual,
          classes: [kind, index === 0 ? "group-start" : ""]
            .filter(Boolean)
            .join(" "),
        })),
      );
      const emptyEstimates = estimatesMissing
        ? '<p class="chart-note statement-no-estimates">Estimates unavailable.</p>'
        : "";
      if (!rows.length)
        return `<p class="statement-details">No validated periods available.</p>${emptyEstimates}`;
      return `<div class="statement-block">
        <div class="statement-scroll"><p class="chart-note statement-scroll-note">Scroll horizontally for more periods →</p>
        <div class="scroll" tabindex="0" role="region" aria-label="${esc(label)}">
        <table class="table statements" aria-label="${esc(label)}" style="--periods:${rows.length}">
        <colgroup><col class="statement-label"></colgroup>${columnGroups.map(({ entries }) => `<colgroup span="${entries.length}"></colgroup>`).join("")}
        <thead><tr><th scope="col" rowspan="2" class="statement-stub">Line item</th>${columnGroups.map(({ title, entries, kind }) => `<th scope="colgroup" colspan="${entries.length}" class="group-start ${kind}">${title}</th>`).join("")}</tr>
        <tr>${rows.map(({ row, annual, classes }) => `<th scope="col" class="${classes}" aria-label="${esc((row.date ?? periodLabel(row, annual)) + " " + periodBasis(row))}">${esc(periodLabel(row, annual))}<br><small>${esc(periodBasis(row))}</small></th>`).join("")}</tr></thead>
        <tbody>${(label === "Income statement" && rows.some(({ row }) => Number.isFinite(row.values.unclassifiedEps))
          ? [...fields, ["unclassifiedEps", "Consensus EPS · basis unverified", "eps"]]
          : fields)
          .map(
            ([key, name, unit]) =>
              `<tr><th scope="row">${esc(name)}</th>${rows
                .map(({ row, classes }) => {
                  const value = row.values[key];
                  const amount =
                    !unit || unit === "currency" || unit === "shares"
                      ? numeric(Number.isFinite(value) ? value / 1e6 : null, 0)
                      : display(value, unit, row.currency);
                  return `<td class="${classes}" title="${esc(precise(value, unit, unit === "shares" ? null : row.currency))}">${esc(amount)}</td>`;
                })
                .join("")}</tr>`,
          )
          .join("")}</tbody></table></div></div>
        ${emptyEstimates}
        <details class="statement-details"><summary>Period details</summary><dl>${rows
          .map(
            ({ row, annual }) =>
              `<dt>${esc(periodLabel(row, annual) + " · " + periodBasis(row))}</dt><dd>${esc(periodDetails(row, annual))}</dd>`,
          )
          .join("")}</dl></details></div>`;
    }

    const quarterlyActuals = {
      title: "Quarterly actuals",
      entries: quarterRows,
      annual: false,
      kind: "",
    };
    const annualActuals = {
      title: "Annual actuals",
      entries: yearRows,
      annual: true,
      kind: "period-annual",
    };
    const estimateGroups = [
      {
        title: "FY estimates",
        entries: data.estimates.years.slice(0, 2).reverse(),
        annual: true,
        kind: "estimate",
      },
      {
        title: "Quarterly estimates",
        entries: data.estimates.quarters.slice(0, 4).reverse(),
        annual: false,
        kind: "estimate",
      },
    ];
    const selectedGroups = {
      quarterly: [quarterlyActuals],
      annual: [annualActuals],
      trailing: [
        {
          title: "Trailing four quarters",
          entries: trailing ? [trailing] : [],
          annual: false,
          kind: "",
        },
      ],
    };
    function sectionTable(label, fields) {
      const showEstimates = combined && label === "Income statement";
      const periodGroups = combined
        ? [
            ...(showEstimates ? estimateGroups : []),
            quarterlyActuals,
            annualActuals,
          ]
        : selectedGroups[statementPeriod];
      return `<section class="card statement-card"><h3>${esc(label)}</h3>${statementTable(label, fields, periodGroups, showEstimates && estimateGroups.every(({ entries }) => !entries.length))}</section>`;
    }
    const expand =
      (["combined", "quarterly"].includes(statementPeriod) &&
        quarters.length > quarterLimit) ||
      (["combined", "annual"].includes(statementPeriod) &&
        years.length > yearLimit);
    return `<div class="stack"><div class="actions"><h2>Condensed financial statements</h2>
      <div class="actions"><label>Reporting periods <select id="statement-period">${periods
        .map(
          ([id, name]) =>
            `<option value="${id}"${statementPeriod === id ? " selected" : ""}>${name}</option>`,
        )
        .join("")}</select></label>
        ${expand ? `<button type="button" id="expand-history" aria-expanded="${expanded}">${expanded ? "Show less history" : "Show more history"}</button>` : ""}
      </div></div>
      <p class="chart-note">Amounts and share counts rounded to whole millions. See period details for dates, currencies and sources. EPS is per diluted share. Reported fiscal years use issuer filings. Derived fiscal years use four compatible quarters and fiscal year-end balances. Derived EPS is a quarterly sum. ${data.bank ? "Industrial margins, interest coverage and free-cash-flow ratios are unavailable for this bank." : ""}</p>
      ${Object.entries(groups)
        .map(([label, fields]) => sectionTable(label, fields))
        .join("")}
      <div class="grid three">
        ${reserve("Analyst estimate revisions", "Dated consensus snapshots pending.")}
        ${reserve("Earnings and revenue surprises", "Comparable issued estimates and actuals pending.")}
        ${reserve("DIMES Factor Rankings", "Reserved.")}
      </div></div>`;
  }

  function quarterlyConsensus(estimates, currency) {
    if (!currency) return "";
    const rows = estimates.quarters
      .filter(
        (row) =>
          row.currency === currency &&
          /^\d{4}-\d{2}-\d{2}$/.test(row.date ?? ""),
      )
      .slice(0, 4)
      .map(({ date, values }) => ({
        date,
        revenue: values.revenue,
        unclassifiedEps: values.unclassifiedEps,
      }));
    const charts = [
      [
        "Quarterly revenue consensus",
        [["revenue", "Revenue estimate", "currency", "left", "dash"]],
      ],
      [
        "Quarterly diluted EPS consensus",
        [
          ["unclassifiedEps", "Consensus EPS · basis unverified", "eps", "left", "dash"],
        ],
      ],
    ].flatMap(([title, definitions]) => {
      const eligible = definitions.filter(([key]) =>
        rows.some((row) => Number.isFinite(row[key])),
      );
      return eligible.length
        ? [
            figure(
              title,
              eligible,
              rows,
              currency,
              "Reviewed quarterly consensus by fiscal period end.",
            ),
          ]
        : [];
    });
    return charts.length
      ? `<section aria-label="Quarterly consensus estimates" class="grid two">${charts.join("")}</section>`
      : "";
  }

  function financialTrends(data) {
    const currency = data.financials.quarters.find(
      (row) => row.currency,
    )?.currency;
    const history = data.financials.quarters
      .filter((row) => row.currency === currency)
      .slice()
      .reverse()
      .map((row) => ({ date: row.date, ...row.metrics }));
    const rows = inRange(history, trendRange);
    const future = data.estimates.quarters
      .filter((row) => row.currency === currency && row.date && row.date > history.at(-1)?.date)
      .slice(0, 4);
    const forecast = future.map((row, i) => ({
      date: row.date,
      gapBefore: i > 0 && row.id !== future[i - 1].id + 1,
      adjustedEpsForecast: row.values.adjustedEps,
      gaapEpsForecast: row.values.gaapEps,
      revenueGrowthForecast: row.values.revenueGrowth,
    }));
    const epsBasis =
      trendEpsBasis ??
      (history.some((row) => Number.isFinite(row.adjustedEps)) ||
        forecast.some((row) => Number.isFinite(row.adjustedEpsForecast))
        ? "adjusted"
        : "gaap");
    const forecastSeries = [
      ["revenueGrowthForecast", "Revenue growth · forecast", "percent", "right", "dash"],
      [epsBasis + "EpsForecast",
        epsBasis === "adjusted" ? "Adjusted EPS · consensus forecast" : "GAAP EPS · forecast",
        "eps", "left", "dash"],
    ];
    const notes = [
      "Revenue bars use four fiscal quarters. Growth compares the latest quarter with the year-ago quarter.",
      "Margins use trailing gross profit or operating income divided by trailing revenue.",
      "Forecasts are dashed. Provider adjustments can differ from issuer-reported adjusted actuals. Missing quarters remain gaps.",
      "Trailing operating, investing and financing cash flow. Zero marks the cash-flow baseline.",
      "Capital expenditure bars show outlay; the line shows trailing free cash flow.",
      "Quarter-end debt/equity · left axis. Trailing EBIT/verified interest · right axis.",
      "Quarter-end net receivables / same-quarter revenue.",
      "Quarter-end goodwill and intangibles versus the year-ago quarter.",
      "Retained signed cash flows, with acquisition outflows below zero and positive net proceeds above zero.",
    ];
    return `<div class="stack"><div class="actions"><h2>Financial trends</h2>
      <div class="actions">${rangeControls("trend", trendRange)}
      <label>EPS basis <select id="trend-eps-basis">
        <option value="adjusted"${epsBasis === "adjusted" ? " selected" : ""}>Adjusted</option>
        <option value="gaap"${epsBasis === "gaap" ? " selected" : ""}>GAAP</option>
      </select></label></div></div>
      ${data.bank ? '<p class="chart-note">Industrial margins, debt and interest coverage ratios, and receivables to revenue are unavailable for this bank.</p>' : ""}<p class="chart-note">Fiscal quarter ends${currency ? " · " + esc(currency) + " reported amounts" : ""} · Range changes only the displayed observations.</p>
      <div class="grid three">${trends.map(([title, series], i) => {
        const selected = i === 2 ? series.filter(([key]) => key.startsWith(epsBasis)) : series;
        const estimate = i === 0 ? forecastSeries[0] : i === 2 ? forecastSeries[1] : null;
        return estimate && forecast.some((row) => Number.isFinite(row[estimate[0]]))
          ? figure(title, [...selected, estimate], [...rows, ...forecast], currency, notes[i])
          : figure(title, selected, rows, currency, notes[i]);
      }).join("")}</div>
      ${quarterlyConsensus(data.estimates, currency)}</div>`;
  }

  function updateStatementScroll() {
    for (const group of report.querySelectorAll(".statement-scroll")) {
      const scroll = group.querySelector(".scroll");
      const overflow = scroll.scrollWidth > scroll.clientWidth + 1;
      group.dataset.overflow = String(overflow);
      scroll.tabIndex = overflow ? 0 : -1;
    }
  }
  addEventListener("resize", updateStatementScroll);

  function render() {
    if (!current) return;
    const { company, state, source, symbol, cutoff } = current;
    find("#company").textContent = [
      company.name + " (" + symbol + ")",
      company.sector,
      company.industry,
    ]
      .filter(Boolean)
      .join(" · ");
    const sourceText =
      state === "available"
        ? source === "validated-maintenance"
          ? "Validated maintenance statements"
          : "Warehouse baseline statements"
        : state === "quarantined"
          ? "Financial statements are on hold"
          : state === "issuer-mismatch"
            ? "Financial statements held for issuer mismatch"
            : "Validated statements unavailable";
    status.textContent =
      sourceText +
      " · Generated " +
      cutoff +
      " · Price date " +
      (primaryPrice(current).date ?? "unavailable") +
      " · Financial period " +
      (current.financials.latestIncome?.date ?? "unavailable") +
      " · Filing available " +
      (current.financials.latestIncome?.incomeAvailable ?? "unavailable") +
      " · Warehouse observed " +
      (current.financials.latestIncome?.incomeObserved ?? "unavailable");
    report.innerHTML =
      view === "statements"
        ? statements(current)
        : view === "trends"
          ? financialTrends(current)
          : overview(current);
    if (view === "statements") updateStatementScroll();
  }

  function route() {
    const query = new URLSearchParams(location.search);
    const candidate = (query.get("symbol") ?? readSetting() ?? "APH")
      .trim()
      .toUpperCase();
    const symbol = valid(candidate) ? candidate : "APH";
    view = Object.hasOwn(labels, query.get("view"))
      ? query.get("view")
      : "overview";
    input.value = symbol;
    links.forEach((link) => {
      link.href = address(symbol, link.dataset.view);
      if (link.dataset.view === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    saveSetting(symbol);
    if (current?.symbol === symbol) return render();
    valuationSeries = null;
    annualEpsBasis = "adjusted";
    trendEpsBasis = null;
    expanded = false;
    if (requested === symbol) return;
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    requested = symbol;
    current = null;
    report.replaceChildren();
    find("#company").textContent = "";
    status.textContent = "Loading " + symbol + " from the Warehouse…";
    fetch("/api/stock-report?symbol=" + encodeURIComponent(symbol), {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Report unavailable.");
        if (controller.signal.aborted) return;
        current = data;
        render();
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          status.textContent = error.message || "Report unavailable.";
      })
      .finally(() => {
        if (pending === controller) requested = null;
      });
  }

  find("#ticker-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const symbol = input.value.trim().toUpperCase();
    if (!valid(symbol)) return;
    history.pushState(null, "", address(symbol, view));
    route();
  });
  links.forEach((link) =>
    link.addEventListener("click", (event) => {
      if (
        event.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      history.pushState(null, "", link.href);
      route();
    }),
  );
  report.addEventListener("change", (event) => {
    if (event.target.id === "statement-period") {
      statementPeriod = event.target.value;
      expanded = false;
    } else if (event.target.id === "valuation-series") {
      valuationSeries = event.target.value;
    } else if (event.target.id === "annual-eps-basis") {
      annualEpsBasis = event.target.value;
    } else if (event.target.id === "trend-eps-basis") {
      trendEpsBasis = event.target.value;
    } else {
      return;
    }
    render();
    find("#" + event.target.id).focus();
  });
  report.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.id === "expand-history") {
      expanded = !expanded;
      render();
      find("#expand-history")?.focus();
      return;
    }
    const { range, value } = button.dataset;
    if (range === "trend") trendRange = value;
    else if (range === "overview") overviewRange = value;
    else return;
    render();
    find(
      'button[data-range="' + range + '"][data-value="' + value + '"]',
    )?.focus();
  });
  addEventListener("popstate", route);
  route();
}

export const stockReportScript =
  "import { presetStart } from '/chart-math.js';\n" +
  // Wrangler's keepNames transform injects this helper into serialized functions.
  "const __name = value => value;\n(" +
  runReport.toString() +
  ")(" +
  [statementGroups, trendDefinitions, views]
    .map((value) => JSON.stringify(value))
    .join(",") +
  ");";
