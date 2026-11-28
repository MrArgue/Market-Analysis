import { prepareStatements } from "./fundamental-data.js";
import {
  statementIndex,
  metricSeries,
  metricCoverage,
} from "./financial-metrics.js";
import {
  transformSeries,
  transformationTypes,
} from "./factor-transformations.js";
import { modelSignals } from "./fundamental-study-math.js";
import { normalizedCompanyId } from "./company-identity-audit.js";
export function expansionCoverage(records, company, cutoff) {
  const statements = prepareStatements(records),
    idx = statementIndex(statements),
    coverage = metricCoverage(idx, cutoff);
  const metrics = coverage.map((m) => {
    const series = metricSeries(idx, m.metric, cutoff);
    const transforms = Object.fromEntries(
      transformationTypes.map((type) => {
        const r = transformSeries(series, [{ type, window: 40, minimum: 20 }]);
        return [
          type,
          {
            valid: r.filter((x) => Number.isFinite(x.value)).length,
            latest: Number.isFinite(r.at(-1)?.value),
            n: r.at(-1)?.trace.at(-1)?.n ?? 0,
          },
        ];
      }),
    );
    return { ...m, transforms };
  });
  const models = modelSignals(statements, {
    financial: company.sector === "Financials",
  });
  return {
    symbol: company.representative,
    companyId: company.companyId,
    sector: company.sector,
    cutoff,
    sourceRecords: records.length,
    sourceQuarters: new Set(records.map((r) => r.fiscal_quarter)).size,
    byKind: Object.fromEntries(
      ["income", "balance", "cash", "metrics", "earnings"].map((k) => {
        const rows = records.filter((r) => r.kind === k);
        return [
          k,
          {
            records: rows.length,
            quarters: new Set(rows.map((r) => r.fiscal_quarter)).size,
            missingAvailability: rows.filter((r) => !r.available_date).length,
            first: rows.map((r) => r.period_end).sort()[0] ?? null,
            last:
              rows
                .map((r) => r.period_end)
                .sort()
                .at(-1) ?? null,
          },
        ];
      }),
    ),
    interest: {
      missing: statements.filter(
        (r) =>
          r.kind === "income" && !Number.isFinite(r.payload.interestExpense),
      ).length,
      zero: statements.filter(
        (r) => r.kind === "income" && r.payload.interestExpense === 0,
      ).length,
      negative: statements.filter(
        (r) => r.kind === "income" && r.payload.interestExpense < 0,
      ).length,
    },
    invalidSourceIdentifiers: statements
      .filter(
        (r) =>
          r.payload.cik !== undefined && !normalizedCompanyId(r.payload.cik),
      )
      .map((r) => ({ kind: r.kind, periodEnd: r.period_end })),
    metrics,
    models: Object.fromEntries(
      Object.entries(models).map(([id, rows]) => [
        id,
        {
          quarters: rows.length,
          scored: rows.filter((r) => Number.isFinite(r.score)).length,
        },
      ]),
    ),
    limitations: [
      "Snapshot transformation coverage is not original-vintage validation",
      "Current issuer sectors; original source values retained",
      "Financial-sector operating-capital composites excluded",
      "JAN predecessor/stub-period comparability requires review",
    ],
  };
}
export function summarizeExpansionCoverage(reports) {
  const metrics = {},
    sectors = {};
  for (const c of reports) {
    const s = (sectors[c.sector] ??= {
      companies: 0,
      sourceQuarters: 0,
      metrics: {},
    });
    s.companies++;
    s.sourceQuarters += c.sourceQuarters;
    for (const m of c.metrics) {
      const t = (metrics[m.metric] ??= {
        metric: m.metric,
        companies: 0,
        latestEligible: 0,
        historicalValid: 0,
        datedQuarters: 0,
        transforms: {},
      });
      t.companies++;
      t.latestEligible += Number(Number.isFinite(m.latest));
      t.historicalValid += m.valid;
      t.datedQuarters += m.datedQuarters;
      for (const [type, v] of Object.entries(m.transforms)) {
        const x = (t.transforms[type] ??= {
          historicalValid: 0,
          latestEligible: 0,
        });
        x.historicalValid += v.valid;
        x.latestEligible += Number(v.latest);
      }
      const x = (s.metrics[m.metric] ??= {
        latestEligible: 0,
        historicalValid: 0,
      });
      x.latestEligible += Number(Number.isFinite(m.latest));
      x.historicalValid += m.valid;
    }
  }
  return {
    companiesReported: reports.length,
    metrics: Object.values(metrics),
    sectors,
    sourceQuarters: reports.reduce((n, c) => n + c.sourceQuarters, 0),
    sourceRecords: reports.reduce((n, c) => n + c.sourceRecords, 0),
    reportingDates: Object.fromEntries(
      ["income", "balance", "cash", "metrics", "earnings"].map((k) => [
        k,
        {
          records: reports.reduce((n, c) => n + c.byKind[k].records, 0),
          missingAvailability: reports.reduce(
            (n, c) => n + c.byKind[k].missingAvailability,
            0,
          ),
        },
      ]),
    ),
    interest: Object.fromEntries(
      ["missing", "zero", "negative"].map((k) => [
        k,
        reports.reduce((n, c) => n + c.interest[k], 0),
      ]),
    ),
    models: Object.fromEntries(
      ["A", "B", "C", "D", "E", "F"].map((k) => [
        k,
        { scoredQuarters: reports.reduce((n, c) => n + c.models[k].scored, 0) },
      ]),
    ),
    qualityExceptions: reports
      .filter((c) => c.invalidSourceIdentifiers.length || c.symbol === "JAN")
      .map((c) => ({
        symbol: c.symbol,
        invalidSourceIdentifiers: c.invalidSourceIdentifiers,
        flags:
          c.symbol === "JAN"
            ? ["predecessor_stub_period_review", "short_normalization_history"]
            : [],
      })),
    limitations: [
      "Coverage only; no factor selected or return optimization",
      "Snapshot transformed counts are not original-vintage historical signals",
      "Per-metric missing observations are not zero-filled",
    ],
  };
}
