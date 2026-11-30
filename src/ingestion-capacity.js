// Planning arithmetic only. No job creation, database access or provider calls.
export function estimateIngestionCapacity(target, measured) {
  if (![250, 500, 1000].includes(target))
    throw Error("Unsupported planning milestone");
  const required = [
    "physicalBytes",
    "physicalGrowthBytes",
    "sourceGrowthBytes",
    "financialResponseBytes",
    "priceResponseBytes",
    "compactPriceBytes",
  ];
  if (required.some((k) => !Number.isFinite(measured[k]) || measured[k] <= 0))
    throw Error("Completed milestone measurements required");
  const additional = target - 100,
    providerAttempts = additional * 9,
    units = additional * 10 + target,
    steps = units + 2;
  return {
    target,
    additionalCompanies: additional,
    financialAttempts: additional * 6,
    adjustedPriceAttempts: additional * 3,
    providerAttempts,
    cumulativeAfterCompleted399: 399 + providerAttempts,
    logicalFinancialGrowthBytes: (additional * measured.sourceGrowthBytes) / 41,
    compactPriceGrowthBytes: (additional * measured.compactPriceBytes) / 51,
    decodedResponseBytes:
      additional *
      (measured.financialResponseBytes / 41 + measured.priceResponseBytes / 51),
    projectedPhysicalBytes: [
      measured.physicalBytes + additional * 2_000_000,
      measured.physicalBytes + additional * 3_000_000,
    ],
    naiveObservedPhysicalProjection:
      measured.physicalBytes + (additional * measured.physicalGrowthBytes) / 41,
    minimumRateOnlyMinutes: providerAttempts / 550,
    planningProviderMinutes: [providerAttempts / 60, providerAttempts / 20],
    engineUnitsIncludingCoverage: units,
    workflowDoSteps: steps,
    exceedsDefaultWorkflowSteps: steps > 10000,
    workflowStepsAtOverageUsd: (steps * 0.8) / 100000,
    workflowCpuAtOverageUsd: [
      (units * 100 * 0.02) / 1000000,
      (units * 1000 * 0.02) / 1000000,
    ],
    queueOperations: units * 3,
    queueAtOverageUsd: (units * 3 * 0.4) / 1000000,
    d1AddedStorageAtOverageUsdPerMonth: [
      additional * 0.002 * 0.75,
      additional * 0.003 * 0.75,
    ],
    assumedCpuMsPerUnit: [100, 1000],
    notice:
      "Forecast, not an approval or invoice. Shared allowances, D1 writes/reads, retries, refreshed cutoffs, valuation and additional source revisions are not included in these marginal orchestration prices.",
  };
}
