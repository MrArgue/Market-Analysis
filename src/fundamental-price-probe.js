import { cacheStore } from "./fundamental-study-data.js";
const symbols = ["AAPL", "XLK", "SPY"],
  prefix = "fundamental-empirical-v1:price-probe:";
export async function priceAdjustmentProbe(env, input, fetchImpl = fetch) {
  const reply = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  if (!symbols.includes(input.symbol))
    return reply({ error: "Fixed stock/ETF/benchmark probe required" }, 400);
  if (!env.DB?.prepare || !env.FMP_API_KEY)
    return reply({ error: "Provider or storage unavailable" }, 503);
  const store = cacheStore(env.DB),
    cached = await store.read(prefix + input.symbol);
  if (cached) return reply({ ...cached.data, calls: 0, reused: true });
  const time = Date.now(),
    hold = (await store.read("monitor-v1:provider-hold"))?.data;
  if (hold?.until > time)
    return reply({ error: "Shared provider hold active" }, 429);
  const claim = await env.DB.prepare(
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
  if (!claim) return reply({ error: "Shared provider budget full" }, 429);
  const reserved = await env.DB.prepare(
    "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) RETURNING cache_key",
  )
    .bind(
      prefix + input.symbol,
      JSON.stringify({ state: "reserved", calls: 1 }),
      time,
    )
    .first();
  if (!reserved) return reply({ state: "already-reserved", calls: 0 }, 409);
  try {
    const query = new URLSearchParams({
      symbol: input.symbol,
      from: "2019-12-01",
      to: "2020-04-01",
      apikey: env.FMP_API_KEY,
    });
    const response = await fetchImpl(
      "https://financialmodelingprep.com/stable/historical-price-eod/dividend-adjusted?" +
        query,
      { redirect: "manual", signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok) {
      await response.body?.cancel();
      const result = {
        symbol: input.symbol,
        http: response.status,
        calls: 1,
        state: "denied",
        endpoint: "historical-price-eod/dividend-adjusted",
      };
      await store.write(prefix + input.symbol, result);
      return reply(result);
    }
    const reader = response.body.getReader(),
      decoder = new TextDecoder();
    let body = "",
      bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1000000) {
        await reader.cancel();
        throw Error("oversize");
      }
      body += decoder.decode(value, { stream: true });
    }
    const rows = JSON.parse(body + decoder.decode());
    if (!Array.isArray(rows) || !rows.length) throw Error("rows");
    const history = (await store.read("monitor-v1:history:" + input.symbol))
        ?.data,
      byDate = new Map((history?.rows ?? []).map((r) => [r[0], r]));
    const usable = rows.filter(
        (r) => r.date >= "2019-12-01" && r.date <= "2020-04-01",
      ),
      result = {
        symbol: input.symbol,
        http: 200,
        calls: 1,
        state: "checked",
        endpoint: "historical-price-eod/dividend-adjusted",
        fields: [...new Set(usable.flatMap(Object.keys))],
        rows: usable.length,
        first: usable.map((r) => r.date).sort()[0],
        last: usable
          .map((r) => r.date)
          .sort()
          .at(-1),
        adjustedOpenCoverage: usable.filter(
          (r) => Number.isFinite(r.adjOpen) && r.adjOpen > 0,
        ).length,
        adjustedCloseCoverage: usable.filter(
          (r) => Number.isFinite(r.adjClose) && r.adjClose > 0,
        ).length,
        samples: usable
          .filter((r, i) => i < 3 || i >= usable.length - 3)
          .map((r) => ({
            date: r.date,
            adjOpen: r.adjOpen ?? null,
            adjClose: r.adjClose ?? null,
            open: r.open ?? null,
            close: r.close ?? null,
            cachedOpen: byDate.get(r.date)?.[1] ?? null,
            cachedClose: byDate.get(r.date)?.[4] ?? null,
          })),
        limitation:
          "Short fixed-window entitlement/field test; does not establish full sample histories or point-in-time vintages",
      };
    await store.write(prefix + input.symbol, result);
    return reply(result);
  } catch {
    const result = {
      symbol: input.symbol,
      state: "unusable-response",
      calls: 1,
    };
    await store.write(prefix + input.symbol, result);
    return reply(result);
  }
}
