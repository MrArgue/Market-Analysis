import {
  feasibilityCatalog,
  providerQuery,
} from "./fmp-feasibility-catalog.js";
import {
  olderPageCandidate,
  projectNumericRows,
} from "./stock-report-capture.js";
import { retryAfter } from "./ingestion-provider.js";
import { validDate } from "./technical.js";

const maxBodyBytes = 512 * 1024;
const dateFields = [
  "date",
  "filingDate",
  "acceptedDate",
  "lastUpdated",
  "recordDate",
  "paymentDate",
  "declarationDate",
];

const result = (state, http, outcome, retryAt = null) => ({
  state,
  http,
  retryAt,
  summary: { outcome },
});

async function readText(response, maximum) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const stream = response.body?.getReader();
  if (!stream) return "";
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await stream.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > maximum) return null;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await stream.cancel();
  }
}

function day(value) {
  if (validDate(value)) return value;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}[ T](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?$/.test(
      value,
    )
  )
    return null;
  const calendarDate = value.slice(0, 10);
  return validDate(calendarDate) && Number.isFinite(Date.parse(value))
    ? calendarDate
    : null;
}

function recordCoverage(coverage, field, date) {
  const range = coverage[field] ?? { rows: 0, first: date, last: date };
  range.rows++;
  if (date < range.first) range.first = date;
  if (date > range.last) range.last = date;
  coverage[field] = range;
}

function inspect(rows, slot, endpoint) {
  const counters = Object.fromEntries(
    slot.fields.map((name) => [
      name,
      { populated: 0, missing: 0, null: 0, types: {} },
    ]),
  );
  const dateCoverage = {};
  let reportedSymbols = 0;
  for (const [index, record] of rows.entries()) {
    if (!record || typeof record !== "object" || Array.isArray(record))
      return { outcome: "invalid-response-shape" };

    if (record.symbol === slot.symbol) reportedSymbols++;
    else if (
      !(endpoint.symbolOptional && !Object.hasOwn(record, "symbol")) &&
      !(endpoint.symbolNullable && record.symbol === null)
    )
      return { outcome: "symbol-mismatch" };

    if (
      endpoint.fiscalPeriod &&
      (slot.period === "annual"
        ? record.period !== "FY"
        : !["Q1", "Q2", "Q3", "Q4"].includes(record.period))
    )
      return { outcome: "period-mismatch" };

    if (
      slot.year !== undefined &&
      (![slot.year, String(slot.year)].includes(record.year) ||
        ![slot.quarter, String(slot.quarter), "Q" + slot.quarter].includes(
          record.period,
        ))
    )
      return { outcome: "period-mismatch" };

    for (const field of dateFields) {
      if (record[field] == null && endpoint.date !== field) continue;
      const date = day(record[field]);
      if (!date) return { outcome: "invalid-response-date" };
      if (
        slot.from &&
        endpoint.date === field &&
        (date < slot.from || date > slot.to)
      )
        return { outcome: "date-outside-window" };
      recordCoverage(dateCoverage, field, date);
    }

    if (index >= slot.limit) continue;
    for (const [name, evidence] of Object.entries(counters)) {
      if (!Object.hasOwn(record, name)) evidence.missing++;
      else if (record[name] === null) evidence.null++;
      else {
        const value = record[name];
        const type = Array.isArray(value) ? "array" : typeof value;
        evidence.types[type] = (evidence.types[type] ?? 0) + 1;
        if (typeof value !== "string" || value.trim()) evidence.populated++;
      }
    }
  }

  return {
    outcome: rows.length ? "observed" : "empty",
    rows: Math.min(rows.length, slot.limit),
    rowsReceived: rows.length,
    reportedSymbols,
    firstDate: dateCoverage[endpoint.date]?.first ?? null,
    lastDate: dateCoverage[endpoint.date]?.last ?? null,
    dateCoverage,
    fields: counters,
    ...(["earnings", "analyst-estimates"].includes(slot.endpoint)
      ? { epsBasis: "unverified" }
      : {}),
    ...(slot.endpoint === "analyst-estimates"
      ? { estimateVintage: "unverified" }
      : {}),
  };
}

async function assessedOutcome(response) {
  // A scoped provider diagnosis must accompany the matching HTTP status.
  // A bare status, arbitrary HTML, ticker errors and mixed error envelopes stop.
  if (![402, 404].includes(response.status)) {
    // A discarded error body cannot erase a received rate-limit status.
    await response.body?.cancel().catch(() => {});
    return null;
  }
  const body = await readText(response, 4096);
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return null;
  const keys = Object.keys(payload);
  if (keys.length !== 1 || typeof payload[keys[0]] !== "string") return null;
  const message = payload[keys[0]].trim();
  if (
    response.status === 402 &&
    ((keys[0] === "code" && message === "ENDPOINT_NOT_ENTITLED") ||
      (keys[0] === "Error Message" &&
        /^Restricted Endpoint\s*:\s*This endpoint is not available (?:under|with) your current subscription\.?$/i.test(
          message,
        )))
  )
    return "entitlement-denied";
  if (
    response.status === 404 &&
    ((keys[0] === "code" && message === "ENDPOINT_NOT_FOUND") ||
      (keys[0] === "Error Message" &&
        /^(?:Endpoint not found|Unsupported endpoint)\.?$/i.test(message)))
  )
    return "endpoint-unsupported";
  return null;
}

export async function fetchFeasibility(
  slot,
  apiKey,
  fetchImpl,
  clock,
  capture = false,
) {
  let http = null;
  try {
    const endpoint = feasibilityCatalog[slot.endpoint];
    const url = new URL(
      "https://financialmodelingprep.com/stable/" + slot.endpoint,
    );
    const query = providerQuery(slot, endpoint);
    for (const [key, value] of Object.entries(query))
      url.searchParams.set(key, String(value));
    url.searchParams.set("apikey", apiKey);
    const response = await fetchImpl(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    http = response.status;
    if (http !== 200) {
      const assessed = await assessedOutcome(response);
      if (assessed) return result("assessed", http, assessed);
      const now = clock();
      if (http === 429)
        return result(
          "failed",
          http,
          "rate-limited",
          retryAfter(response.headers.get("Retry-After"), now),
        );
      if ([500, 502, 503, 504].includes(http))
        return result("failed", http, "http-rejected", now + 60000);
      const outcome = [401, 403].includes(http)
        ? "access-denied"
        : "http-rejected";
      return result("failed", http, outcome);
    }
    const body = await readText(response, maxBodyBytes);
    if (body === null) return result("uncertain", http, "body-limit");
    const rows = JSON.parse(body);
    if (
      !Array.isArray(rows) ||
      rows.length > 1024 ||
      (Object.hasOwn(query, "limit") && rows.length > query.limit)
    )
      return result("uncertain", http, "invalid-response-shape");
    const summary = inspect(rows, slot, endpoint);
    const state = ["observed", "empty"].includes(summary.outcome)
      ? "checked"
      : "failed";
    if (!capture || state !== "checked")
      return { state, http, retryAt: null, summary };
    const observations = projectNumericRows(rows, slot);
    if (!observations)
      return result("failed", http, "invalid-numeric-projection");
    return {
      state,
      http,
      retryAt: null,
      observations,
      observedAt: clock(),
      summary: {
        ...summary,
        ...(slot.symbol === "APH" &&
        slot.period === "quarter" &&
        (slot.page ?? 0) === 0
          ? { olderPageCandidate: olderPageCandidate(observations) }
          : {}),
      },
    };
  } catch {
    return result("uncertain", http, "interrupted");
  }
}
