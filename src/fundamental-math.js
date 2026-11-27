import { nextMarketSession } from './market-session.js';

export const methodology = 'fumo-experimental-v1';
export const components = {
  roic: 'Return on invested capital',
  interest: 'Interest burden',
  revenue: 'Revenue growth',
  cash: 'Cash from operations',
  margin: 'Operating margin',
};
const keys = Object.keys(components);
const finite = Number.isFinite;
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const ratio = (a, b) => finite(a) && b > 0 ? a / b : null;
const maxDate = dates => dates.filter(Boolean).sort().at(-1) ?? null;

export function fiscalQuarter(row) {
  const year = Number(row.fiscalYear ?? row.calendarYear);
  return Number.isInteger(year) && year >= 1900 && year <= 2200 && /^Q[1-4]$/.test(row.period)
    ? year * 4 + Number(row.period[1]) - 1 : null;
}

export function calculateFundamentals(statements, { financial = false, cap = 2, minimum = 20 } = {}) {
  const quarters = new Map();
  for (const statement of statements) {
    const q = statement.fiscal_quarter;
    if (!quarters.has(q)) quarters.set(q, {});
    const kinds = quarters.get(q);
    (kinds[statement.kind] ??= []).push(statement);
  }
  const ordered = [...quarters.keys()].filter(q => quarters.get(q).income ||
    quarters.get(q).cash || quarters.get(q).metrics).sort((a, b) => a - b);
  // A quarter's first published calculation uses first versions of its own
  // inputs. Prior quarters can contribute revisions known by that date.
  for (const kinds of quarters.values()) {
    for (const revisions of Object.values(kinds)) {
      revisions.sort((a, b) => a.observed_at.localeCompare(b.observed_at)
        || (a.available_date ?? '').localeCompare(b.available_date ?? ''));
    }
  }
  function calculateAt(current, cutoff) {
    const metrics = new Map();
    const transformed = new Map();
    function statement(q, kind) {
      return quarters.get(q)?.[kind]?.findLast(row => row.available_date && row.available_date <= cutoff) ?? null;
    }
    function underlying(q) {
      if (metrics.has(q)) return metrics.get(q);
      const income = statement(q, 'income');
      const yr = statement(q - 4, 'income');
      const provider = statement(q, 'metrics');
      function ttm(kind, field) {
        const values = Array.from({ length: 4 }, (_, offset) => statement(q - offset, kind)?.payload[field]);
        return values.every(finite) ? values.reduce((a, b) => a + b, 0) : null;
      }
      // FMP standardized expenses are positive when present. Zero remains
      // unverified until corroborated separately against underlying filings.
      const expense = ttm('income', 'verifiedInterestExpense');
      const ebit = ttm('income', 'ebit');
      const sales = ttm('income', 'revenue');
      const growth = ratio(income?.payload.revenue, yr?.payload.revenue);
      const result = {
        roic: finite(provider?.payload.returnOnInvestedCapital) ? provider.payload.returnOnInvestedCapital : null,
        interest: ratio(expense, ebit),
        revenue: growth === null ? null : growth - 1,
        cash: ttm('cash', 'operatingCashFlow'),
        margin: ratio(ttm('income', 'operatingIncome'), sales),
        coverage: expense > 0 ? ratio(ebit, expense) : null,
        sales,
      };
      metrics.set(q, result);
      return result;
    }
    function transform(q) {
      if (transformed.has(q)) return transformed.get(q);
      const latest = underlying(q);
      const previous = Array.from({ length: 12 }, (_, i) => underlying(q - i - 1));
      const result = {};
      for (const key of keys) {
        const prior = previous.map(row => row[key]);
        const baseline = prior.every(finite) ? average(prior) : null;
        const value = latest[key];
        let raw = null;
        let legacy = null;
        const flags = [];
        if (!finite(value)) flags.push('missing_current_metric');
        if (!finite(baseline)) flags.push('incomplete_comparison_window');
        if (finite(value) && finite(baseline)) {
          if (key === 'cash') {
            if (baseline !== 0) legacy = value / baseline - 1;
            // Screen denominators below one basis point of current TTM sales.
            if (baseline > Math.max(1, Math.abs(latest.sales ?? 0) * 0.0001)) raw = legacy;
            else flags.push('nonpositive_or_small_cfo_baseline');
          } else {
            raw = key === 'interest' ? baseline - value : value - baseline;
            legacy = raw;
          }
        }
        if (key === 'interest') {
          const coverage = previous.map(row => row.coverage);
          const historical = coverage.every(finite) ? average(coverage) : null;
          legacy = historical > 0 && latest.coverage > 0 ? 1 / historical - 1 / latest.coverage : null;
        }
        result[key] = { value, baseline, raw, legacy, flags };
      }
      transformed.set(q, result);
      return result;
    }
    function standardize(value, observations, neutral = false) {
      const n = observations.length;
      const mean = n ? average(observations) : null;
      const deviation = n ? Math.sqrt(average(observations.map(v => (v - mean) ** 2))) : null;
      const z = n < minimum || !finite(value) ? null : deviation > 0 ? (value - mean) / deviation : neutral ? 0 : null;
      return { n, mean, deviation, z: finite(z) ? z : null };
    }
    const currentValues = transform(current);
    const history = Array.from({ length: 80 }, (_, i) => transform(current - i - 1));
    for (const key of keys) {
      const row = currentValues[key];
      const past = history.map(item => item[key].raw).filter(finite);
      const neutral = key === 'interest' && row.value === 0 && row.baseline === 0 &&
        past.length >= minimum && history.every(item => !finite(item[key].value) || item[key].value === 0);
      Object.assign(row, standardize(row.raw, past, neutral));
      row.capped = row.z === null ? null : Math.max(-cap, Math.min(cap, row.z));
      row.legacyZ = standardize(row.legacy, history.map(item => item[key].legacy).filter(finite)).z;
      if (row.n < minimum) row.flags.push('short_normalization_history');
      if (row.deviation === 0) row.flags.push(neutral ? 'verified_zero_interest_neutral' : 'zero_standard_deviation');
    }
    return currentValues;
  }
  return ordered.map(q => {
    const kinds = quarters.get(q);
    const firstInputs = ['income', 'cash', 'metrics'].map(kind => kinds[kind]?.[0]).filter(Boolean);
    const periodEnd = (kinds.income?.[0] ?? firstInputs[0]).period_end;
    const available = maxDate(firstInputs.map(r => r.available_date));
    const values = calculateAt(q, available ?? '');
    const rows = Object.values(values);
    const raw = rows.map(r => r.z).filter(finite);
    const legacy = rows.map(r => r.legacyZ).filter(finite);
    const transformed = rows.map(r => r.raw).filter(finite);
    return {
      fiscalQuarter: q, periodEnd, available,
      eligibleSession: available ? nextMarketSession(available) : null,
      earningsDate: kinds.earnings?.[0]?.earnings_date ?? null,
      sources: Object.fromEntries(Object.entries(kinds).map(([kind, revisions]) => {
        const { filing_date, accepted_at, available_date, observed_at, source, revision } = revisions[0];
        return [kind, { filingDate: filing_date, acceptedAt: accepted_at, availability: available_date, observedAt: observed_at, source, revision }];
      })),
      components: values,
      robust: !financial && raw.length >= 4 ? average(rows.map(r => r.capped).filter(finite)) : null,
      uncapped: !financial && raw.length ? average(raw) : null,
      legacy: !financial && legacy.length ? average(legacy) : null,
      count: raw.length, legacyCount: legacy.length,
      scoreBreadth: raw.filter(v => v > 0).length,
      rawBreadth: transformed.filter(v => v > 0).length,
      rawCount: transformed.length,
      flags: ['potential_restatement_bias', ...(financial ? ['financial_sector_excluded'] : []),
        ...(!available ? ['availability_unverified'] : []),
        ...(!finite(values.interest.value) ? ['interest_data_or_ebit_unavailable'] : [])],
    };
  });
}
