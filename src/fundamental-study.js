import {
  modelSignals,
  dataQuality,
  modelComparisons,
  formObservations,
  studyPanel,
  studySpec,
  splitFor,
} from "./fundamental-study-math.js";
import { eligibleResearchPrices } from "./price-quarantine.js";
import { eligibleFundamentalCompanies } from "./fundamental-quarantine.js";
export function analyzeStock(company, prices, asOf) {
  if (!company.companyId) throw Error("Stable company identity required");
  const signals = modelSignals(company.statements, {
    financial: company.sector === "Financials",
  });
  const stock = { ...company, signals };
  return {
    symbol: company.symbol,
    name: company.name,
    sector: company.sector,
    companyId: company.companyId,
    signals,
    quality: {
      ...dataQuality(company.statements, signals),
      sector: company.sector,
      financialExcluded: company.sector === "Financials",
      identityBridge: company.bridge ?? null,
    },
    observations: formObservations(stock, prices, asOf),
  };
}
export function compactPanel(panel) {
  return JSON.parse(
    JSON.stringify(panel, (key, value) =>
      key === "panels" ? undefined : value,
    ),
  );
}
export function analyzeStudy(input, { includePanels = true } = {}) {
  input = {
    ...input,
    prices: eligibleResearchPrices(input),
    companies: eligibleFundamentalCompanies(input),
  };
  if (
    input.priceBasis !== "vendor-split-adjusted-price-only" &&
    input.priceBasis !== "verified-split-and-dividend-adjusted"
  )
    throw Error(
      "Consistent and explicitly identified stock/benchmark price basis required",
    );
  if (
    input.priceBasis === "verified-split-and-dividend-adjusted" &&
    Object.keys(input.prices).some(
      (symbol) => input.priceBasisBySymbol?.[symbol] !== input.priceBasis,
    )
  )
    throw Error("Verified per-series adjustment evidence required");
  if (
    input.priceBasisBySymbol &&
    Object.keys(input.prices).some(
      (symbol) => input.priceBasisBySymbol[symbol] !== input.priceBasis,
    )
  )
    throw Error("Mixed or unidentified price bases");
  if (
    new Set(input.companies.map((c) => c.companyId)).size !==
    input.companies.length
  )
    throw Error("Duplicate company share classes must not receive extra votes");
  const stocks = input.companies.map((c) =>
    analyzeStock(c, input.prices, input.asOf),
  );
  const observations = stocks.flatMap((s) => s.observations);
  const report = {
    spec: studySpec,
    asOf: input.asOf,
    priceBasis: input.priceBasis,
    provenance: input.provenance,
    priceQuarantines: input.priceQuarantines ?? [],
    fundamentalQuarantines: input.fundamentalQuarantines ?? [],
    coverage: stocks.map((s) => ({
      symbol: s.symbol,
      companyId: s.companyId,
      name: s.name,
      sector: s.sector,
      ...s.quality,
    })),
    comparison: modelComparisons(stocks),
    companyComparisons: Object.fromEntries(
      stocks.map((s) => [s.symbol, modelComparisons([s])]),
    ),
    limitations: studySpec.limitations,
    panels: [],
  };
  if (includePanels)
    for (const model of studySpec.models)
      for (const horizon of studySpec.horizons)
        for (const basis of ["absolute", "market", "sector"])
          for (const split of ["development", "holdout", "monitoring"])
            report.panels.push(
              compactPanel(
                studyPanel(observations, {
                  model: model.id,
                  horizon,
                  basis,
                  split,
                }),
              ),
            );
  return { report, observations, stocks };
}
export function observationsCsv(
  rows,
  {
    priceBasis = "vendor-split-adjusted-price-only",
    asOf = null,
    marketProxy = "^GSPC",
  } = {},
) {
  rows = rows.map((row) => {
    const definition = studySpec.models.find((m) => m.id === row.model);
    return {
      ...row,
      study: studySpec.id,
      methodology: studySpec.id + ":" + row.model,
      roicMethod: definition.roic,
      years: definition.years,
      cap: definition.cap ?? "uncapped",
      priceBasis,
      marketProxy,
      asOf,
      split: splitFor(row.formation),
      periodLabel: studySpec.periodLabels[splitFor(row.formation)] ?? "outside",
      returnUnits: "percent; excess in percentage points",
    };
  });
  const header = [
    "study",
    "methodology",
    "roicMethod",
    "years",
    "cap",
    "priceBasis",
    "marketProxy",
    "asOf",
    "split",
    "periodLabel",
    "returnUnits",
    "model",
    "symbol",
    "companyId",
    "sector",
    "sectorProxy",
    "formation",
    "periodEnd",
    "fiscalQuarter",
    "available",
    "eligibleSession",
    "score",
    "validComponents",
    "sign",
    "delta",
    "regime",
    "matched",
    "stale",
    ...["roic", "interest", "revenue", "cash", "margin"].flatMap((k) => [
      k + ".z",
      k + ".capped",
      k + ".flags",
    ]),
    ...["1", "3", "6", "12"].flatMap((h) =>
      ["entry", "exit", "absolute", "market", "sector", "reason"].map(
        (k) => h + "m." + k,
      ),
    ),
  ];
  const escape = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return [
    header.map(escape).join(","),
    ...rows.map((row) =>
      header
        .map((key) => {
          const [a, b] = key.split(".");
          if (/^\d+m$/.test(a)) return escape(row.returns[a.slice(0, -1)]?.[b]);
          if (b)
            return escape(
              Array.isArray(row.components[a]?.[b])
                ? row.components[a][b].join("|")
                : row.components[a]?.[b],
            );
          return escape(row[key]);
        })
        .join(","),
    ),
  ].join("\r\n");
}
