import {
  feasibilityAccessConfig,
  verifyFeasibilityAccess,
} from "./fmp-feasibility-access.js";
import {
  requestedIssuerCik,
  stockReportNumericId,
} from "./stock-report-capture.js";
import { feasibilityPlan } from "./fmp-feasibility-plan.js";
import { fetchFeasibility } from "./fmp-feasibility-provider.js";

export const feasibilityPrefix = "/diagnostics/fmp-feasibility";
export const feasibilityMessage = "fmp-feasibility-v1";
const base = feasibilityPrefix + "/v1/";
const pendingMs = 90000;
const dbQuery = (db, sql, ...args) => db.prepare(sql).bind(...args);
const first = (db, sql, ...args) => dbQuery(db, sql, ...args).first();
const reply = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
const allocation = (db, id) =>
  first(
    db,
    `SELECT digest, state, cursor
  FROM fmp_feasibility_allocations WHERE id = ?`,
    id,
  );

function enqueue(queue, plan, slot, delaySeconds = 0) {
  return queue.send(
    { type: feasibilityMessage, id: plan.id, digest: plan.digest, slot },
    { delaySeconds },
  );
}

async function startBodyError(request) {
  const length = request.headers.get("Content-Length");
  if (length !== null && !/^0+$/.test(length))
    return "empty-start-body-required";
  if (request.body === null) return null;
  if (request.bodyUsed || request.body.locked) return "start-body-unreadable";

  const reader = request.body.getReader();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), 1000);
  });
  try {
    // Stop on the first byte. Bound both a stalled stream and empty chunks.
    for (let reads = 0; reads < 16; reads++) {
      const chunk = await Promise.race([reader.read(), deadline]);
      if (chunk === null) break;
      if (chunk.done) return null;
      if (chunk.value?.byteLength !== 0) return "empty-start-body-required";
    }
    return "start-body-unreadable";
  } catch {
    return "start-body-unreadable";
  } finally {
    clearTimeout(timer);
    // A peer can stall cancellation too. Do not wait on it to reject the start.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function status(db, plan, saved, offset) {
  const totals = await first(
    db,
    `SELECT count(CASE WHEN ordinal = 1 THEN 1 END) AS initial,
    count(CASE WHEN ordinal = 2 THEN 1 END) AS retries
    FROM fmp_feasibility_attempts WHERE allocation_id = ?`,
    plan.id,
  );
  const page = (
    await dbQuery(
      db,
      `SELECT slot,ordinal,state,reserved_at,finished_at,http,summary
    FROM fmp_feasibility_attempts WHERE allocation_id = ? ORDER BY slot,ordinal LIMIT 6 OFFSET ?`,
      plan.id,
      offset,
    ).all()
  ).results;
  const optional = plan.slots.findIndex((slot) => slot.ifMissing);
  const skipped =
    optional >= 0 &&
    saved?.cursor > optional &&
    !(await first(
      db,
      "SELECT 1 AS present FROM fmp_feasibility_attempts WHERE allocation_id=? AND slot=? AND ordinal=1",
      plan.id,
      optional,
    ));
  return {
    id: plan.id,
    digest: plan.digest,
    state: saved?.state ?? "approved-not-started",
    cursor: saved?.cursor ?? 0,
    slots: plan.slots.length,
    expiresAt: plan.expiresAt,
    initialCeiling: plan.initialCeiling,
    retryCeiling: plan.retryCeiling,
    initialUsed: totals.initial,
    retryUsed: totals.retries,
    attempts: page.slice(0, 5).map(({ summary, ...item }) => ({
      ...item,
      symbol: plan.slots[item.slot].symbol,
      endpoint: plan.slots[item.slot].endpoint,
      evidence: summary && JSON.parse(summary),
    })),
    ...(optional >= 0 && { optionalPageSkipped: skipped }),
    nextOffset: page.length > 5 ? offset + 5 : null,
  };
}

export function createFeasibilityHandler({ keys, clock = Date.now } = {}) {
  return async (request, env) => {
    if (request.url.length > 1024)
      return reply({ error: "request-too-long" }, 414);
    const auth = await verifyFeasibilityAccess(request, env, keys);
    if (auth !== 200)
      return reply({ error: "feasibility-access-required" }, auth);
    const url = new URL(request.url);
    const action = url.pathname.slice(base.length);
    if (!url.pathname.startsWith(base) || !["status", "start"].includes(action))
      return reply({ error: "unknown-operation" }, 404);
    const method = action === "status" ? "GET" : "POST";
    if (request.method !== method)
      return reply({ error: "method-not-allowed" }, 405, { Allow: method });
    const params = url.searchParams;
    const offset = params.get("offset");
    const auditId = params.get("allocation");
    if (
      [...params.keys()].some(
        (key) => !["offset", "allocation"].includes(key),
      ) ||
      (action === "start" && params.size) ||
      params.getAll("offset").length > 1 ||
      params.getAll("allocation").length > 1 ||
      (offset !== null && (!/^\d{1,3}$/.test(offset) || +offset >= 500)) ||
      (auditId !== null && !/^[a-z][a-z0-9-]{0,63}$/.test(auditId))
    )
      return reply({ error: "invalid-parameters" }, 400);
    try {
      const db = env.DB;
      if (!db?.prepare) return reply({ error: "feasibility-disabled" }, 503);
      if (auditId !== null) {
        const record = await first(
          db,
          "SELECT manifest,digest,state,cursor FROM fmp_feasibility_allocations WHERE id=?",
          auditId,
        );
        if (!record) return reply({ error: "allocation-not-found" }, 404);
        const archived = await feasibilityPlan({
          FMP_FEASIBILITY_MANIFEST: record.manifest,
          FMP_FEASIBILITY_APPROVAL_SHA256: record.digest,
        });
        if (!archived || archived.id !== auditId)
          return reply({ error: "allocation-evidence-invalid" }, 409);
        return reply(await status(db, archived, record, +(offset ?? 0)));
      }
      const plan = await feasibilityPlan(env);
      if (!plan) return reply({ error: "feasibility-disabled" }, 503);
      let saved = await allocation(db, plan.id);
      if (saved && saved.digest !== plan.digest)
        return reply({ error: "allocation-conflict" }, 409);
      if (action === "status")
        return reply(await status(db, plan, saved, +(offset ?? 0)));
      const approval = request.headers.get("X-FMP-Feasibility-Approval");
      if (approval === null)
        return reply({ error: "missing-approval-header" }, 400);
      if (approval.includes(","))
        return reply({ error: "duplicate-approval-header" }, 400);
      if (!/^[a-f0-9]{64}$/.test(approval))
        return reply({ error: "malformed-approval-header" }, 400);
      if (approval !== plan.digest)
        return reply({ error: "approval-header-mismatch" }, 400);
      const bodyError = await startBodyError(request);
      if (bodyError) return reply({ error: bodyError }, 400);
      const now = clock();
      if (plan.expiresAt <= now && !saved)
        return reply({ error: "approval-expired" }, 409);
      if (!env.INGESTION_QUEUE?.send)
        return reply({ error: "feasibility-dispatch-unavailable" }, 503);
      if (
        plan.id === stockReportNumericId &&
        (!saved || saved.state === "running")
      ) {
        const licensed = await first(
          db,
          `SELECT 1 AS allowed FROM stock_report_numeric_policy p
          WHERE p.allocation_id=? AND p.manifest_digest=? AND p.approved_at<=?
          AND p.retain_until>? AND NOT EXISTS (
            SELECT 1 FROM stock_report_numeric_purge WHERE allocation_id=p.allocation_id
          )`,
          plan.id,
          plan.digest,
          now,
          plan.expiresAt,
        );
        if (!licensed)
          return reply({ error: "numeric-retention-approval-required" }, 409);
      }
      if (!saved) {
        try {
          await first(
            db,
            `INSERT INTO fmp_feasibility_allocations
            (id,digest,manifest,initial_ceiling,retry_ceiling,expires_at,created_at)
            VALUES (?,?,?,?,?,?,?) RETURNING id`,
            plan.id,
            plan.digest,
            plan.raw,
            plan.initialCeiling,
            plan.retryCeiling,
            plan.expiresAt,
            now,
          );
        } catch {
          // Concurrent registration can only recover the exact existing allocation.
          saved = await allocation(db, plan.id);
          if (!saved) return reply({ error: "allocation-unavailable" }, 409);
        }
        saved ??= await allocation(db, plan.id);
        if (saved?.digest !== plan.digest)
          return reply({ error: "allocation-conflict" }, 409);
      }
      if (saved.state === "running")
        await enqueue(env.INGESTION_QUEUE, plan, saved.cursor);
      return reply(
        {
          id: plan.id,
          digest: plan.digest,
          state: saved.state,
          cursor: saved.cursor,
        },
        202,
      );
    } catch {
      return reply(
        { error: "feasibility-storage-or-dispatch-unavailable" },
        503,
      );
    }
  };
}

async function settle(db, plan, slot, attempt, result, now) {
  const update = dbQuery(
    db,
    `UPDATE fmp_feasibility_attempts
    SET state=?,http=?,summary=?,retry_at=?,finished_at=?
    WHERE allocation_id=? AND slot=? AND ordinal=? AND state='reserved' AND reserved_at=?
    RETURNING state`,
    result.state,
    result.http,
    JSON.stringify(result.summary),
    result.retryAt,
    now,
    plan.id,
    slot,
    attempt.ordinal,
    attempt.reserved_at,
  );
  if (!result.observations?.length) return update.first();
  const spec = plan.slots[slot];
  const inserts = result.observations.map(({ target, values }, index) =>
    dbQuery(
      db,
      `INSERT INTO stock_report_numeric_observations
      (allocation_id,slot,ordinal,row_index,symbol,requested_issuer_cik,endpoint,frequency,target_date,observed_at,values_json)
      SELECT allocation_id,slot,ordinal,?,?,?,?,?,?,?,? FROM fmp_feasibility_attempts
      WHERE allocation_id=? AND slot=? AND ordinal=? AND reserved_at=? AND state=\'reserved\'`,
      index,
      spec.symbol,
      requestedIssuerCik(spec.symbol),
      spec.endpoint,
      spec.period ?? null,
      target,
      result.observedAt,
      JSON.stringify(values),
      plan.id,
      slot,
      attempt.ordinal,
      attempt.reserved_at,
    ),
  );
  const results = await db.batch([...inserts, update]);
  return results.at(-1)?.results?.[0];
}

async function block(db, plan, slot) {
  await dbQuery(
    db,
    `UPDATE fmp_feasibility_allocations SET state = 'blocked'
    WHERE id = ? AND digest = ? AND cursor = ? AND state = 'running'`,
    plan.id,
    plan.digest,
    slot,
  ).run();
}

async function processMessage(message, env, { clock, fetchImpl }) {
  const body = message.body;
  if (
    !feasibilityAccessConfig(env) ||
    !env.DB?.prepare ||
    !env.INGESTION_QUEUE?.send
  )
    return;
  const plan = await feasibilityPlan(env);
  if (
    !plan ||
    body.id !== plan.id ||
    body.digest !== plan.digest ||
    !Number.isSafeInteger(body.slot) ||
    body.slot < 0 ||
    body.slot >= plan.slots.length
  )
    return;
  const db = env.DB;
  const saved = await allocation(db, plan.id);
  if (
    saved?.digest !== plan.digest ||
    saved.state !== "running" ||
    body.slot > saved.cursor
  )
    return;
  if (body.slot < saved.cursor) {
    await enqueue(env.INGESTION_QUEUE, plan, saved.cursor);
    return;
  }
  const slot = plan.slots[saved.cursor];
  const prior = await first(
    db,
    `SELECT ordinal,state,reserved_at,retry_at FROM fmp_feasibility_attempts
    WHERE allocation_id=? AND slot=? ORDER BY ordinal DESC LIMIT 1`,
    plan.id,
    saved.cursor,
  );
  const now = clock();
  if (prior?.state === "reserved") {
    if (now < prior.reserved_at + pendingMs) {
      await enqueue(
        env.INGESTION_QUEUE,
        plan,
        saved.cursor,
        Math.ceil((prior.reserved_at + pendingMs - now) / 1000),
      );
    } else {
      await settle(
        db,
        plan,
        saved.cursor,
        prior,
        {
          state: "uncertain",
          http: null,
          retryAt: null,
          summary: { outcome: "unsettled-reservation" },
        },
        now,
      );
    }
    return;
  }
  if (
    plan.expiresAt <= now ||
    typeof env.FMP_API_KEY !== "string" ||
    !env.FMP_API_KEY.trim()
  ) {
    await block(db, plan, saved.cursor);
    return;
  }
  if (
    prior &&
    (prior.state !== "failed" ||
      prior.ordinal !== 1 ||
      !prior.retry_at ||
      !slot.retry)
  ) {
    await block(db, plan, saved.cursor);
    return;
  }
  if (prior?.retry_at > now) {
    await enqueue(
      env.INGESTION_QUEUE,
      plan,
      saved.cursor,
      Math.min(900, Math.ceil((prior.retry_at - now) / 1000)),
    );
    return;
  }
  if (slot.ifMissing) {
    const pageZero = plan.slots.findIndex(
      (s) =>
        s.symbol === "APH" &&
        s.endpoint === "analyst-estimates" &&
        s.period === "quarter" &&
        (s.page ?? 0) === 0,
    );
    const evidence = await first(
      db,
      "SELECT summary FROM fmp_feasibility_attempts WHERE allocation_id=? AND slot=? AND ordinal=1 AND state=\'checked\'",
      plan.id,
      pageZero,
    );
    if (
      !evidence ||
      JSON.parse(evidence.summary).olderPageCandidate !== true ||
      now >= Date.parse("2027-01-27")
    ) {
      const skipped = await first(
        db,
        `UPDATE fmp_feasibility_allocations
         SET cursor=cursor+1,state=CASE WHEN cursor+1=? THEN 'ready' ELSE 'running' END
         WHERE id=? AND digest=? AND cursor=? AND state='running' AND NOT EXISTS(
           SELECT 1 FROM fmp_feasibility_attempts WHERE allocation_id=? AND slot=?
         ) RETURNING cursor,state`,
        plan.slots.length,
        plan.id,
        plan.digest,
        saved.cursor,
        plan.id,
        saved.cursor,
      );
      if (skipped?.state === "running")
        await enqueue(env.INGESTION_QUEUE, plan, skipped.cursor);
      return;
    }
  }
  const storage = await dbQuery(
    db,
    "SELECT 1 AS feasibility_storage_guard",
  ).run();
  const bytes = storage.meta?.size_after;
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 0 ||
    bytes + 8000000 >= 6000000000
  ) {
    await block(db, plan, saved.cursor);
    return;
  }
  // Only the delivery that receives a successful INSERT result may transmit.
  const attempt = await first(
    db,
    `INSERT INTO fmp_feasibility_attempts
    (allocation_id,slot,ordinal,state,reserved_at)
    SELECT id,cursor,?,'reserved',? FROM fmp_feasibility_allocations
    WHERE id=? AND digest=? AND state='running' AND cursor=?
    RETURNING ordinal,reserved_at`,
    prior ? 2 : 1,
    now,
    plan.id,
    plan.digest,
    saved.cursor,
  );
  if (!attempt) return;
  // A claim interrupted near the approval deadline remains consumed.
  const result =
    clock() < Math.min(plan.expiresAt, attempt.reserved_at + pendingMs)
      ? await fetchFeasibility(
          slot,
          env.FMP_API_KEY,
          fetchImpl,
          clock,
          plan.id === stockReportNumericId,
        )
      : {
          state: "uncertain",
          http: null,
          retryAt: null,
          summary: { outcome: "approval-expired-after-claim" },
        };
  const settled = await settle(
    db,
    plan,
    saved.cursor,
    attempt,
    result,
    clock(),
  );
  if (!settled) return;
  const next = await allocation(db, plan.id);
  if (next?.state === "running") {
    const delay = result.retryAt
      ? Math.min(900, Math.max(0, Math.ceil((result.retryAt - clock()) / 1000)))
      : 0;
    await enqueue(env.INGESTION_QUEUE, plan, next.cursor, delay);
  }
}

export async function consumeFeasibility(
  batch,
  env,
  { clock = Date.now, fetchImpl = fetch } = {},
) {
  for (const message of batch.messages) {
    if (message.body?.type !== feasibilityMessage) continue;
    try {
      await processMessage(message, env, { clock, fetchImpl });
      message.ack();
    } catch {
      message.retry({ delaySeconds: 60 });
    }
  }
}

export const handleFeasibility = createFeasibilityHandler();
