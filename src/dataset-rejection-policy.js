import { normalizedCompanyId } from "./company-identity-audit.js";
import { researchIdentity } from "./fundamental-study-identities.js";
import { fiscalQuarter } from "./fundamental-math.js";
import { validDate } from "./technical.js";
import { returnHistoryKey } from "./fundamental-return-basis.js";

export const financialEndpoints = [
  "profile",
  "income-statement",
  "balance-sheet-statement",
  "cash-flow-statement",
  "key-metrics",
  "earnings",
];
const kinds = ["income", "balance", "cash", "metrics", "earnings"];
const query = (db, sql, ...args) => db.prepare(sql).bind(...args);
const digest = async (text) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
function supportedId(symbol, expected, id) {
  if (id === expected) return true;
  try {
    return !!researchIdentity(symbol, [expected, id]).bridge;
  } catch {
    return false;
  }
}

// A finite rejection policy, never an alias or an acceptance override.
export function classifyFinancialDataset(
  symbol,
  expected,
  endpoint,
  rows,
  asOf,
) {
  const stage = financialEndpoints.indexOf(endpoint);
  if (
    stage < 0 ||
    !normalizedCompanyId(expected) ||
    !Array.isArray(rows) ||
    rows.length > 120
  )
    return null;
  // An explicit different security symbol is a routing/security failure, not an
  // ordinary company-level financial-quality exception.
  if (
    rows.some(
      (r) => r && typeof r === "object" && r.symbol && r.symbol !== symbol,
    )
  )
    return null;
  let rule = null,
    foreign = [];
  if (stage === 0) {
    if (
      rows.length !== 1 ||
      rows[0]?.symbol !== symbol ||
      !normalizedCompanyId(rows[0]?.cik)
    )
      return null;
    const id = normalizedCompanyId(rows[0].cik);
    if (supportedId(symbol, expected, id)) return null;
    foreign = [id];
    rule = "isolated_profile_issuer_conflict";
  } else {
    foreign = [
      ...new Set(
        rows
          .filter((r) => r && typeof r === "object")
          .map((r) => normalizedCompanyId(r.cik))
          .filter((id) => id && !supportedId(symbol, expected, id)),
      ),
    ].sort();
    if (foreign.length > 2) return null;
    const malformed = rows.some(
      (r) =>
        !r || typeof r !== "object" || Array.isArray(r) || r.symbol !== symbol,
    );
    if (malformed) rule = "malformed_financial_record";
    else {
      foreign = [
        ...new Set(
          rows
            .map((r) => normalizedCompanyId(r.cik))
            .filter((id) => id && !supportedId(symbol, expected, id)),
        ),
      ].sort();
      if (foreign.length > 2) return null;
      if (foreign.length) rule = "unresolved_financial_reporting_entity";
      else if (!rows.length && stage < 5)
        rule = "empty_required_financial_dataset";
      else if (
        rows.some(
          (r) =>
            !validDate(r.date) ||
            (stage < 5 && (fiscalQuarter(r) === null || r.date > asOf)),
        )
      )
        rule = "invalid_financial_period";
      // Income requires attributable issuer evidence. Missing optional CIKs on
      // other endpoints retain existing profile-bound validation/warning behavior.
      else if (
        rows.some(
          (r) => (stage === 1 || r.cik != null) && !normalizedCompanyId(r.cik),
        )
      )
        rule = "unverifiable_financial_issuer";
    }
  }
  if (!rule) return null;
  const profileHold = stage === 0;
  const invalidRecordIndexes = rows.flatMap((r, i) => {
    const invalid =
      stage === 0 ||
      (rule === "malformed_financial_record" &&
        (!r ||
          typeof r !== "object" ||
          Array.isArray(r) ||
          r.symbol !== symbol)) ||
      (rule === "unresolved_financial_reporting_entity" &&
        foreign.includes(normalizedCompanyId(r?.cik))) ||
      (rule === "invalid_financial_period" &&
        (!validDate(r.date) ||
          (stage < 5 && (fiscalQuarter(r) === null || r.date > asOf)))) ||
      (rule === "unverifiable_financial_issuer" &&
        (stage === 1 || r.cik != null) &&
        !normalizedCompanyId(r.cik));
    return invalid ? [i] : [];
  });
  return {
    automatic: true,
    policy: "standing-dataset-rejection-v2",
    rule,
    endpoint,
    stage,
    expectedCompanyId: expected,
    reportedCompanyIds: foreign,
    dates: rows
      .filter((r) => r && validDate(r.date))
      .map((r) => r.date)
      .sort(),
    invalidObservations: invalidRecordIndexes.length,
    invalidRecordIndexes,
    validationDates: invalidRecordIndexes
      .map((i) => rows[i]?.date)
      .filter(validDate)
      .sort(),
    affectedObservations: rows.length,
    priceHold: profileHold,
    datasetCost: profileHold ? 2 : 1,
    requireCurrentCalendarScope: !profileHold,
    resolution: profileHold
      ? "Profile identity is unresolved against the frozen universe. Financial dataset rejected and unvalidated prices held; no issuer mapping accepted."
      : "Financial dataset rejected under standing policy. Original and partially stored source records retained but excluded; no alias, repaired values or filtered financial series accepted.",
  };
}

export async function retainedFinancialSources(db, symbol) {
  const rows = (
    await query(
      db,
      "SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY kind,fiscal_quarter,revision",
      symbol,
    ).all()
  ).results;
  return { rows, count: rows.length, hash: await digest(JSON.stringify(rows)) };
}
export async function unchangedQuarantinedSources(db, q) {
  const retained = await retainedFinancialSources(db, q.symbol);
  const state = await query(
    db,
    "SELECT (SELECT count(*) FROM fundamental_results WHERE symbol=?) results,(SELECT completed_at FROM fundamental_ingestion WHERE symbol=?) completed",
    q.symbol,
    q.symbol,
  ).first();
  return (
    !state.results &&
    !state.completed &&
    retained.count === (q.retainedSourceCount ?? 0) &&
    (!q.retainedSourceHash || q.retainedSourceHash === retained.hash)
  );
}

export async function commitDatasetQuarantine(db, outer, token, q, now) {
  const stage = financialEndpoints.indexOf(
    q.endpoint ?? q.source?.split("/").at(-1),
  );
  if (stage < 0 || stage > 5) throw Error("Unsupported quarantine stage");
  const receipt = await query(
    db,
    "SELECT * FROM ingestion_attempts WHERE job_id=? AND request_key=? ORDER BY ordinal DESC LIMIT 1",
    outer.id,
    q.requestKey,
  ).first();
  if (
    receipt?.state !== "checked" ||
    receipt.http !== 200 ||
    typeof receipt.receipt !== "string"
  )
    throw Error("Checked quarantine receipt missing");
  const evidence = classifyFinancialDataset(
    q.symbol,
    q.companyId,
    financialEndpoints[stage],
    JSON.parse(receipt.receipt),
    new Date(now).toISOString().slice(0, 10),
  );
  if (
    !evidence ||
    evidence.rule !== q.rule ||
    JSON.stringify(evidence.reportedCompanyIds) !==
      JSON.stringify(q.reportedCompanyIds)
  )
    throw Error("Quarantine evidence changed");
  const retained = await retainedFinancialSources(db, q.symbol);
  const completed = await query(
    db,
    "SELECT cursor,completed_at,lease_until FROM fundamental_ingestion WHERE symbol=?",
    q.symbol,
  ).first();
  const results = await query(
    db,
    "SELECT count(*) n FROM fundamental_results WHERE symbol=?",
    q.symbol,
  ).first();
  const profile = await query(
    db,
    "SELECT cik FROM fundamental_companies WHERE symbol=?",
    q.symbol,
  ).first();
  if (
    results.n ||
    completed?.completed_at ||
    completed?.cursor !== stage ||
    completed?.lease_until
  )
    throw Error("Previously published or active source requires global review");
  if (stage === 0) {
    if (
      profile ||
      retained.count ||
      (await query(
        db,
        "SELECT 1 n FROM market_history_cache WHERE cache_key=?",
        returnHistoryKey(q.symbol, "total"),
      ).first())
    )
      throw Error(
        "Previously validated identity/dataset requires global review",
      );
  } else {
    if (normalizedCompanyId(profile?.cik) !== q.companyId)
      throw Error("Unverified profile boundary");
    for (let i = 0; i < stage; i++) {
      const prior = await query(
        db,
        "SELECT receipt FROM ingestion_attempts WHERE job_id=? AND request_key=? AND state='checked' AND http=200 ORDER BY ordinal DESC LIMIT 1",
        outer.id,
        "financial:" + q.symbol + ":" + financialEndpoints[i],
      ).first();
      if (!prior) throw Error("Prior checked stage receipt missing");
    }
    for (const row of retained.rows) {
      const i = kinds.indexOf(row.kind) + 1,
        payload = JSON.parse(row.payload);
      if (
        i < 1 ||
        i >= stage ||
        row.source !== "fmp/stable/" + financialEndpoints[i] ||
        !Number.isFinite(Date.parse(row.observed_at)) ||
        Date.parse(row.observed_at) < outer.created_at ||
        Date.parse(row.observed_at) > now ||
        payload.symbol !== q.symbol ||
        (normalizedCompanyId(payload.cik) &&
          !supportedId(q.symbol, q.companyId, normalizedCompanyId(payload.cik)))
      )
        throw Error("Existing source provenance requires global review");
    }
  }
  const receiptHash = await digest(receipt.receipt),
    decisionId =
      outer.scope + ":decision:automatic:" + q.symbol + ":" + receiptHash;
  const priorKeys = (
    await query(
      db,
      "SELECT request_key FROM ingestion_attempts WHERE job_id=? AND state='checked'",
      outer.id,
    ).all()
  ).results.map((r) => r.request_key);
  const all = financialEndpoints.map((e) => "financial:" + q.symbol + ":" + e);
  const skipped = all
    .filter((k) => !priorKeys.includes(k))
    .map((k) => k.split(":").at(-1));
  const marker = {
    ...q,
    ...evidence,
    receiptHash,
    receiptOrdinal: receipt.ordinal,
    decisionId,
    retainedSourceCount: retained.count,
    retainedSourceHash: retained.hash,
    retrievedEndpoints: all
      .filter((k) => priorKeys.includes(k))
      .map((k) => k.split(":").at(-1)),
    skippedEndpoints: skipped,
    minimumAdditionalRequests: skipped.length,
    retrievalStatus: "retrieved-quarantined",
    reconciliationStatus: "unresolved",
    actor: "reviewed-server-policy",
    dates: [
      ...new Set([
        ...(q.dates ?? []),
        ...retained.rows.map((r) => r.period_end),
      ]),
    ].sort(),
  };
  const priceMarker = evidence.priceHold
    ? {
        ...marker,
        dataset: "dividend-adjusted-history",
        source: "fmp/stable/historical-price-eod/dividend-adjusted",
        evidenceSource: q.source,
        rule: "unresolved_profile_identity_price_hold",
        dates: [],
        retrievalStatus: "not-retrieved-held",
        minimumAdditionalRequests: 3,
        skippedEndpoints: [
          "price-window-0",
          "price-window-1",
          "price-window-2",
        ],
      }
    : null;
  const scopeKey = outer.scope + ":quarantine:fundamentals:" + q.symbol,
    canonical = "fundamental-dataset-quarantine-v1:" + q.symbol;
  const keys = [
    scopeKey,
    canonical,
    ...(priceMarker ? [outer.scope + ":quarantine:" + q.symbol] : []),
  ];
  const payload = JSON.stringify(marker);
  const statements = [
    query(
      db,
      `INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at)
 SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=? AND scope=? AND manifest_hash=? AND seq=? AND state='running' AND lease_token=? AND lease_until>? AND consumed=(SELECT count(*) FROM ingestion_attempts WHERE job_id=?) AND consumed<=attempt_ceiling)
 AND NOT EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND state IN('reserved','uncertain'))
 AND EXISTS(SELECT 1 FROM ingestion_attempts WHERE job_id=? AND request_key=? AND ordinal=? AND state='checked' AND http=200 AND receipt=?)
 AND (SELECT count(*) FROM fundamental_statements WHERE symbol=?)=?
 AND NOT EXISTS(SELECT 1 FROM fundamental_results WHERE symbol=?)
 AND EXISTS(SELECT 1 FROM fundamental_ingestion WHERE symbol=? AND cursor=? AND completed_at IS NULL AND lease_until=0)
 AND (?=0 AND NOT EXISTS(SELECT 1 FROM fundamental_companies WHERE symbol=?) OR ?>0 AND EXISTS(SELECT 1 FROM fundamental_companies WHERE symbol=? AND cik=?))
 AND NOT EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key IN (${keys.map(() => "?").join(",")}))
 AND (?=0 OR NOT EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=?))`,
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
      retained.count,
      q.symbol,
      q.symbol,
      stage,
      stage,
      q.symbol,
      stage,
      q.symbol,
      q.companyId,
      ...keys,
      priceMarker ? 1 : 0,
      returnHistoryKey(q.symbol, "total"),
    ),
  ];
  for (const [key, data] of [
    [scopeKey, marker],
    [canonical, marker],
    ...(priceMarker
      ? [[outer.scope + ":quarantine:" + q.symbol, priceMarker]]
      : []),
  ])
    statements.push(
      query(
        db,
        "INSERT OR IGNORE INTO market_history_cache(cache_key,payload,fetched_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key=? AND payload=?)",
        key,
        JSON.stringify(data),
        now,
        decisionId,
        payload,
      ),
    );
  await db.batch(statements);
  for (const key of keys) {
    const saved = await query(
      db,
      "SELECT payload FROM market_history_cache WHERE cache_key=?",
      key,
    ).first();
    if (!saved || JSON.parse(saved.payload).decisionId !== decisionId)
      throw Error("Quarantine checkpoint changed; global review required");
  }
  return { ...marker, linkedPriceQuarantine: priceMarker };
}
