import { maintenanceExecutionEnabled } from "./maintenance-runtime.js";
import { validDate } from "./technical.js";
import {
  verifyWarehouseAccess,
  warehouseAccessConfig,
} from "./warehouse-access.js";
import {
  financialFields,
  readFinancials,
  readIdentity,
  readPrices,
  readWarehouseStatus,
} from "./warehouse-data.js";

export const warehousePrefix = "/diagnostics/warehouse";
const base = warehousePrefix + "/v1/";
const routes = new Map([
  [
    base + "financials",
    (db, input, cutoff, readerConfig) =>
      readFinancials(db, input, cutoff, false, readerConfig),
  ],
  [base + "identity", readIdentity],
  [base + "prices", readPrices],
  [
    base + "coverage",
    (db, input, cutoff, readerConfig) =>
      readFinancials(db, input, cutoff, true, readerConfig),
  ],
  [base + "status", readWarehouseStatus],
]);
const headers = {
  "Cache-Control": "private, no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};
const encoder = new TextEncoder();

function reply(body, status = 200, extra = {}) {
  const json = JSON.stringify(body);
  if (encoder.encode(json).length > 128 * 1024)
    return reply(
      { error: "Response limit exceeded. Reduce the page size or date range." },
      422,
    );
  return new Response(json, { status, headers: { ...headers, ...extra } });
}

function inputFor(url, cutoff) {
  const name = url.pathname.slice(base.length);
  const params = new Map();
  for (const [key, value] of url.searchParams) {
    if (params.has(key)) return null;
    params.set(key, value);
  }
  if (name === "status") return params.size ? null : {};
  const kinds = name === "financials" || name === "coverage";
  const allowed = new Set(["symbol"]);
  if (name !== "coverage")
    for (const key of ["offset", "limit"]) allowed.add(key);
  if (name !== "identity") for (const key of ["from", "to"]) allowed.add(key);
  if (kinds) for (const key of ["kind", "version"]) allowed.add(key);
  if (name === "prices") allowed.add("basis");
  if ([...params.keys()].some((key) => !allowed.has(key))) return null;
  const symbol = params.get("symbol");
  if (
    !symbol ||
    (!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(symbol) &&
      !(name === "prices" && symbol === "^GSPC"))
  )
    return null;
  const offset = params.get("offset") ?? "0";
  const limit = params.get("limit") ?? "50";
  if (
    !/^\d{1,4}$/.test(offset) ||
    +offset >= 1000 ||
    !/^\d{1,3}$/.test(limit) ||
    +limit < 1 ||
    +limit > 100
  )
    return null;
  if (name === "identity") return { symbol, offset: +offset, limit: +limit };
  const from = params.get("from");
  const to = params.get("to");
  if (
    !validDate(from) ||
    !validDate(to) ||
    from > to ||
    to > cutoff ||
    Date.parse(to) - Date.parse(from) >
      (name === "prices" ? 1096 : 3660) * 86400000
  )
    return null;
  const kind = params.get("kind") ?? "income";
  if (
    kinds &&
    !Object.hasOwn(financialFields, kind) &&
    kind !== "reviewed-adjusted"
  )
    return null;
  const version = params.get("version") ?? "baseline";
  if (
    !["baseline", "current"].includes(version) ||
    (kind === "reviewed-adjusted" && params.has("version"))
  )
    return null;
  const basis = params.get("basis") ?? "close";
  if (name === "prices" && !["close", "total"].includes(basis)) return null;
  return {
    symbol,
    kind,
    basis,
    version,
    from,
    to,
    offset: +offset,
    limit: +limit,
  };
}

export function createWarehouseHandler({ keys, clock = Date.now } = {}) {
  // A single dedicated identity. Bound work independently in every Worker isolate.
  let minute = -1;
  let used = 0;
  let active = 0;
  return async (request, env) => {
    const config = warehouseAccessConfig(env);
    if (!config)
      return reply({ error: "Warehouse access is unavailable." }, 503);
    if (request.url.length > 1024)
      return reply({ error: "Request URL is too long." }, 414);
    const auth = await verifyWarehouseAccess(request, config, keys);
    if (auth !== 200)
      return reply(
        { error: "Warehouse service authorization required." },
        auth,
      );
    const url = new URL(request.url);
    const read = routes.get(url.pathname);
    if (!read) return reply({ error: "Unknown Warehouse operation." }, 404);
    if (request.method !== "GET")
      return reply({ error: "GET required." }, 405, { Allow: "GET" });
    const now = clock();
    const currentMinute = Math.floor(now / 60000);
    if (minute !== currentMinute) {
      minute = currentMinute;
      used = 0;
    }
    if (used >= 30 || active >= 2)
      return reply({ error: "Warehouse read limit exceeded." }, 429, {
        "Retry-After": "60",
      });
    used++;
    const cutoff = new Date(now).toISOString().slice(0, 10);
    const input = inputFor(url, cutoff);
    if (!input) return reply({ error: "Invalid Warehouse parameters." }, 400);
    if (!env.DB?.prepare)
      return reply({ error: "Warehouse storage is unavailable." }, 503);
    active++;
    try {
      const data = await (url.pathname === base + "status"
        ? read(env.DB, maintenanceExecutionEnabled(env))
        : read(env.DB, input, cutoff, {
            MAINTENANCE_READERS_ENABLED: env.MAINTENANCE_READERS_ENABLED,
            MAINTENANCE_READER_IDENTITIES: env.MAINTENANCE_READER_IDENTITIES,
          }));
      return reply(
        { ...(input.symbol ? { symbol: input.symbol } : {}), ...data },
        data.state === "range-too-large" ? 422 : 200,
      );
    } catch {
      return reply(
        { error: "Retained Warehouse data could not be read." },
        503,
      );
    } finally {
      active--;
    }
  };
}

export const handleWarehouse = createWarehouseHandler();
