import { validDate } from "./technical.js";
import { eligibleResearchPrices } from "./price-quarantine.js";
import { eligibleFundamentalCompanies } from "./fundamental-quarantine.js";
import {
  metricLibrary,
  statementIndex,
  metricSeries,
  factorLibraryVersion,
} from "./financial-metrics.js";
import {
  transformSeries,
  validateOperations,
  crossSectionalRanks,
} from "./factor-transformations.js";
import {
  monthlyFormations,
  returnOutcomes,
  studyPanel,
  pearson,
  spearman,
  mean,
} from "./fundamental-study-math.js";
import { sectorProxy } from "./monitor-math.js";
import { nextMarketSession } from "./market-session.js";
export function validateFactorConfig(config) {
  if (
    !config ||
    !Array.isArray(config.factors) ||
    !config.factors.length ||
    config.factors.length > 8
  )
    throw Error(
      "Provide one to eight declared factors; parameter grids are not supported",
    );
  if (
    Object.keys(config).some((k) => !["factors", "bins"].includes(k)) ||
    ![5, 10].includes(config.bins ?? 5)
  )
    throw Error("Invalid research configuration");
  const ids = new Set();
  for (const f of config.factors) {
    if (
      !/^[a-z][a-z0-9_-]{0,39}$/.test(f.id) ||
      ids.has(f.id) ||
      !Object.hasOwn(metricLibrary, f.metric) ||
      !["higher", "lower"].includes(f.direction ?? "higher") ||
      ![null, undefined, "universe", "sector"].includes(f.rank)
    )
      throw Error("Invalid or duplicate factor definition");
    if (
      Object.keys(f).some(
        (k) =>
          ![
            "id",
            "metric",
            "operations",
            "direction",
            "rank",
            "rankMinimum",
            "maxAgeDays",
          ].includes(k),
      ) ||
      (f.maxAgeDays !== undefined &&
        (!Number.isInteger(f.maxAgeDays) ||
          f.maxAgeDays < 1 ||
          f.maxAgeDays > 730)) ||
      (f.rankMinimum !== undefined &&
        (!Number.isInteger(f.rankMinimum) ||
          f.rankMinimum < 2 ||
          f.rankMinimum > 2000))
    )
      throw Error("Invalid factor settings");
    ids.add(f.id);
    validateOperations(f.operations ?? []);
  }
  return config;
}
export function factorSnapshot(statements, definition, cutoff) {
  const index = statementIndex(statements),
    history = transformSeries(
      metricSeries(index, definition.metric, cutoff),
      definition.operations ?? [],
    ),
    latest = history.at(-1);
  return {
    version: factorLibraryVersion,
    definition,
    cutoff,
    current: latest ?? null,
    history: history.map(({ inputs, ...r }) => r),
    limitations: [
      "First stored snapshots may contain later restatements",
      "Reported financial availability is not proof of original vintage",
    ],
  };
}
export function factorObservations(company, definition, prices, asOf) {
  const index = statementIndex(company.statements),
    market = prices["^GSPC"] ?? [],
    stock = prices[company.symbol] ?? [],
    proxy = sectorProxy(company.sector),
    sector = prices[proxy] ?? [],
    out = [];
  for (const formation of monthlyFormations(
    market.map((r) => r.date),
    asOf,
  )) {
    const returns = returnOutcomes(stock, sector, market, formation, asOf);
    let row = null;
    if (stock.some((r) => r.date === formation)) {
      const history = transformSeries(
        metricSeries(
          index,
          definition.metric,
          new Date(Date.parse(formation) - 86400000).toISOString().slice(0, 10),
        ),
        definition.operations ?? [],
      );
      row = history.at(-1);
    }
    const age = row?.periodEnd
      ? (Date.parse(formation) - Date.parse(row.periodEnd)) / 86400000
      : null;
    const score =
      Number.isFinite(row?.value) &&
      (!definition.maxAgeDays || age <= definition.maxAgeDays)
        ? row.value * (definition.direction === "lower" ? -1 : 1)
        : null;
    out.push({
      factor: definition.id,
      model: definition.id,
      symbol: company.symbol,
      companyId: company.companyId,
      sector: company.sector,
      sectorProxy: proxy,
      formation,
      periodEnd: row?.periodEnd ?? null,
      fiscalQuarter: row?.fiscalQuarter ?? null,
      available: row?.available ?? null,
      eligibleSession: row?.available ? nextMarketSession(row.available) : null,
      score,
      rawValue: row?.baseValue ?? null,
      transformedValue: row?.value ?? null,
      baseUnit: metricLibrary[definition.metric].unit,
      scoreUnit: row?.unit ?? null,
      transformationTrace: row?.trace ?? [],
      ageDays: age,
      flags: [
        ...(row?.flags ?? ["no_available_metric"]),
        ...(definition.maxAgeDays && age > definition.maxAgeDays
          ? ["stale_metric"]
          : []),
      ],
      returns,
      components: {},
      matched: false,
      regime: "unavailable",
    });
  }
  return out;
}
export function runFactorResearch(input, config) {
  validateFactorConfig(config);
  input = {
    ...input,
    prices: eligibleResearchPrices(input),
    companies: eligibleFundamentalCompanies(input),
  };
  if (
    !validDate(input.asOf) ||
    !Array.isArray(input.companies) ||
    input.companies.length > 2000 ||
    input.companies.some(
      (c) =>
        typeof c.companyId !== "string" ||
        !c.companyId ||
        !Array.isArray(c.statements),
    ) ||
    !input.prices ||
    !Array.isArray(input.prices["^GSPC"])
  )
    throw Error("Invalid prepared research input");
  if (
    ![
      "vendor-split-adjusted-price-only",
      "verified-split-and-dividend-adjusted",
    ].includes(input.priceBasis)
  )
    throw Error("Explicit consistent price basis required");
  if (
    input.priceBasis === "verified-split-and-dividend-adjusted" &&
    Object.keys(input.prices).some(
      (k) => input.priceBasisBySymbol?.[k] !== input.priceBasis,
    )
  )
    throw Error("Per-series adjustment metadata required");
  if (
    new Set(input.companies.map((c) => c.companyId)).size !==
    input.companies.length
  )
    throw Error("Duplicate company identities");
  const companies = input.companies.filter((c) => c.sector !== "Financials"),
    byFactor = {};
  for (const definition of config.factors) {
    let rows = companies.flatMap((c) =>
      factorObservations(c, definition, input.prices, input.asOf),
    );
    if (definition.rank)
      rows = crossSectionalRanks(rows, {
        sectorRelative: definition.rank === "sector",
        minimum: definition.rankMinimum ?? 5,
      });
    byFactor[definition.id] = rows;
  }
  const maps = Object.fromEntries(
    Object.entries(byFactor).map(([id, rows]) => [
      id,
      new Map(rows.map((r) => [r.companyId + ":" + r.formation, r])),
    ]),
  );
  const commonKeys = [...maps[config.factors[0].id].keys()].filter((k) =>
    config.factors.every((f) => Number.isFinite(maps[f.id].get(k)?.score)),
  );
  const commonSet = new Set(commonKeys);
  for (const rows of Object.values(byFactor))
    for (const row of rows)
      row.matched = commonSet.has(row.companyId + ":" + row.formation);
  const comparisons = [];
  for (let i = 0; i < config.factors.length; i++)
    for (let j = i + 1; j < config.factors.length; j++) {
      const a = config.factors[i].id,
        b = config.factors[j].id,
        keys = [...maps[a].keys()].filter(
          (k) =>
            Number.isFinite(maps[a].get(k).score) &&
            Number.isFinite(maps[b].get(k)?.score),
        ),
        x = keys.map((k) => maps[a].get(k).score),
        y = keys.map((k) => maps[b].get(k).score);
      comparisons.push({
        a,
        b,
        matchedCompanyDates: keys.length,
        pearson: pearson(x, y),
        spearman: spearman(x, y),
      });
    }
  const panels = [];
  for (const f of config.factors)
    for (const split of ["development", "holdout", "monitoring"])
      for (const horizon of [1, 3, 6, 12])
        for (const basis of ["absolute", "market", "sector"])
          for (const sample of ["specific", "common"])
            panels.push({
              factor: f.id,
              sample,
              ...studyPanel(byFactor[f.id], {
                model: f.id,
                horizon,
                basis,
                split,
                matched: sample === "common",
                bins: config.bins ?? 5,
                customFactor: true,
              }),
            });
  const pairwisePanels = [];
  for (const { a, b } of comparisons) {
    const aMap = maps[a],
      bMap = maps[b];
    for (const id of [a, b]) {
      const rows = byFactor[id].map((r) => ({
        ...r,
        matched:
          Number.isFinite(aMap.get(r.companyId + ":" + r.formation)?.score) &&
          Number.isFinite(bMap.get(r.companyId + ":" + r.formation)?.score),
      }));
      for (const split of ["development", "holdout", "monitoring"])
        for (const h of [1, 3, 6, 12])
          for (const basis of ["absolute", "market", "sector"])
            pairwisePanels.push({
              pair: [a, b],
              factor: id,
              ...studyPanel(rows, {
                model: id,
                horizon: h,
                basis,
                split,
                bins: config.bins ?? 5,
                customFactor: true,
              }),
            });
    }
  }
  const family =
    (2 * config.factors.length +
      config.factors.length * (config.factors.length - 1)) *
    4 *
    3 *
    3;
  function inferenceLabels(object) {
    if (!object || typeof object !== "object") return;
    if (object.bonferroniFamily) {
      object.pBonferroni = null;
      object.bonferroniFamily = null;
      object.method =
        "Descriptive marginal Newey-West HAC interval; custom factor protocol";
    }
    for (const value of Object.values(object))
      if (value && typeof value === "object") inferenceLabels(value);
  }
  for (const panel of [...panels, ...pairwisePanels]) {
    inferenceLabels(panel);
    delete panel.components;
    delete panel.regimes;
    for (const key of ["positiveMinusNegative", "topMinusBottom", "ic"]) {
      const inf = panel[key].inference;
      if (inf.eligible && Number.isFinite(inf.pApproximate)) {
        inf.pBonferroni = Math.min(1, inf.pApproximate * family);
        inf.bonferroniFamily = family;
        inf.method =
          "Bonferroni custom-factor family per period, including own/common/pairwise sign spreads, quantile spreads and IC; marginal HAC intervals";
      }
    }
  }
  const persistence = config.factors.map((f) => {
    const rows = byFactor[f.id].filter((r) => Number.isFinite(r.score)),
      firstByQuarter = new Map();
    for (const row of rows) {
      const key = row.companyId + ":" + row.fiscalQuarter;
      if (!firstByQuarter.has(key)) firstByQuarter.set(key, row);
    }
    const pairs = [];
    for (const row of firstByQuarter.values()) {
      const prior = firstByQuarter.get(
        row.companyId + ":" + (row.fiscalQuarter - 1),
      );
      if (prior) pairs.push([prior.score, row.score]);
    }
    return {
      factor: f.id,
      consecutiveQuarterPairs: pairs.length,
      lagOneCorrelation: pearson(
        pairs.map((p) => p[0]),
        pairs.map((p) => p[1]),
      ),
      signPersistence: mean(
        pairs.map((p) => Number(Math.sign(p[0]) === Math.sign(p[1]))),
      ),
    };
  });
  return {
    version: factorLibraryVersion,
    config,
    inferenceFamilyPerPeriod: family,
    persistence,
    unpricedCompanies: companies
      .filter((c) => !input.prices[c.symbol]?.length)
      .map((c) => c.symbol),
    asOf: input.asOf,
    priceBasis: input.priceBasis,
    priceQuarantines: input.priceQuarantines ?? [],
    fundamentalQuarantines: input.fundamentalQuarantines ?? [],
    marketProxy: input.marketProxy ?? "^GSPC",
    companies: companies.length,
    excludedCompanies: input.companies
      .filter((c) => c.sector === "Financials")
      .map((c) => ({
        symbol: c.symbol,
        reason: "financial_sector_requires_separate_metrics",
      })),
    observations: byFactor,
    comparisons,
    commonCompanyDates: commonKeys.length,
    panels,
    pairwisePanels,
    limitations: [
      "Exploratory periods previously examined",
      "Current membership/sector survivorship bias",
      "Potential statement restatement bias",
      "No metric or parameter winner selected",
      "Standalone factors are not validated portfolio strategies",
    ],
  };
}
