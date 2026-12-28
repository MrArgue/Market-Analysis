import { currentFinancialStatements } from "./current-financial-reader.js";
import { normalizedCompanyId } from "./company-identity-audit.js";
import { readFundamentalQuarantine } from "./fundamental-quarantine.js";
import { researchIdentityBridges } from "./fundamental-study-identities.js";
import { adjustedBasis, returnHistoryKey } from "./fundamental-return-basis.js";
import { maintenanceStatus } from "./maintenance-runtime.js";
import { readMonitorRun } from "./monitor-budget.js";
import { unpackHistory } from "./monitor-data.js";
import { validateKnownListingHistory } from "./price-quarantine.js";
import { reviewedEarnings } from "./stock-report-math.js";
import { sectorEtfs } from "./sectors.js";
import { normalize, validDate } from "./technical.js";

export const financialFields = Object.freeze({
  income: [
    "revenue",
    "netIncome",
    "eps",
    "epsDiluted",
    "epsdiluted",
    "weightedAverageShsOut",
    "weightedAverageShsOutDil",
    "grossProfit",
    "operatingIncome",
    "incomeBeforeTax",
    "costOfRevenue",
    "operatingExpenses",
  ],
  balance: [
    "cashAndCashEquivalents",
    "totalAssets",
    "totalLiabilities",
    "totalDebt",
    "totalStockholdersEquity",
    "inventory",
    "netReceivables",
    "totalCurrentAssets",
    "totalCurrentLiabilities",
    "goodwillAndIntangibleAssets",
    "longTermDebt",
  ],
  cash: [
    "operatingCashFlow",
    "capitalExpenditure",
    "freeCashFlow",
    "netCashProvidedByInvestingActivities",
    "netCashUsedForInvestingActivities",
    "netCashUsedForInvestingActivites",
    "netInvestingCashFlow",
    "netCashProvidedByFinancingActivities",
    "netCashUsedProvidedByFinancingActivities",
    "netFinancingCashFlow",
    "acquisitionsNet",
    "dividendsPaid",
    "netDividendsPaid",
    "commonDividendsPaid",
    "preferredDividendsPaid",
    "commonStockRepurchased",
    "netStockRepurchase",
  ],
  earnings: ["epsActual", "epsEstimated", "revenueActual", "revenueEstimated"],
  metrics: ["marketCap", "enterpriseValue", "peRatio", "priceToEarningsRatio"],
});

const baselineJobs = [
  "fundamental-milestone-250-queue-v1:job",
  "fundamental-milestone-500-queue-v1:job",
  "fundamental-milestone-full-queue-v1:job",
];

const referenceSymbols = new Set([
  "^GSPC",
  "SPY",
  ...Object.values(sectorEtfs),
]);

const row = (db, sql, ...params) =>
  db
    .prepare(sql)
    .bind(...params)
    .first();
const rows = async (db, sql, ...params) =>
  (
    await db
      .prepare(sql)
      .bind(...params)
      .all()
  ).results;

const text = (value, max = 120) =>
  typeof value === "string" && value.length <= max ? value : null;
const number = (value) => (Number.isFinite(value) ? value : null);
const date = (value) => (validDate(value) ? value : null);
const timestamp = (value) =>
  typeof value === "string" &&
  value.length <= 35 &&
  Number.isFinite(Date.parse(value))
    ? value
    : number(value);
const state = (value) =>
  [
    "queued",
    "running",
    "paused",
    "ready",
    "blocked",
    "cancelled",
    "configured",
    "migration-required",
    "unavailable",
    "failed",
    "complete",
  ].includes(value)
    ? value
    : null;
const currency = (value) => (/^[A-Z]{3}$/.test(value ?? "") ? value : null);
const inRange = (value, from, to) =>
  validDate(value) && value >= from && value <= to;

async function cache(db, key, maxBytes) {
  const saved = await row(
    db,
    `SELECT fetched_at,
    CASE WHEN length(CAST(payload AS BLOB)) <= ? THEN payload END AS payload
    FROM market_history_cache WHERE cache_key = ?`,
    maxBytes,
    key,
  );
  if (!saved) return null;
  if (saved.payload === null)
    throw new Error("Warehouse cache exceeds read limit");
  return {
    observedAt: timestamp(saved.fetched_at),
    data: JSON.parse(saved.payload),
  };
}

async function hasTable(db, name) {
  return !!(await row(
    db,
    "SELECT 1 AS present FROM sqlite_schema WHERE type = 'table' AND name = ?",
    name,
  ));
}

async function datasetHeld(db, symbol, dataset) {
  if (dataset === "financials" && (await readFundamentalQuarantine(db, symbol)))
    return true;
  if (
    dataset === "financials" &&
    (await row(
      db,
      `SELECT 1 AS held
    FROM market_history_cache WHERE cache_key IN (?, ?, ?) LIMIT 1`,
      ...baselineJobs.map((key) =>
        key.replace(/:job$/, ":quarantine:fundamentals:" + symbol),
      ),
    ))
  )
    return true;
  const retained = await row(
    db,
    `SELECT 1 AS held
    FROM market_history_cache c JOIN json_each(c.payload, '$.quarantines') q
    WHERE c.cache_key IN (?, ?, ?)
      AND json_extract(q.value, '$.symbol') = ?
      AND json_extract(q.value, '$.dataset') = ?
    LIMIT 1`,
    ...baselineJobs,
    symbol,
    {
      financials: "fundamental-statements",
      prices: "dividend-adjusted-history",
      profiles: "profile",
    }[dataset],
  );
  if (retained) return true;
  if (!(await hasTable(db, "maintenance_exceptions"))) return false;
  return !!(await row(
    db,
    `SELECT 1 AS held FROM maintenance_exceptions e
    WHERE e.symbol = ? AND e.dataset = ?
      AND NOT (e.dataset = 'financials' AND e.rule = 'identity_or_classification_review'
        AND json_extract(e.details, '$.endpoint') IS 'profile'
        AND json_type(e.details, '$.identityConflict') IS 'false')
      AND NOT EXISTS (SELECT 1 FROM maintenance_resolutions r
        WHERE r.exception_run = e.run_id AND r.unit_key = e.unit_key
          AND r.symbol = e.symbol AND r.dataset = e.dataset)
    LIMIT 1`,
    symbol,
    dataset,
  ));
}

async function profile(db, symbol) {
  const saved = await row(
    db,
    `SELECT cik, name, sector, industry, observed_at
    FROM fundamental_companies WHERE symbol = ?`,
    symbol,
  );
  return saved
    ? {
        issuer: normalizedCompanyId(saved.cik),
        name: text(saved.name, 200),
        sector: text(saved.sector),
        industry: text(saved.industry),
        observedAt: timestamp(saved.observed_at),
        source: "fundamental_companies",
      }
    : null;
}

async function financialIdentityConflict(db, symbol, issuer) {
  const identifiers = await rows(
    db,
    `SELECT DISTINCT
      json_extract(payload, '$.symbol') AS reported_symbol,
      json_extract(payload, '$.cik') AS reported_cik
    FROM fundamental_statements WHERE symbol = ?
    LIMIT 33`,
    symbol,
  );
  return (
    identifiers.length > 32 ||
    identifiers.some(
      ({ reported_symbol, reported_cik }) =>
        (reported_symbol && reported_symbol !== symbol) ||
        (normalizedCompanyId(reported_cik) &&
          normalizedCompanyId(reported_cik) !== issuer),
    )
  );
}

async function baselineRows(db, { symbol, kind, from, to, version }) {
  if (version === "current")
    return rows(
      db,
      `SELECT symbol, kind, fiscal_quarter, period_end,
    filing_date, accepted_at, earnings_date, available_date, observed_at, source, revision,
    CASE WHEN length(CAST(payload AS BLOB)) <= 16384 THEN payload END AS payload
    FROM fundamental_statements WHERE symbol = ? ORDER BY observed_at, revision LIMIT 1001`,
      symbol,
    );
  return rows(
    db,
    `SELECT kind, fiscal_quarter, period_end, filing_date,
    accepted_at, earnings_date, available_date, observed_at, source, revision,
    CASE WHEN length(CAST(payload AS BLOB)) <= 16384 THEN payload END AS payload
    FROM fundamental_statements
    WHERE symbol = ? AND kind = ? AND period_end BETWEEN ? AND ?
    ORDER BY fiscal_quarter, revision LIMIT 1001`,
    symbol,
    kind,
    from,
    to,
  );
}

function projectFinancialRows(records, kind) {
  return records.map((item) => {
    const payload =
      typeof item.payload === "string"
        ? JSON.parse(item.payload)
        : item.payload;
    return {
      fiscalQuarter: item.fiscal_quarter,
      periodEnd: date(item.period_end),
      period: ["FY", "Q1", "Q2", "Q3", "Q4"].includes(payload.period)
        ? payload.period
        : null,
      filingDate: date(item.filing_date),
      acceptedAt: timestamp(item.accepted_at),
      earningsDate: date(item.earnings_date),
      providerDate: date(payload.date),
      availableDate: date(item.available_date),
      observedAt: timestamp(item.observed_at),
      source: text(item.source),
      revision: text(item.revision, 160),
      reportedIssuer: normalizedCompanyId(payload.cik),
      reportedCik:
        typeof payload.cik === "number"
          ? number(payload.cik)
          : text(payload.cik, 32),
      currency: currency(payload.reportedCurrency),
      fields: Object.fromEntries(
        financialFields[kind].map((key) => [key, number(payload[key])]),
      ),
    };
  });
}

async function readProfileEvidence(db, symbol, issuer) {
  if (!(await hasTable(db, "ingestion_attempts"))) return null;
  // Visit the small job list first so D1 can use the receipt's (job_id, request_key)
  // primary key instead of scanning retained provider bodies.
  const evidence = await row(
    db,
    `SELECT finished_at,
    json_extract(receipt, '$[0].symbol') AS symbol,
    json_extract(receipt, '$[0].cik') AS cik,
    coalesce(json_extract(receipt, '$[0].exchangeShortName'), json_extract(receipt, '$[0].exchange')) AS exchange,
    json_extract(receipt, '$[0].isin') AS isin, json_extract(receipt, '$[0].cusip') AS cusip,
    json_extract(receipt, '$[0].figi') AS figi, json_extract(receipt, '$[0].country') AS country,
    json_extract(receipt, '$[0].marketCap') AS market_cap, json_extract(receipt, '$[0].beta') AS beta
    FROM ingestion_jobs j CROSS JOIN ingestion_attempts a
    WHERE a.job_id = j.id AND a.request_key = ? AND a.state = 'checked' AND a.http = 200 AND j.state = 'ready'
      AND json_array_length(a.receipt) = 1
    ORDER BY a.finished_at DESC, a.job_id DESC, a.ordinal DESC LIMIT 1`,
    "financial:" + symbol + ":profile",
  );
  if (!evidence) return null;
  const reportedIssuer = normalizedCompanyId(evidence.cik);
  const observedAt = timestamp(evidence.finished_at);
  const source = "fmp/stable/profile";
  if (evidence.symbol !== symbol || reportedIssuer !== issuer)
    return { state: "issuer-mismatch", source, reportedIssuer, observedAt };
  return {
    state: "matched",
    source,
    reportedIssuer,
    observedAt,
    exchange: text(evidence.exchange),
    isin: text(evidence.isin, 20),
    cusip: text(evidence.cusip, 20),
    figi: text(evidence.figi, 20),
    country: text(evidence.country, 8),
    marketCap: number(evidence.market_cap),
    beta: number(evidence.beta),
  };
}

async function readAdjusted(db, symbol, issuer, cutoff) {
  const cached = await cache(
    db,
    "stock-report:reviewed-earnings:v1:" + symbol,
    128 * 1024,
  );
  const value = reviewedEarnings(cached?.data, symbol, issuer, cutoff);
  return { value, observedAt: cached?.observedAt ?? null };
}

export async function readIdentity(db, { symbol, offset, limit }, cutoff) {
  const company = await profile(db, symbol);
  if (!company) return { state: "unavailable" };
  const history = await rows(
    db,
    `SELECT cik, first_observed_at
    FROM fundamental_ticker_history WHERE symbol = ? ORDER BY cik LIMIT ? OFFSET ?`,
    symbol,
    limit + 1,
    offset,
  );
  const bridge = researchIdentityBridges.find((item) => item.symbol === symbol);
  const profileHeld = await datasetHeld(db, symbol, "profiles");
  const [reviewed, listingEvidence] =
    !profileHeld && company.issuer
      ? await Promise.all([
          readAdjusted(db, symbol, company.issuer, cutoff),
          readProfileEvidence(db, symbol, company.issuer),
        ])
      : [];
  const value = reviewed?.value;
  const summary = value?.fundamentals;
  const summaryAsOf = date(summary?.asOf);
  return {
    state: profileHeld
      ? "quarantined"
      : company.issuer
        ? "available"
        : "issuer-unverified",
    profile: profileHeld ? { issuer: company.issuer } : company,
    listingEvidence: listingEvidence ?? null,
    issuerHistory: history.slice(0, limit).map((item) => ({
      reportedIssuer: normalizedCompanyId(item.cik),
      firstObservedAt: timestamp(item.first_observed_at),
      source: "fundamental_ticker_history",
    })),
    nextOffset: history.length > limit ? offset + limit : null,
    ...(bridge
      ? {
          documentedBridge: {
            reportedIssuers: bridge.ids,
            effective: bridge.effective,
            reference: bridge.reference,
            action: "review-required",
          },
        }
      : {}),
    ...(summaryAsOf && summaryAsOf <= cutoff
      ? {
          reviewedMarketStatistics: {
            asOf: summaryAsOf,
            currency: currency(summary.currency),
            marketCap: number(summary.marketCap),
            beta: number(summary.beta),
            dividendYield: number(summary.dividendYield),
            source: "reviewed-company-summary",
          },
        }
      : {}),
  };
}

async function readReviewedAdjusted(db, input, issuer, cutoff, coverage) {
  const { symbol, from, to, offset, limit } = input;
  const { value, observedAt } = await readAdjusted(db, symbol, issuer, cutoff);
  const adjusted = Object.entries(value.adjusted ?? {})
    .map(([quarter, eps]) => ({
      fiscalQuarter: Number(quarter),
      fiscalYear: Math.floor(Number(quarter) / 4),
      quarter: (Number(quarter) % 4) + 1,
      eps,
      availableDate: value.adjustedAvailability[quarter],
    }))
    .filter((item) => inRange(item.availableDate, from, to));
  const metadata = {
    state: value.evidence ? "available" : "unavailable",
    basis: value.evidence ? "reviewed-adjusted-diluted" : null,
    perShareBasis: value.evidence ? "current-listed-share" : null,
    source: "reviewed-earnings",
    currency: value.currency ?? null,
    observedAt,
  };
  if (coverage) {
    const dates = adjusted.map((item) => item.availableDate).sort();
    return {
      ...metadata,
      populatedPeriods: adjusted.length,
      firstAvailability: dates[0] ?? null,
      lastAvailability: dates.at(-1) ?? null,
    };
  }
  return {
    ...metadata,
    rows: adjusted.slice(offset, offset + limit),
    nextOffset: adjusted.length > offset + limit ? offset + limit : null,
  };
}

function summarizeFinancials(records, kind) {
  const dates = records
    .map((item) => item.periodEnd)
    .filter(Boolean)
    .sort();
  const observations = records
    .map((item) => item.observedAt)
    .filter((value) => typeof value === "string")
    .sort();
  return {
    revisions: records.length,
    fiscalPeriods: new Set(records.map((item) => item.fiscalQuarter)).size,
    firstPeriod: dates[0] ?? null,
    lastPeriod: dates.at(-1) ?? null,
    latestObservedAt: observations.at(-1) ?? null,
    missingAvailability: records.filter((item) => !item.availableDate).length,
    fields: financialFields[kind].map((field) => {
      const populated = records.filter((item) => item.fields[field] !== null);
      const fieldDates = populated
        .map((item) => item.periodEnd)
        .filter(Boolean)
        .sort();
      return {
        field,
        populatedRevisions: populated.length,
        populatedPeriods: new Set(populated.map((item) => item.fiscalQuarter))
          .size,
        positiveRevisions: populated.filter((item) => item.fields[field] > 0)
          .length,
        firstPeriod: fieldDates[0] ?? null,
        lastPeriod: fieldDates.at(-1) ?? null,
        sources: [
          ...new Set(populated.map((item) => item.source).filter(Boolean)),
        ].sort(),
      };
    }),
  };
}

export async function readFinancials(
  db,
  input,
  cutoff,
  coverage,
  readerConfig,
) {
  const { symbol, kind, offset, limit, from, to, version } = input;
  const company = await profile(db, symbol);
  if (!company?.issuer) return { state: "issuer-unverified" };
  if (await datasetHeld(db, symbol, "financials"))
    return { state: "quarantined" };
  if (await financialIdentityConflict(db, symbol, company.issuer))
    return { state: "issuer-mismatch" };
  if (kind === "reviewed-adjusted")
    return readReviewedAdjusted(db, input, company.issuer, cutoff, coverage);
  let saved = await baselineRows(db, input);
  if (saved.length > 1000 || saved.some((item) => item.payload === null))
    return { state: "range-too-large" };
  let source = "retained-baseline";
  let currentFallback;
  if (version === "current") {
    const current = await currentFinancialStatements({
      env: { DB: db, ...readerConfig },
      symbol,
      company: { cik: company.issuer },
      baseline: saved,
      cutoff,
      methodology: "warehouse-v1",
      maxObservations: 24,
    });
    if (current.source === "validated-maintenance") source = current.source;
    else currentFallback = current.reason;
    saved = current.rows
      .filter(
        (item) => item.kind === kind && inRange(item.period_end, from, to),
      )
      .sort(
        (a, b) =>
          a.fiscal_quarter - b.fiscal_quarter ||
          String(a.revision).localeCompare(String(b.revision)),
      );
  }
  const records = projectFinancialRows(saved, kind);
  const provenance = {
    source,
    ...(currentFallback ? { currentFallback } : {}),
  };
  if (coverage) {
    const freshness = (await hasTable(db, "maintenance_heads"))
      ? await row(
          db,
          `SELECT h.validated_at, v.first_observed, json_extract(v.payload, '$.lastFinancialPeriod') AS period
       FROM maintenance_heads h JOIN maintenance_versions v USING (symbol, dataset, version_hash)
       WHERE h.symbol = ? AND h.dataset = 'financials'`,
          symbol,
        )
      : null;
    return {
      state: "available",
      ...provenance,
      ...summarizeFinancials(records, kind),
      maintenanceHead: freshness
        ? {
            validatedAt: timestamp(freshness.validated_at),
            observedAt: timestamp(freshness.first_observed),
            lastFinancialPeriod: date(freshness.period),
          }
        : null,
    };
  }
  return {
    state: "available",
    ...provenance,
    ...(kind === "earnings"
      ? { epsBasis: "unverified-provider-earnings-event" }
      : {}),
    rows: records.slice(offset, offset + limit),
    nextOffset: records.length > offset + limit ? offset + limit : null,
  };
}

export async function readPrices(
  db,
  { symbol, from, to, offset, limit, basis },
) {
  const company = await profile(db, symbol);
  const reference = !company && referenceSymbols.has(symbol);
  if (!company?.issuer && !reference) return { state: "issuer-unverified" };
  if (await datasetHeld(db, symbol, "prices")) return { state: "quarantined" };
  if (symbol === "^GSPC" && basis === "total") return { state: "unavailable" };
  const saved = await cache(db, returnHistoryKey(symbol, basis), 1800000);
  if (!saved) return { state: "unavailable" };
  const { data, observedAt } = saved;
  if (
    reference
      ? data.identity != null
      : normalizedCompanyId(data.identity) !== company.issuer
  )
    return { state: "issuer-mismatch" };
  if (
    !validDate(data.until) ||
    (basis === "total" && data.basis !== adjustedBasis) ||
    !Array.isArray(data.rows) ||
    data.rows.length > 10000
  )
    return { state: "unverified-series" };
  if (!data.rows.length) return { state: "unavailable" };
  const observations = normalize(unpackHistory(data.rows), false, true);
  validateKnownListingHistory(symbol, observations);
  if (observations.at(-1).date > data.until)
    return { state: "unverified-series" };
  const selected = observations.filter((item) => inRange(item.date, from, to));
  return {
    state: "available",
    reportedIssuer: company?.issuer ?? null,
    instrumentType: reference ? "market-reference" : "company-security",
    source:
      basis === "total"
        ? "fmp/stable/historical-price-eod/dividend-adjusted"
        : "fmp/stable/historical-price-eod/full",
    adjustment:
      basis === "total" ? adjustedBasis : "retained-close-basis-unverified",
    observedAt,
    validatedThrough: data.until,
    observations: selected.length,
    firstDate: selected[0]?.date ?? null,
    lastDate: selected.at(-1)?.date ?? null,
    rows: selected.slice(offset, offset + limit),
    nextOffset: selected.length > offset + limit ? offset + limit : null,
  };
}

export async function readWarehouseStatus(db, maintenanceEnabled) {
  const [maintenance, monitor, historical, baseline] = await Promise.all([
    maintenanceStatus({ DB: db }, { executionEnabled: maintenanceEnabled }),
    readMonitorRun(db),
    (async () =>
      (await hasTable(db, "historical_ingestion_jobs"))
        ? rows(
            db,
            `SELECT state, count(*) AS jobs, max(checkpoint_at) AS checkpoint,
        sum(consumed) AS provider_attempts FROM historical_ingestion_jobs GROUP BY state`,
          )
        : null)(),
    row(
      db,
      `SELECT json_extract(payload, '$.state') AS state,
      json_extract(payload, '$.priceCutoff') AS cutoff, fetched_at
      FROM market_history_cache WHERE cache_key = ?`,
      baselineJobs[2],
    ),
  ]);
  return {
    maintenance: {
      state: state(maintenance.state),
      schedulesEnabled: maintenance.schedulesEnabled ?? false,
      manualOnly: maintenance.policy?.options?.manualOnly ?? null,
      jobs: (maintenance.jobs ?? []).map((job) => ({
        state: state(job.state),
        checkpoint: number(job.cursor),
        checkedAt: timestamp(job.last_checkpoint),
        initialUsed: number(job.initial_used),
        retryUsed: number(job.retry_used),
      })),
    },
    monitor: monitor
      ? {
          state: state(monitor.state),
          checkpoint: number(monitor.turn),
          session: date(monitor.session),
          initialUsed: number(monitor.normalUsed),
          fallbackUsed: number(monitor.fallbackUsed),
        }
      : null,
    historical:
      historical?.map((item) => ({
        state: state(item.state),
        jobs: item.jobs,
        lastCheckpoint: timestamp(item.checkpoint),
        providerAttempts: number(item.provider_attempts),
      })) ?? null,
    baseline: baseline
      ? {
          state: state(baseline.state),
          cutoff: date(baseline.cutoff),
          observedAt: timestamp(baseline.fetched_at),
        }
      : null,
  };
}
