import {
  milestone100Spec as spec,
  milestone100Members as members,
  milestone100Assets as assets,
} from "./fundamental-expansion-manifest.js";
import { fundamentalOperator } from "./fundamental-data.js";
import { cacheStore } from "./fundamental-study-data.js";
import { returnHistoryKey, adjustedBasis } from "./fundamental-return-basis.js";
import { researchIdentity } from "./fundamental-study-identities.js";
import { normalizedCompanyId } from "./company-identity-audit.js";
import {
  expansionCoverage,
  summarizeExpansionCoverage,
} from "./fundamental-expansion-coverage.js";
import { validDate } from "./technical.js";
import {
  PriceDatasetIssue,
  validateAdjustedRows,
  validateKnownListingHistory,
} from "./price-quarantine.js";
import { reviewedFundamentalIssue } from "./fundamental-quarantine.js";
import { isolationStop } from "./automatic-quarantine.js";
import {
  classifyFinancialDataset,
  unchangedQuarantinedSources,
} from "./dataset-rejection-policy.js";
export function createExpansionOperator(
  { spec, members, assets },
  runtime = {},
) {
  const prefix = spec.id + ":",
    stages = [
      "profile",
      "income-statement",
      "balance-sheet-statement",
      "cash-flow-statement",
      "key-metrics",
      "earnings",
    ];
  const allow = Object.fromEntries(
    members.map((m) => [m.representative, m.representative]),
  );
  class Pause extends Error {
    constructor(message, status = 409) {
      super(message);
      this.status = status;
    }
  }
  function companyFor(symbol) {
    return members.find((m) => m.representative === symbol);
  }
  function checkedIdentity(symbol, ...ids) {
    const c = companyFor(symbol);
    if (!c) return null;
    if (ids.some((id) => !normalizedCompanyId(id)))
      throw new Pause("Missing stable company identity for " + symbol);
    try {
      return researchIdentity(symbol, [c.companyId, ...ids]).companyId;
    } catch {
      throw new Pause(
        "Conflicting company identifiers for " +
          symbol +
          "; expected " +
          c.companyId +
          "; reported " +
          ids.map(normalizedCompanyId).join(","),
      );
    }
  }
  function healthyHistory(data, symbol) {
    if (
      !data ||
      data.basis !== adjustedBasis ||
      !validDate(data.until) ||
      data.until < spec.priceCutoff ||
      !Array.isArray(data.rows) ||
      !data.rows.length
    )
      return false;
    try {
      if (companyFor(symbol)) checkedIdentity(symbol, data.identity);
    } catch {
      return false;
    }
    return (
      data.rows.some((r) => r[0] <= spec.priceCutoff) &&
      new Set(data.rows.map((r) => r[0])).size === data.rows.length &&
      data.rows.every(
        (r) =>
          Array.isArray(r) &&
          validDate(r[0]) &&
          r[0] <= data.until &&
          r.slice(1, 5).every((v) => Number.isFinite(v) && v > 0) &&
          r[2] >= Math.max(r[1], r[3], r[4]) &&
          r[3] <= Math.min(r[1], r[4]),
      )
    );
  }
  const pack = (value, status = 200) =>
    Response.json(
      value.job
        ? {
            ...value,
            job: {
              ...value.job,
              work: undefined,
              recoveryBookmark: undefined,
              workUnits: value.job.work?.length ?? 0,
              sourceReadyCompanies:
                value.job.reusedCompanies.length +
                value.job.completedCompanies.filter(
                  (s) => !value.job.reusedCompanies.includes(s),
                ).length,
            },
          }
        : value,
      {
        status,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  async function size(db) {
    const r = await db.prepare("SELECT 1 AS ok").run();
    const n = r.meta?.size_after;
    if (!Number.isFinite(n) || n <= 0)
      throw new Pause(
        "Database size metadata unavailable; verify storage before ingestion",
        503,
      );
    if (n > spec.maxDatabaseBytes)
      throw new Pause(
        "Database exceeds the reviewed storage stop threshold",
        507,
      );
    return n;
  }
  async function operator(env, input, fetchImpl = fetch, clock = Date.now) {
    if (!env.DB?.prepare) return pack({ error: "Storage unavailable" }, 503);
    const db = env.DB,
      store = cacheStore(db),
      now = clock(),
      jobKey = prefix + "job";
    if (input.action === "coverage") {
      if (!companyFor(input.symbol))
        return pack({ error: "Frozen milestone company required" }, 400);
      return pack({
        symbol: input.symbol,
        coverage:
          (await store.read(prefix + "coverage:" + input.symbol))?.data ?? null,
        providerRequests: 0,
      });
    }
    if (input.action === "coverage-summary")
      return pack({
        summary: (await store.read(prefix + "coverage-summary"))?.data ?? null,
        providerRequests: 0,
      });
    if (input.action === "status") {
      const job = (await store.read(jobKey))?.data;
      const meter = await db.prepare("SELECT 1 AS ok").run();
      return pack({
        spec,
        job: job ?? null,
        databaseBytes: meter.meta?.size_after ?? null,
        storageEligible:
          Number.isFinite(meter.meta?.size_after) &&
          meter.meta.size_after > 0 &&
          meter.meta.size_after <= spec.maxDatabaseBytes,
        attempts: runtime.attempts
          ? await runtime.attempts()
          : Number((await store.read(prefix + "attempts"))?.data ?? 0),
      });
    }
    if (
      input.confirm !== true ||
      !["start", "step", "retry"].includes(input.action) ||
      Object.keys(input).some(
        (k) => !["confirm", "action", "id", "recoveryBookmark"].includes(k),
      )
    )
      return pack({ error: "Explicit fixed-milestone action required" }, 400);
    if (!env.FMP_API_KEY) return pack({ error: "Provider unavailable" }, 503);
    const manifestBytes = new TextEncoder().encode(
      JSON.stringify({ members, spec, assets }),
    );
    const manifestHash = [
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", manifestBytes)),
    ]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const token = crypto.randomUUID(),
      leaseKey = prefix + "lease";
    let leased = false,
      job,
      calls = 0;
    try {
      const lock = await db
        .prepare(
          "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at WHERE market_history_cache.fetched_at<=? RETURNING cache_key",
        )
        .bind(leaseKey, token, now + 120000, now)
        .first();
      if (!lock)
        return pack({ error: "Another milestone step is active" }, 409);
      leased = true;
      job = (await store.read(jobKey))?.data;
      const dbBytes = await size(db);
      if (input.action === "start" && runtime.boundedPreflight) {
        return await prepareBounded();
      }
      if (input.action === "start") {
        if (job) return pack({ job, calls: 0 });
        if (
          typeof input.recoveryBookmark !== "string" ||
          !/^[-a-zA-Z0-9_: .]{10,160}$/.test(input.recoveryBookmark)
        )
          throw new Pause(
            "Capture a D1 Time Travel bookmark before starting",
            400,
          );
        const financial = [],
          reusedCompanies = [],
          quality = [];
        for (const c of members) {
          const p = await db
            .prepare(
              "SELECT cik,sector FROM fundamental_companies WHERE symbol=?",
            )
            .bind(c.representative)
            .first();
          const i = await db
            .prepare(
              "SELECT cursor,completed_at FROM fundamental_ingestion WHERE symbol=?",
            )
            .bind(c.representative)
            .first();
          if (p) {
            checkedIdentity(c.representative, p.cik);
            if (p.sector !== c.sector)
              quality.push({
                symbol: c.representative,
                flag: "provider_vs_issuer_sector",
                providerSector: p.sector,
                issuerSector: c.sector,
              });
          }
          if (i?.completed_at && i.cursor === 0) {
            const records = await db
              .prepare(
                "SELECT count(DISTINCT kind) n FROM fundamental_statements WHERE symbol=? AND kind IN ('income','balance','cash','metrics')",
              )
              .bind(c.representative)
              .first();
            if (records?.n !== 4)
              throw new Pause(
                "Completed source is incomplete; review before reuse: " +
                  c.representative,
              );
            reusedCompanies.push(c.representative);
          } else
            for (let k = 0; k < 7; k++)
              financial.push({ type: "financial", symbol: c.representative });
        }
        const prices = [],
          reusedPrices = [];
        for (const symbol of assets) {
          const existing = (await store.read(returnHistoryKey(symbol, "total")))
            ?.data;
          if (existing) {
            if (!healthyHistory(existing, symbol))
              throw new Pause(
                "Existing adjusted history needs review; it will not be overwritten: " +
                  symbol,
              );
            reusedPrices.push(symbol);
          } else {
            const base = (
              await store.read(
                "monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol),
              )
            )?.data;
            if (!base?.rows?.length || base.until < spec.priceCutoff)
              throw new Pause(
                "Cached price calendar unavailable for " + symbol,
              );
            if (companyFor(symbol)) checkedIdentity(symbol, base.identity);
            for (let window = 0; window < 3; window++)
              prices.push({ type: "price", symbol, window });
          }
        }
        const projected = (financial.length / 7) * 6 + prices.length;
        if (projected > spec.providerCeiling)
          throw new Pause(
            "Required requests exceed the authorized 399-attempt budget",
          );
        const baseline = await db
          .prepare(
            "SELECT count(*) sourceRows,sum(length(CAST(payload AS BLOB))) sourceBytes FROM fundamental_statements",
          )
          .bind()
          .first();
        job = {
          id: crypto.randomUUID(),
          version: spec.id,
          manifestHash,
          state: "loading",
          cursor: 0,
          work: [...financial, ...prices],
          reusedCompanies,
          reusedPrices,
          completedCompanies: [],
          completedPrices: [],
          coverageCursor: 0,
          quality,
          baseline: { ...baseline, databaseBytes: dbBytes },
          databaseBytes: dbBytes,
          startedAt: new Date(now).toISOString(),
          recoveryBookmark: input.recoveryBookmark,
          projectedProviderAttempts: projected,
          priceCutoff: spec.priceCutoff,
          attemptCeiling: 399,
        };
        await store.write(jobKey, job);
        return pack({ job, calls: 0 });
      }
      if (!job || input.id !== job.id)
        throw new Pause("Saved milestone ID changed");
      if (job.version !== spec.id || job.manifestHash !== manifestHash)
        throw new Pause("Frozen milestone version changed");
      if (job.state === "ready") return pack({ job, calls: 0 });
      if (job.state === "paused" && input.action !== "retry")
        return pack(
          {
            job,
            calls: 0,
            error: "Inspect the recorded error before an explicit retry",
          },
          409,
        );
      if (input.action === "retry") {
        job.state = "loading";
        delete job.error;
        delete job.validationError;
      }
      if (runtime.guard) await runtime.guard("work");
      const unit = job.work[job.cursor];
      if (!unit) {
        if (job.coverageCursor < spec.target) {
          const c = members[job.coverageCursor],
            r = await db
              .prepare(
                "SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at,revision",
              )
              .bind(c.representative)
              .all();
          const coverage = expansionCoverage(
            (job.quarantines ?? []).some(
              (q) =>
                q.symbol === c.representative &&
                q.dataset === "fundamental-statements",
            )
              ? []
              : r.results,
            c,
            new Date(now).toISOString().slice(0, 10),
          );
          coverage.datasetExceptions = (job.quarantines ?? []).filter(
            (q) => q.symbol === c.representative,
          );
          await store.write(prefix + "coverage:" + c.representative, coverage);
          job.coverageCursor++;
        }
        if (job.coverageCursor === spec.target) {
          const reports = [];
          // Bounded SQL groups preserve member order and exact partition checks.
          // One query per company would exceed D1's invocation allowance at 1,011.
          for (let i = 0; i < members.length; i += 25) {
            const keys = members
              .slice(i, i + 25)
              .map((c) => prefix + "coverage:" + c.representative);
            const rows = await db
              .prepare(
                "SELECT cache_key,payload FROM market_history_cache WHERE cache_key IN (" +
                  keys.map(() => "?").join(",") +
                  ")",
              )
              .bind(...keys)
              .all();
            const found = new Map(
              rows.results.map((r) => [r.cache_key, JSON.parse(r.payload)]),
            );
            for (const key of keys) {
              const r = found.get(key);
              if (!r)
                throw new Pause(
                  "Coverage partition missing; resume before publishing",
                );
              reports.push(r);
            }
          }
          await store.write(
            prefix + "coverage-summary",
            summarizeExpansionCoverage(reports),
          );
          job.state = "ready";
          job.finishedAt = new Date(now).toISOString();
          const totals = await db
            .prepare(
              "SELECT count(*) sourceRows,sum(length(CAST(payload AS BLOB))) sourceBytes FROM fundamental_statements",
            )
            .bind()
            .first();
          job.final = { ...totals, databaseBytes: await size(db) };
        }
      } else if (
        unit.type === "financial" &&
        runtime.datasetQuarantine &&
        (await store.read(prefix + "quarantine:fundamentals:" + unit.symbol))
          ?.data
      ) {
        const q = (
          await store.read(prefix + "quarantine:fundamentals:" + unit.symbol)
        ).data;
        const sources = await db
          .prepare(
            "SELECT count(*) n FROM fundamental_statements WHERE symbol=?",
          )
          .bind(unit.symbol)
          .first();
        if (
          q.jobId !== job.id ||
          q.symbol !== unit.symbol ||
          q.companyId !== companyFor(unit.symbol)?.companyId ||
          q.dataset !== "fundamental-statements" ||
          q.status !== "quarantined" ||
          !(await unchangedQuarantinedSources(db, q))
        )
          throw new Pause(
            "Fundamental quarantine checkpoint or existing source conflict",
          );
        job.quarantines ??= [];
        if (
          !job.quarantines.some(
            (x) => x.symbol === q.symbol && x.dataset === q.dataset,
          )
        )
          job.quarantines.push(q);
        job.cursor++;
      } else if (unit.type === "financial") {
        const complete = await db
          .prepare(
            "SELECT cursor,completed_at FROM fundamental_ingestion WHERE symbol=?",
          )
          .bind(unit.symbol)
          .first();
        if (
          runtime.boundedPreflight &&
          !complete?.completed_at &&
          (complete?.cursor ?? 0) > unit.stage
        ) {
          // Publication may commit before the outer checkpoint. Replay this exact
          // stage as complete rather than executing the next provider stage.
          job.cursor++;
        } else if (complete?.completed_at && complete.cursor === 0) {
          if (!job.completedCompanies.includes(unit.symbol))
            job.completedCompanies.push(unit.symbol);
          job.cursor++;
        } else {
          if (
            runtime.boundedPreflight &&
            (complete?.cursor ?? 0) !== unit.stage
          )
            throw new Pause("Financial stage checkpoint conflict");
          let fundamentalIssue = null;
          const response = await fundamentalOperator(
            env,
            "/diagnostics/fundamentals/step",
            { symbol: unit.symbol },
            async (url, options) => {
              try {
                const u = new URL(url),
                  endpoint = u.pathname.split("/").at(-1);
                if (
                  u.origin !== "https://financialmodelingprep.com" ||
                  u.pathname !== "/stable/" + endpoint ||
                  !stages.includes(endpoint) ||
                  u.searchParams.get("symbol") !== unit.symbol
                )
                  throw new Pause("Unexpected provider request");
                const receipt = await requestUnit(
                  "financial:" + unit.symbol + ":" + endpoint,
                  { symbol: unit.symbol, endpoint },
                  url,
                  options,
                );
                const rows = receipt.rows;
                if (runtime.datasetQuarantine)
                  fundamentalIssue = reviewedFundamentalIssue(
                    unit.symbol,
                    endpoint,
                    companyFor(unit.symbol).companyId,
                    rows,
                  );
                if (
                  !fundamentalIssue &&
                  runtime.automaticDatasetQuarantine &&
                  unit.stage <= 5
                ) {
                  if (rows.length > 120)
                    throw new Pause(
                      "Oversized financial response; systemic review required",
                    );
                  fundamentalIssue = classifyFinancialDataset(
                    unit.symbol,
                    companyFor(unit.symbol).companyId,
                    endpoint,
                    rows,
                    new Date(clock()).toISOString().slice(0, 10),
                  );
                  if (fundamentalIssue) {
                    const reason = isolationStop(
                      job.quarantines ?? [],
                      { ...fundamentalIssue, symbol: unit.symbol },
                      job.id,
                      job.cursor,
                      spec.target,
                    );
                    if (reason) {
                      fundamentalIssue = null;
                      throw new Pause(reason);
                    }
                  }
                }
                if (fundamentalIssue)
                  throw new Pause(
                    "Reviewed fundamental dataset requires quarantine",
                  );
                let invalid = 0;
                if (endpoint === "profile") {
                  if (rows.length !== 1 || rows[0].symbol !== unit.symbol)
                    throw new Pause("Profile symbol mismatch");
                  checkedIdentity(unit.symbol, rows[0].cik);
                  const c = companyFor(unit.symbol);
                  if (rows[0].sector && rows[0].sector !== c.sector)
                    job.quality.push({
                      symbol: unit.symbol,
                      flag: "raw_provider_sector_differs_from_issuer",
                      providerSector: rows[0].sector,
                      issuerSector: c.sector,
                    });
                }
                for (const row of rows) {
                  if (row.symbol !== unit.symbol)
                    throw new Pause("Unexpected financial security symbol");
                  if (row.cik !== undefined && row.cik !== null) {
                    if (normalizedCompanyId(row.cik)) {
                      checkedIdentity(unit.symbol, row.cik);
                      const bridge = researchIdentity(unit.symbol, [
                        companyFor(unit.symbol).companyId,
                        row.cik,
                      ]).bridge;
                      if (
                        runtime.datasetQuarantine &&
                        bridge &&
                        !job.quality.some(
                          (q) =>
                            q.symbol === unit.symbol &&
                            q.flag === "filing_supported_identity_bridge",
                        )
                      )
                        job.quality.push({
                          symbol: unit.symbol,
                          source: "fmp/stable/" + endpoint,
                          flag: "filing_supported_identity_bridge",
                          severity: "resolved-identity",
                          status: "resolved-by-filings",
                          dates: [bridge.effective],
                          reference: bridge.reference,
                          resolution:
                            "Explicit predecessor/successor relationship verified; original source identifiers retained.",
                        });
                    } else invalid++;
                  }
                }
                if (invalid)
                  job.quality.push({
                    symbol: unit.symbol,
                    endpoint,
                    flag: "invalid_source_identifier_preserved",
                    rows: invalid,
                  });
                return Response.json(rows);
              } catch (error) {
                job.validationError =
                  error instanceof Pause
                    ? error.message
                    : "Provider or saved financial step interrupted";
                throw error;
              }
            },
            clock,
            allow,
          );
          const result = await response.json();
          if (!response.ok && fundamentalIssue) {
            const sources = await db
              .prepare(
                "SELECT count(*) n FROM fundamental_statements WHERE symbol=?",
              )
              .bind(unit.symbol)
              .first();
            if (sources.n !== 0 && !fundamentalIssue.automatic)
              throw new Pause(
                "Existing financial sources require global review before quarantine",
              );
            let q = {
              ...fundamentalIssue,
              jobId: job.id,
              symbol: unit.symbol,
              companyId: companyFor(unit.symbol).companyId,
              dataset: "fundamental-statements",
              status: "quarantined",
              severity: "dataset",
              source: "fmp/stable/" + stages[unit.stage],
              requestKey: "financial:" + unit.symbol + ":" + stages[unit.stage],
              recordedAt: new Date(clock()).toISOString(),
              workCursor: job.cursor,
            };
            if (runtime.guard) await runtime.guard("commit");
            if (fundamentalIssue.automatic) {
              if (!runtime.commitAutomaticQuarantine)
                throw new Pause(
                  "Automatic rejection unavailable; global review required",
                );
              q = await runtime.commitAutomaticQuarantine(q);
            } else
              await store.write(
                prefix + "quarantine:fundamentals:" + unit.symbol,
                q,
              );
            job.quarantines ??= [];
            const linked = q.linkedPriceQuarantine;
            delete q.linkedPriceQuarantine;
            job.quarantines.push(q);
            if (linked) job.quarantines.push(linked);
            job.cursor++;
          } else {
            if (!response.ok)
              throw new Pause(
                job.validationError ??
                  "Financial step failed for " +
                    unit.symbol +
                    "; review saved receipt/status before retry",
                response.status,
              );
            if (
              result.state === "ready" &&
              !job.completedCompanies.includes(unit.symbol)
            )
              job.completedCompanies.push(unit.symbol);
            job.cursor++;
          }
        }
      } else if (
        unit.type === "price" &&
        runtime.datasetQuarantine &&
        (await store.read(prefix + "quarantine:" + unit.symbol))?.data
      ) {
        const record = (await store.read(prefix + "quarantine:" + unit.symbol))
          .data;
        if (
          record.jobId !== job.id ||
          record.symbol !== unit.symbol ||
          record.companyId !== companyFor(unit.symbol)?.companyId ||
          record.status !== "quarantined" ||
          record.dataset !== "dividend-adjusted-history" ||
          (await store.read(returnHistoryKey(unit.symbol, "total")))?.data
        )
          throw new Pause(
            "Quarantine checkpoint or published dataset conflict",
          );
        job.quarantines ??= [];
        if (
          !job.quarantines.some(
            (q) => q.symbol === unit.symbol && q.dataset === record.dataset,
          )
        )
          job.quarantines.push(record);
        job.cursor++;
      } else {
        const { symbol, window } = unit,
          [from, to] = spec.windows[window],
          key = "price:" + symbol + ":" + window;
        try {
          const q = new URLSearchParams({
            symbol,
            from,
            to,
            apikey: env.FMP_API_KEY,
          });
          const receipt = await requestUnit(
            key,
            {
              symbol,
              endpoint: "historical-price-eod/dividend-adjusted",
              from,
              to,
            },
            "https://financialmodelingprep.com/stable/historical-price-eod/dividend-adjusted?" +
              q,
            { redirect: "manual", signal: AbortSignal.timeout(15000) },
          );
          const raw = receipt.rows,
            base = (
              await store.read(
                "monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol),
              )
            )?.data;
          if (!base?.rows) throw new Pause("Saved price calendar missing");
          if (companyFor(symbol)) checkedIdentity(symbol, base.identity);
          const market = (await store.read(returnHistoryKey("SPY", "total")))
            ?.data;
          if (!healthyHistory(market, "SPY"))
            throw new Pause("Frozen adjusted market calendar unavailable");
          if (raw.some((r) => !r || r.symbol !== symbol))
            throw new Pause("Unexpected adjusted security symbol");
          validateAdjustedRows(raw, from, to);
          if (runtime.datasetQuarantine)
            validateKnownListingHistory(
              symbol,
              raw,
              job.quarantines?.find(
                (q) =>
                  q.symbol === symbol && q.dataset === "fundamental-statements",
              )?.priceListingStart,
            );
          if (
            job.quarantines?.some(
              (q) => q.symbol === symbol && q.requireCurrentCalendarScope,
            )
          ) {
            const calendar = new Set(base.rows.map((r) => r[0]));
            const foreignDates = raw.filter((r) => !calendar.has(r.date));
            if (foreignDates.length)
              throw new PriceDatasetIssue(
                "identity_conflict_outside_saved_calendar",
                foreignDates.map((r) => r.date),
              );
          }
          const volumeWarnings = raw.filter(
            (r) => !Number.isFinite(r.volume) || r.volume < 0,
          );
          if (
            runtime.datasetQuarantine &&
            volumeWarnings.length &&
            !job.quality.some(
              (q) =>
                q.requestKey === key && q.flag === "invalid_volume_preserved",
            )
          )
            job.quality.push({
              symbol,
              source: "fmp/stable/historical-price-eod/dividend-adjusted",
              severity: "observation-warning",
              flag: "invalid_volume_preserved",
              requestKey: key,
              dates: volumeWarnings.slice(0, 20).map((r) => r.date),
              rows: volumeWarnings.length,
              resolution:
                "Original receipt retained; missing volume stays null. OHLC validation remains strict.",
            });
          const rows = raw
            .map((r) => {
              return [
                r.date,
                r.adjOpen,
                r.adjHigh,
                r.adjLow,
                r.adjClose,
                Number.isFinite(r.volume) && r.volume >= 0 ? r.volume : null,
              ];
            })
            .sort((a, b) => a[0].localeCompare(b[0]));
          const dates = new Set(rows.map((r) => r[0]));
          const seenDates = new Set(),
            duplicateDates = [];
          for (const row of rows) {
            if (seenDates.has(row[0])) duplicateDates.push(row[0]);
            seenDates.add(row[0]);
          }
          // A live monitor refresh advances its rolling start date. Validate the
          // frozen research windows against their shared adjusted SPY reference,
          // not that moving calendar, without changing any stored observations.
          const marketDates = new Set((market?.rows ?? []).map((r) => r[0]));
          if (
            dates.size !== rows.length ||
            rows.some((r) => !marketDates.has(r[0])) ||
            base.rows.some(
              (r) => r[0] >= from && r[0] <= to && !dates.has(r[0]),
            )
          )
            throw new PriceDatasetIssue(
              "adjusted_session_integrity",
              duplicateDates
                .concat(
                  rows.filter((r) => !marketDates.has(r[0])).map((r) => r[0]),
                )
                .concat(
                  base.rows
                    .filter(
                      (r) => r[0] >= from && r[0] <= to && !dates.has(r[0]),
                    )
                    .map((r) => r[0]),
                ),
            );
          await store.write(prefix + "window:" + symbol + ":" + window, {
            rowsCount: rows.length,
            identity: base.identity,
            receipt: receipt.attempt,
            from,
            to,
          });
          if (window === 2) {
            const merged = [];
            for (let i = 0; i < 3; i++) {
              const part = (
                await store.read(prefix + "window:" + symbol + ":" + i)
              )?.data;
              const original = runtime.readPriceReceipt
                ? await runtime.readPriceReceipt(symbol, i)
                : part &&
                  (await store.read(prefix + "attempt:" + part.receipt))?.data;
              if (
                original?.state !== "checked" ||
                !Array.isArray(original.rows)
              )
                throw new Pause("Saved price receipt unavailable");
              merged.push(
                ...original.rows.map((r) => [
                  r.date,
                  r.adjOpen,
                  r.adjHigh,
                  r.adjLow,
                  r.adjClose,
                  Number.isFinite(r.volume) && r.volume >= 0 ? r.volume : null,
                ]),
              );
            }
            merged.sort((a, b) => a[0].localeCompare(b[0]));
            if (!merged.length)
              throw new PriceDatasetIssue("empty_adjusted_history", []);
            const payload = {
              rows: merged,
              until: spec.priceCutoff,
              identity: base.identity,
              basis: adjustedBasis,
              source: "fmp/stable/historical-price-eod/dividend-adjusted",
              buildId: job.id,
              method:
                "Validated against cached trading dates; original missing volume remains null",
              first: merged[0][0],
            };
            const saved = await db
              .prepare(
                "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at WHERE json_extract(market_history_cache.payload,'$.buildId')=? RETURNING cache_key",
              )
              .bind(
                returnHistoryKey(symbol, "total"),
                JSON.stringify(payload),
                now,
                job.id,
              )
              .first();
            if (!saved) {
              const current = (
                await store.read(returnHistoryKey(symbol, "total"))
              )?.data;
              if (!healthyHistory(current, symbol))
                throw new Pause(
                  "Existing adjusted history changed; review before replacing",
                );
            }
            if (!job.completedPrices.includes(symbol))
              job.completedPrices.push(symbol);
          }
          job.cursor++;
        } catch (error) {
          if (
            !(error instanceof PriceDatasetIssue) ||
            !runtime.datasetQuarantine ||
            !companyFor(symbol)
          )
            throw error;
          job.quarantines ??= [];
          if (runtime.automaticDatasetQuarantine) {
            const reason = isolationStop(
              job.quarantines,
              { symbol },
              job.id,
              job.cursor,
              spec.target,
            );
            if (reason) throw new Pause(reason);
          } else if (
            job.quarantines.filter(
              (q) => q.dataset === "dividend-adjusted-history",
            ).length >= 3
          )
            throw new Pause(
              "Multiple price datasets failed; systemic review required",
            );
          if ((await store.read(returnHistoryKey(symbol, "total")))?.data)
            throw new Pause(
              "Existing validated history conflict; review before quarantine",
            );
          const record = {
            jobId: job.id,
            symbol,
            companyId: companyFor(symbol).companyId,
            source: "fmp/stable/historical-price-eod/dividend-adjusted",
            dataset: "dividend-adjusted-history",
            status: "quarantined",
            severity: "dataset",
            rule: error.rule,
            dates: error.dates,
            invalidObservations: error.count,
            requestKey: key,
            window,
            workCursor: job.cursor,
            reconciliationStatus: "unresolved",
            recordedAt: new Date(clock()).toISOString(),
            resolution:
              "Unresolved; excluded from forward-return research. Original receipts retained.",
          };
          if (runtime.guard) await runtime.guard("commit");
          await store.write(prefix + "quarantine:" + symbol, record);
          job.quarantines.push(record);
          job.cursor++;
        }
      }
      job.databaseBytes = await size(db);
      job.attempts = runtime.attempts
        ? await runtime.attempts()
        : Number((await store.read(prefix + "attempts"))?.data ?? 0);
      job.updatedAt = new Date(clock()).toISOString();
      if (runtime.guard) await runtime.guard("commit");
      if (runtime.boundedPreflight)
        job.engineSequence = (job.engineSequence ?? 0) + 1;
      await store.write(jobKey, job);
      return pack({ job, calls });
      async function prepareBounded() {
        if (runtime.guard) await runtime.guard("work");
        if (job && job.state !== "preparing") return pack({ job, calls: 0 });
        if (!job) {
          if (
            typeof input.recoveryBookmark !== "string" ||
            !/^[-a-zA-Z0-9_: .]{10,160}$/.test(input.recoveryBookmark)
          )
            throw new Pause(
              "Capture a D1 Time Travel bookmark before starting",
              400,
            );
          const baseline = await db
            .prepare(
              "SELECT count(*) sourceRows,sum(length(CAST(payload AS BLOB))) sourceBytes FROM fundamental_statements",
            )
            .first();
          job = {
            id: runtime.jobId,
            version: spec.id,
            manifestHash,
            state: "preparing",
            preflightPhase: "financial",
            preflightCursor: 0,
            engineSequence: 0,
            cursor: 0,
            coverageCursor: 0,
            work: [],
            reusedCompanies: [],
            reusedPrices: [],
            completedCompanies: [],
            completedPrices: [],
            quality: runtime.inheritedQuality ?? [],
            quarantines: runtime.inheritedQuarantines ?? [],
            baseline: { ...baseline, databaseBytes: dbBytes },
            startedAt: new Date(now).toISOString(),
            recoveryBookmark: input.recoveryBookmark,
            priceCutoff: spec.priceCutoff,
            attemptCeiling: spec.providerCeiling,
          };
        }
        if (job.manifestHash !== manifestHash || job.id !== runtime.jobId)
          throw new Pause("Frozen milestone changed");
        const items = job.preflightPhase === "financial" ? members : assets;
        const end = Math.min(items.length, job.preflightCursor + 25);
        for (; job.preflightCursor < end; job.preflightCursor++) {
          if (job.preflightPhase === "financial") {
            const c = items[job.preflightCursor],
              symbol = c.representative;
            const p = await db
              .prepare(
                "SELECT cik,sector FROM fundamental_companies WHERE symbol=?",
              )
              .bind(symbol)
              .first();
            const i = await db
              .prepare(
                "SELECT cursor,completed_at FROM fundamental_ingestion WHERE symbol=?",
              )
              .bind(symbol)
              .first();
            if (p) checkedIdentity(symbol, p.cik);
            if (
              (job.quarantines ?? []).some(
                (q) =>
                  q.symbol === symbol && q.dataset === "fundamental-statements",
              )
            ) {
              const existing = await db
                .prepare(
                  "SELECT 1 n FROM fundamental_statements WHERE symbol=? LIMIT 1",
                )
                .bind(symbol)
                .first();
              const retainedQ = job.quarantines.find(
                (q) =>
                  q.symbol === symbol && q.dataset === "fundamental-statements",
              );
              if (
                i?.completed_at ||
                (existing &&
                  !(await unchangedQuarantinedSources(db, retainedQ)))
              )
                throw new Pause(
                  "Inherited fundamental quarantine conflicts with accepted sources",
                );
              continue;
            }
            if (i?.completed_at && i.cursor === 0) {
              const r = await db
                .prepare(
                  "SELECT count(DISTINCT kind) n FROM fundamental_statements WHERE symbol=? AND kind IN ('income','balance','cash','metrics')",
                )
                .bind(symbol)
                .first();
              if (r?.n !== 4)
                throw new Pause(
                  "Completed source incomplete; review before reuse",
                );
              job.reusedCompanies.push(symbol);
            } else
              for (let k = 0; k < 7; k++)
                job.work.push({ type: "financial", symbol, stage: k });
          } else {
            const symbol = items[job.preflightCursor],
              existing = (await store.read(returnHistoryKey(symbol, "total")))
                ?.data;
            if (
              (job.quarantines ?? []).some(
                (q) =>
                  q.symbol === symbol &&
                  q.dataset === "dividend-adjusted-history",
              )
            ) {
              if (existing)
                throw new Pause(
                  "Inherited price quarantine conflicts with accepted history",
                );
              continue;
            }
            if (existing) {
              if (!healthyHistory(existing, symbol))
                throw new Pause(
                  "Existing adjusted history needs review; it will not be overwritten",
                );
              job.reusedPrices.push(symbol);
            } else {
              const base = (
                await store.read(
                  "monitor-v1:history:" + (symbol === "SPY" ? "^GSPC" : symbol),
                )
              )?.data;
              if (!base?.rows?.length || base.until < spec.priceCutoff)
                throw new Pause("Cached price calendar unavailable");
              if (companyFor(symbol)) checkedIdentity(symbol, base.identity);
              for (let window = 0; window < 3; window++)
                job.work.push({ type: "price", symbol, window });
            }
          }
        }
        if (end === items.length) {
          if (job.preflightPhase === "financial") {
            job.preflightPhase = "prices";
            job.preflightCursor = 0;
          } else {
            job.projectedProviderAttempts =
              (job.work.filter((u) => u.type === "financial").length / 7) * 6 +
              job.work.filter((u) => u.type === "price").length;
            if (spec.reuseThroughTarget) {
              const newSymbols = new Set(
                members
                  .slice(spec.reuseThroughTarget)
                  .map((c) => c.representative),
              );
              const unexpected = job.work.find(
                (u) => !newSymbols.has(u.symbol),
              );
              if (unexpected)
                throw new Pause(
                  "Previously completed dataset unavailable: " +
                    unexpected.symbol +
                    "; review before refetch",
                );
            }
            if (
              job.projectedProviderAttempts >
              (spec.initialAttemptCeiling ?? spec.providerCeiling)
            )
              throw new Pause(
                "Required requests exceed frozen provider budget",
              );
            job.state = "loading";
            // Finish each new company and its adjusted history before moving
            // on, so validation can stop after exactly three complete names.
            const rank = new Map(members.map((c, i) => [c.representative, i]));
            job.work.sort(
              (a, b) =>
                (rank.get(a.symbol) ?? members.length) -
                  (rank.get(b.symbol) ?? members.length) ||
                (a.type === "financial" ? 0 : 1) -
                  (b.type === "financial" ? 0 : 1) ||
                (a.stage ?? a.window) - (b.stage ?? b.window),
            );
          }
        }
        job.engineSequence++;
        job.databaseBytes = dbBytes;
        job.updatedAt = new Date(clock()).toISOString();
        if (runtime.guard) await runtime.guard("commit");
        await store.write(jobKey, job);
        return pack({ job, calls: 0 });
      }
      async function requestUnit(key, details, url, options) {
        if (runtime.requestUnit)
          return runtime.requestUnit(key, details, url, options);
        const prior = (await store.read(prefix + "unit:" + key))?.data;
        if (prior?.state === "checked") {
          const receipt = prior.rows
            ? prior
            : (await store.read(prior.receipt))?.data;
          if (receipt?.state !== "checked" || !Array.isArray(receipt.rows))
            throw new Pause("Saved receipt missing; review before retry");
          return receipt;
        }
        if (prior?.state === "reserved") {
          const receipt = (
            await store.read(prefix + "attempt:" + prior.attempt)
          )?.data;
          if (receipt?.state === "checked" && Array.isArray(receipt.rows))
            return receipt;
          throw new Pause(
            "Provider attempt outcome is uncertain; reconcile its receipt before retry",
          );
        }
        if (prior?.state === "failed" && input.action !== "retry")
          throw new Pause("Provider failure requires explicit reviewed retry");
        const hold = (await store.read("monitor-v1:provider-hold"))?.data;
        if (hold?.until > clock())
          throw new Pause("Shared provider hold active", 429);
        const t = clock();
        const rate = await db
          .prepare(
            "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
          )
          .bind("monitor-v1:provider-budget", t, t, t - 60000, t, t, t - 60000)
          .first();
        if (!rate) throw new Pause("Shared provider rate budget full", 429);
        const reserve = await db
          .prepare(
            "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,1,?) ON CONFLICT(cache_key) DO UPDATE SET payload=CAST(market_history_cache.payload AS INTEGER)+1,fetched_at=excluded.fetched_at WHERE json_type(market_history_cache.payload,'$')='integer' AND CAST(market_history_cache.payload AS INTEGER)>=0 AND CAST(market_history_cache.payload AS INTEGER)<? RETURNING payload",
          )
          .bind(prefix + "attempts", t, spec.providerCeiling)
          .first();
        if (!reserve)
          throw new Pause(
            "399-attempt ceiling exhausted; do not reset or expand",
            429,
          );
        const attempt = Number(reserve.payload),
          record = {
            ...details,
            attempt,
            unit: key,
            state: "reserved",
            at: new Date(t).toISOString(),
          };
        await store.write(prefix + "unit:" + key, record);
        await store.write(prefix + "attempt:" + attempt, record);
        calls++;
        try {
          const response = await fetchImpl(url, options);
          record.http = response.status;
          if (!response.ok) {
            await response.body?.cancel();
            if (response.status === 429)
              await store.write("monitor-v1:provider-hold", {
                until:
                  t +
                  Math.max(
                    60,
                    Math.min(
                      3600,
                      Number(response.headers.get("Retry-After")) || 60,
                    ),
                  ) *
                    1000,
              });
            throw new Pause("Provider status " + response.status, 502);
          }
          let text = "",
            bytes = 0;
          const reader = response.body.getReader(),
            decoder = new TextDecoder();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            if (bytes > 1700000) {
              await reader.cancel();
              throw new Pause(
                "Provider response exceeds bounded storage allowance",
                507,
              );
            }
            text += decoder.decode(value, { stream: true });
          }
          const rows = JSON.parse(text + decoder.decode());
          if (
            !Array.isArray(rows) ||
            rows.length > 3000 ||
            text.includes(env.FMP_API_KEY)
          )
            throw new Pause("Provider response shape invalid", 502);
          if (
            new TextEncoder().encode(JSON.stringify({ ...record, rows }))
              .length > 1500000
          )
            throw new Pause("Receipt exceeds safe row size", 507);
          Object.assign(record, {
            state: "checked",
            bytes,
            rows,
            elapsedMs: clock() - t,
          });
          if (new TextEncoder().encode(JSON.stringify(record)).length > 1800000)
            throw new Pause("Receipt exceeds safe row size", 507);
          await store.write(prefix + "attempt:" + attempt, record);
          await store.write(prefix + "unit:" + key, {
            ...record,
            rows: undefined,
            receipt: prefix + "attempt:" + attempt,
          });
          return record;
        } catch (error) {
          if (record.state === "checked")
            throw new Pause(
              "Provider response received; inspect saved receipt before retry",
              503,
            );
          const failure = {
            ...details,
            attempt,
            unit: key,
            state: "failed",
            http: record.http ?? null,
            reason:
              error instanceof Pause
                ? error.message
                : "Provider response interrupted",
            elapsedMs: clock() - t,
          };
          await store.write(prefix + "attempt:" + attempt, failure);
          await store.write(prefix + "unit:" + key, failure);
          throw new Pause(failure.reason, error.status ?? 502);
        }
      }
    } catch (error) {
      if (job && input.id === job.id) {
        job.state = "paused";
        job.error =
          error instanceof Pause
            ? error.message
            : "Step interrupted; inspect saved state and receipts";
        job.attempts = runtime.attempts
          ? await runtime.attempts()
          : Number((await store.read(prefix + "attempts"))?.data ?? 0);
        try {
          await store.write(jobKey, job);
        } catch {}
      }
      return pack(
        {
          error:
            error instanceof Pause
              ? error.message
              : "Milestone step interrupted; saved source data and receipts retained",
          job: job ?? null,
          calls,
        },
        error.status ?? 503,
      );
    } finally {
      if (leased)
        try {
          await db
            .prepare(
              "UPDATE market_history_cache SET fetched_at=0 WHERE cache_key=? AND payload=?",
            )
            .bind(leaseKey, token)
            .run();
        } catch {}
    }
  }

  return operator;
}
export const milestone100Operator = createExpansionOperator({
  spec,
  members,
  assets,
});
