import {
  validationFailure,
  failureRequestKey,
} from "./ingestion-diagnostics.js";
import { normalizedCompanyId } from "./company-identity-audit.js";
import { validDate } from "./technical.js";

const query = (db, sql, ...args) => db.prepare(sql).bind(...args);
const hash = async (text) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  ]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
export const genericFundamentalQuarantineKey = (symbol) =>
  "fundamental-dataset-quarantine-v1:" + symbol;

// A bounded rejection-only workflow. Never maps issuers or accepts source rows.
export async function financialQuarantineReview(db, job, engine, manifest) {
  const failure = validationFailure(engine);
  const member = manifest.members.find(
    (m) => m.representative === failure?.symbol,
  );
  if (
    !job ||
    job.state !== "paused" ||
    job.error_code !== "engine_validation_failed" ||
    job.lease_until ||
    engine?.id !== job.id ||
    engine.engineSequence !== job.seq ||
    job.manifest_hash !== engine.manifestHash ||
    job.attempt_ceiling !== manifest.spec.providerCeiling ||
    failure?.category !== "security_identity_conflict" ||
    failure.endpoint !== "income-statement" ||
    failure.stage !== 1 ||
    member?.companyId !== failure.expectedCompanyId
  )
    return null;
  const quarantines = engine.quarantines ?? [];
  // Five financial exclusions (including legacy cases), or repeated foreign
  // issuers across companies, require systemic review rather than more approvals.
  const previous = quarantines.filter(
    (q) => q.dataset === "fundamental-statements",
  );
  if (
    previous.length >= 5 ||
    previous.some(
      (q) =>
        q.symbol !== member.representative &&
        [q.reportedCompanyId, ...(q.reportedCompanyIds ?? [])].some((id) =>
          failure.reportedCompanyIds.includes(id),
        ),
    )
  )
    return null;
  const receiptKey = failureRequestKey(engine);
  const receipt = await query(
    db,
    "SELECT * FROM ingestion_attempts WHERE job_id=? AND request_key=? ORDER BY ordinal DESC LIMIT 1",
    job.id,
    receiptKey,
  ).first();
  if (
    receipt?.state !== "checked" ||
    receipt.http !== 200 ||
    typeof receipt.receipt !== "string"
  )
    return null;
  let rows;
  try {
    rows = JSON.parse(receipt.receipt);
  } catch {
    return null;
  }
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 120 ||
    rows.some(
      (r) =>
        !r ||
        r.symbol !== member.representative ||
        !validDate(r.date) ||
        !normalizedCompanyId(r.cik),
    )
  )
    return null;
  const ids = [...new Set(rows.map((r) => normalizedCompanyId(r.cik)))].sort();
  const conflicts = ids.filter((id) => id !== member.companyId);
  if (
    !ids.includes(member.companyId) ||
    !conflicts.length ||
    conflicts.length > 2 ||
    JSON.stringify(conflicts) !==
      JSON.stringify([...failure.reportedCompanyIds].sort())
  )
    return null;
  const counts = await query(
    db,
    "SELECT (SELECT count(*) FROM fundamental_statements WHERE symbol=?) sources,(SELECT count(*) FROM fundamental_results WHERE symbol=?) results,(SELECT count(*) FROM ingestion_attempts WHERE job_id=?) attempts,(SELECT count(*) FROM ingestion_attempts WHERE job_id=? AND state!='checked') unsettled,(SELECT count(*) FROM ingestion_jobs WHERE state IN('queued','running')) active",
    member.representative,
    member.representative,
    job.id,
    job.id,
  ).first();
  const inner = await query(
    db,
    "SELECT cursor,completed_at,lease_until FROM fundamental_ingestion WHERE symbol=?",
    member.representative,
  ).first();
  const profile = await query(
    db,
    "SELECT cik FROM fundamental_companies WHERE symbol=?",
    member.representative,
  ).first();
  if (
    counts.sources ||
    counts.results ||
    counts.unsettled ||
    counts.active ||
    counts.attempts !== job.consumed ||
    job.consumed > job.attempt_ceiling ||
    inner?.cursor !== 1 ||
    inner.completed_at ||
    inner.lease_until ||
    normalizedCompanyId(profile?.cik) !== member.companyId
  )
    return null;
  const review = {
    jobId: job.id,
    scope: manifest.spec.id,
    manifestHash: job.manifest_hash,
    sequence: job.seq,
    cursor: engine.cursor,
    symbol: member.representative,
    companyId: member.companyId,
    dataset: "fundamental-statements",
    endpoint: "income-statement",
    rule: "security_identity_conflict",
    requestKey: receiptKey,
    receiptOrdinal: receipt.ordinal,
    receiptHash: await hash(receipt.receipt),
    reportedCompanyIds: conflicts,
    rows: rows.length,
    dates: rows
      .filter((r) => normalizedCompanyId(r.cik) !== member.companyId)
      .map((r) => r.date)
      .sort(),
    observations: rows.map((r) => ({
      date: r.date,
      reportedCompanyId: normalizedCompanyId(r.cik),
      filingDate: validDate(r.filingDate) ? r.filingDate : null,
      acceptedDate:
        typeof r.acceptedDate === "string" &&
        r.acceptedDate.length <= 35 &&
        validDate(r.acceptedDate.slice(0, 10)) &&
        /^[0-9TZ: +.\-]+$/.test(r.acceptedDate)
          ? r.acceptedDate
          : null,
    })),
  };
  review.reviewHash = await hash(JSON.stringify(review));
  return review;
}

export async function approveFinancialQuarantine(
  db,
  job,
  engine,
  manifest,
  input,
  actor,
  now,
) {
  const keys = [
    "action",
    "confirm",
    "id",
    "reviewHash",
    "reason",
    "reference",
    "priceListingStart",
  ];
  if (
    input.confirm !== true ||
    Object.keys(input).some((k) => !keys.includes(k)) ||
    input.id !== job?.id ||
    !/^[a-f0-9]{64}$/.test(input.reviewHash ?? "") ||
    typeof input.reason !== "string" ||
    input.reason.length < 20 ||
    input.reason.length > 240 ||
    /[\u0000-\u001f<>]/.test(input.reason) ||
    typeof input.reference !== "string" ||
    !/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/[0-9]+\/[A-Za-z0-9/_.-]+$/.test(
      input.reference,
    ) ||
    input.reference.length > 300 ||
    (input.priceListingStart != null &&
      (!validDate(input.priceListingStart) ||
        input.priceListingStart < "1900-01-01" ||
        input.priceListingStart > new Date(now).toISOString().slice(0, 10)))
  )
    return {
      status: 400,
      data: {
        error:
          "An exact saved review, bounded explanation and SEC filing reference are required.",
      },
    };
  const review = await financialQuarantineReview(db, job, engine, manifest);
  if (!review || review.reviewHash !== input.reviewHash)
    return {
      status: 409,
      data: {
        error:
          "The saved review changed or cannot be safely isolated. No quarantine applied.",
      },
    };
  const decisionId =
    manifest.spec.id +
    ":decision:fundamentals:" +
    review.symbol +
    ":" +
    job.seq;
  const scopeKey =
    manifest.spec.id + ":quarantine:fundamentals:" + review.symbol;
  const canonicalKey = genericFundamentalQuarantineKey(review.symbol);
  const existing = await query(
    db,
    "SELECT payload FROM market_history_cache WHERE cache_key=?",
    decisionId,
  ).first();
  if (existing) {
    const decision = JSON.parse(existing.payload);
    const marker = await query(
      db,
      "SELECT payload FROM market_history_cache WHERE cache_key=?",
      scopeKey,
    ).first();
    if (
      decision.reviewHash === review.reviewHash &&
      marker &&
      JSON.parse(marker.payload).decisionId === decisionId
    )
      return {
        status: 200,
        data: {
          status: "quarantined",
          decisionId,
          replayed: true,
          providerRequests: 0,
        },
      };
    return {
      status: 409,
      data: {
        error: "Existing decision/checkpoint conflict; global review required.",
      },
    };
  }
  const decision = {
    ...review,
    decisionId,
    action: "quarantine-financial-dataset",
    actor,
    reason: input.reason,
    reference: input.reference,
    priceListingStart: input.priceListingStart ?? null,
    recordedAt: new Date(now).toISOString(),
    version: "operator-financial-quarantine-v1",
  };
  const q = {
    jobId: job.id,
    symbol: review.symbol,
    companyId: review.companyId,
    dataset: review.dataset,
    status: "quarantined",
    severity: "dataset",
    source: "fmp/stable/" + review.endpoint,
    rule: "operator_reviewed_financial_identity_conflict",
    validationRule: review.rule,
    expectedCompanyId: review.companyId,
    reportedCompanyIds: review.reportedCompanyIds,
    dates: review.dates,
    invalidObservations: review.observations.filter(
      (r) => r.reportedCompanyId !== review.companyId,
    ).length,
    affectedObservations: review.rows,
    requestKey: review.requestKey,
    receiptHash: review.receiptHash,
    decisionId,
    reference: input.reference,
    priceListingStart: decision.priceListingStart,
    recordedAt: decision.recordedAt,
    resolution:
      "Financial dataset rejected after operator review; original profile, response and receipts retained. No issuer alias accepted. Independent price validation remains required.",
  };
  const record = JSON.stringify(decision),
    marker = JSON.stringify(q);
  // D1 batch is atomic. The immutable decision and both deny markers commit
  // together, only while the exact paused engine/receipt and clean source state persist.
  await db.batch([
    query(
      db,
      `INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at)
      SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=? AND scope=? AND manifest_hash=? AND state='paused' AND seq=? AND consumed=? AND attempt_ceiling=? AND lease_until=0 AND error_code='engine_validation_failed')
      AND EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND payload=?)
      AND EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND request_key=? AND ordinal=? AND state='checked' AND http=200 AND receipt=?)
      AND NOT EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND state!='checked')
      AND NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('queued','running'))
      AND NOT EXISTS(SELECT 1 FROM fundamental_statements WHERE symbol=?)
      AND NOT EXISTS(SELECT 1 FROM fundamental_results WHERE symbol=?)
      AND EXISTS(SELECT 1 FROM fundamental_ingestion WHERE symbol=? AND cursor=1 AND completed_at IS NULL AND lease_until=0)
      AND EXISTS(SELECT 1 FROM fundamental_companies WHERE symbol=? AND cik=?)
      AND NOT EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key IN (?,?))`,
      decisionId,
      record,
      now,
      job.id,
      manifest.spec.id,
      job.manifest_hash,
      job.seq,
      job.consumed,
      job.attempt_ceiling,
      manifest.spec.id + ":job",
      JSON.stringify(engine),
      job.id,
      review.requestKey,
      review.receiptOrdinal,
      (
        await query(
          db,
          "SELECT receipt FROM ingestion_attempts WHERE job_id=? AND request_key=? AND ordinal=?",
          job.id,
          review.requestKey,
          review.receiptOrdinal,
        ).first()
      ).receipt,
      job.id,
      review.symbol,
      review.symbol,
      review.symbol,
      review.symbol,
      review.companyId,
      scopeKey,
      canonicalKey,
    ),
    ...[scopeKey, canonicalKey].map((key) =>
      query(
        db,
        "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=?)",
        key,
        marker,
        now,
        decisionId,
      ),
    ),
  ]);
  const saved = await query(
    db,
    "SELECT payload FROM market_history_cache WHERE cache_key=?",
    scopeKey,
  ).first();
  if (!saved || JSON.parse(saved.payload).decisionId !== decisionId)
    return {
      status: 409,
      data: { error: "Checkpoint changed; no quarantine decision committed." },
    };
  return {
    status: 200,
    data: {
      status: "quarantined",
      decisionId,
      providerRequests: 0,
      jobRemainsPaused: true,
    },
  };
}
