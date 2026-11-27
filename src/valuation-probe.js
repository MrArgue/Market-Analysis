import { cacheStore } from "./fundamental-study-data.js";
export const valuationProbes = ["AAPL", "GOOG", "CNC"].flatMap((symbol) =>
  [
    "enterprise-values",
    "historical-market-capitalization",
    "historical-price-eod/non-split-adjusted",
  ].map((endpoint) => ({
    symbol,
    endpoint,
    from: symbol === "AAPL" ? "2020-08-24" : "2020-09-21",
    to: symbol === "AAPL" ? "2020-09-04" : "2020-10-02",
  })),
);
const prefix = "valuation-feasibility-v1:";
export async function valuationProbe(env, input, fetchImpl = fetch) {
  const reply = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  if (
    input.confirm !== true ||
    !Number.isInteger(input.probe) ||
    !valuationProbes[input.probe] ||
    Object.keys(input).some((k) => !["confirm", "probe"].includes(k))
  )
    return reply({ error: "One fixed probe number (0–8) required" }, 400);
  if (!env.DB?.prepare || !env.FMP_API_KEY)
    return reply({ error: "Provider or storage unavailable" }, 503);
  const store = cacheStore(env.DB),
    key = prefix + input.probe,
    cached = await store.read(key);
  if (cached) return reply({ ...cached.data, calls: 0, reused: true });
  if (await store.read(prefix + "stop"))
    return reply(
      { error: "Study stopped; access/quota/response issue requires review" },
      409,
    );
  const time = Date.now(),
    hold = (await store.read("monitor-v1:provider-hold"))?.data;
  if (hold?.until > time)
    return reply({ error: "Shared provider hold active" }, 429);
  const slot = await env.DB.prepare(
    "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) RETURNING cache_key",
  )
    .bind(
      key,
      JSON.stringify({
        state: "reserved",
        providerAttempts: 1,
        probe: input.probe,
      }),
      time,
    )
    .first();
  if (!slot) return reply({ state: "already-reserved", calls: 0 }, 409);
  const claimed = await env.DB.prepare(
    "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
  )
    .bind(
      "monitor-v1:provider-budget",
      time,
      time,
      time - 60000,
      time,
      time,
      time - 60000,
    )
    .first();
  if (!claimed) {
    await env.DB.prepare(
      "DELETE FROM market_history_cache WHERE cache_key=? AND fetched_at=?",
    )
      .bind(key, time)
      .run();
    return reply({ error: "Shared provider budget full", calls: 0 }, 429);
  }
  const spec = valuationProbes[input.probe],
    params = new URLSearchParams({
      symbol: spec.symbol,
      apikey: env.FMP_API_KEY,
    });
  if (spec.endpoint === "enterprise-values") {
    params.set("period", "quarter");
    params.set("limit", "5");
  } else {
    params.set("from", spec.from);
    params.set("to", spec.to);
    params.set("limit", "100");
  }
  let result;
  try {
    const r = await fetchImpl(
      "https://financialmodelingprep.com/stable/" +
        spec.endpoint +
        "?" +
        params,
      { redirect: "manual", signal: AbortSignal.timeout(15000) },
    );
    if (!r.ok) {
      await r.body?.cancel();
      result = {
        ...spec,
        probe: input.probe,
        state: "denied",
        http: r.status,
        providerAttempts: 1,
      };
      if (r.status === 429)
        await store.write("monitor-v1:provider-hold", {
          until:
            time +
            Math.max(
              60,
              Math.min(3600, Number(r.headers.get("Retry-After")) || 60),
            ) *
              1000,
        });
    } else {
      const reader = r.body.getReader(),
        decoder = new TextDecoder();
      let text = "",
        bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 1000000) {
          await reader.cancel();
          throw Error();
        }
        text += decoder.decode(value, { stream: true });
      }
      const rows = JSON.parse(text + decoder.decode());
      if (!Array.isArray(rows) || !rows.length || rows.length > 100)
        throw Error();
      const fields = [
        "date",
        "symbol",
        "stockPrice",
        "numberOfShares",
        "marketCapitalization",
        "minusCashAndCashEquivalents",
        "addTotalDebt",
        "enterpriseValue",
        "marketCap",
        "open",
        "high",
        "low",
        "close",
        "volume",
        "currency",
        "reportedCurrency",
        "filingDate",
        "acceptedDate",
        "updatedAt",
        "adjOpen",
        "adjClose",
      ];
      result = {
        ...spec,
        probe: input.probe,
        state: "checked",
        http: 200,
        providerAttempts: 1,
        rows: rows.map((row) =>
          Object.fromEntries(
            fields.filter((k) => Object.hasOwn(row, k)).map((k) => [k, row[k]]),
          ),
        ),
        fields: [...new Set(rows.flatMap(Object.keys))],
        first: rows
          .map((r) => r.date)
          .filter(Boolean)
          .sort()[0],
        last: rows
          .map((r) => r.date)
          .filter(Boolean)
          .sort()
          .at(-1),
        bytes,
        limitations: [
          "Response timestamps are not verified historical availability dates",
          "Fixed small sample does not establish full-universe entitlement/depth",
        ],
      };
    }
  } catch {
    result = {
      ...spec,
      probe: input.probe,
      state: "unusable-response",
      providerAttempts: 1,
    };
  }
  await store.write(key, result);
  if (result.state !== "checked")
    await store.write(prefix + "stop", {
      probe: input.probe,
      reason: result.state,
    });
  return reply({ ...result, calls: 1 });
}
