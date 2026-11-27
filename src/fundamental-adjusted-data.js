import sample from "../docs/fundamental-sample-50.json" with { type: "json" };
import { sectorProxy } from "./monitor-math.js";
import { cacheStore } from "./fundamental-study-data.js";
import { returnHistoryKey, adjustedBasis } from "./fundamental-return-basis.js";
const prefix = "fundamental-empirical-v1:",
  assets = [
    ...new Set([
      ...sample.selected.map((r) => r.symbol),
      ...sample.selected.map((r) => sectorProxy(r.sector)),
      "SPY",
    ]),
  ];
export const adjustedAssets = assets;
export async function adjustedHistoryOperator(env, input, fetchImpl = fetch) {
  const reply = (value, status = 200) =>
    Response.json(value, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  if (!["start", "step"].includes(input.action))
    return reply({ error: "Unknown adjusted-history action" }, 400);
  if (!env.DB?.prepare || !env.FMP_API_KEY)
    return reply({ error: "Storage/provider unavailable" }, 503);
  const db = env.DB,
    store = cacheStore(db),
    jobKey = prefix + "adjusted-job",
    leaseKey = prefix + "adjusted-lease",
    token = crypto.randomUUID(),
    now = Date.now();
  let leased = false;
  try {
    const lease = await db
      .prepare(
        "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at WHERE market_history_cache.fetched_at<=? RETURNING cache_key",
      )
      .bind(leaseKey, token, now + 120000, now)
      .first();
    if (!lease)
      return reply({ error: "Adjusted-history step already running" }, 409);
    leased = true;
    let job = (await store.read(jobKey))?.data;
    if (input.action === "start") {
      if (job) return reply({ ...job, calls: 0 });
      for (const symbol of ["AAPL", "XLK", "SPY"]) {
        const probe = (await store.read(prefix + "price-probe:" + symbol))
          ?.data;
        if (
          probe?.http !== 200 ||
          probe.adjustedOpenCoverage !== probe.rows ||
          !probe.rows
        )
          return reply(
            { error: "Complete fixed stock/ETF/benchmark probes first" },
            409,
          );
      }
      const market = (await store.read("monitor-v1:history:^GSPC"))?.data;
      if (!market?.until || market.until < "2025-11-20")
        return reply(
          { error: "Frozen cached market calendar unavailable" },
          409,
        );
      job = {
        id: crypto.randomUUID(),
        state: "loading",
        cursor: 0,
        total: assets.length * 3,
        asOf: market.until,
        startedAt: new Date().toISOString(),
        windows: [
          ["2015-11-20", "2020-11-19"],
          ["2020-11-20", "2025-11-19"],
          ["2025-11-20", market.until],
        ],
        assets,
        basis: adjustedBasis,
        attemptCeiling: 183,
      };
      await store.write(jobKey, job);
      return reply({ ...job, calls: 0 });
    }
    if (!job || input.id !== job.id)
      return reply({ error: "Adjusted-history checkpoint changed" }, 409);
    if (job.state === "ready") return reply({ ...job, calls: 0 });
    const symbol = job.assets[Math.floor(job.cursor / 3)],
      part = job.cursor % 3,
      [from, to] = job.windows[part],
      key = prefix + "adjusted-window:" + symbol + ":" + part;
    let calls = 0;
    if (!(await store.read(key))) {
      const time = Date.now(),
        hold = (await store.read("monitor-v1:provider-hold"))?.data;
      if (hold?.until > time)
        return reply({ error: "Shared provider hold active" }, 429);
      const claim = await db
        .prepare(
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
      if (!claim)
        return reply({ error: "Shared provider rate limit reached" }, 429);
      const budget = await db
        .prepare(
          "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,1,?) ON CONFLICT(cache_key) DO UPDATE SET payload=CAST(market_history_cache.payload AS INTEGER)+1 WHERE CAST(market_history_cache.payload AS INTEGER)<183 RETURNING payload",
        )
        .bind(prefix + "adjusted-attempts", time)
        .first();
      if (!budget)
        return reply(
          {
            error:
              "183 adjusted-history attempt ceiling reached; do not expand automatically",
          },
          429,
        );
      calls = 1;
      const q = new URLSearchParams({
        symbol,
        from,
        to,
        apikey: env.FMP_API_KEY,
      });
      const response = await fetchImpl(
        "https://financialmodelingprep.com/stable/historical-price-eod/dividend-adjusted?" +
          q,
        { redirect: "manual", signal: AbortSignal.timeout(15000) },
      );
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429)
          await store.write("monitor-v1:provider-hold", {
            until: time + 60000,
          });
        return reply(
          {
            error:
              "Adjusted history unavailable; preserve labeled price-return study",
            symbol,
            http: response.status,
            calls,
          },
          502,
        );
      }
      let body = "",
        bytes = 0;
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 1800000) {
          await reader.cancel();
          throw Error("size");
        }
        body += decoder.decode(value, { stream: true });
      }
      const raw = JSON.parse(body + decoder.decode());
      if (!Array.isArray(raw)) throw Error("rows");
      const rows = raw
        .filter((r) => r.date >= from && r.date <= to)
        .map((r) => {
          if (
            r.symbol !== symbol ||
            ![r.adjOpen, r.adjHigh, r.adjLow, r.adjClose].every(
              (v) => Number.isFinite(v) && v > 0,
            ) ||
            r.adjHigh < Math.max(r.adjOpen, r.adjClose, r.adjLow) ||
            r.adjLow > Math.min(r.adjOpen, r.adjClose)
          )
            throw Error("OHLC");
          return [
            r.date,
            r.adjOpen,
            r.adjHigh,
            r.adjLow,
            r.adjClose,
            r.volume ?? 0,
          ];
        })
        .sort((a, b) => a[0].localeCompare(b[0]));
      if (new Set(rows.map((r) => r[0])).size !== rows.length)
        throw Error("duplicates");
      const base = (
        await store.read(
          "monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol),
        )
      )?.data;
      if (!base) throw Error("base");
      const expected = base.rows.filter((r) => r[0] >= from && r[0] <= to),
        dates = new Set(rows.map((r) => r[0]));
      if (expected.some((r) => !dates.has(r[0])))
        return reply(
          {
            error:
              "Adjusted history has missing cached market sessions; retain price-return study",
            symbol,
            calls,
          },
          502,
        );
      await store.write(key, {
        symbol,
        from,
        to,
        rows,
        source: "fmp/stable/historical-price-eod/dividend-adjusted",
        basis: adjustedBasis,
        expectedSessions: expected.length,
      });
    }
    if (part === 2) {
      const rows = [];
      for (let i = 0; i < 3; i++)
        rows.push(
          ...(await store.read(prefix + "adjusted-window:" + symbol + ":" + i))
            .data.rows,
        );
      const base = (
        await store.read(
          "monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol),
        )
      )?.data;
      await store.write(returnHistoryKey(symbol, "total"), {
        rows,
        until: job.asOf,
        identity: base.identity,
        basis: adjustedBasis,
        source: "fmp/stable/historical-price-eod/dividend-adjusted",
        method:
          "Vendor split/dividend-adjusted OHLC; complete against cached trading sessions; no independent dividend-reinvestment reconstruction",
        first: rows[0]?.[0] ?? null,
      });
    }
    job.cursor++;
    job.state = job.cursor === job.total ? "ready" : "loading";
    await store.write(jobKey, job);
    return reply({
      id: job.id,
      state: job.state,
      done: job.cursor,
      total: job.total,
      symbol,
      window: part + 1,
      calls,
    });
  } catch {
    return reply(
      {
        error:
          "Adjusted-history step interrupted; retain price study and resume saved checkpoint",
      },
      503,
    );
  } finally {
    if (leased)
      try {
        await db
          .prepare(
            "UPDATE market_history_cache SET fetched_at=0 WHERE cache_key=? AND payload=?",
          )
          .bind(leaseKey, token)
          .run();
      } catch {}
  }
}
