const stages = [
  "profile",
  "income-statement",
  "balance-sheet-statement",
  "cash-flow-statement",
  "key-metrics",
  "earnings",
];
export function ingestionSeriesCounts(engine, members) {
  const all = [
      ...new Set([
        ...(engine?.reusedPrices ?? []),
        ...(engine?.completedPrices ?? []),
      ]),
    ],
    symbols = new Set(members.map((c) => c.representative));
  const stocks = all.filter((s) => symbols.has(s)).length;
  return {
    validatedPriceHistories: all.length,
    validatedStockHistories: stocks,
    validatedReferenceHistories: all.length - stocks,
  };
}
export function validationFailure(engine, receipt = null) {
  if (engine?.state !== "paused") return null;
  const unit = engine.work?.[engine.cursor];
  if (
    !unit ||
    !["financial", "price"].includes(unit.type) ||
    typeof unit.symbol !== "string" ||
    !/^[-A-Z0-9.^]{1,20}$/.test(unit.symbol)
  )
    return null;
  const endpoint =
    unit.type === "financial"
      ? stages[unit.stage]
      : "historical-price-eod/dividend-adjusted";
  if (!endpoint) return null;
  const result = {
    symbol: unit.symbol,
    dataset:
      unit.type === "financial"
        ? "fundamental-statements"
        : "dividend-adjusted-history",
    source: "fmp/stable/" + endpoint,
    endpoint,
    stage: unit.type === "financial" ? unit.stage : unit.window,
    category: "validation_review_required",
    message:
      "Stored validation failed; inspect the saved dataset before authorizing recovery.",
    cursor: engine.cursor,
    engineSequence: engine.engineSequence,
    reviewRequired: true,
  };
  const match =
    /^Conflicting company identifiers for ([-A-Z0-9.^]{1,20}); expected ([0-9]{1,20}); reported ([0-9]{1,20}(?:,[0-9]{1,20})*)$/.exec(
      engine.validationError ?? engine.error ?? "",
    );
  if (match && match[1] === unit.symbol)
    Object.assign(result, {
      category: "security_identity_conflict",
      expectedCompanyId: match[2],
      reportedCompanyIds: match[3].split(","),
      message:
        "The saved source issuer does not match the frozen company identity. Filing review or an explicitly reviewed dataset quarantine is required.",
    });
  if (
    receipt &&
    ["checked", "reserved", "uncertain", "failed"].includes(receipt.state)
  )
    result.receipt = {
      state: receipt.state,
      ordinal: [1, 2].includes(receipt.ordinal) ? receipt.ordinal : null,
      http:
        Number.isInteger(receipt.http) &&
        receipt.http >= 100 &&
        receipt.http <= 599
          ? receipt.http
          : null,
      rows:
        Number.isSafeInteger(receipt.row_count) && receipt.row_count >= 0
          ? receipt.row_count
          : null,
    };
  return result;
}
export function failureRequestKey(engine) {
  const unit = engine?.work?.[engine?.cursor];
  if (!validationFailure(engine)) return null;
  return unit.type === "financial"
    ? "financial:" + unit.symbol + ":" + stages[unit.stage]
    : "price:" + unit.symbol + ":" + unit.window;
}
