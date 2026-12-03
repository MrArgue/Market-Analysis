// Temporary validation-only helper; no maintenance execution or source mutation.
const prefix = "maintenance-validation-20261203-v1:";
export const validationControls = `<fieldset><legend>Approved Maintenance Validation — 18 Attempts Maximum</legend><p>Fixed tests only. Each slot runs at most once; errors and ambiguous attempts remain charged. No migration or source update.</p><label>Validation Slot <select id="maintenance-validation-slot">${Array.from({ length: 18 }, (_, i) => '<option value="' + i + '">' + i + "</option>").join("")}</select></label><button type="button" id="maintenance-validation-run">Run Selected Validation Once</button><button type="button" id="maintenance-validation-status">Read Validation Results</button></fieldset>`;
export const validationClient = String.raw`for(const action of ['run','status'])document.getElementById('maintenance-validation-'+action).addEventListener('click',async()=>{const b=document.getElementById('maintenance-validation-'+action),out=document.getElementById('result');b.disabled=true;try{const r=await fetch('/diagnostics/maintenance-validation',{redirect:'error',...(action==='run'?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,slot:Number(document.getElementById('maintenance-validation-slot').value)})}:{})});out.textContent=JSON.stringify({httpStatus:r.status,...await r.json()},null,2);}catch{out.textContent='Validation interrupted. Read saved results; do not repeat an ambiguous slot.';}finally{b.disabled=false;}});`;
const from = "2026-11-18",
  to = "2026-12-02";
export const validationSlots = [
  ...["APH", "SPY", "XLK"].flatMap((symbol) =>
    ["historical-price-eod/full", "historical-price-eod/dividend-adjusted"].map(
      (endpoint) => ({ endpoint, params: { symbol, from, to } }),
    ),
  ),
  ...[
    "income-statement",
    "balance-sheet-statement",
    "cash-flow-statement",
    "key-metrics",
    "earnings",
  ].map((endpoint) => ({
    endpoint,
    params: {
      symbol: "APH",
      limit: 8,
      ...(endpoint === "earnings" ? {} : { period: "quarter" }),
    },
  })),
  { endpoint: "latest-financial-statements", params: { page: 0, limit: 250 } },
  {
    endpoint: "income-statement-bulk",
    params: { year: 2026, period: "Q3" },
    bulk: true,
  },
  ...["earnings-calendar", "splits-calendar", "dividends-calendar"].map(
    (endpoint) => ({
      endpoint,
      params: { from: "2026-11-18", to: "2026-12-09" },
    }),
  ),
  { endpoint: "profile", params: { symbol: "APH" } },
  { endpoint: "eod-bulk", params: { date: to }, bulk: true },
];
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const reply = (v, s = 200) =>
  Response.json(v, {
    status: s,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
function csvRows(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw Error("Incomplete CSV");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const columns = rows.shift();
  return rows.map((r) =>
    Object.fromEntries(columns.map((k, i) => [k, r[i] ?? null])),
  );
}
export function inspectValidationBody(text, slot, truncated = false) {
  let rows,
    format = "json";
  try {
    const parsed = JSON.parse(text);
    rows = Array.isArray(parsed) ? parsed : null;
  } catch {
    try {
      rows = csvRows(text);
      format = "csv";
    } catch {
      rows = null;
    }
  }
  if (!rows || truncated)
    return {
      format,
      truncated,
      complete: false,
      suitable: false,
      reason: truncated
        ? "response_size_cap"
        : "unexpected_or_incomplete_shape",
    };
  const fields = [...new Set(rows.slice(0, 20).flatMap(Object.keys))];
  const symbols = [...new Set(rows.map((r) => r.symbol).filter(Boolean))];
  const dates = rows
    .map((r) => r.date ?? r.filingDate ?? r.acceptedDate)
    .filter((x) => typeof x === "string")
    .sort();
  const price =
      slot.endpoint.includes("historical-price-eod") ||
      slot.endpoint === "eod-bulk",
    adjusted = slot.endpoint.endsWith("dividend-adjusted");
  const number = (x) => x !== null && x !== "" && Number.isFinite(Number(x));
  const required = price
    ? [
        ...(slot.endpoint === "eod-bulk" ? ["symbol"] : ["date"]),
        ...(adjusted
          ? ["adjOpen", "adjHigh", "adjLow", "adjClose"]
          : ["open", "high", "low", "close"]),
        "volume",
      ]
    : slot.endpoint === "profile"
      ? ["symbol", "cik"]
      : ["symbol", "date"];
  const failures = rows.filter(
    (r) =>
      required.some((k) => !Object.hasOwn(r, k) || r[k] === null) ||
      (price &&
        required
          .filter((k) => !["date", "symbol"].includes(k))
          .some((k) => !number(r[k]))),
  );
  const wrong = slot.params.symbol
    ? symbols.filter((s) => s !== slot.params.symbol)
    : [];
  const requestedRange = slot.params.from && slot.params.to && price;
  const outside = requestedRange
    ? rows.filter((r) => r.date < slot.params.from || r.date > slot.params.to)
        .length
    : 0;
  return {
    format,
    complete: true,
    suitable:
      rows.length > 0 &&
      failures.length === 0 &&
      wrong.length === 0 &&
      outside === 0,
    rows: rows.length,
    fields,
    firstDate: dates[0] ?? null,
    lastDate: dates.at(-1) ?? null,
    requiredFields: required,
    missingOrInvalidRows: failures.length,
    wrongSymbols: wrong,
    outsideRequestedRange: outside,
    symbols: symbols.length,
    contains: Object.fromEntries(
      ["APH", "SPY", "XLK"].map((s) => [s, symbols.includes(s)]),
    ),
    dates: [...new Set(dates)].slice(0, 30),
    basis: adjusted
      ? "provider-dividend-adjusted-fields"
      : price
        ? "raw/split-versus-dividend-basis-needs-comparison"
        : "financial-or-event",
    filingDateRows: rows.filter((r) => r.filingDate || r.fillingDate).length,
    acceptedDateRows: rows.filter((r) => r.acceptedDate).length,
    observationsSample: rows
      .filter((r) => ["APH", "SPY", "XLK"].includes(r.symbol))
      .slice(0, 3)
      .map((r) =>
        Object.fromEntries(
          [
            "symbol",
            "date",
            "cik",
            "open",
            "high",
            "low",
            "close",
            "adjOpen",
            "adjHigh",
            "adjLow",
            "adjClose",
            "volume",
            "filingDate",
            "acceptedDate",
            "period",
          ]
            .filter((k) => Object.hasOwn(r, k))
            .map((k) => [k, r[k]]),
        ),
      ),
    limitation:
      "Field completeness is not long-term feed, adjustment-event or revision completeness.",
  };
}
export async function maintenanceValidation(
  request,
  env,
  fetchImpl = fetch,
  clock = Date.now,
) {
  if (request.method === "GET") {
    const saved = (
      await q(
        env.DB,
        "SELECT payload FROM market_history_cache WHERE substr(cache_key,1,?)=? ORDER BY cache_key",
        (prefix + "slot:").length,
        prefix + "slot:",
      ).all()
    ).results.map((r) => JSON.parse(r.payload));
    return reply({
      ceiling: 18,
      attemptsConsumed: saved.length,
      remaining: 18 - saved.length,
      slots: validationSlots,
      results: saved,
    });
  }
  if (request.method !== "POST") return reply({ error: "POST required" }, 405);
  if (
    request.headers.get("Origin") !== new URL(request.url).origin ||
    request.headers.get("Content-Type")?.split(";")[0] !== "application/json"
  )
    return reply({ error: "Same-origin JSON required" }, 403);
  let input;
  try {
    const text = await request.text();
    if (text.length > 128) throw Error();
    input = JSON.parse(text);
  } catch {
    return reply({ error: "Invalid request" }, 400);
  }
  if (
    input.confirm !== true ||
    !Number.isInteger(input.slot) ||
    !validationSlots[input.slot]
  )
    return reply({ error: "Fixed slot and confirmation required" }, 400);
  if (!env.FMP_API_KEY || !env.DB?.prepare)
    return reply({ error: "Existing connection unavailable" }, 503);
  const now = clock(),
    key = prefix + "slot:" + String(input.slot).padStart(2, "0");
  const prior = await q(
    env.DB,
    "SELECT payload FROM market_history_cache WHERE cache_key=?",
    key,
  ).first();
  if (prior)
    return reply({ ...JSON.parse(prior.payload), providerRequests: 0 });
  const hold = await q(
    env.DB,
    "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-hold'",
  ).first();
  if (hold && JSON.parse(hold.payload).until > now)
    return reply({ error: "Shared provider hold", providerRequests: 0 }, 429);
  const rate = await q(
    env.DB,
    "INSERT INTO market_history_cache VALUES('monitor-v1:provider-budget',json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
    now,
    now,
    now - 60000,
    now,
    now,
    now - 60000,
  ).first();
  if (!rate)
    return reply({ error: "Shared rate hold", providerRequests: 0 }, 429);
  const saved = {
    slot: input.slot,
    ...validationSlots[input.slot],
    state: "reserved",
    observedAt: new Date(now).toISOString(),
  };
  const claimed = await q(
    env.DB,
    "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) SELECT ?,?,? WHERE (SELECT count(*) FROM market_history_cache WHERE substr(cache_key,1,?)=?)<18 RETURNING cache_key",
    key,
    JSON.stringify(saved),
    now,
    (prefix + "slot:").length,
    prefix + "slot:",
  ).first();
  if (!claimed)
    return reply(
      { error: "Slot already claimed or ceiling reached", providerRequests: 0 },
      409,
    );
  try {
    const slot = validationSlots[input.slot],
      url = new URL(
        "https://financialmodelingprep.com/stable/" + slot.endpoint,
      );
    for (const [k, v] of Object.entries({
      ...slot.params,
      apikey: env.FMP_API_KEY,
    }))
      url.searchParams.set(k, String(v));
    const response = await fetchImpl(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    saved.http = response.status;
    if (!response.ok) {
      await response.body?.cancel();
      saved.state = "checked";
      saved.entitled = false;
    } else {
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let text = "",
        bytes = 0,
        truncated = false;
      const limit = slot.bulk ? 8000000 : 1500000;
      for (;;) {
        const r = await reader.read();
        if (r.done) break;
        bytes += r.value.byteLength;
        if (bytes > limit) {
          truncated = true;
          await reader.cancel();
          break;
        }
        text += decoder.decode(r.value, { stream: true });
      }
      text += decoder.decode();
      saved.bytes = bytes;
      saved.entitled = true;
      saved.inspection = inspectValidationBody(text, slot, truncated);
      saved.state = "checked";
      text = text.replaceAll(env.FMP_API_KEY, "[redacted]");
      for (let i = 0; i < text.length; i += 500000)
        await q(
          env.DB,
          "INSERT OR IGNORE INTO market_history_cache VALUES(?,?,?)",
          prefix + "body:" + input.slot + ":" + i,
          text.slice(i, i + 500000),
          now,
        ).run();
      saved.bodyCharacters = text.length;
    }
  } catch {
    saved.state = "uncertain";
    saved.error =
      "Transport or response handling interrupted; no automatic retry.";
  }
  const clean = JSON.parse(
    JSON.stringify(saved).replaceAll(env.FMP_API_KEY, "[redacted]"),
  );
  await q(
    env.DB,
    "UPDATE market_history_cache SET payload=? WHERE cache_key=?",
    JSON.stringify(clean),
    key,
  ).run();
  return reply({ ...clean, providerRequests: 1 });
}
