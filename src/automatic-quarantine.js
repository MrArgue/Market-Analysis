import { normalizedCompanyId } from "./company-identity-audit.js";
import { validDate } from "./technical.js";

// Rejection only: never maps issuers, filters accepted rows or repairs values.
export function isolatedIncomeConflict(symbol, expected, rows) {
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 120 ||
    rows.some(
      (r) =>
        !r ||
        r.symbol !== symbol ||
        !validDate(r.date) ||
        !normalizedCompanyId(r.cik),
    )
  )
    return null;
  const ids = [...new Set(rows.map((r) => normalizedCompanyId(r.cik)))].sort();
  const foreign = ids.filter((id) => id !== expected);
  if (!ids.includes(expected) || !foreign.length || foreign.length > 2)
    return null;
  return {
    automatic: true,
    policy: "isolated-income-identity-rejection-v1",
    rule: "isolated_mixed_income_issuer_identity",
    expectedCompanyId: expected,
    reportedCompanyIds: foreign,
    dates: rows
      .filter((r) => normalizedCompanyId(r.cik) !== expected)
      .map((r) => r.date)
      .sort(),
    invalidObservations: rows.filter(
      (r) => normalizedCompanyId(r.cik) !== expected,
    ).length,
    affectedObservations: rows.length,
    requireCurrentCalendarScope: true,
    resolution:
      "Unresolved financial dataset rejected automatically before source acceptance; original checked response retained. No alias or filtered financial series accepted. Independent prices require separate validation.",
  };
}
export function isolationStop(quarantines, candidate, jobId, cursor, target) {
  if (quarantines.length >= Math.max(5, Math.ceil(target * 0.02)))
    return "Dataset exception ceiling reached; systemic review required";
  const recent = quarantines.filter(
    (q) =>
      q.jobId === jobId &&
      Number.isInteger(q.workCursor) &&
      q.workCursor >= cursor - 200,
  );
  if (recent.length >= 3)
    return "Cluster of dataset failures; systemic review required";
  if (
    (candidate.reportedCompanyIds ?? []).some((id) =>
      quarantines.some(
        (q) =>
          q.symbol !== candidate.symbol &&
          [q.reportedCompanyId, ...(q.reportedCompanyIds ?? [])].includes(id),
      ),
    )
  )
    return "Repeated foreign issuer across companies; systemic review required";
  return null;
}
const query = (db, sql, ...args) => db.prepare(sql).bind(...args);
export async function commitAutomaticQuarantine(db, outer, token, q, now) {
  const receipt = await query(
    db,
    "SELECT * FROM ingestion_attempts WHERE job_id=? AND request_key=? ORDER BY ordinal DESC LIMIT 1",
    outer.id,
    q.requestKey,
  ).first();
  if (receipt?.state !== "checked" || receipt.http !== 200)
    throw Error("Checked quarantine receipt missing");
  const rows = JSON.parse(receipt.receipt);
  const evidence = isolatedIncomeConflict(q.symbol, q.companyId, rows);
  if (
    !evidence ||
    JSON.stringify(evidence.reportedCompanyIds) !==
      JSON.stringify(q.reportedCompanyIds)
  )
    throw Error("Quarantine evidence changed");
  const digest = [
    ...new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(receipt.receipt),
      ),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  const decisionId =
    outer.scope + ":decision:automatic:" + q.symbol + ":" + digest;
  const marker = {
    ...q,
    receiptHash: digest,
    receiptOrdinal: receipt.ordinal,
    decisionId,
    retrievedEndpoints: ["profile", "income-statement"],
    skippedEndpoints: [
      "balance-sheet-statement",
      "cash-flow-statement",
      "key-metrics",
      "earnings",
    ],
    minimumAdditionalRequests: 4,
    reconciliationStatus: "unresolved",
    actor: "reviewed-server-policy",
  };
  const payload = JSON.stringify(marker),
    scopeKey = outer.scope + ":quarantine:fundamentals:" + q.symbol,
    canonical = "fundamental-dataset-quarantine-v1:" + q.symbol;
  // The checked receipt, live lease, stage, source cleanliness and ledger are
  // checked atomically. A process interruption cannot publish only a deny marker.
  await db.batch([
    query(
      db,
      `INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at)
      SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=? AND scope=? AND manifest_hash=? AND seq=? AND state='running' AND lease_token=? AND lease_until>? AND consumed=(SELECT count(*) FROM ingestion_attempts WHERE job_id=?) AND consumed<=attempt_ceiling)
      AND NOT EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND state!='checked')
      AND EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND request_key=? AND ordinal=? AND state='checked' AND http=200 AND receipt=?)
      AND NOT EXISTS(SELECT 1 FROM fundamental_statements WHERE symbol=?)
      AND NOT EXISTS(SELECT 1 FROM fundamental_results WHERE symbol=?)
      AND EXISTS(SELECT 1 FROM fundamental_companies WHERE symbol=? AND cik=?)
      AND EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND request_key=? AND state='checked' AND http=200)
      AND EXISTS(SELECT 1 FROM fundamental_ingestion WHERE symbol=? AND cursor=1 AND completed_at IS NULL AND lease_until=0)
      AND NOT EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key IN (?,?))`,
      decisionId,
      payload,
      now,
      outer.id,
      outer.scope,
      outer.manifest_hash,
      outer.seq,
      token,
      now,
      outer.id,
      outer.id,
      outer.id,
      q.requestKey,
      receipt.ordinal,
      receipt.receipt,
      q.symbol,
      q.symbol,
      q.symbol,
      q.companyId,
      outer.id,
      "financial:" + q.symbol + ":profile",
      q.symbol,
      scopeKey,
      canonical,
    ),
    ...[scopeKey, canonical].map((key) =>
      query(
        db,
        "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND payload=?)",
        key,
        payload,
        now,
        decisionId,
        payload,
      ),
    ),
  ]);
  const saved = await query(
    db,
    "SELECT payload FROM market_history_cache WHERE cache_key=?",
    scopeKey,
  ).first();
  if (!saved || JSON.parse(saved.payload).decisionId !== decisionId)
    throw Error("Quarantine checkpoint changed; global review required");
  return JSON.parse(saved.payload);
}

// Protected status/export uses receipt metadata only, never original statements.
export function reconciliationRows(engine, receipts, pendingFailure = null) {
  const financial = [
    "profile",
    "income-statement",
    "balance-sheet-statement",
    "cash-flow-statement",
    "key-metrics",
    "earnings",
  ];
  const exceptions = [...(engine?.quarantines ?? [])];
  if (
    pendingFailure &&
    !exceptions.some(
      (q) =>
        q.symbol === pendingFailure.symbol &&
        q.dataset === pendingFailure.dataset,
    )
  )
    exceptions.push({
      symbol: pendingFailure.symbol,
      companyId: pendingFailure.expectedCompanyId,
      dataset: pendingFailure.dataset,
      source: pendingFailure.source,
      rule: pendingFailure.category,
      reportedCompanyIds: pendingFailure.reportedCompanyIds,
      jobId: engine.id,
      status: "blocked-pending-reviewed-recovery",
      reconciliationStatus: "awaiting-recovery",
      dates: [],
    });
  return exceptions.map((q) => {
    const expected =
      q.dataset === "fundamental-statements"
        ? financial.map((x) => "financial:" + q.symbol + ":" + x)
        : [0, 1, 2].map((x) => "price:" + q.symbol + ":" + x);
    const saved = receipts.filter(
      (r) => r.job_id === q.jobId && expected.includes(r.request_key),
    );
    const checked = [
      ...new Set(
        saved.filter((r) => r.state === "checked").map((r) => r.request_key),
      ),
    ];
    const missing = expected.filter(
      (k) => !saved.some((r) => r.request_key === k),
    );
    const independent =
      q.dataset === "fundamental-statements"
        ? [...(engine.reusedPrices ?? []), ...(engine.completedPrices ?? [])]
        : [
            ...(engine.reusedCompanies ?? []),
            ...(engine.completedCompanies ?? []),
          ];
    return {
      symbol: q.symbol,
      companyId: q.companyId,
      dataset: q.dataset,
      endpoint: q.source,
      validationRule: q.rule,
      conflictingIdentifiers:
        q.reportedCompanyIds ?? [q.reportedCompanyId].filter(Boolean),
      dates: q.dates ?? [],
      status: q.status,
      resolutionStatus: q.reconciliationStatus ?? "unresolved",
      sourceJob: q.jobId,
      checkedResponses: checked,
      otherReceiptStates: saved
        .filter((r) => r.state !== "checked")
        .map((r) => ({ key: r.request_key, state: r.state })),
      retrievedButQuarantined: checked.filter((k) => !k.endsWith(":profile")),
      validatedResearchEligible: false,
      notRetrievedOrSkipped: missing,
      minimumAdditionalRequests: missing.length,
      additionalCorrectionRequests: "undetermined pending stored-data review",
      independentDatasetValidated: independent.includes(q.symbol),
      receiptHash: q.receiptHash ?? null,
      policy: q.policy ?? "existing-reviewed-exclusion",
    };
  });
}
