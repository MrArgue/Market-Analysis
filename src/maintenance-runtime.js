import { maintenanceDataset } from './maintenance-dependencies.js';
import { planMaintenance, fingerprint, canonical } from "./maintenance-core.js";
import {
  createMaintenanceRun,
  controlMaintenance,
  stepMaintenance,
} from "./maintenance-journal.js";
import { milestoneFullManifest, hashManifest } from "./ingestion-milestones.js";
import { maintenanceCapabilities } from "./maintenance-capabilities.js";
import {
  completedSessionDates,
  reconcileLive,
  livePublisher,
  activeMaintenanceException,
} from "./maintenance-live.js";
import { expectedMarketSession } from "./market-session.js";
import { exchangeDate } from "./current-quote.js";
import {maintenanceIsolationStop,MaintenanceValidationStop,references} from './maintenance-exception-policy.js';
import { returnHistoryKey } from "./fundamental-return-basis.js";
import {gapWindow,priceWindows,catchupPreview,catchupFlag,verifyCatchupBinding} from './maintenance-readiness.js';
import {resolveStoredVolume} from './maintenance-volume-recovery.js';
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const allowedKinds = [
  "calendar",
  "prices",
  "financial-detection",
  "financial-reconciliation",
  "profiles",
  "metrics",
];
const enabled = (env) =>
  env.MAINTENANCE_ENABLED === "approved-v1" && !!env.INGESTION_QUEUE?.send;
const policy = async (db) => {
  const row = await q(
    db,
    "SELECT * FROM maintenance_policy WHERE id='default'",
  ).first();
  return row ? { ...row, options: JSON.parse(row.config) } : null;
};
export function lastCompletedSession(now) {
  const day = exchangeDate(now),
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(now)),
    minutes =
      Number(parts.find((x) => x.type === "hour").value) * 60 +
      Number(parts.find((x) => x.type === "minute").value),
    date =
      minutes >= 1110
        ? day
        : new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
  return expectedMarketSession(Date.parse(date + "T17:00:00Z"));
}
export async function approveMaintenancePolicy(
  env,
  input,
  actor,
  now,
  caps = maintenanceCapabilities,
) {
  if (!enabled(env) || actor !== env.DIAGNOSTICS_AUTHORIZED_EMAIL)
    throw Error("Authorized rollout and operator required");
  const kinds = input.kinds;
  if (
    !Array.isArray(kinds) ||
    !kinds.length ||
    kinds.some((k) => !allowedKinds.includes(k))
  )
    throw Error("Fixed maintenance kinds required");
  if (
    kinds.some((k) =>
      k === "calendar" ? !caps.earningsCalendar : k === "prices"
        ? !caps.prices
        : k === "profiles"
          ? !caps.profiles
          : !caps.financials,
    )
  )
    throw Error("Endpoint validation prerequisites incomplete");
  if (
    !Number.isSafeInteger(input.monthlyInitial) ||
    input.monthlyInitial < 1 ||
    input.monthlyInitial > 80000 ||
    !Number.isSafeInteger(input.monthlyRetry) ||
    input.monthlyRetry < 0 ||
    input.monthlyRetry > 1600
  )
    throw Error("Finite monthly policy budget required");
  if (
    await q(
      env.DB,
      "SELECT 1 n FROM maintenance_runs WHERE state IN('running','paused','blocked') LIMIT 1",
    ).first()
  )
    throw Error("Preserve existing maintenance runs before changing policy");
  const options = {
      kinds: [...new Set(kinds)],
      monthlyInitial: input.monthlyInitial,
      monthlyRetry: input.monthlyRetry,
      manifestHash: await hashManifest(milestoneFullManifest),
      calendar: "NYSE-completed-session-18:30-America/New_York",
      autoRepairAdjustments: input.autoRepairAdjustments === true,
      manualOnly:input.manualOnly!==false,
      repairMonthlyCeiling: Number.isSafeInteger(input.repairMonthlyCeiling)
        ? input.repairMonthlyCeiling
        : 2000,
      retryFraction: 0.02,
      allowKnownRetry: true,
    },
    hash = await fingerprint(options);
  if (options.repairMonthlyCeiling < 0 || options.repairMonthlyCeiling > 2000)
    throw Error("Bounded repair allocation required");
  const currentMonth=await q(env.DB,'SELECT * FROM maintenance_months WHERE month=?',new Date(now).toISOString().slice(0,7)).first();if(currentMonth&&(currentMonth.initial_ceiling!==options.monthlyInitial||currentMonth.retry_ceiling!==options.monthlyRetry||currentMonth.repair_ceiling!==options.repairMonthlyCeiling))throw Error('Existing month ceilings are immutable; disable or retain the approved allocation');
  await env.DB.batch([
    q(
      env.DB,
      "INSERT INTO maintenance_policy VALUES('default',0,?,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=0,config=excluded.config,policy_hash=excluded.policy_hash,authorized_by=excluded.authorized_by,authorized_at=excluded.authorized_at",
      canonical(options),
      hash,
      actor,
      now,
    ),
    q(
      env.DB,
      "INSERT INTO maintenance_audit VALUES(?,?,?,?,?)",
      crypto.randomUUID(),
      actor,
      "approve-disabled-policy",
      now,
      JSON.stringify(options),
    ),
  ]);
  return { hash, enabled: false };
}
export async function setMaintenancePolicy(env, active, actor, now) {
  if (actor !== env.DIAGNOSTICS_AUTHORIZED_EMAIL || (active && !enabled(env)))
    throw Error("Authorized rollout required");
  await env.DB.batch([
    q(
      env.DB,
      "UPDATE maintenance_policy SET enabled=? WHERE id='default'",
      active ? 1 : 0,
    ),
    ...(!active
      ? [
          q(
            env.DB,
            "UPDATE maintenance_runs SET state='paused' WHERE state='running'",
          ),
        ]
      : []),
    q(
      env.DB,
      "INSERT INTO maintenance_audit VALUES(?,?,?,?,?)",
      crypto.randomUUID(),
      actor,
      active ? "enable" : "disable",
      now,
      "{}",
    ),
  ]);
}
async function baseline(env) {
  const row = await q(
    env.DB,
    "SELECT payload FROM market_history_cache WHERE cache_key='fundamental-milestone-full-queue-v1:job'",
  ).first();
  const job = row && JSON.parse(row.payload);
  if (job?.state !== "ready") throw Error("Completed frozen baseline required");
  return job;
}
export async function queueMaintenance(
  env,
  kind,
  now,
  {
    manual = false,
    caps = maintenanceCapabilities,
    manifest = milestoneFullManifest,
    targets,
    receiptRefs,
    eventKey,
  } = {},
) {
  if (!enabled(env)) return null;
  const p = await policy(env.DB);
  if (!p?.enabled || !p.options.kinds.includes(kind)) return null;
  if (
    kind === "calendar" ? !caps.earningsCalendar : kind === "prices"
      ? !caps.prices
      : kind === "profiles"
        ? !caps.profiles
        : !caps.financials
  )
    throw Error("Endpoint validation gate");
  const session = lastCompletedSession(now),
    period = ["financial-reconciliation", "profiles"].includes(kind)
      ? session.slice(0, 7)
      : session,
    key = eventKey ?? kind + ":" + period;
  const existing = await q(
    env.DB,
    "SELECT id FROM maintenance_runs WHERE schedule_key=?",
    key,
  ).first();
  if (existing) return existing.id;
  if (
    kind === "financial-reconciliation" &&
    !receiptRefs &&
    p.options.kinds.includes("financial-detection")
  ) {
    const recent = await q(
      env.DB,
      "SELECT id,plan_json FROM maintenance_runs WHERE kind='financial-detection' AND state='ready' AND last_checkpoint>=? ORDER BY last_checkpoint DESC LIMIT 1",
      now - 7 * 86400000,
    ).first();
    if (recent) {
      const units = JSON.parse(recent.plan_json).units;
      receiptRefs = Object.fromEntries(
        units.map((u, i) => [
          u.symbol,
          { runId: recent.id, unitKey: String(i) },
        ]),
      );
    } else if (
      await q(
        env.DB,
        "SELECT 1 n FROM maintenance_runs WHERE kind='financial-detection' AND state IN('running','paused') LIMIT 1",
      ).first()
    )
      return null;
  }
  if (
    await q(
      env.DB,
      "SELECT 1 n FROM maintenance_runs WHERE state='blocked' LIMIT 1",
    ).first()
  )
    return null;
  const engine = await baseline(env),
    month = new Date(now).toISOString().slice(0, 7);
  const exceptions = [...(engine.quarantines ?? [])];
  const active = (
    await q(
      env.DB,
      "SELECT DISTINCT e.symbol,e.dataset,e.rule,json_extract(e.details,'$.endpoint') endpoint,json_type(e.details,'$.identityConflict') identity_type FROM maintenance_exceptions e WHERE NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key)",
    ).all()
  ).results;
  for (const e of active)
    exceptions.push({
      symbol: e.symbol,
      dataset: maintenanceDataset(e),
    });
  const selected = targets
    ? {...manifest,members:manifest.members.filter(c=>targets.includes(c.representative)),...(kind==='prices'?{assets:[...new Set(['SPY',...targets])]}:{})}
    : {...manifest,members:[...manifest.members]};
  if (targets && (kind==='prices'?targets.some(s=>!manifest.assets.includes(s)):selected.members.length !== new Set(targets).size))
    throw Error("Unknown event target identity");
  if(kind==='financial-detection'&&!targets&&p.options.kinds.includes('calendar')){
    const calendarRun=await q(env.DB,"SELECT state FROM maintenance_runs WHERE kind='calendar' AND schedule_key=?",'calendar:'+session).first();if(calendarRun&&calendarRun.state!=='ready')return null;
    const cohort=completedSessionDates('2026-11-20',session).length%5;
    const eventRows=(await q(env.DB,"SELECT payload FROM maintenance_versions WHERE symbol='MARKET-CALENDAR' AND dataset='calendar' AND first_observed>=? ORDER BY first_observed DESC LIMIT 8",new Date(now-8*86400000).toISOString()).all()).results;
    const signals=new Set(eventRows.flatMap(r=>(JSON.parse(r.payload).events??[]).filter(e=>e.date<=session).map(e=>e.symbol)));
    selected.members=manifest.members.filter((c,i)=>i%5===cohort||signals.has(c.representative));
  }

  const from = new Date(Date.parse(session) - 14 * 86400000)
      .toISOString()
      .slice(0, 10),
    plan = await planMaintenance(
      { kind, session, from, exceptions, retryReserve: 0 },
      selected,
    );
  if (receiptRefs)
    for (const u of plan.units)
      if (u.endpoint === "income-statement" && receiptRefs[u.symbol])
        u.receiptRef = receiptRefs[u.symbol];
  plan.initial = plan.units.filter((u) => u.endpoint && !u.receiptRef).length;
  if(kind==='calendar'){plan.units=[{symbol:'MARKET-CALENDAR',endpoint:'earnings-calendar',params:{from:new Date(Date.parse(session)-2*86400000).toISOString().slice(0,10),to:new Date(Date.parse(session)+2*86400000).toISOString().slice(0,10)}}];plan.initial=1;}
  plan.retryReserve = Math.min(
    Math.ceil(plan.initial * p.options.retryFraction),
    p.options.monthlyRetry,
  );
  plan.total = plan.initial + plan.retryReserve;
  if (kind === "profiles")
    for (const u of plan.units)
      u.sector = manifest.members.find(
        (m) => m.representative === u.symbol,
      ).sector;
  if (kind === "metrics")
    for (const u of plan.units)
      u.sector = manifest.members.find(
        (m) => m.representative === u.symbol,
      ).sector;
  if (kind === "financial-reconciliation" || kind === "financial-detection")
    for (const u of plan.units)
      u.sector = manifest.members.find(
        (m) => m.representative === u.symbol,
      ).sector;
  if (kind === "prices")
    {
      const windows=await priceWindows(env.DB,session);
      for(const unit of plan.units){const w=windows.get(unit.symbol);if(!w)throw Error('Validated price baseline required');unit.params.from=gapWindow({...w,session});}
    }
  if (kind === "prices")
    plan.units.sort((a, b) =>
      a.symbol === "SPY" ? -1 : b.symbol === "SPY" ? 1 : 0,
    );
  plan.completedSessions = completedSessionDates(from, session);
  plan.id = await fingerprint({ ...plan, id: undefined });
  // A changed schedule/plan cannot reset an existing month or job budget.
  await q(
    env.DB,
    "INSERT OR IGNORE INTO maintenance_months(month,initial_ceiling,retry_ceiling,repair_ceiling) VALUES(?,?,?,?)",
    month,
    p.options.monthlyInitial,
    p.options.monthlyRetry,
    p.options.repairMonthlyCeiling,
  ).run();
  const created = await q(
    env.DB,
    "INSERT OR IGNORE INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint,budget_month,policy_hash,kind,schedule_key) SELECT ?,?,?,?,'paused',?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM maintenance_policy WHERE id='default' AND enabled=1 AND policy_hash=?) AND NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('running','queued','paused')) RETURNING id",
    plan.id,
    plan.id,
    plan.manifestHash,
    canonical(plan),
    plan.initial,
    plan.retryReserve,
    now,
    month,
    p.policy_hash,
    kind,
    key,
    p.policy_hash,
  ).first();
  if (!created)
    return (
      (
        await q(
          env.DB,
          "SELECT id FROM maintenance_runs WHERE schedule_key=?",
          key,
        ).first()
      )?.id ?? null
    );
  const id = created.id;
  await q(
    env.DB,
    "INSERT OR IGNORE INTO maintenance_outbox VALUES(?,?,?,NULL)",
    id,
    0,
    now,
  ).run();
  await q(
    env.DB,
    "INSERT INTO maintenance_audit VALUES(?,?,?,?,?)",
    crypto.randomUUID(),
    manual ? p.authorized_by : "approved-policy-scheduler",
    manual ? "manual-run" : "scheduled-run",
    now,
    JSON.stringify({ id, kind, policyHash: p.policy_hash, month }),
  ).run();
  return id;
}
export async function repairMaintenance(env, now = Date.now(), options = {}) {
  if (!enabled(env)) return { enabled: false };
  const p = await policy(env.DB);
  if (!p?.enabled) return { enabled: false };
  const waiting = (
    await q(
      env.DB,
      "SELECT id FROM maintenance_runs WHERE state='blocked' AND error_code='awaiting_reference_repair' AND operator_paused=0",
    ).all()
  ).results;
  for (const run of waiting) {
    const pending = await q(
      env.DB,
      "SELECT 1 n FROM maintenance_exceptions e WHERE run_id=? AND symbol IN('SPY','XLB','XLC','XLE','XLF','XLI','XLK','XLP','XLRE','XLU','XLV','XLY') AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key) LIMIT 1",
      run.id,
    ).first();
    if (!pending) await controlMaintenance(env.DB, run.id, "resume", now);
  }
  await q(
    env.DB,
    "UPDATE maintenance_runs SET state='blocked',error_code='budget_period_ended' WHERE kind!='catch-up' AND budget_month!=? AND state IN('running','paused')",
    new Date(now).toISOString().slice(0, 7),
  ).run();
  // Idempotent schedule keys make the existing five-minute tick safe across DST/retries.
  if(!p.options.manualOnly)for (const kind of [...p.options.kinds].sort((a,b)=>a==='calendar'?-1:b==='calendar'?1:0))
    await queueMaintenance(env, kind, now, options);
  if (p.options.autoRepairAdjustments) {
    const repairs = (
      await q(
        env.DB,
        "SELECT e.symbol FROM maintenance_exceptions e WHERE rule='historical_adjustment_or_revision' AND dataset='prices' AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key) ORDER BY created_at LIMIT 3",
      ).all()
    ).results;
    for (const r of repairs)
      await queuePriceRepair(env, r.symbol, now, {
        caps: options.caps ?? maintenanceCapabilities,
      });
  }
  const detections = (
    await q(
      env.DB,
      "SELECT id,last_checkpoint FROM maintenance_runs WHERE kind='financial-detection' AND state='ready' ORDER BY last_checkpoint DESC LIMIT 3",
    ).all()
  ).results;
  for (const d of detections) {
    let changed = (
      await q(
        env.DB,
        "SELECT DISTINCT symbol FROM maintenance_versions WHERE run_id=? AND dataset='income-statement' AND json_extract(payload,'$.status')='changed'",
        d.id,
      ).all()
    ).results.map((r) => r.symbol);
    const pendingMonthly = await q(
      env.DB,
      "SELECT 1 n FROM maintenance_runs WHERE kind='financial-reconciliation' AND state IN('paused','running') AND schedule_key LIKE 'financial-reconciliation:%' LIMIT 1",
    ).first();
    if (pendingMonthly) continue;
    const needed = [];
    for (const symbol of changed) {
      const head = await q(
        env.DB,
        "SELECT validated_at FROM maintenance_heads WHERE symbol=? AND dataset='financials'",
        symbol,
      ).first();
      if (!head || head.validated_at < d.last_checkpoint) needed.push(symbol);
    }
    changed = needed;
    if (!changed.length) continue;
    const source = await q(
      env.DB,
      "SELECT plan_json FROM maintenance_runs WHERE id=?",
      d.id,
    ).first();
    const units = JSON.parse(source.plan_json).units,
      refs = Object.fromEntries(
        changed.map((symbol) => [
          symbol,
          {
            runId: d.id,
            unitKey: String(units.findIndex((u) => u.symbol === symbol)),
          },
        ]),
      );
    await queueMaintenance(env, "financial-reconciliation", now, {
      ...options,
      targets: changed,
      receiptRefs: refs,
      eventKey: "filing-followup:" + d.id,
    });
  }
  await q(
    env.DB,
    "INSERT OR IGNORE INTO maintenance_outbox SELECT id,cursor,max(last_checkpoint,retry_not_before),NULL FROM maintenance_runs WHERE state IN('running','paused') AND policy_hash=?",
    p.policy_hash,
  ).run();
  const pending = (
    await q(
      env.DB,
      "SELECT o.* FROM maintenance_outbox o JOIN maintenance_runs r ON r.id=o.run_id WHERE o.due_at<=? AND r.retry_not_before<=? AND o.seq=r.cursor AND (o.sent_at IS NULL OR o.sent_at<?) AND r.state IN('paused','running') ORDER BY o.due_at LIMIT 3",
      now,
      now,
      now - 300000,
    ).all()
  ).results;
  let dispatched = 0;
  for (const item of pending) {
    const r = await q(
      env.DB,
      "SELECT cursor,state,operator_paused,kind FROM maintenance_runs WHERE id=?",
      item.run_id,
    ).first();
    if(r.kind==='catch-up'&&env.MAINTENANCE_CATCHUP_ENABLED!==catchupFlag)continue;
    if (r.state === "paused") {
      if (r.operator_paused) continue;
      try {
        await controlMaintenance(env.DB, item.run_id, "resume", now);
      } catch {
        continue;
      }
    }
    const claimed = await q(
      env.DB,
      "UPDATE maintenance_outbox SET sent_at=? WHERE run_id=? AND seq=? AND (sent_at IS NULL OR sent_at<?) RETURNING run_id",
      now,
      item.run_id,
      item.seq,
      now - 300000,
    ).first();
    if (claimed) {
      await env.INGESTION_QUEUE.send({
        type: "maintenance-v1",
        id: item.run_id,
        cursor: item.seq,
      });
      dispatched++;
    }
  }
  return { dispatched };
}
async function fetchMaintenance(unit, env, fetchImpl) {
  const url = new URL(
    "https://financialmodelingprep.com/stable/" + unit.endpoint,
  );
  for (const [k, v] of Object.entries({
    ...unit.params,
    apikey: env.FMP_API_KEY,
  }))
    url.searchParams.set(k, String(v));
  const response = await fetchImpl(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return {
      http: response.status,
      retryAfter: response.headers.get("Retry-After"),
    };
  }
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let body = "",
    bytes = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    bytes += r.value.byteLength;
    if (bytes > 1500000) {
      await reader.cancel();
      throw Error("Provider response exceeds immutable row limit");
    }
    body += decoder.decode(r.value, { stream: true });
  }
  return { http: 200, rows: JSON.parse(body + decoder.decode()),decodedBodyBytes:bytes };
}
export async function consumeMaintenance(
  batch,
  env,
  { clock = Date.now, fetchImpl = fetch, caps = maintenanceCapabilities } = {},
) {
  for (const message of batch.messages) {
    if (!enabled(env)) {
      message.ack();
      continue;
    }
    const now = clock(),
      p = await policy(env.DB),
      id = message.body?.id;
    if (!p?.enabled || typeof id !== "string") {
      message.ack();
      continue;
    }
    const run = await q(
      env.DB,
      "SELECT * FROM maintenance_runs WHERE id=?",
      id,
    ).first();
    if (
      !run ||
      run.policy_hash !== p.policy_hash ||
      !run.budget_month ||
      (run.kind==='catch-up'?env.MAINTENANCE_CATCHUP_ENABLED!==catchupFlag:run.budget_month !== new Date(now).toISOString().slice(0, 7)) ||
      run.cursor !== message.body.cursor ||
      ["ready", "cancelled", "blocked"].includes(run.state)
    ) {
      message.ack();
      continue;
    }
    if (
      run.kind==='catch-up'?!(caps.prices&&caps.financials&&caps.profiles):run.kind==='calendar'?!caps.earningsCalendar:["prices", "price-repair"].includes(run.kind)
        ? !caps.prices
        : run.kind === "profiles"
          ? !caps.profiles
          : !caps.financials
    ) {
      message.ack();
      continue;
    }
    if(run.kind==='catch-up'&&(!await verifyCatchupBinding(env,JSON.parse(run.plan_json))||run.initial_ceiling!==JSON.parse(run.plan_json).initial||run.retry_ceiling!==141)){await q(env.DB,"UPDATE maintenance_runs SET state='blocked',error_code='catchup_authorization_mismatch' WHERE id=?",id).run();message.ack();continue;}
    const globalToken = crypto.randomUUID();
    const lock = await q(
      env.DB,
      "INSERT INTO maintenance_lock SELECT 1,?,?,? WHERE NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('running','queued','paused')) ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,token=excluded.token,lease_until=excluded.lease_until WHERE maintenance_lock.lease_until<=? AND NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('running','queued','paused')) RETURNING owner",
      id,
      globalToken,
      now + 120000,
      now,
    ).first();
    if (!lock) {
      message.retry({ delaySeconds: 60 });
      continue;
    }
    try {
      const activeIngestion = await q(
        env.DB,
        "SELECT 1 n FROM ingestion_jobs WHERE state IN('running','queued','paused') LIMIT 1",
      ).first();
      if (activeIngestion) {
        message.retry({ delaySeconds: 60 });
        continue;
      }
      // D1 reports physical size in result metadata. Reserve one maximum response
      // plus journal/index headroom; never spend a provider attempt at the stop.
      const storage = await q(env.DB, 'SELECT 1 AS maintenance_storage_guard').run();
      const bytes = storage.meta?.size_after;
      if (!Number.isFinite(bytes) || bytes < 0 || bytes + 8000000 >= 6000000000) {
        await q(env.DB,"UPDATE maintenance_runs SET state='blocked',error_code='storage_guard' WHERE id=?",id).run();
        message.ack();
        continue;
      }
      const plan = JSON.parse(run.plan_json),
        unit = plan.units[run.cursor];
      run.globalToken = globalToken;
      const skip =
        unit &&
        !unit.repairPartition &&
        (await activeMaintenanceException(
          env.DB,
          unit.symbol,
          unit.endpoint?.includes("historical-price") ? "prices" : "financials",
        ));
      const result = await stepMaintenance({
        db: env.DB,
        id,
        now,
        clock,
        allowRetry:
          p.options.allowKnownRetry &&
          run.retry_not_before > 0 &&
          run.retry_not_before <= now,
        skipUnit: !!skip,
        request: (u) => fetchMaintenance(u, env, fetchImpl),
        reconcile: async (u, raw, meta) => {
          const result = await reconcileLive(env.DB, run, u, raw, meta);
          if (
            [
              "SPY",
              "XLB",
              "XLC",
              "XLE",
              "XLF",
              "XLI",
              "XLK",
              "XLP",
              "XLRE",
              "XLU",
              "XLV",
              "XLY",
            ].includes(u.symbol) &&
            ["held", "quarantined"].includes(result.status) &&
            result.rule !== "historical_adjustment_or_revision"
          )
            throw new MaintenanceValidationStop('shared_reference_validation_failure',{symbol:u.symbol,endpoint:u.endpoint,dataset:'prices',validationRule:result.rule});
          if (
            ["held", "quarantined"].includes(result.status) &&
            !result.skipped&&!result.warning
          ) {
            const exceptions = (
              await q(
                env.DB,
                "SELECT symbol,details FROM maintenance_exceptions WHERE run_id=?",
                id,
              ).all()
            ).results.map((x) => ({
              ...JSON.parse(x.details),
              symbol: x.symbol,
              jobId: id,
              workCursor: JSON.parse(x.details).unit,
            }));
            const stop=maintenanceIsolationStop(exceptions,{...result,symbol:u.symbol},id,run.cursor);
            if(stop)throw new MaintenanceValidationStop(stop,{symbol:u.symbol,endpoint:u.endpoint,dataset:u.endpoint.includes('historical-price')?'prices':'financials',validationRule:result.rule});
          }
          return result;
        },
        publish: livePublisher(env.DB, run),
      });
      const current = await q(
        env.DB,
        "SELECT cursor,state,error_code FROM maintenance_runs WHERE id=?",
        id,
      ).first();
      if (
        result.state === "checkpointed" &&
        result.status === "held" &&
        [
          "SPY",
          "XLB",
          "XLC",
          "XLE",
          "XLF",
          "XLI",
          "XLK",
          "XLP",
          "XLRE",
          "XLU",
          "XLV",
          "XLY",
        ].includes(unit?.symbol)
      ) {
        await q(
          env.DB,
          "UPDATE maintenance_runs SET state='blocked',error_code='awaiting_reference_repair' WHERE id=?",
          id,
        ).run();
        result.state = "awaiting-reference-repair";
      }
      await q(
        env.DB,
        "DELETE FROM maintenance_outbox WHERE run_id=? AND seq=?",
        id,
        message.body.cursor,
      ).run();
      if (result.state === "checkpointed")
        await q(
          env.DB,
          "INSERT OR IGNORE INTO maintenance_outbox VALUES(?,?,?,NULL)",
          id,
          current.cursor,
          clock(),
        ).run();
      if (result.state === "checkpointed") {
        const dispatch = await q(
          env.DB,
          "UPDATE maintenance_outbox SET sent_at=? WHERE run_id=? AND seq=? AND sent_at IS NULL RETURNING run_id",
          clock(),
          id,
          current.cursor,
        ).first();
        if (dispatch)
          await env.INGESTION_QUEUE.send({
            type: "maintenance-v1",
            id,
            cursor: current.cursor,
          });
      }
      if (
        result.error === "provider_http_failure" ||
        result.error === "provider_rate_hold"
      ) {
        const failed = await q(
          env.DB,
          "SELECT ordinal,http FROM maintenance_receipts WHERE run_id=? AND unit_key=? ORDER BY ordinal DESC LIMIT 1",
          id,
          String(run.cursor),
        ).first();
        const hold = await q(
          env.DB,
          "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-hold'",
        ).first();
        if (
          result.error === "provider_rate_hold" ||
          (p.options.allowKnownRetry &&
            failed?.ordinal === 1 &&
            [429, 500, 502, 503, 504].includes(failed.http))
        ) {
          const due = Math.max(
            clock() + 60000,
            hold ? JSON.parse(hold.payload).until : 0,
          );
          await q(
            env.DB,
            "UPDATE maintenance_runs SET state='paused',retry_not_before=? WHERE id=?",
            due,
            id,
          ).run();
          await q(
            env.DB,
            "INSERT OR IGNORE INTO maintenance_outbox VALUES(?,?,?,NULL)",
            id,
            run.cursor,
            due,
          ).run();
        }
      }
      message.ack();
    } catch {
      message.retry({ delaySeconds: 60 });
    } finally {
      await q(
        env.DB,
        "UPDATE maintenance_lock SET lease_until=0 WHERE owner=? AND token=?",
        id,
        globalToken,
      ).run();
    }
  }
}
export async function queuePriceRepair(
  env,
  symbol,
  now,
  { caps = maintenanceCapabilities } = {},
) {
  if (
    !enabled(env) ||
    !caps.prices ||
    !milestoneFullManifest.assets.includes(symbol)
  )
    throw Error("Approved price maintenance required");
  const p = await policy(env.DB);
  if (!p?.enabled || !p.options.kinds.includes("prices"))
    throw Error("Enabled price policy required");
  if (
    await q(
      env.DB,
      "SELECT 1 n FROM maintenance_runs WHERE state='blocked' AND error_code!='awaiting_reference_repair' LIMIT 1",
    ).first()
  )
    throw Error("Critical maintenance stop requires review");
  const e = await q(
    env.DB,
    "SELECT * FROM maintenance_exceptions e WHERE symbol=? AND dataset='prices' AND rule='historical_adjustment_or_revision' AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key) ORDER BY created_at LIMIT 1",
    symbol,
  ).first();
  if (!e)
    throw Error(
      "Only a recognized adjustment hold can use bounded vintage repair",
    );
  const baseJob = await baseline(env);
  if (
    baseJob.quarantines?.some(
      (x) => x.symbol === symbol && x.dataset === "dividend-adjusted-history",
    )
  )
    throw Error("Frozen quarantine cannot be released by maintenance");
  const source = await q(
      env.DB,
      "SELECT payload FROM market_history_cache WHERE cache_key=?",
      returnHistoryKey(symbol, "total"),
    ).first(),
    market = await q(
      env.DB,
      "SELECT payload FROM market_history_cache WHERE cache_key=?",
      returnHistoryKey("SPY", "total"),
    ).first();
  const old = source && JSON.parse(source.payload),
    spy = market && JSON.parse(market.payload);
  if (!old?.rows?.length || !spy?.rows?.length)
    throw Error("Verified baseline required for repair");
  const session = lastCompletedSession(now),
    first = old.rows[0][0],
    units = [];
  let from = first;
  while (from <= session) {
    const d = new Date(from + "T12:00:00Z");
    d.setUTCFullYear(d.getUTCFullYear() + 5);
    d.setUTCDate(d.getUTCDate() - 1);
    const to =
      d.toISOString().slice(0, 10) < session
        ? d.toISOString().slice(0, 10)
        : session;
    units.push({
      symbol,
      endpoint: "historical-price-eod/dividend-adjusted",
      params: { symbol, from, to },
      repairPartition: true,
    });
    from = new Date(Date.parse(to) + 86400000).toISOString().slice(0, 10);
  }
  if (units.length > 4)
    throw Error("Repair exceeds reviewed four-window bound");
  const end = spy.rows.at(-1)[0],
    recent = completedSessionDates(
      new Date(Date.parse(end) + 86400000).toISOString().slice(0, 10),
      session,
    ),
    completedSessions = [
      ...spy.rows.map((r) => r[0]).filter((d) => d >= first),
      ...recent,
    ].filter((d) => d <= session);
  const key = "price-repair:" + symbol + ":" + e.run_id + ":" + e.unit_key,
    month = new Date(now).toISOString().slice(0, 7);
  const plan = {
    kind: "price-repair",
    symbol,
    session,
    units,
    initial: units.length,
    retryReserve: p.options.monthlyRetry ? 1 : 0,
    manifestHash: await hashManifest(milestoneFullManifest),
    completedSessions,
    repairOf: { runId: e.run_id, unitKey: e.unit_key },
    repairActor: p.authorized_by,
    executionEnabled: false,
  };
  plan.id = await fingerprint({ ...plan, scheduleKey: key });
  await q(
    env.DB,
    "INSERT OR IGNORE INTO maintenance_months(month,initial_ceiling,retry_ceiling,repair_ceiling) VALUES(?,?,?,?)",
    month,
    p.options.monthlyInitial,
    p.options.monthlyRetry,
    p.options.repairMonthlyCeiling,
  ).run();
  const row = await q(
    env.DB,
    "INSERT OR IGNORE INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint,budget_month,policy_hash,kind,schedule_key) SELECT ?,?,?,?,'paused',?,?,?,?,?,'price-repair',? WHERE NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('running','queued','paused')) RETURNING id",
    plan.id,
    plan.id,
    plan.manifestHash,
    canonical(plan),
    plan.initial,
    plan.retryReserve,
    now,
    month,
    p.policy_hash,
    key,
  ).first();
  const id =
    row?.id ??
    (
      await q(
        env.DB,
        "SELECT id FROM maintenance_runs WHERE schedule_key=?",
        key,
      ).first()
    )?.id;
  if (id)
    await q(
      env.DB,
      "INSERT OR IGNORE INTO maintenance_outbox VALUES(?,?,?,NULL)",
      id,
      0,
      now,
    ).run();
  return id;
}
export { enabled as maintenanceExecutionEnabled };

export async function maintenanceStatus(env, { symbol, executionEnabled = enabled(env) } = {}) {
  const db = env.DB,
    installed = await q(
      db,
      "SELECT 1 n FROM sqlite_schema WHERE type='table' AND name='maintenance_policy'",
    ).first();
  if (!installed)
    return {
      state: "migration-required",
      executionEnabled: false,
      migration: "0007 (not applied)",
      providerRequests: 0,
    };
  const p = await policy(db),
    jobs = (
      await q(
        db,
        "SELECT id,kind,state,cursor,initial_used,retry_used,initial_ceiling,retry_ceiling,budget_month,last_checkpoint,error_code,retry_not_before FROM maintenance_runs ORDER BY last_checkpoint DESC LIMIT 20",
      ).all()
    ).results;
  const months = (
    await q(
      db,
      "SELECT * FROM maintenance_months ORDER BY month DESC LIMIT 12",
    ).all()
  ).results;
  const freshness = (
    await q(
      db,
      "SELECT h.symbol,h.dataset,h.validated_at,coalesce(json_extract(v.payload,'$.lastObservation'),json_extract(v.payload,'$.accepted[#-1].date')) lastPriceObservation,json_extract(v.payload,'$.lastFinancialPeriod') lastFinancialPeriod,coalesce(json_extract(v.payload,'$.semanticAsOf'),json_extract(v.payload,'$.cutoff')) metricCutoff FROM maintenance_heads h JOIN maintenance_versions v USING(symbol,dataset,version_hash) WHERE (? IS NULL OR h.symbol=?) ORDER BY h.validated_at DESC LIMIT 100",
      symbol ?? null,
      symbol ?? null,
    ).all()
  ).results;
  const exceptions = (
    await q(
      db,
      "SELECT run_id,symbol,dataset,rule,created_at FROM maintenance_exceptions ORDER BY created_at DESC LIMIT 100",
    ).all()
  ).results;
  return {
    state: "configured",
    executionEnabled,
    schedulesEnabled: executionEnabled && !!p?.enabled&&!p?.options.manualOnly,
    policy: p
      ? { hash: p.policy_hash, enabled: !!p.enabled, options: p.options }
      : null,
    jobs,
    months,
    freshness,
    exceptions,
    capabilities: maintenanceCapabilities,
    limits: { freshnessRows: 100, exceptionRows: 100, jobRows: 20 },
    companyFilter: symbol ?? null,
    dataState: "validated mutable heads; frozen baseline remains separate",
    providerRequests: 0,
  };
}
export async function maintenanceOperator(
  request,
  env,
  actor,
  { clock = Date.now, caps = maintenanceCapabilities } = {},
) {
  const reply = (value, status = 200) =>
    Response.json(value, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  try {
    if (request.method === "GET") {
      const symbol = new URL(request.url).searchParams.get("symbol");
      if (symbol && !milestoneFullManifest.assets.includes(symbol))
        return reply({ error: "Frozen security required" }, 400);
      return reply(await maintenanceStatus(env, { symbol }));
    }
    if (request.method !== "POST")
      return reply({ error: "POST required" }, 405);
    if (
      request.headers.get("Origin") !== new URL(request.url).origin ||
      request.headers.get("Content-Type")?.split(";")[0] !== "application/json"
    )
      return reply({ error: "Same-origin JSON required" }, 403);
    const text = await request.text();
    if (text.length > 2048)
      return reply({ error: "Bounded input required" }, 400);
    const input = JSON.parse(text);
    if (input.confirm !== true || actor !== env.DIAGNOSTICS_AUTHORIZED_EMAIL)
      return reply({ error: "Verified operator confirmation required" }, 403);
    const now = clock();
    if(input.action==='resolve-volume-revision')return reply(await resolveStoredVolume(env,{runId:input.id,symbol:input.symbol},actor,now));
    if(input.action==='create-catch-up')return reply(await createCatchup(env,input,actor,now));
    if (input.action === "approve")
      return reply(
        await approveMaintenancePolicy(env, input, actor, now, caps),
      );
    if (["enable", "disable"].includes(input.action)) {
      await setMaintenancePolicy(env, input.action === "enable", actor, now);
      return reply(await maintenanceStatus(env));
    }
    if (input.action === "start") {
      if (!allowedKinds.includes(input.kind))
        return reply({ error: "Fixed maintenance kind required" }, 400);
      const p=await policy(env.DB);const targets=input.kind==='calendar'?undefined:input.canaryTargets;
      if(p?.options.manualOnly&&input.kind!=='calendar'&&(!Array.isArray(targets)||!targets.length||targets.length>3))return reply({error:'Manual-only policy requires one to three frozen canary symbols'},400);
      return reply({
        id: await queueMaintenance(env, input.kind, now, {
          manual: true,caps,targets,
          ...(targets?{eventKey:'canary:'+input.kind+':'+lastCompletedSession(now)+':'+await fingerprint(targets)}:{}),
        }),
        providerRequests: 0,
      });
    }
    if (input.action === "repair-prices")
      return reply({
        id: await queuePriceRepair(env, input.symbol, now, { caps }),
        providerRequests: 0,
      });
    if (["pause", "resume", "cancel"].includes(input.action)) {
      if (input.action === "resume" && !enabled(env))
        return reply({ error: "Runtime disabled" }, 503);
      if(input.action==='resume'){const target=await q(env.DB,'SELECT * FROM maintenance_runs WHERE id=?',input.id).first();if(target?.state==='blocked'&&!(await assessMaintenanceRecovery(env,target)).allowed)return reply({error:'Saved-response recovery is not safe; developer review required',providerRequests:0},409);if(target?.kind==='catch-up'&&env.MAINTENANCE_CATCHUP_ENABLED!==catchupFlag)return reply({error:'Separate catch-up runtime authorization required'},403);}
      await controlMaintenance(env.DB, input.id, input.action, now);
      await q(
        env.DB,
        "INSERT INTO maintenance_audit VALUES(?,?,?,?,?)",
        crypto.randomUUID(),
        actor,
        input.action,
        now,
        JSON.stringify({ id: input.id }),
      ).run();
      if (input.action === "resume") {
        const run = await q(
          env.DB,
          "SELECT cursor FROM maintenance_runs WHERE id=?",
          input.id,
        ).first();
        await q(
          env.DB,
          "INSERT OR IGNORE INTO maintenance_outbox VALUES(?,?,?,NULL)",
          input.id,
          run.cursor,
          now,
        ).run();
      }
      return reply(await maintenanceStatus(env));
    }
    return reply({ error: "Unknown maintenance action" }, 400);
  } catch {
    return reply(
      {
        error:
          "Maintenance control blocked; inspect saved state, budgets and prerequisites.",
        providerRequests: 0,
      },
      409,
    );
  }
}

export async function createCatchup(env,input,actor,now){
  if(!enabled(env)||actor!==env.DIAGNOSTICS_AUTHORIZED_EMAIL||env.MAINTENANCE_CATCHUP_ENABLED!==catchupFlag)throw Error('Separate catch-up authorization required');
  const existing=await q(env.DB,"SELECT id FROM maintenance_runs WHERE schedule_key='catch-up:full-universe-maintenance-v1'").first();if(existing)return {id:existing.id,providerRequests:0,reused:true};
  if(input.bandwidthConfirmed!==true)throw Error('Account bandwidth review confirmation required');
  const p=await policy(env.DB);if(!p?.enabled||!p.options.manualOnly)throw Error('Enabled manual-only policy required');
  const {plan,summary}=await catchupPreview(env,lastCompletedSession(now));
  if(!summary.withinProposedCeiling||input.planHash!==plan.id||!await verifyCatchupBinding(env,plan))throw Error('Review current bounded catch-up plan');
  if(await q(env.DB,"SELECT 1 n FROM ingestion_jobs WHERE state IN('running','queued','paused') UNION ALL SELECT 1 FROM maintenance_runs WHERE state IN('running','blocked') LIMIT 1").first())throw Error('Existing work must be idle');
  const key='catch-up:full-universe-maintenance-v1';
  // A separate immutable allocation, never a reset/extension of December 24/0.
  // All debits still use the same journal triggers and conservative receipts.
  await env.DB.batch([
    q(env.DB,'INSERT OR IGNORE INTO maintenance_months(month,initial_ceiling,retry_ceiling,repair_ceiling) VALUES(?,?,?,0)',key,plan.initial,141),
    q(env.DB,"INSERT OR IGNORE INTO maintenance_runs(id,plan_hash,manifest_hash,plan_json,state,initial_ceiling,retry_ceiling,last_checkpoint,budget_month,policy_hash,kind,schedule_key) VALUES(?,?,?,?,'paused',?,?,?,?,?,'catch-up',?)",plan.id,plan.id,plan.manifestHash,canonical(plan),plan.initial,141,now,key,p.policy_hash,key),
    q(env.DB,"INSERT OR IGNORE INTO maintenance_outbox VALUES(?,0,?,NULL)",plan.id,now),
    q(env.DB,'INSERT INTO maintenance_audit VALUES(?,?,?,?,?)',crypto.randomUUID(),actor,'create-approved-catch-up',now,JSON.stringify({id:plan.id,initial:plan.initial,retries:141}))
  ]);
  return {id:plan.id,initial:plan.initial,retries:141,providerRequests:0};
}

// Read-only eligibility; replay only a verified response with a rejection outcome.
export async function assessMaintenanceRecovery(env,run){
 const denied={allowed:false,providerRequests:0,action:'Developer review required; do not retry provider requests.'};
 if(run.state!=='blocked'||!['maintenance_integrity_or_validation_failure','systemic_dataset_exception_boundary'].includes(run.error_code))return denied;
 try{
  const journal=await q(env.DB,"SELECT sum(ordinal=1) initial,sum(ordinal=2) retries,sum(state IN('reserved','uncertain')) unsettled FROM maintenance_receipts WHERE run_id=?",run.id).first();
  if(journal.unsettled||journal.initial!==run.initial_used||journal.retries!==run.retry_used)return denied;
  const lastFailure=await q(env.DB,"SELECT details FROM maintenance_audit WHERE action='processing-blocked' AND json_extract(details,'$.id')=? ORDER BY at DESC LIMIT 1",run.id).first();
  if(lastFailure&&JSON.parse(lastFailure.details).code==='maintenance_integrity_or_validation_failure')return denied;
  const integrity=await env.DB.prepare('PRAGMA foreign_key_check').all();if(integrity.results.length)return denied;
  const plan=JSON.parse(run.plan_json),unit=plan.units[run.cursor];
  if(!unit||references.has(unit.symbol)||plan.id!==run.plan_hash||run.id!==run.plan_hash)return denied;
  if(run.kind==='catch-up'&&(!await verifyCatchupBinding(env,plan)||run.initial_ceiling!==plan.initial||run.retry_ceiling!==141))return denied;
  const r=await q(env.DB,'SELECT r.*,p.payload FROM maintenance_receipts r JOIN maintenance_payloads p ON p.hash=r.response_hash WHERE run_id=? AND unit_key=? ORDER BY ordinal DESC LIMIT 1',run.id,String(run.cursor)).first();
  if(r?.state!=='checked'||r.http!==200)return denied;
  const raw=JSON.parse(r.payload);if(await fingerprint(raw)!==r.response_hash)return denied;
  const result=await reconcileLive(env.DB,run,unit,raw,{observedAt:r.observed_at});
  if(!['held','quarantined'].includes(result.status)||result.skipped||result.warning)return denied;
  const exceptions=(await q(env.DB,'SELECT symbol,details FROM maintenance_exceptions WHERE run_id=?',run.id).all()).results.map(x=>({...JSON.parse(x.details),symbol:x.symbol,jobId:run.id,workCursor:JSON.parse(x.details).unit}));
  const stop=maintenanceIsolationStop(exceptions,{...result,symbol:unit.symbol},run.id,run.cursor);
  return {...denied,allowed:!stop,symbol:unit.symbol,endpoint:unit.endpoint,dataset:unit.endpoint.includes('historical-price')?'prices':'financials',validationRule:result.rule,dates:result.dates??[],action:stop?'Systemic or shared-dependency review required.':'Resume Selected Job will replay the stored response, hold the new dataset and continue. No replacement request is needed.'};
 }catch{return denied;}
}
