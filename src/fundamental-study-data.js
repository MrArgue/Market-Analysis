import { returnHistoryKey, adjustedBasis } from "./fundamental-return-basis.js";
import {
  pilot,
  storedResearchCompanies,
  prepareStatements,
  fundamentalOperator,
} from "./fundamental-data.js";
import {
  analyzeStock,
  observationsCsv,
  compactPanel,
} from "./fundamental-study.js";
import {
  studySpec,
  studyPanel,
  modelComparisons,
} from "./fundamental-study-math.js";
import { researchIdentity } from "./fundamental-study-identities.js";
import { sectorProxy } from "./monitor-math.js";
import sample from "../docs/fundamental-sample-50.json" with { type: "json" };
const prefix = studySpec.id + ":",
  headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  },
  reply = (x, status = 200) => Response.json(x, { status, headers });
const universes = {
  pilot: Object.keys(pilot),
  sample50: sample.selected.map((s) => s.symbol),
};
export function cacheStore(db) {
  return {
    async read(key) {
      const row = await db
        .prepare(
          "SELECT payload,fetched_at FROM market_history_cache WHERE cache_key=?",
        )
        .bind(key)
        .first();
      return row
        ? { data: JSON.parse(row.payload), fetchedAt: row.fetched_at }
        : null;
    },
    async write(key, data) {
      const payload = JSON.stringify(data);
      if (new TextEncoder().encode(payload).length > 1600000)
        throw Error("Study partition too large");
      await db
        .prepare(
          "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at",
        )
        .bind(key, payload, Date.now())
        .run();
    },
  };
}
const tasks = studySpec.models.flatMap((m) =>
  studySpec.horizons.flatMap((h) =>
    ["absolute", "market", "sector"].flatMap((b) =>
      ["development", "holdout", "monitoring"].map((s) => ({
        model: m.id,
        horizon: h,
        basis: b,
        split: s,
      })),
    ),
  ),
);
const taskKey = (t) => [t.model, t.horizon, t.basis, t.split].join(":");
const unpack = (rows) =>
  rows.map((r) => ({
    date: r[0],
    open: r[1],
    high: r[2],
    low: r[3],
    close: r[4],
    volume: r[5],
  }));
export async function studyOperator(env, input) {
  const dataset = input.dataset ?? "pilot";
  if (input.priceMode && !["price", "total"].includes(input.priceMode))
    return reply({ error: "Invalid price mode" }, 400);
  if (input.priceMode === "total" && dataset !== "sample50")
    return reply(
      { error: "Adjusted return data is scoped to the frozen 50 sample" },
      400,
    );
  if (
    !Object.hasOwn(universes, dataset) ||
    !["start", "restart", "step"].includes(input.action)
  )
    return reply({ error: "Unknown study action" }, 400);
  if (!env.DB?.prepare) return reply({ error: "Storage unavailable" }, 503);
  const db = env.DB,
    store = cacheStore(db),
    jobKey = prefix + "job:" + dataset,
    leaseKey = prefix + "lease:" + dataset,
    now = Date.now(),
    token = crypto.randomUUID();
  let lease;
  try {
    lease = await db
      .prepare(
        "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at WHERE market_history_cache.fetched_at<=? RETURNING cache_key",
      )
      .bind(leaseKey, token, now + 120000, now)
      .first();
  } catch {
    return reply({ error: "Research storage unavailable" }, 503);
  }
  if (!lease) return reply({ state: "waiting", retryAfter: 2 }, 409);
  try {
    let job = (await store.read(jobKey))?.data;
    if (input.action === "start" || input.action === "restart") {
      if (input.action === "start" && job)
        return reply({
          ...job,
          state: job.phase === "done" ? "ready" : "loading",
          symbols: undefined,
          calls: 0,
        });
      const market = await store.read(
        returnHistoryKey("^GSPC", input.priceMode),
      );
      if (!market?.data.rows.length)
        return reply({ error: "Cached market prices unavailable" }, 409);
      const members = (
        await store.read(
          "monitor-v1:members:iwb:" + new Date(now).toISOString().slice(0, 7),
        )
      )?.data;
      if (!members?.members?.length)
        return reply(
          {
            error:
              "Current cached membership unavailable; do not trigger a provider refresh automatically",
          },
          409,
        );
      job = {
        id: crypto.randomUUID(),
        dataset,
        priceMode: input.priceMode ?? "price",
        phase: "stocks",
        cursor: 0,
        panelCursor: 0,
        symbols: universes[dataset],
        asOf: market.data.until,
        startedAt: new Date(now).toISOString(),
        members: members.members.filter((m) =>
          universes[dataset].includes(m.symbol),
        ),
        holdingsAsOf: members.holdingsAsOf,
        errors: [],
        priceSignatures: {},
      };
      for (const symbol of [
        ...new Set([
          ...job.symbols,
          "^GSPC",
          ...job.members.map((m) => sectorProxy(m.sector)).filter(Boolean),
        ]),
      ]) {
        const source = await store.read(
          returnHistoryKey(symbol, job.priceMode),
        );
        job.priceSignatures[symbol] = source?.fetchedAt ?? null;
      }
      await store.write(jobKey, job);
      return reply({
        state: "loading",
        phase: job.phase,
        done: 0,
        total: job.symbols.length + Math.ceil(tasks.length / 4) + 1,
        id: job.id,
        calls: 0,
      });
    }
    if (!job) return reply({ error: "Start the stored-data study first" }, 409);
    if (job.phase === "done")
      return reply({ state: "ready", id: job.id, calls: 0 });
    if (input.id !== job.id)
      return reply({ error: "Study checkpoint changed" }, 409);
    if (job.phase === "stocks") {
      const symbol = job.symbols[job.cursor],
        profile = await db
          .prepare("SELECT * FROM fundamental_companies WHERE symbol=?")
          .bind(symbol)
          .first(),
        member = job.members.find((m) => m.symbol === symbol),
        sector = member?.sector ?? profile?.sector,
        proxy = sectorProxy(sector);
      if (!profile || !proxy) {
        job.errors.push({
          symbol,
          reason: "Missing stored fundamentals or sector",
        });
        job.cursor++;
      } else {
        const identities = [
          profile.cik,
          member?.cik,
          ...(dataset === "sample50"
            ? [sample.selected.find((s) => s.symbol === symbol)?.companyId]
            : []),
        ];
        const prices = {};
        for (const ticker of [...new Set([symbol, proxy, "^GSPC"])]) {
          const cached = await store.read(
            returnHistoryKey(ticker, job.priceMode),
          );
          if (!cached || cached.fetchedAt !== job.priceSignatures[ticker])
            return reply(
              {
                error:
                  "A price cache changed during this study. Preserve the previous report; explicitly start a new build after reviewing the change.",
              },
              409,
            );
          if (job.priceMode === "total" && cached.data.basis !== adjustedBasis)
            return reply({ error: "Mixed adjustment bases rejected" }, 409);
          prices[ticker] = unpack(cached.data.rows).filter(
            (r) => r.date <= job.asOf,
          );
          if (ticker === symbol) identities.push(cached.data.identity);
        }
        let identity;
        try {
          identity = researchIdentity(symbol, identities);
        } catch {
          job.errors.push({ symbol, reason: "unresolved_company_identity" });
        }
        if (identity) {
          const raw = await db
              .prepare(
                "SELECT * FROM fundamental_statements WHERE symbol=? AND observed_at<=? ORDER BY observed_at,revision",
              )
              .bind(symbol, job.startedAt)
              .all(),
            company = {
              symbol,
              name: profile.name,
              sector,
              ...identity,
              statements: prepareStatements(raw.results),
            };
          const analysis = analyzeStock(company, prices, job.asOf);
          for (const model of studySpec.models)
            await store.write(prefix + job.id + ":" + symbol + ":" + model.id, {
              signals: analysis.signals[model.id],
              observations: analysis.observations.filter(
                (r) => r.model === model.id,
              ),
            });
          await store.write(
            prefix + job.id + ":" + symbol + ":quality",
            analysis.quality,
          );
          await store.write(prefix + job.id + ":" + symbol + ":scores", {
            symbol,
            companyId: identity.companyId,
            signals: Object.fromEntries(
              studySpec.models.map((m) => [
                m.id,
                analysis.signals[m.id].map((r) => ({
                  fiscalQuarter: r.fiscalQuarter,
                  score: r.score,
                })),
              ]),
            ),
          });
        }
        job.cursor++;
      }
      if (job.cursor >= job.symbols.length) job.phase = "panels";
    } else if (job.phase === "panels") {
      const buffers = new Map();
      for (
        let count = 0;
        count < 4 && job.panelCursor < tasks.length;
        count++
      ) {
        const task = tasks[job.panelCursor];
        if (!buffers.has(task.model)) {
          const rows = [];
          for (const symbol of job.symbols) {
            const part = (
              await store.read(
                prefix + job.id + ":" + symbol + ":" + task.model,
              )
            )?.data;
            if (part) rows.push(...part.observations);
          }
          buffers.set(task.model, rows);
        }
        await store.write(
          prefix + job.id + ":panel:" + taskKey(task),
          compactPanel(studyPanel(buffers.get(task.model), task)),
        );
        job.panelCursor++;
      }
      if (job.panelCursor === tasks.length) job.phase = "publish";
    } else if (job.phase === "publish") {
      const compact = [],
        coverage = [];
      for (const symbol of job.symbols) {
        const scores = (
            await store.read(prefix + job.id + ":" + symbol + ":scores")
          )?.data,
          quality = (
            await store.read(prefix + job.id + ":" + symbol + ":quality")
          )?.data;
        if (scores) compact.push(scores);
        if (quality) coverage.push({ symbol, ...quality });
      }
      const report = {
        state: "ready",
        id: job.id,
        dataset,
        symbols: job.symbols,
        asOf: job.asOf,
        preparedAt: new Date().toISOString(),
        provenance: {
          financialObservedThrough: job.startedAt,
          priceCacheSignatures: job.priceSignatures,
          sourceRevision: studySpec.revision,
        },
        spec: studySpec,
        priceBasis:
          job.priceMode === "total"
            ? adjustedBasis
            : "vendor-split-adjusted-price-only",
        marketProxy: job.priceMode === "total" ? "SPY" : "^GSPC",
        returnMethod:
          job.priceMode === "total"
            ? "Vendor dividend-adjusted OHLC; complete cached session coverage; not independently reconstructed total return"
            : "Vendor split-adjusted price-only OHLC",
        holdingsAsOf: job.holdingsAsOf,
        comparison: modelComparisons(compact),
        coverage,
        errors: job.errors,
        limitations: studySpec.limitations,
      };
      await store.write(prefix + "report:" + dataset, report);
      job.phase = "done";
    }
    await store.write(jobKey, job);
    return reply({
      state: job.phase === "done" ? "ready" : "loading",
      id: job.id,
      phase: job.phase,
      done:
        job.cursor +
        Math.ceil(job.panelCursor / 4) +
        (job.phase === "done" ? 1 : 0),
      total: job.symbols.length + Math.ceil(tasks.length / 4) + 1,
      errors: job.errors,
      calls: 0,
    });
  } catch {
    return reply(
      {
        error:
          "Stored-data build interrupted; previous report retained. Resume this checkpoint.",
        retryable: true,
      },
      503,
    );
  } finally {
    try {
      await db
        .prepare(
          "UPDATE market_history_cache SET fetched_at=0 WHERE cache_key=? AND payload=?",
        )
        .bind(leaseKey, token)
        .run();
    } catch {
      /* lease expires */
    }
  }
}
export async function sampleIngestionOperator(env, input, fetchImpl = fetch) {
  if (!sample.selected.some((r) => r.symbol === input.symbol))
    return reply({ error: "Ticker outside the frozen 50-company sample" }, 400);
  const budgetKey = prefix + "sample-ingestion-budget";
  const boundedFetch = async (url, options) => {
    const time = Date.now(),
      hold = (await cacheStore(env.DB).read("monitor-v1:provider-hold"))?.data;
    if (hold?.until > time)
      return new Response(null, {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((hold.until - time) / 1000)),
        },
      });
    const claim = await env.DB.prepare(
      "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
    )
      .bind(
        "monitor-v1:provider-budget",
        time,
        time,
        time - 60000,
        time,
        time,
        time - 60000,
      )
      .first();
    if (!claim)
      return new Response(null, {
        status: 429,
        headers: { "Retry-After": "10" },
      });
    const budget = await env.DB.prepare(
      "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES(?,1,?) ON CONFLICT(cache_key) DO UPDATE SET payload=CAST(market_history_cache.payload AS INTEGER)+1 WHERE CAST(market_history_cache.payload AS INTEGER)<300 RETURNING payload",
    )
      .bind(budgetKey, time)
      .first();
    if (!budget)
      return new Response(null, {
        status: 429,
        headers: { "Retry-After": "3600" },
      });
    const response = await fetchImpl(url, options);
    if (response.status === 429) {
      const value = response.headers.get("Retry-After"),
        seconds = Number(value),
        until =
          Number.isFinite(seconds) && seconds > 0
            ? time + Math.min(3600, seconds) * 1000
            : Number.isFinite(Date.parse(value))
              ? Math.min(
                  time + 3600000,
                  Math.max(time + 1000, Date.parse(value)),
                )
              : time + 60000;
      await cacheStore(env.DB).write("monitor-v1:provider-hold", { until });
    }
    return response;
  };
  const allowed = Object.fromEntries(
    sample.selected.map((r) => [r.symbol, r.name]),
  );
  return fundamentalOperator(
    env,
    "/diagnostics/fundamentals/step",
    input,
    boundedFetch,
    Date.now,
    allowed,
  );
}
export async function handleFundamentalStudy(request, env) {
  if (request.method !== "GET") return reply({ error: "GET required" }, 405);
  const q = new URL(request.url).searchParams,
    dataset = q.get("dataset") ?? "pilot",
    model = q.get("model") ?? "A",
    horizon = Number(q.get("horizon") ?? 3),
    basis = q.get("basis") ?? "sector",
    split = q.get("split") ?? "holdout";
  if (
    !Object.hasOwn(universes, dataset) ||
    !studySpec.models.some((m) => m.id === model) ||
    !studySpec.horizons.includes(horizon) ||
    !["absolute", "market", "sector"].includes(basis) ||
    !["development", "holdout", "monitoring"].includes(split)
  )
    return reply({ error: "Invalid research controls" }, 400);
  if (!env.DB?.prepare)
    return reply(
      { state: "not-loaded", error: "Stored research unavailable" },
      503,
    );
  try {
    const store = cacheStore(env.DB),
      report = (await store.read(prefix + "report:" + dataset))?.data;
    if (!report)
      return reply({
        state: "not-loaded",
        spec: studySpec,
        reason:
          "A protected operator must build this cached-data report; public reads never ingest data.",
      });
    if (q.get("format") === "observations-csv") {
      const rows = [];
      for (const symbol of report.symbols) {
        const data = (
          await store.read(prefix + report.id + ":" + symbol + ":" + model)
        )?.data;
        if (data) rows.push(...data.observations);
      }
      return new Response(
        observationsCsv(rows, {
          priceBasis: report.priceBasis,
          marketProxy: report.marketProxy ?? "^GSPC",
          asOf: report.asOf,
        }),
        {
          headers: {
            ...headers,
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition":
              'attachment; filename="fundamental-' +
              dataset +
              "-" +
              model +
              '-observations.csv"',
          },
        },
      );
    }
    if (q.get("format") === "exclusions-csv") {
      const panel = (
        await store.read(
          prefix +
            report.id +
            ":panel:" +
            taskKey({ model, horizon, basis, split }),
        )
      )?.data;
      const complete = new Set(
          (panel?.formationGroups ?? [])
            .filter((r) => r.complete)
            .map((r) => r.formation),
        ),
        rows = [];
      for (const symbol of report.symbols) {
        const part = (
            await store.read(prefix + report.id + ":" + symbol + ":" + model)
          )?.data,
          quality = report.coverage.find((c) => c.symbol === symbol),
          coverage = quality?.models.find((m) => m.model === model);
        const observations = (part?.observations ?? []).filter(
          (r) =>
            r.formation >= studySpec[split][0] &&
            r.formation <= studySpec[split][1],
        );
        const eligible = observations.filter((r) => Number.isFinite(r.score)),
          matched = eligible.filter((r) => r.matched),
          included = matched.filter(
            (r) =>
              complete.has(r.formation) &&
              Number.isFinite(r.returns[horizon]?.[basis]),
          );
        const reason = !part
          ? (report.errors.find((e) => e.symbol === symbol)?.reason ??
            "missing_stored_research")
          : !eligible.length
            ? coverage?.scored
              ? "no_available_score_for_quoted_formations_in_period"
              : "insufficient_inputs_components_or_normalization"
            : !matched.length
              ? "excluded_by_other_frozen_model_eligibility"
              : !included.length
                ? "unmatured_returns_or_incomplete_formation_cohorts"
                : included.length < observations.length
                  ? "partial_coverage"
                  : "included_all_formations";
        rows.push({
          dataset,
          symbol,
          model,
          horizon,
          basis,
          split,
          periodLabel: studySpec.periodLabels[split],
          priceBasis: report.priceBasis,
          marketProxy: report.marketProxy ?? "^GSPC",
          sampleMemberRetained: true,
          sourcePeriods: quality?.periods ?? 0,
          scoredQuarters: coverage?.scored ?? 0,
          formationMonths: observations.length,
          eligibleSignals: eligible.length,
          matchedSignals: matched.length,
          includedOutcomes: included.length,
          reason,
          sourceFlags: Object.keys(coverage?.flags ?? {}).join("|"),
          potentialRestatementBias: quality?.potentialRestatementBias ?? true,
        });
      }
      return tableCsv(rows, "fundamental-study-eligibility.csv");
    }
    if (q.get("format") === "quality-csv") {
      const rows = report.coverage.flatMap((c) =>
        c.models.flatMap((m) =>
          Object.entries(m.components).map(([component, v]) => ({
            symbol: c.symbol,
            sector: c.sector,
            model: m.model,
            component,
            firstPeriod: c.firstPeriod,
            lastPeriod: c.lastPeriod,
            periods: c.periods,
            scored: m.scored,
            valid: v.valid,
            shortNormalization: v.insufficientNormalization,
            missingIncome: c.missing.income.missingPeriods,
            missingBalance: c.missing.balance.missingPeriods,
            missingCash: c.missing.cash.missingPeriods,
            missingMetrics: c.missing.metrics.missingPeriods,
            missingAvailability: Object.values(c.missing).reduce(
              (s, k) => s + k.missingAvailability,
              0,
            ),
            missingInterest: c.interest.missing,
            zeroInterest: c.interest.zero,
            negativeInterest: c.interest.negative,
            nonpositiveEbit: c.interest.nonpositiveEbit,
            nonpositiveCapital: c.capital.nonpositive,
            missingCapital: c.capital.missing,
            missingTaxFields: c.tax?.missingFields,
            nonpositiveTtmPretax: c.tax?.nonpositiveTtmPretax,
            missingTtmTaxRate: c.tax?.missingTtmRate,
            potentialRestatementBias: c.potentialRestatementBias,
            validComponentCounts: JSON.stringify(m.validComponents),
            firstScore: m.firstScore,
            lastScore: m.lastScore,
            invalidTax: c.tax?.invalidRate,
            flags: Object.keys(m.flags).join("|"),
          })),
        ),
      );
      return tableCsv(rows, "fundamental-quality.csv");
    }
    if (q.get("format") === "signals-csv") {
      const rows = [];
      for (const symbol of report.symbols) {
        const part = (
          await store.read(prefix + report.id + ":" + symbol + ":" + model)
        )?.data;
        for (const r of part?.signals ?? []) {
          const fields = {
            symbol,
            model,
            methodology: r.methodology,
            roic: r.definition.roic,
            years: r.definition.years,
            cap: r.definition.cap ?? "uncapped",
            fiscalQuarter: r.fiscalQuarter,
            periodEnd: r.periodEnd,
            available: r.available,
            eligibleSession: r.eligibleSession,
            score: r.score,
            validComponents: r.validComponents,
          };
          for (const [key, c] of Object.entries(r.components))
            for (const [field, value] of Object.entries(c))
              fields[key + "." + field] = Array.isArray(value)
                ? value.join("|")
                : value;
          rows.push(fields);
        }
      }
      return tableCsv(rows, "fundamental-signals.csv");
    }
    const panel = (
      await store.read(
        prefix +
          report.id +
          ":panel:" +
          taskKey({ model, horizon, basis, split }),
      )
    )?.data;
    if (q.get("format") === "sensitivity-csv")
      return tableCsv(
        panel.companySensitivity.map((r) => ({
          dataset,
          model,
          horizon,
          basis,
          split,
          ...r,
        })),
        "fundamental-company-sensitivity.csv",
      );
    if (q.get("format") === "formation-csv")
      return tableCsv(
        panel.formationGroups.map((r) => ({
          dataset,
          model,
          horizon,
          basis,
          split,
          ...r,
        })),
        "fundamental-formation-groups.csv",
      );
    if (q.get("format") === "results-csv") {
      const objects = [
        ["All", panel.overall],
        ["Positive", panel.positive],
        ["Negative", panel.negative],
        ["Positive minus negative", panel.positiveMinusNegative],
        ["Top minus bottom", panel.topMinusBottom],
        ...panel.buckets.map((b) => ["Q" + b.bucket, b]),
        ...Object.entries(panel.regimes),
        ...Object.entries(panel.sectors),
        ...panel.components.flatMap((c) => [
          [c.component + " positive", c.positive],
          [c.component + " negative", c.negative],
          [c.component + " LOO positive", c.leaveOneOut.positive],
          [c.component + " LOO negative", c.leaveOneOut.negative],
          [c.component + " full matched", c.leaveOneOut.matchedFull],
        ]),
        [
          "Information coefficient",
          {
            ...panel.ic,
            observations: panel.ic.months,
            companies: panel.overall.companies,
          },
        ],
      ].map(([group, r]) => ({
        dataset,
        priceBasis: report.priceBasis,
        marketProxy: report.marketProxy ?? "^GSPC",
        asOf: report.asOf,
        model,
        horizon,
        basis,
        split,
        periodLabel: studySpec.periodLabels[split],
        group,
        mean: r.mean,
        median: r.median,
        observations: r.observations ?? "",
        months: r.months,
        companies: r.companies ?? "",
        hitRate: r.hitRate ?? "",
        p05: r.percentiles?.["0.05"] ?? null,
        p25: r.percentiles?.["0.25"] ?? null,
        p50: r.percentiles?.["0.5"] ?? null,
        p75: r.percentiles?.["0.75"] ?? null,
        p95: r.percentiles?.["0.95"] ?? null,
        icStabilitySD: r.stabilitySD ?? null,
        icPositiveFraction: r.positiveFraction ?? null,
        hacEligible: r.inference?.eligible ?? false,
        hacP: r.inference?.pApproximate ?? null,
        bonferroniP: [
          "Positive minus negative",
          "Top minus bottom",
          "Information coefficient",
        ].includes(group)
          ? (r.inference?.pBonferroni ?? null)
          : null,
        inferenceScope: [
          "Positive minus negative",
          "Top minus bottom",
          "Information coefficient",
        ].includes(group)
          ? "216 prespecified tests per period"
          : "Descriptive exploratory intervals",
        low: r.inference?.low ?? "",
        high: r.inference?.high ?? "",
      }));
      const keys = Object.keys(objects[0]),
        esc = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
      return new Response(
        [
          keys.map(esc).join(","),
          ...objects.map((r) => keys.map((k) => esc(r[k])).join(",")),
        ].join("\r\n"),
        {
          headers: {
            ...headers,
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition":
              'attachment; filename="fundamental-' + dataset + '-results.csv"',
          },
        },
      );
    }
    const modelComparison = [];
    for (const spec of studySpec.models) {
      const p = (
        await store.read(
          prefix +
            report.id +
            ":panel:" +
            taskKey({ model: spec.id, horizon, basis, split }),
        )
      )?.data;
      if (p)
        modelComparison.push({
          model: spec.id,
          ...spec,
          positive: p.positive.mean,
          negative: p.negative.mean,
          spread: p.positiveMinusNegative.mean,
          ic: p.ic.mean,
          observations: p.overall.observations,
          months: p.overall.months,
        });
    }
    return reply({ ...report, panel, modelComparison });
  } catch {
    return reply({ error: "Prepared research could not be read" }, 503);
  }
}
export async function handleFrozenModels(request, env) {
  if (request.method !== "GET") return reply({ error: "GET required" }, 405);
  const symbol = (
    new URL(request.url).searchParams.get("symbol") ?? ""
  ).toUpperCase();
  if (!Object.hasOwn(storedResearchCompanies, symbol))
    return reply({ error: "Stored research ticker required" }, 404);
  try {
    const company = await env.DB.prepare(
      "SELECT * FROM fundamental_companies WHERE symbol=?",
    )
      .bind(symbol)
      .first();
    const raw = await env.DB.prepare(
      "SELECT * FROM fundamental_statements WHERE symbol=? ORDER BY observed_at,revision",
    )
      .bind(symbol)
      .all();
    const { modelSignals } = await import("./fundamental-study-math.js");
    const models = modelSignals(prepareStatements(raw.results), {
      financial: company?.sector === "Financials",
    });
    return reply({
      spec: studySpec,
      symbol,
      models: Object.fromEntries(
        studySpec.models.map((m) => [
          m.id,
          models[m.id].map((r) => ({
            fiscalQuarter: r.fiscalQuarter,
            periodEnd: r.periodEnd,
            available: r.available,
            score: r.score,
            components: Object.fromEntries(
              Object.entries(r.components).map(([k, c]) => [
                k,
                { z: c.z, capped: c.capped },
              ]),
            ),
          })),
        ]),
      ),
    });
  } catch {
    return reply({ error: "Stored model comparisons unavailable" }, 503);
  }
}

function tableCsv(rows, filename) {
  const keys = [...new Set(rows.flatMap(Object.keys))],
    esc = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return new Response(
    [
      keys.map(esc).join(","),
      ...rows.map((r) => keys.map((k) => esc(r[k])).join(",")),
    ].join("\r\n"),
    {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + filename + '"',
      },
    },
  );
}
