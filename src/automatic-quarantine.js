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
  if (
    quarantines.length + (candidate.datasetCost ?? 1) >
    Math.max(5, Math.ceil(target * 0.02))
  )
    return "Dataset exception ceiling reached; systemic review required";
  const recent = quarantines.filter(
    (q) =>
      q.jobId === jobId &&
      Number.isInteger(q.workCursor) &&
      q.workCursor >= cursor - 200,
  );
  if (new Set([...recent.map((q) => q.symbol), candidate.symbol]).size > 3)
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
export { commitDatasetQuarantine as commitAutomaticQuarantine } from "./dataset-rejection-policy.js";

// Protected status/export uses receipt metadata only, never original statements.
export function reconciliationRows(
  engine,
  receipts,
  pendingFailure = null,
  pendingMarker = null,
) {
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
    pendingMarker &&
    !exceptions.some(
      (q) =>
        q.symbol === pendingMarker.symbol &&
        q.dataset === pendingMarker.dataset,
    )
  )
    exceptions.push(pendingMarker);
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
      evidenceSource: q.evidenceSource ?? q.source,
      validationRule: q.rule,
      conflictingIdentifiers:
        q.reportedCompanyIds ?? [q.reportedCompanyId].filter(Boolean),
      dates: q.dates ?? [],
      validationDates: q.validationDates ?? q.dates ?? [],
      invalidRecordIndexes: q.invalidRecordIndexes ?? [],
      status: q.status,
      resolutionStatus: q.reconciliationStatus ?? "unresolved",
      sourceJob: q.jobId,
      checkedResponses: checked,
      otherReceiptStates: saved
        .filter((r) => r.state !== "checked")
        .map((r) => ({ key: r.request_key, state: r.state })),
      retrievedButQuarantined: checked.filter(
        (k) => q.endpoint === "profile" || !k.endsWith(":profile"),
      ),
      retrievalStatus:
        q.retrievalStatus ??
        (checked.length
          ? "retrieved-quarantined"
          : "not-retrieved-or-prior-evidence-unavailable"),
      retainedSourceCount: q.retainedSourceCount ?? 0,
      affectedObservationCount:
        q.affectedObservations ?? q.invalidObservations ?? null,
      datesAreSample: (q.invalidObservations ?? 0) > (q.dates?.length ?? 0),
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
