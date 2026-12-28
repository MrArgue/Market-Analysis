import { retryAfter } from "./ingestion-provider.js";
import { validDate } from "./technical.js";

const maxBodyBytes = 512 * 1024;
const empty = () => ({
  state: "uncertain",
  http: null,
  retryAt: null,
  summary: { outcome: "interrupted" },
});

function inspect(rows, slot) {
  const counters = Object.fromEntries(
    slot.fields.map((name) => [
      name,
      {
        populated: 0,
        missing: 0,
        null: 0,
        types: {},
      },
    ]),
  );
  const dates = [];
  let reportedSymbols = 0;
  for (const record of rows) {
    if (!record || typeof record !== "object" || Array.isArray(record))
      throw new Error();
    if (Object.hasOwn(record, "symbol")) {
      if (record.symbol !== slot.symbol) return { outcome: "symbol-mismatch" };
      reportedSymbols++;
    }
    if (validDate(record.date)) {
      if (slot.from && (record.date < slot.from || record.date > slot.to))
        return { outcome: "date-outside-window" };
      dates.push(record.date);
    }
    for (const [name, evidence] of Object.entries(counters)) {
      if (!Object.hasOwn(record, name)) evidence.missing++;
      else if (record[name] === null) evidence.null++;
      else {
        const value = record[name];
        const type = Array.isArray(value) ? "array" : typeof value;
        evidence.types[type] = (evidence.types[type] ?? 0) + 1;
        if (value !== "") evidence.populated++;
      }
    }
  }
  dates.sort();
  return {
    outcome: rows.length ? "observed" : "empty",
    rows: rows.length,
    reportedSymbols,
    firstDate: dates[0] ?? null,
    lastDate: dates.at(-1) ?? null,
    fields: counters,
    ...(slot.endpoint === "earnings" ? { epsBasis: "unverified" } : {}),
  };
}

export async function fetchFeasibility(slot, apiKey, fetchImpl, clock) {
  try {
    const url = new URL(
      "https://financialmodelingprep.com/stable/" + slot.endpoint,
    );
    for (const key of ["symbol", "period", "from", "to", "limit"])
      if (slot[key] !== undefined) url.searchParams.set(key, String(slot[key]));
    url.searchParams.set("apikey", apiKey);
    const response = await fetchImpl(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    const http = response.status;
    if (http !== 200) {
      await response.body?.cancel();
      const now = clock();
      const retryAt =
        http === 429
          ? retryAfter(response.headers.get("Retry-After"), now)
          : [500, 502, 503, 504].includes(http)
            ? now + 60000
            : null;
      const outcome =
        http === 402
          ? "entitlement-denied"
          : [401, 403].includes(http)
            ? "access-denied"
            : http === 429
              ? "rate-limited"
              : "http-rejected";
      return { state: "failed", http, retryAt, summary: { outcome } };
    }
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const stream = response.body.getReader();
    let size = 0;
    let text = "";
    for (;;) {
      const { value, done } = await stream.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) {
        await stream.cancel();
        return { ...empty(), summary: { outcome: "body-limit" } };
      }
      text += decoder.decode(value, { stream: true });
    }
    const rows = JSON.parse(text + decoder.decode());
    if (!Array.isArray(rows) || rows.length > slot.limit)
      return {
        ...empty(),
        http,
        summary: { outcome: "invalid-response-shape" },
      };
    const summary = inspect(rows, slot);
    const state = ["observed", "empty"].includes(summary.outcome)
      ? "checked"
      : "failed";
    return { state, http, retryAt: null, summary };
  } catch {
    return empty();
  }
}
