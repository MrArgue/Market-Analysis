// Unwired review kernel: production queue/Cron never calls these functions.
// A future adapter must enforce signed policy/monthly budgets and entitlement gates.
import {MaintenanceValidationStop} from './maintenance-exception-policy.js';
import { retryAfter } from "./ingestion-provider.js";
import { canonical, fingerprint } from "./maintenance-core.js";
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
export async function createMaintenanceRun(db, plan, now) {
  if (
    plan.executionEnabled !== false ||
    !Array.isArray(plan.units) ||
    plan.initial !== plan.units.filter((u) => u.endpoint).length
  )
    throw Error("Review plan required");
  if (
    await q(
      db,
      "SELECT 1 n FROM ingestion_jobs WHERE state IN('running','queued','paused') LIMIT 1",
    ).first()
  )
    throw Error("Ingestion owns processing");
  await q(
    db,
    "INSERT OR IGNORE INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint) VALUES(?,?,?,?,'paused',?,?,?)",
    plan.id,
    plan.id,
    plan.manifestHash,
    canonical(plan),
    plan.initial,
    plan.retryReserve,
    now,
  ).run();
  return plan.id;
}
export async function controlMaintenance(db, id, action, now) {
  if (!["pause", "resume", "cancel"].includes(action))
    throw Error("Unknown maintenance action");
  if (
    action === "resume" &&
    (await q(
      db,
      "SELECT 1 n FROM ingestion_jobs WHERE state IN('running','queued','paused') LIMIT 1",
    ).first())
  )
    throw Error("Ingestion owns processing");
  await q(
    db,
    `UPDATE maintenance_runs SET state=?,last_checkpoint=?,operator_paused=?${action==='resume'?',error_code=NULL':''} WHERE id=? AND state IN(${action === "resume" ? "'paused','blocked'" : "'paused','running','blocked'"})`,
    { pause: "paused", resume: "running", cancel: "cancelled" }[action],
    now,
    action === "resume" ? 0 : 1,
    id,
  ).run();
}
export async function stepMaintenance({
  db,
  id,
  request,
  reconcile,
  now = Date.now(),
  allowRetry = false,
  afterReceipt,
  publish,
  skipUnit = false,
  clock=()=>now,
}) {
  const token = crypto.randomUUID();
  const job = await q(
    db,
    "UPDATE maintenance_runs SET lease_token=?,lease_until=? WHERE id=? AND state='running' AND lease_until<=? RETURNING *",
    token,
    now + 60000,
    id,
    now,
  ).first();
  if (!job) return { state: "unchanged", providerCalls: 0 };
  let calls = 0;
  const stop = async (code) => {
    await q(
      db,
      "UPDATE maintenance_runs SET state='blocked',error_code=?,lease_token=NULL,lease_until=0 WHERE id=? AND lease_token=? AND state='running'",
      code,
      id,
      token,
    ).run();
    return { state: "blocked", error: code, providerCalls: calls };
  };
  try {
    if (
      await q(
        db,
        "SELECT 1 n FROM ingestion_jobs WHERE state IN('running','queued','paused') LIMIT 1",
      ).first()
    )
      return stop("ingestion_conflict");
    const plan = JSON.parse(job.plan_json),
      unit = plan.units[job.cursor];
    if (!unit) {
      await q(
        db,
        "UPDATE maintenance_runs SET state='ready',lease_token=NULL,lease_until=0,last_checkpoint=? WHERE id=? AND lease_token=?",
        now,
        id,
        token,
      ).run();
      return { state: "ready", providerCalls: 0 };
    }
    const key = String(job.cursor),
      old = await q(
        db,
        "SELECT r.*,p.payload FROM maintenance_receipts r LEFT JOIN maintenance_payloads p ON p.hash=r.response_hash WHERE run_id=? AND unit_key=? ORDER BY ordinal DESC LIMIT 1",
        id,
        key,
      ).first();
    if (old && ["reserved", "uncertain"].includes(old.state))
      return stop("uncertain_provider_outcome");
    let raw = old?.state === "checked" ? JSON.parse(old.payload) : null,
      reusedObserved = null;
    if(old?.state==='checked'&&await fingerprint(raw)!==old.response_hash)return stop('checked_receipt_integrity');
    if (raw === null && unit.receiptRef) {
      const source = await q(
        db,
        "SELECT a.*,p.payload,r.plan_json FROM maintenance_receipts a JOIN maintenance_payloads p ON p.hash=a.response_hash JOIN maintenance_runs r ON r.id=a.run_id WHERE a.run_id=? AND a.unit_key=? AND a.state='checked' ORDER BY a.ordinal DESC LIMIT 1",
        unit.receiptRef.runId,
        unit.receiptRef.unitKey,
      ).first();
      const sourceUnit =
        source &&
        JSON.parse(source.plan_json).units[Number(unit.receiptRef.unitKey)];
      if (
        !source ||
        sourceUnit?.symbol !== unit.symbol ||
        sourceUnit?.endpoint !== unit.endpoint
      )
        return stop("invalid_reused_receipt");
      raw = JSON.parse(source.payload);
      if ((await fingerprint(raw)) !== source.response_hash)
        return stop("reused_receipt_integrity");
      reusedObserved = source.observed_at;
    }
    if (unit.endpoint && raw === null && !skipUnit) {
      if (
        old &&
        (!allowRetry ||
          old.ordinal !== 1 ||
          ![429, 500, 502, 503, 504].includes(old.http))
      )
        return stop("provider_retry_not_authorized");
      const ordinal = (old?.ordinal ?? 0) + 1;
      if (
        ordinal === 1
          ? job.initial_used >= job.initial_ceiling
          : job.retry_used >= job.retry_ceiling
      )
        return stop("budget_exhausted");
      if (job.budget_month) {
        const month = await q(
          db,
          "SELECT * FROM maintenance_months WHERE month=?",
          job.budget_month,
        ).first();
        if (
          !month ||
          (ordinal === 1
            ? month.initial_used >= month.initial_ceiling
            : month.retry_used >= month.retry_ceiling)
        )
          return stop("monthly_budget_exhausted");
      }
      const hold = await q(
        db,
        "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-hold'",
      ).first();
      if (hold && JSON.parse(hold.payload).until > now)
        return stop("provider_rate_hold");
      const rate = await q(
        db,
        "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES('monitor-v1:provider-budget',json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
        now,
        now,
        now - 60000,
        now,
        now,
        now - 60000,
      ).first();
      if (!rate) return stop("provider_rate_hold");
      const reserved = await q(
        db,
        "INSERT INTO maintenance_receipts(run_id,unit_key,ordinal,state) SELECT ?,?,?,'reserved' WHERE EXISTS(SELECT 1 FROM maintenance_runs WHERE id=? AND lease_token=? AND lease_until>? AND state='running') RETURNING ordinal",
        id,
        key,
        ordinal,
        id,
        token,
        now,
      ).first();
      if (!reserved) return stop("claim_rejected");
      calls++;
      let response;
      try {
        response = await request(unit);
      } catch {
        await q(
          db,
          "UPDATE maintenance_receipts SET state='uncertain' WHERE run_id=? AND unit_key=? AND ordinal=?",
          id,
          key,
          ordinal,
        ).run();
        return stop("uncertain_provider_outcome");
      }
      if (response.http !== 200) {
        await q(
          db,
          "UPDATE maintenance_receipts SET state='failed',http=? WHERE run_id=? AND unit_key=? AND ordinal=?",
          response.http,
          id,
          key,
          ordinal,
        ).run();
        if (response.http === 429)
          await q(
            db,
            "INSERT INTO market_history_cache VALUES('monitor-v1:provider-hold',?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at",
            JSON.stringify({ until: retryAfter(response.retryAfter, now) }),
            now,
          ).run();
        return stop("provider_http_failure");
      }
      if(Number.isSafeInteger(response.decodedBodyBytes)&&response.decodedBodyBytes>=0)await q(db,'INSERT INTO maintenance_audit VALUES(?,?,?,?,?)',crypto.randomUUID(),'maintenance-engine','provider-response-bytes',now,JSON.stringify({runId:id,unitKey:key,ordinal,decodedBodyBytes:response.decodedBodyBytes,http:200,notAccountWireUsage:true})).run();
      raw = response.rows;
      if (
        !Array.isArray(raw) ||
        new TextEncoder().encode(JSON.stringify(raw)).length > 1500000
      )
        return stop("invalid_provider_response");
      const responseHash = await fingerprint(raw);
      await db.batch([
        q(
          db,
          "INSERT OR IGNORE INTO maintenance_payloads(hash,payload) VALUES(?,?)",
          responseHash,
          canonical(raw),
        ),
        q(
          db,
          "UPDATE maintenance_receipts SET state='checked',http=200,response_hash=?,observed_at=? WHERE run_id=? AND unit_key=? AND ordinal=?",
          responseHash,
          new Date(now).toISOString(),
          id,
          key,
          ordinal,
        ),
      ]);
      if (afterReceipt) await afterReceipt();
    }
    const saved = unit.endpoint
      ? await q(
          db,
          "SELECT observed_at FROM maintenance_receipts WHERE run_id=? AND unit_key=? AND state='checked' ORDER BY ordinal DESC LIMIT 1",
          id,
          key,
        ).first()
      : null;
    const result = await reconcile(unit, raw, {
        observedAt:
          saved?.observed_at ?? reusedObserved ?? new Date(now).toISOString(),
      }),
      versionValue = Object.fromEntries(
        Object.entries(result).filter(([k]) => k !== "original"),
      ),
      payload = canonical({
        ...versionValue,
        sourceReceipt: {
          runId: unit.receiptRef?.runId ?? id,
          unitKey: unit.receiptRef?.unitKey ?? key,
        },
      }),
      hash = await fingerprint(JSON.parse(payload));
    if (
      !["changed", "no-change", "held", "quarantined"].includes(result.status)
    )
      return stop("unclassified_reconciliation");
    // Changed/held evidence is appended only to a separate namespace. No source,
    // snapshot, public latest pointer or frozen research cache is overwritten.
    const checkpointNow=clock();if(!await q(db,"SELECT 1 n FROM maintenance_runs WHERE id=? AND state='running' AND lease_token=? AND lease_until>?",id,token,checkpointNow).first())return stop('lease_or_state_changed');
    const publications = publish
      ? await publish(unit, result, { id, token, now:checkpointNow, cursor: job.cursor })
      : [];
    await db.batch([
      q(
        db,
        "INSERT OR IGNORE INTO maintenance_versions SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM maintenance_runs WHERE id=? AND state='running' AND lease_token=? AND lease_until>?)",
        unit.symbol,
        unit.endpoint ?? "metrics",
        hash,
        payload,
        new Date(now).toISOString(),
        id,
        id,
        token,
        now,
      ),
      ...publications,
      q(
        db,
        "UPDATE maintenance_runs SET cursor=cursor+1,last_checkpoint=?,lease_token=NULL,lease_until=0 WHERE id=? AND state='running' AND lease_token=? AND lease_until>?",
        now,
        id,
        token,
        now,
      ),
    ]);
    const current = await q(
      db,
      "SELECT cursor,state FROM maintenance_runs WHERE id=?",
      id,
    ).first();
    return {
      state: current.cursor === job.cursor + 1 ? "checkpointed" : current.state,
      status: result.status,
      providerCalls: calls,
    };
  } catch (error) {
    const code=error instanceof MaintenanceValidationStop?error.rule:'maintenance_integrity_or_validation_failure';
    // Allowlisted context only; never arbitrary exception messages or raw bodies.
    await q(db,'INSERT INTO maintenance_audit VALUES(?,?,?,?,?)',crypto.randomUUID(),'server','processing-blocked',clock(),JSON.stringify({id,cursor:job.cursor,code,...(error instanceof MaintenanceValidationStop?error.details:{action:'Unclassified failure; developer review required.'})})).run();
    return stop(code);
  } finally {
    await q(
      db,
      "UPDATE maintenance_runs SET lease_token=NULL,lease_until=0 WHERE id=? AND lease_token=?",
      id,
      token,
    ).run();
  }
}
