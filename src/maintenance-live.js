import { blocksDataset, classificationOnly } from './maintenance-dependencies.js';
import { reusableMetricContent } from './maintenance-metric-content.js';
import {
  financialDelta,
  priceDelta,
  profileDelta,
  fingerprint,
} from "./maintenance-core.js";
import { normalize, prepareStatements } from "./fundamental-data.js";
import {
  metricLibrary,
  statementIndex,
  metricSeries,
} from "./financial-metrics.js";
import { modelSignals } from "./fundamental-study-math.js";
import { returnHistoryKey } from "./fundamental-return-basis.js";
import { nextMarketSession } from "./market-session.js";
import { validateAdjustedRows } from "./price-quarantine.js";
import {milestoneFullManifest} from './ingestion-milestones.js';
const kinds = {
  "income-statement": "income",
  "balance-sheet-statement": "balance",
  "cash-flow-statement": "cash",
  "key-metrics": "metrics",
  earnings: "earnings",
};
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const read = async (db, key) => {
  const r = await q(
    db,
    "SELECT payload FROM market_history_cache WHERE cache_key=?",
    key,
  ).first();
  return r ? JSON.parse(r.payload) : null;
};
export async function liveHead(db, symbol, dataset) {
  return q(
    db,
    "SELECT h.*,v.payload FROM maintenance_heads h JOIN maintenance_versions v USING(symbol,dataset,version_hash) WHERE h.symbol=? AND h.dataset=?",
    symbol,
    dataset,
  ).first();
}
export async function liveStatements(db, symbol) {
  const baselineRows=(await q(db,'SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at,revision',symbol).all()).results;
  const head = await liveHead(db, symbol, "financials");
  if (!head)return baselineRows;
  const view=JSON.parse(head.payload);if(view.baselineHash&&await fingerprint(baselineRows)!==view.baselineHash)throw Error('Frozen financial baseline changed');
  const ids = view.observationHashes,
    rows = view.baseline==='fundamental_statements'?[...baselineRows]:[];
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40),
      found = (
        await q(
          db,
          "SELECT hash,payload FROM maintenance_observations WHERE hash IN (" +
            chunk.map(() => "?").join(",") +
            ")",
          ...chunk,
        ).all()
      ).results;
    const map = new Map(found.map((r) => [r.hash, JSON.parse(r.payload)]));
    for (const id of chunk) {
      if (!map.has(id)) throw Error("Missing immutable financial observation");
      rows.push(map.get(id));
    }
  }
  return rows;
}
export async function livePrices(db, symbol) {
  const base = await read(db, returnHistoryKey(symbol, "total"));
  if (!base?.rows?.length)
    throw Error("Missing validated frozen price baseline");
  const rows = new Map(
    base.rows.map((r) => [
      r[0],
      {
        date: r[0],
        adjOpen: r[1],
        adjHigh: r[2],
        adjLow: r[3],
        adjClose: r[4],
        volume: r[5],
      },
    ]),
  );
  let head = await liveHead(db, symbol, "prices"),
    cursor = head?.version_hash;
  const versions = [];
  const visited = new Set();
  while (cursor) {
    if (visited.has(cursor) || visited.size > 4096)
      throw Error("Invalid live price version chain");
    visited.add(cursor);
    const r = await q(
      db,
      "SELECT payload FROM maintenance_versions WHERE symbol=? AND dataset='prices' AND version_hash=?",
      symbol,
      cursor,
    ).first();
    if (!r) throw Error("Missing price version");
    const v = JSON.parse(r.payload);
    if (v.status !== "changed" && v.status !== "no-change")
      throw Error("Unvalidated live price pointer");
    versions.push(v);
    if (v.replacementReceipts) break;
    cursor = v.previousVersion;
  }
  for (const v of versions.reverse()) {
    if (v.replacementReceipts) {
      rows.clear();
      for (const ref of v.replacementReceipts) {
        const receipt = await q(
          db,
          "SELECT p.payload,a.response_hash FROM maintenance_receipts a JOIN maintenance_payloads p ON p.hash=a.response_hash WHERE a.run_id=? AND a.unit_key=? AND a.state='checked' ORDER BY a.ordinal DESC LIMIT 1",
          ref.runId,
          ref.unitKey,
        ).first();
        if (!receipt || receipt.response_hash !== ref.hash)
          throw Error("Missing replacement source receipt");
        const raw = JSON.parse(receipt.payload);
        if ((await fingerprint(raw)) !== ref.hash)
          throw Error("Replacement source integrity");
        for (const r of raw) {
          if (rows.has(r.date)) throw Error("Overlapping repair partitions");
          rows.set(r.date, {
            date: r.date,
            adjOpen: r.adjOpen,
            adjHigh: r.adjHigh,
            adjLow: r.adjLow,
            adjClose: r.adjClose,
            volume: r.volume,
          });
        }
      }
    }
    for (const revision of v.volumeRevisions ?? []) {
      const prior=rows.get(revision.date);
      if(!prior||!Number.isSafeInteger(revision.volume)||revision.volume<0||prior.volume!==revision.previousVolume||['adjOpen','adjHigh','adjLow','adjClose'].some((k,i)=>prior[k]!==revision.ohlc[i]))throw Error('Invalid immutable volume revision chain');
      rows.set(revision.date,{...prior,volume:revision.volume});
    }
    for (const row of v.accepted) {
      if (rows.has(row.date))
        throw Error(
          "Live append cannot replace frozen/previous price observations",
        );
      rows.set(row.date, row);
    }
  }
  return {
    rows: [...rows.values()].sort((a, b) => a.date.localeCompare(b.date)),
    version: head?.version_hash ?? null,
  };
}
export async function activeMaintenanceException(db, symbol, dataset) {
  return q(
    db,
    "SELECT e.rule,e.dataset,json_extract(e.details,'$.endpoint') endpoint,json_type(e.details,'$.identityConflict') identity_type FROM maintenance_exceptions e WHERE symbol=? AND dataset=? AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key)",
    symbol,
    dataset,
  ).all().then(r=>r.results.find(e=>blocksDataset(e,dataset))??null);
}
export async function reconcileLive(db, run, unit, raw, meta) {
  const plan = JSON.parse(run.plan_json),
    dataset = unit.endpoint?.includes("historical-price")
      ? "prices"
      : "financials";
  if (unit.repairPartition) {
    validateAdjustedRows(raw, unit.params.from, unit.params.to);
    const dates = raw.map((r) => r.date),
      expected = plan.completedSessions.filter(
        (d) => d >= unit.params.from && d <= unit.params.to,
      );
    if (
      !raw.length ||
      new Set(dates).size !== raw.length ||
      expected.length !== dates.length ||
      expected.some((d) => !dates.includes(d)) ||
      raw.some(
        (r) =>
          !Number.isFinite(r.volume) ||
          r.volume < 0 ||
          (r.symbol && r.symbol !== unit.symbol),
      )
    )
      throw Error("Full repair partition validation failed");
    return { status: "changed", accepted: [], repairPartition: true };
  }
  if(unit.endpoint==='earnings-calendar'){
    if(!Array.isArray(raw)||raw.length>=4000||raw.some(r=>!r.symbol||typeof r.date!=='string'||r.date<unit.params.from||r.date>unit.params.to))return {status:'held',accepted:[],warning:'calendar_incomplete',rule:'calendar_completeness_warning'};
    const members=new Set(milestoneFullManifest.members.map(c=>c.representative));
    return {status:'changed',accepted:[],events:raw.filter(r=>members.has(r.symbol)).map(r=>({symbol:r.symbol,date:r.date,lastUpdated:r.lastUpdated??null})),sourceRange:unit.params};
  }
  if (await activeMaintenanceException(db, unit.symbol, dataset))
    return {
      status: "quarantined",
      rule: "existing_maintenance_exception",
      accepted: [],
      skipped: true,
    };
  if (unit.endpoint === "profile") {
    const prior = await q(
      db,
      "SELECT industry FROM fundamental_companies WHERE symbol=?",
      unit.symbol,
    ).first();
    return profileDelta({
      symbol: unit.symbol,
      companyId: unit.companyId,
      sector: unit.sector,
      incoming: raw,
      industry: prior?.industry,
    });
  }
  if (dataset === "prices") {
    const previous = await livePrices(db, unit.symbol),
      market = await livePrices(db, "SPY");
    // SPY itself must be fetched first and is validated against a reviewed session calendar.
    const expected = (
      unit.symbol === "SPY"
        ? completedSessionDates(unit.params.from,unit.params.to)
        : market.rows
            .filter(
              (r) => r.date >= unit.params.from && r.date <= unit.params.to,
            )
            .map((r) => r.date)
    ).filter((d) => d >= previous.rows[0].date);
    const delta = priceDelta({
      symbol: unit.symbol,
      previous: previous.rows,
      incoming: raw,
      from: unit.params.from,
      to: unit.params.to,
      expectedSessions: expected,
      identityVerified: true,
    });
    return {
      ...delta,
      previousVersion: previous.version,
      previousValidatedThrough:previous.rows.at(-1).date,
      requestedThrough: unit.params.to,
      lastObservation:unit.params.to,
      sourceObservedAt:meta.observedAt,
    };
  }
  if (!unit.endpoint)
    return { status: "changed", accepted: [], storedOnly: true };
  const records = await liveStatements(db, unit.symbol),
    previous = [];
  for (const r of records.filter((r) => r.kind === kinds[unit.endpoint])) {
    const row = JSON.parse(r.payload);
    const incoming = (raw ?? []).find((x) => x.date === row.date);
    const projected = incoming
      ? Object.fromEntries(Object.keys(incoming).map((k) => [k, row[k]]))
      : row;
    previous.push({
      endpoint: unit.endpoint,
      row,
      hash: await fingerprint(projected),
    });
  }
  const delta = await financialDelta({
    symbol: unit.symbol,
    companyId: unit.companyId,
    endpoint: unit.endpoint,
    previous,
    incoming: raw,
    observedAt: meta.observedAt,
  });
  return { ...delta, baselineRevisionCount: records.length };
}
export function livePublisher(db, run) {
  return async (unit, result, lease) => {
    const statements = [],
      now = lease.now;
    const guard =
      "EXISTS(SELECT 1 FROM maintenance_runs r JOIN maintenance_policy p ON p.id='default' WHERE r.id=? AND r.state='running' AND r.lease_token=? AND r.lease_until>? AND p.enabled=1 AND p.policy_hash=r.policy_hash) AND EXISTS(SELECT 1 FROM maintenance_lock WHERE owner=? AND token=? AND lease_until>?)";
    const args = [run.id, lease.token, now, run.id, run.globalToken, now];
    const publishHead = async (dataset, value) => {
      const hash = await fingerprint(value);
      statements.push(
        q(
          db,
          `INSERT OR IGNORE INTO maintenance_versions SELECT ?,?,?,?,?,? WHERE ${guard}`,
          unit.symbol,
          dataset,
          hash,
          JSON.stringify(value),
          new Date(now).toISOString(),
          run.id,
          ...args,
        ),
      );
      statements.push(
        q(
          db,
          `INSERT INTO maintenance_heads(symbol,dataset,version_hash,validated_at,run_id) SELECT ?,?,?,?,? WHERE ${guard} ON CONFLICT(symbol,dataset) DO UPDATE SET version_hash=excluded.version_hash,validated_at=excluded.validated_at,run_id=excluded.run_id`,
          unit.symbol,
          dataset,
          hash,
          now,
          run.id,
          ...args,
        ),
      );
    };
    if (["held", "quarantined"].includes(result.status)) {
      if(unit.endpoint==='earnings-calendar')return statements;
      const dataset = unit.endpoint?.includes("historical-price")
        ? "prices"
        : "financials";
      statements.push(
        q(
          db,
          `INSERT OR IGNORE INTO maintenance_exceptions SELECT ?,?,?,?,?,?,? WHERE ${guard}`,
          run.id,
          unit.symbol,
          dataset,
          String(lease.cursor),
          result.rule ?? "unclassified_hold",
          JSON.stringify({
            ...result,
            endpoint: unit.endpoint,
            unit: lease.cursor,
          }),
          now,
          ...args,
        ),
      );
      if (unit.endpoint === "profile" && result.identityConflict)
        statements.push(
          q(
            db,
            `INSERT OR IGNORE INTO maintenance_exceptions SELECT ?,?,?,?,?,?,? WHERE ${guard}`,
            run.id,
            unit.symbol,
            "prices",
            String(lease.cursor),
            "unresolved_profile_identity_price_hold",
            JSON.stringify({
              ...result,
              endpoint: "profile",
              unit: lease.cursor,
            }),
            now,
            ...args,
          ),
        );
      return statements;
    }
    if (unit.endpoint?.includes("historical-price")) {
      if (unit.repairPartition) {
        const plan = JSON.parse(run.plan_json);
        if (lease.cursor !== plan.units.length - 1) return statements;
        const refs = [];
        for (let i = 0; i < plan.units.length; i++) {
          const receipt = await q(
            db,
            "SELECT response_hash FROM maintenance_receipts WHERE run_id=? AND unit_key=? AND state='checked' ORDER BY ordinal DESC LIMIT 1",
            run.id,
            String(i),
          ).first();
          if (!receipt) throw Error("Repair source incomplete");
          refs.push({
            runId: run.id,
            unitKey: String(i),
            hash: receipt.response_hash,
          });
        }
        const old = await liveHead(db, unit.symbol, "prices"),
          value = {
            status: "changed",
            accepted: [],
            replacementReceipts: refs,
            previousVersion: old?.version_hash ?? null,
            repairOf: plan.repairOf,
            lastObservation: plan.session,
          },
          hash = await fingerprint(value);
        await publishHead("prices", value);
        statements.push(
          q(
            db,
            `INSERT OR IGNORE INTO maintenance_resolutions SELECT ?,?,?,?,?,?,? WHERE ${guard}`,
            unit.symbol,
            "prices",
            plan.repairOf.runId,
            plan.repairOf.unitKey,
            hash,
            plan.repairActor,
            now,
            ...args,
          ),
        );
        return statements;
      }
      if (result.accepted.length || result.volumeRevisions?.length) {
        const { original, ...version } = result;
        await publishHead("prices", {
          ...version,
          sourceReceipt: { runId: run.id, unitKey: String(lease.cursor) },
        });
        if(result.volumeRevisions?.length)await publishHead('volume-dependent-calculations',{status:'invalidated',reason:'provider-volume-only-v1',priceVersion:await fingerprint({...version,sourceReceipt:{runId:run.id,unitKey:String(lease.cursor)}}),invalidatedAt:new Date(now).toISOString(),dependentCalculations:['OBV','technical-score','volume-derived']});
      }
      return statements;
    }
    const publishMetrics=async records=>{
      const holds=(await q(db,"SELECT e.rule,e.dataset,json_extract(e.details,'$.endpoint') endpoint,json_type(e.details,'$.identityConflict') identity_type FROM maintenance_exceptions e WHERE symbol=? AND dataset='financials' AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key)",unit.symbol).all()).results;
      if(holds.some(e=>blocksDataset(e,'financials')))return;
      const prior=await liveHead(db,unit.symbol,'metrics');let previous=prior?JSON.parse(prior.payload):null;
      if(prior&&previous?.schema==='maintenance-metrics-semantic-v1'&&await fingerprint(previous)!==prior.version_hash)throw Error('Metric artifact integrity');
      const next=await reusableMetricContent(records,{...unit,classificationHeld:holds.some(classificationOnly)},now,previous);
      await publishHead('metrics',next.content);
    };
    if (unit.endpoint === "profile") return statements;
    if(unit.endpoint==='earnings-calendar'){await publishHead('calendar',{...result,sourceReceipt:{runId:run.id,unitKey:String(lease.cursor)}});return statements;}
    const plan = JSON.parse(run.plan_json);
    if (plan.kind === "metrics") {
      await publishMetrics(await liveStatements(db, unit.symbol));
      return statements;
    }
    // Detection records candidates only. Never publish income before counterpart endpoints.
    if (plan.kind === "financial-detection") return statements;
    const lastForCompany = plan.kind==='catch-up'?unit.endpoint==='earnings':
      !plan.units[lease.cursor + 1] ||
      plan.units[lease.cursor + 1].symbol !== unit.symbol;
    if (!lastForCompany || !["financial-reconciliation","catch-up"].includes(plan.kind))
      return statements;
    if (await activeMaintenanceException(db, unit.symbol, "financials"))
      return statements;
    const records = await liveStatements(db, unit.symbol),
      results = [];
    const prior = (
      await q(
        db,
        "SELECT payload FROM maintenance_versions WHERE run_id=? AND symbol=? AND dataset IN ('income-statement','balance-sheet-statement','cash-flow-statement','key-metrics','earnings')",
        run.id,
        unit.symbol,
      ).all()
    ).results.map((r) => JSON.parse(r.payload));
    results.push(...prior, result);
    if (
      results.length !== 5 ||
      results.some((r) => !["changed", "no-change"].includes(r.status))
    )
      return statements;
    for (const r of results)
      for (const a of r.accepted ?? []) {
        const kind = kinds[a.endpoint];
        let record;
        if (kind === "earnings") {
          const periods = records
            .filter(
              (x) =>
                x.kind === "income" &&
                x.period_end < a.row.date &&
                Date.parse(a.row.date) - Date.parse(x.period_end) <=
                  100 * 86400000,
            )
            .sort((x, y) => x.period_end.localeCompare(y.period_end));
          const period = periods.at(-1);
          if (!period) continue;
          record = await normalize(
            a.row,
            kind,
            unit.symbol,
            a.observedAt,
            period.period_end,
            period.fiscal_quarter,
          );
        } else record = await normalize(a.row, kind, unit.symbol, a.observedAt);
        if (!record) throw Error("Normalized maintenance record invalid");
        records.push({
          symbol: unit.symbol,
          kind,
          fiscal_quarter: record.q,
          period_end: record.periodEnd,
          filing_date: record.filing,
          accepted_at: record.accepted,
          earnings_date: record.earnings,
          available_date: a.eligibleFrom?.slice(0, 10) ?? null,
          observed_at: a.observedAt,
          source: "fmp/stable/" + a.endpoint,
          revision: record.revision,
          payload: record.payload,
        });
      }
    const baselineRows=(await q(db,'SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at,revision',unit.symbol).all()).results,baseKeys=new Set(baselineRows.map(r=>[r.kind,r.fiscal_quarter,r.revision].join(':')));
    const ids = [];
    for (const record of records) {
      if(baseKeys.has([record.kind,record.fiscal_quarter,record.revision].join(':')))continue;
      const hash = await fingerprint(record);
      ids.push(hash);
      statements.push(
        q(
          db,
          `INSERT OR IGNORE INTO maintenance_observations SELECT ?,? WHERE ${guard}`,
          hash,
          JSON.stringify(record),
          ...args,
        ),
      );
    }
    await publishHead("financials", {
      status: "changed",
      observationHashes: ids,
      baseline:'fundamental_statements',baselineHash:await fingerprint(baselineRows),
      lastFinancialPeriod:
        records
          .filter((r) => r.kind === "income")
          .map((r) => r.period_end)
          .sort()
          .at(-1) ?? null,
    });
    await publishMetrics(records);
    return statements;
  };
}
export function completedSessionDates(from, to) {
  const out = [];
  let d = from;
  if (
    nextMarketSession(
      new Date(Date.parse(from) - 86400000).toISOString().slice(0, 10),
    ) === from
  )
    out.push(from);
  while ((d = nextMarketSession(d)) <= to) out.push(d);
  return out;
}
