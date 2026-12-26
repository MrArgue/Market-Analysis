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
.grid{display:grid;gap:14px}.three{grid-template-columns:repeat(3,minmax(0,1fr))}.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.card{min-width:0;background:#fff;border:1px solid var(--line);border-radius:4px;padding:16px}.stack{display:grid;gap:14px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:10px;margin:0}
.tiles div{background:#f9f8f3;padding:12px}.tiles dt{font-size:12px;color:var(--muted)}.tiles dd{font-size:21px;margin:4px 0 0;font-variant-numeric:tabular-nums}
.figure svg{display:block;width:100%;height:auto;overflow:visible}.figure svg text{font:11px 'Albert Sans',Arial,sans-serif;fill:#596669}
.legend{display:flex;gap:5px 14px;flex-wrap:wrap;font-size:11px;margin:0 0 4px;min-height:25px}.legend span:before{content:'';display:inline-block;width:12px;height:3px;margin:0 5px 3px 0;background:var(--series)}
.figure details{margin-top:6px;font-size:12px;color:var(--muted)}summary{cursor:pointer}.scroll{overflow-x:auto}.table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}.table th,.table td{padding:8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
.table th:first-child{text-align:left}.table thead{background:#f0ead5}.table tbody tr:nth-child(even){background:#fafaf6}
.change-up{color:#247957}.change-down{color:#a64c46}.empty{min-height:65px;margin:4px 0;color:var(--muted)}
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
  const palette = ["#247957", "#8d6e2f", "#415e76", "#77717b"];
  let current = null;
  let pending;
  let requested;
  let statementPeriod = "quarterly";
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

  function figure(title, definitions, rows, currency, showTable = true) {
    const lines = definitions
      .map(([key, label, unit, axis], i) => ({
        key,
        label,
        unit,
        color: palette[i],
        axis: axis ?? (unit === definitions[0][2] ? "left" : "right"),
        values: rows.map((row) => row[key]),
      }))
      .filter((line) => line.values.some(Number.isFinite));
    const heading = '<section class="card figure"><h3>' + esc(title) + "</h3>";
    if (!lines.length)
      return (
        heading + '<p class="empty">No validated observations.</p></section>'
      );
    const start = Date.parse(rows[0].date);
    const span = Date.parse(rows.at(-1).date) - start;
    const x = (date) =>
      span ? 65 + (325 * (Date.parse(date) - start)) / span : 227;
    const axis = (name) => {
      const selected = lines.filter((line) => line.axis === name);
      const points = selected.flatMap((line) =>
        line.values.filter(Number.isFinite),
      );
      if (!points.length) return null;
      const low = Math.min(...points);
      const high = Math.max(...points);
      const padding = (high - low || Math.abs(high) || 1) * 0.08;
      const min = low - padding;
      const max = high + padding;
      return {
        min,
        max,
        unit: selected[0].unit,
        y: (value) => 18 + (143 * (max - value)) / (max - min),
      };
    };
    const left = axis("left");
    const right = axis("right");
    const grid = [left, right]
      .map((scale, i) =>
        scale
          ? Array.from({ length: 4 }, (_, tick) => {
              const y = 18 + (143 * tick) / 3;
              const val = scale.max - ((scale.max - scale.min) * tick) / 3;
              return (
                (i === 0 || !left
                  ? '<path d="M65 ' + y + 'H390" stroke="#e3e7e0"/>'
                  : "") +
                '<text x="' +
                (i === 0 ? '59" text-anchor="end' : "397") +
                '" y="' +
                (y + 4) +
                '">' +
                esc(display(val, scale.unit, currency, true)) +
                "</text>"
              );
            }).join("")
          : "",
      )
      .join("");
    const paths = lines
      .map((line) => {
        const scale = line.axis === "left" ? left : right;
        const points = rows.map((row, i) =>
          Number.isFinite(line.values[i])
            ? { x: x(row.date), y: scale.y(line.values[i]), i }
            : null,
        );
        const circles = points
          .filter(Boolean)
          .map(
            (point) =>
              '<circle cx="' +
              point.x +
              '" cy="' +
              point.y +
              '" r="' +
              (showTable ? 2.5 : 1.5) +
              '" fill="' +
              line.color +
              '"><title>' +
              esc(
                rows[point.i].date +
                  " · " +
                  line.label +
                  " · " +
                  display(line.values[point.i], line.unit, currency, true),
              ) +
              "</title></circle>",
          )
          .join("");
        return (
          '<path d="' +
          smoothLine(points) +
          '" fill="none" stroke="' +
          line.color +
          '" stroke-width="2"/>' +
          circles
        );
      })
      .join("");
    const ticks = dateTicks(rows, 330)
      .map(
        (tick) =>
          '<text text-anchor="middle" x="' +
          x(rows[tick.index].date) +
          '" y="183">' +
          esc(tick.label) +
          "</text>",
      )
      .join("");
    const legend =
      '<div class="legend">' +
      lines
        .map(
          (line) =>
            '<span style="--series:' +
            line.color +
            '">' +
            esc(line.label + (left && right ? " · " + line.axis : "")) +
            "</span>",
        )
        .join("") +
      "</div>";
    const table = showTable
      ? '<details><summary>Chart data</summary><div class="scroll"><table class="table"><thead><tr><th scope="col">Period end</th>' +
        lines
          .map((line) => '<th scope="col">' + esc(line.label) + "</th>")
          .join("") +
        "</tr></thead><tbody>" +
        [...rows]
          .reverse()
          .map(
            (row) =>
              '<tr><th scope="row">' +
              esc(row.date) +
              "</th>" +
              lines
                .map(
                  (line) =>
                    "<td>" +
                    esc(display(row[line.key], line.unit, currency, true)) +
                    "</td>",
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div></details>"
      : "";
    return (
      heading +
      legend +
      '<svg viewBox="0 0 460 190" role="img" aria-label="' +
      esc(title) +
      '">' +
      grid +
      paths +
      ticks +
      "</svg>" +
      table +
      "</section>"
    );
  }

  function overview(data) {
    const { price, financials, valuation } = data;
    const trailing = financials.trailing;
    const currency = trailing?.currency;
    const years = financials.years
      .filter((row) => row.currency === currency)
      .slice(0, 10)
      .reverse()
      .map((row) => ({
        date: row.date,
        revenue: row.values.revenue,
        gaapEps: row.values.gaapEps,
        adjustedEps: row.values.adjustedEps,
      }));
    const tiles = [
      [
        "Latest stored close",
        display(price?.close, "eps", price?.currency),
        price?.date,
      ],
      [
        "Daily price change",
        display(price?.change, "percent"),
        price ? "Versus previous stored session" : null,
      ],
      [
        "Revenue (TTM)",
        display(trailing?.values.revenue, "currency", currency, true),
        trailing?.date,
      ],
      [
        trailing?.epsBasis === "Adjusted"
          ? "Adjusted diluted EPS (TTM)"
          : "GAAP diluted EPS (TTM)",
        display(trailing?.eps, "eps", currency),
        trailing?.date,
      ],
    ];
    if (trailing?.epsBasis === "Adjusted")
      tiles.push([
        "GAAP diluted EPS (TTM)",
        display(trailing.values.gaapEps, "eps", currency),
        trailing.date,
      ]);
    return (
      '<div class="stack"><section class="card"><h2>Company overview</h2><dl class="tiles">' +
      tiles
        .map(
          ([label, value, date]) =>
            "<div><dt>" +
            esc(label) +
            "</dt><dd>" +
            esc(value) +
            "</dd>" +
            (date ? "<small>" + esc(date) + "</small>" : "") +
            "</div>",
        )
        .join("") +
      "</dl></section>" +
      '<section class="card"><h2>Price / earnings</h2><dl class="tiles">' +
      valuation
        .map(
          (row) =>
            "<div><dt>" +
            esc(row.label + (row.fiscalYear ? " · " + row.fiscalYear : "")) +
            "</dt><dd>" +
            esc(display(row.multiple, "multiple")) +
            "</dd><small>" +
            esc(
              row.basis
                ? row.basis +
                    " diluted EPS " +
                    display(row.eps, "eps", currency)
                : "Validated earnings unavailable",
            ) +
            "</small></div>",
        )
        .join("") +
      '</dl><p class="muted">NTM uses four consecutive forward fiscal quarters. Multiples require positive EPS and a compatible stored close.</p></section>' +
      '<div class="grid two">' +
      figure(
        "Price history",
        [["value", data.symbol, "eps"]],
        price?.history ?? [],
        price?.currency,
        false,
      ) +
      figure(
        "Annual revenue and diluted EPS",
        [
          ["revenue", "Revenue", "currency"],
          ["adjustedEps", "Adjusted EPS", "eps"],
          ["gaapEps", "GAAP EPS", "eps"],
        ],
        years,
        currency,
      ) +
      '</div><div class="grid two">' +
      reserve(
        "Fundamental Momentum",
        "Stock Report methodology is pending review.",
      ) +
      reserve(
        "DDD Score",
        "Proprietary inputs and scoring methodology are pending.",
      ) +
      reserve(
        "Analyst ratings and targets",
        "Validated ratings, consensus targets and earnings dates are pending.",
      ) +
      "</div></div>"
    );
  }

  function statements(data) {
    const { quarters, years, trailing } = data.financials;
    const rows =
      statementPeriod === "annual"
        ? years.slice(0, 6)
        : statementPeriod === "trailing"
          ? trailing
            ? [trailing]
            : []
          : quarters.slice(0, 8);
    return (
      '<div class="stack"><div class="actions"><h2>Condensed financial statements</h2><label>Reporting periods' +
      '<select id="statement-period">' +
      [
        ["quarterly", "Quarterly"],
        ["annual", "Annual"],
        ["trailing", "Trailing four quarters"],
      ]
        .map(
          ([id, name]) =>
            '<option value="' +
            id +
            '"' +
            (statementPeriod === id ? " selected" : "") +
            ">" +
            name +
            "</option>",
        )
        .join("") +
      "</select></label></div>" +
      '<p class="muted">Amounts in millions of each column’s reporting currency. EPS is per diluted share. Annual flow figures sum four fiscal quarters. Balance sheet figures use period-end values.</p>' +
      Object.entries(groups)
        .map(
          ([name, fields]) =>
            '<section class="card"><h3>' +
            esc(name) +
            "</h3>" +
            (rows.length
              ? '<div class="scroll"><table class="table"><thead><tr><th scope="col">Line item</th>' +
                rows
                  .map(
                    (row) =>
                      '<th scope="col">' +
                      esc(
                        statementPeriod === "annual"
                          ? "FY " + row.fiscalYear
                          : row.date,
                      ) +
                      "<br><small>" +
                      esc(row.currency ?? "") +
                      "</small></th>",
                  )
                  .join("") +
                "</tr></thead><tbody>" +
                fields
                  .map(
                    ([key, label, unit]) =>
                      '<tr><th scope="row">' +
                      esc(label) +
                      "</th>" +
                      rows
                        .map(
                          (row) =>
                            "<td>" +
                            esc(
                              display(
                                row.values[key],
                                unit ?? "currency",
                                row.currency,
                              ),
                            ) +
                            "</td>",
                        )
                        .join("") +
                      "</tr>",
                  )
                  .join("") +
                "</tbody></table></div>"
              : '<p class="empty">No validated statements available for this period.</p>') +
            "</section>",
        )
        .join("") +
      '<div class="grid three">' +
      reserve(
        "Analyst revisions",
        "Historical consensus snapshots are pending validation.",
      ) +
      reserve(
        "DIMES Factor Rankings",
        "Proprietary factor definitions and the comparison universe are pending.",
      ) +
      reserve(
        "Sales and EPS surprises",
        "Consensus and reported earnings bases are pending reconciliation.",
      ) +
      "</div></div>"
    );
  }

  function financialTrends(data) {
    const currency = data.financials.quarters.find(
      (row) => row.currency,
    )?.currency;
    const rows = data.financials.quarters
      .filter((row) => row.currency === currency)
      .slice()
      .reverse()
      .map((row) => ({ date: row.date, ...row.metrics }));
    return (
      '<h2>Financial trends</h2><p class="muted">Fiscal quarter ends · ' +
      esc(currency ? currency + " reported amounts" : "Reported amounts") +
      ' · TTM is four consecutive quarters.</p><div class="grid three">' +
      trends
        .map(([title, series]) => figure(title, series, rows, currency))
        .join("") +
      "</div>"
    );
  }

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
          : "Validated statements unavailable";
    status.textContent =
      sourceText +
      " · Report as of " +
      cutoff +
      (current.price
        ? " · " + current.price.source
        : " · Stored price unavailable");
    report.innerHTML =
      view === "statements"
        ? statements(current)
        : view === "trends"
          ? financialTrends(current)
          : overview(current);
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
      render();
      find("#statement-period").focus();
    }
  });
  addEventListener("popstate", route);
  route();
}

export const stockReportScript =
  "import { dateTicks, smoothLine } from '/chart-math.js';\n" +
  // Wrangler's keepNames transform injects this helper into serialized functions.
  "const __name = value => value;\n(" +
  runReport.toString() +
  ")(" +
  [statementGroups, trendDefinitions, views]
    .map((value) => JSON.stringify(value))
    .join(",") +
  ");";
