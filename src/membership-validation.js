const validationPage =
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Protected Membership Validation</title><h1>Protected Membership Validation</h1><p>Two fixed initial attempts total; zero retries. Requires separate helper deployment approval. Loading this page starts no provider work.</p><button id="read">Read Saved Slot Status</button><button data-slot="0" disabled>Run Current Membership Slot Once</button><button data-slot="1" disabled>Run Historical Changelog Slot Once</button><p><a href="?download=0">Download Retained Current Response</a> · <a href="?download=1">Download Retained History Response</a></p><pre id="result" role="status"></pre><script src="/diagnostics/membership-validation.js" defer></script></html>';
const validationScript =
  "const output=document.querySelector('#result');let saved;async function status(){const r=await fetch('/diagnostics/membership-validation?status=1',{redirect:'error'});if(!r.ok)throw Error('Protected status unavailable; reopen the page before retrying.');saved=await r.json();output.textContent=JSON.stringify(saved,null,2);for(const b of document.querySelectorAll('[data-slot]'))b.disabled=!saved.enabled||saved.slots.some(s=>s.slot===Number(b.dataset.slot));}document.querySelector('#read').onclick=()=>status().catch(e=>output.textContent=e.message);for(const b of document.querySelectorAll('[data-slot]'))b.onclick=async()=>{if(!saved?.enabled||!confirm('Execute this one fixed membership slot once? No retries.'))return;b.disabled=true;try{const r=await fetch('/diagnostics/membership-validation',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,slot:Number(b.dataset.slot)})});output.textContent=JSON.stringify(await r.json(),null,2);}catch{output.textContent='Action response unavailable. Read saved status before any further action; do not retry the slot.';}};";
// Deployment/flag approval required. Two fixed slots, no retries or arbitrary requests.
const endpoints = ["sp500-constituent", "historical-sp500-constituent"];
const prefix = "membership-validation-20261207-v1:";
const reply = (v, status = 200) =>
  Response.json(v, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const hex = async (bytes) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
export async function membershipValidation(
  request,
  env,
  fetchImpl = fetch,
  clock = Date.now,
) {
  if (request.method === "GET" && new URL(request.url).pathname.endsWith(".js"))
    return new Response(validationScript, {
      headers: {
        "Content-Type": "text/javascript",
        "Cache-Control": "no-store",
      },
    });
  if (request.method === "GET" && !new URL(request.url).search)
    return new Response(validationPage, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      },
    });
  if (request.method === "GET") {
    if (!env.DB) return reply({ error: "Database required" }, 503);
    const rows = (
      await env.DB.prepare(
        "SELECT payload FROM market_history_cache WHERE cache_key IN (?,?) ORDER BY cache_key",
      )
        .bind(prefix + "0", prefix + "1")
        .all()
    ).results.map((x) => JSON.parse(x.payload));
    const slot = new URL(request.url).searchParams.get("download");
    if (slot !== null) {
      if (!["0", "1"].includes(slot))
        return reply({ error: "Fixed slot required" }, 400);
      const r = rows.find((x) => x.slot === Number(slot));
      return r ? reply(r) : reply({ error: "No saved response" }, 404);
    }
    return reply({
      enabled: env.MEMBERSHIP_VALIDATION_ENABLED === "approved-two-calls-v1",
      maximumInitial: 2,
      retries: 0,
      providerRequests: 0,
      slots: rows.map(({ rawBase64, ...r }) => r),
    });
  }
  if (request.method !== "POST") return reply({ error: "POST required" }, 405);
  if (env.MEMBERSHIP_VALIDATION_ENABLED !== "approved-two-calls-v1")
    return reply(
      {
        error:
          "Separate helper rollout and fixed validation flag required; no requests made",
      },
      409,
    );
  if (
    request.headers.get("Origin") !== new URL(request.url).origin ||
    request.headers.get("Content-Type")?.split(";")[0] !== "application/json"
  )
    return reply({ error: "Same-origin JSON required" }, 403);
  let input;
  try {
    const body = await request.text();
    if (body.length > 100) throw Error();
    input = JSON.parse(body);
  } catch {
    return reply({ error: "Invalid confirmation" }, 400);
  }
  if (
    input.confirm !== true ||
    ![0, 1].includes(input.slot) ||
    Object.keys(input).some((k) => !["slot", "confirm"].includes(k))
  )
    return reply(
      { error: "One fixed slot and explicit confirmation required" },
      400,
    );
  if (!env.FMP_API_KEY || !env.DB)
    return reply({ error: "Existing data bindings required" }, 503);
  const key = prefix + input.slot,
    prior = await env.DB.prepare(
      "SELECT payload FROM market_history_cache WHERE cache_key=?",
    )
      .bind(key)
      .first();
  if (prior)
    return reply({
      saved: true,
      providerRequests: 0,
      ...JSON.parse(prior.payload),
      rawBase64: undefined,
    });
  const health = await env.DB.prepare(
    "SELECT 1 AS membership_storage_guard",
  ).run();
  if (
    !Number.isFinite(health.meta?.size_after) ||
    health.meta.size_after + 4000000 >= 6000000000
  )
    return reply({ error: "Storage guard; no request made" }, 409);
  if (
    await env.DB.prepare(
      "SELECT 1 n FROM maintenance_runs WHERE state IN('running','paused','blocked') UNION ALL SELECT 1 n FROM ingestion_jobs WHERE state IN('queued','running','paused') LIMIT 1",
    ).first()
  )
    return reply({ error: "Existing job owns processing" }, 409);
  const now = clock(),
    record = {
      slot: input.slot,
      endpoint: endpoints[input.slot],
      params: {},
      state: "reserved",
      attempts: 1,
      reservedAt: new Date(now).toISOString(),
      retries: 0,
    };
  const reserved = await env.DB.prepare(
    "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) RETURNING cache_key",
  )
    .bind(key, JSON.stringify(record), now)
    .first();
  if (!reserved)
    return reply({ state: "already-reserved", providerRequests: 0 });
  async function save(value) {
    await env.DB.prepare(
      "UPDATE market_history_cache SET payload=? WHERE cache_key=? AND json_extract(payload,'$.state')='reserved'",
    )
      .bind(JSON.stringify({ ...record, ...value }), key)
      .run();
  }
  try {
    const rate = await env.DB.prepare(
      "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
    )
      .bind(
        "monitor-v1:provider-budget",
        now,
        now,
        now - 60000,
        now,
        now,
        now - 60000,
      )
      .first();
    if (!rate) {
      await save({ state: "not-transmitted-rate-hold" });
      return reply(
        { state: "not-transmitted-rate-hold", providerRequests: 0 },
        409,
      );
    }
    const u = new URL(
      "https://financialmodelingprep.com/stable/" + record.endpoint,
    );
    u.searchParams.set("apikey", env.FMP_API_KEY);
    const response = await fetchImpl(u, {
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      }),
      reader = response.body?.getReader(),
      chunks = [];
    let size = 0;
    while (reader) {
      const r = await reader.read();
      if (r.done) break;
      size += r.value.length;
      if (size > 1300000) {
        await reader.cancel();
        await save({
          state: "oversize-incomplete",
          http: response.status,
          receivedBytes: size,
        });
        return reply(
          { state: "oversize-incomplete", providerRequests: 1 },
          409,
        );
      }
      chunks.push(r.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.length;
    }
    let binary = "";
    for (let i = 0; i < size; i += 16384)
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    const metadata = {
      state: response.ok ? "retained" : "provider-http-failure",
      http: response.status,
      retrievedAt: new Date(clock()).toISOString(),
      bytes: size,
      sha256: await hex(bytes),
    };
    await save({ ...metadata, rawBase64: btoa(binary) });
    return reply({
      ...metadata,
      slot: input.slot,
      providerRequests: 1,
      download: "/diagnostics/membership-validation?download=" + input.slot,
    });
  } catch {
    await save({ state: "uncertain-provider-outcome" }).catch(() => {});
    return reply(
      {
        state: "uncertain-provider-outcome",
        providerRequests: 1,
        error: "Do not retry this slot; inspect saved state",
      },
      503,
    );
  }
}
