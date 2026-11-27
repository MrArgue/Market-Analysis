import { mean, ranks } from "./fundamental-study-math.js";
export const transformationTypes = [
  "raw",
  "qoq",
  "yoy",
  "pct_qoq",
  "pct_yoy",
  "growth_acceleration",
  "difference_mean",
  "percent_mean",
  "slope",
  "zscore",
  "percentile",
];
export function validateOperations(operations = []) {
  if (!Array.isArray(operations) || operations.length > 3)
    throw Error("At most three explicit transformation stages");
  return operations.map((o) => {
    if (
      !o ||
      Object.keys(o).some((k) => !["type", "window", "minimum"].includes(k)) ||
      !transformationTypes.includes(o.type)
    )
      throw Error("Unknown transformation");
    const window = o.window ?? 40,
      minimum = o.minimum ?? 20;
    if (
      !Number.isInteger(window) ||
      window < 2 ||
      window > 80 ||
      !Number.isInteger(minimum) ||
      minimum < 2 ||
      minimum > window
    )
      throw Error("Invalid prior-only window/minimum");
    return { type: o.type, window, minimum };
  });
}
export function transformSeries(series, operations = []) {
  let result = series.map((r) => ({ ...r, baseValue: r.value, trace: [] }));
  for (const op of validateOperations(operations)) {
    const byQ = new Map(result.map((r) => [r.fiscalQuarter, r]));
    result = result.map((row) => {
      const flags = [...row.flags],
        current = row.value,
        q = row.fiscalQuarter;
      let used = [];
      let value = null,
        n = 0,
        baseline = null,
        deviation = null,
        first = null,
        last = null;
      const valid = (v) => Number.isFinite(v),
        prior = (offset) => byQ.get(q - offset)?.value;
      const growth = (a, b) => {
        if (!valid(a) || !valid(b)) return null;
        if (b <= 0) {
          flags.push("nonpositive_growth_base");
          return null;
        }
        return a / b - 1;
      };
      if (op.type === "raw") value = current;
      else if (
        ["qoq", "yoy", "pct_qoq", "pct_yoy", "growth_acceleration"].includes(
          op.type,
        )
      ) {
        const lag = op.type.includes("yoy") ? 4 : 1,
          base = prior(lag);
        used = (op.type === "growth_acceleration" ? [1, 4, 5] : [lag])
          .map((offset) => byQ.get(q - offset))
          .filter(Boolean);
        if (op.type === "growth_acceleration") {
          const a = growth(current, prior(4)),
            b = growth(prior(1), prior(5));
          value = valid(a) && valid(b) ? a - b : null;
        } else
          value = op.type.startsWith("pct_")
            ? growth(current, base)
            : valid(current) && valid(base)
              ? current - base
              : null;
        if (value === null) flags.push("missing_exact_comparison_quarter");
      } else {
        const history = result.filter(
          (r) =>
            r.fiscalQuarter >= q - op.window &&
            r.fiscalQuarter < q &&
            valid(r.value),
        );
        used = history;
        n = history.length;
        baseline = mean(history.map((r) => r.value));
        first = history[0]?.periodEnd ?? null;
        last = history.at(-1)?.periodEnd ?? null;
        if (!valid(current)) flags.push("missing_current_metric");
        else if (n < op.minimum) flags.push("insufficient_prior_observations");
        else {
          if (op.type === "difference_mean") value = current - baseline;
          if (op.type === "percent_mean") {
            if (baseline > 0) value = current / baseline - 1;
            else flags.push("nonpositive_trailing_mean");
          }
          if (op.type === "zscore") {
            deviation = Math.sqrt(
              mean(history.map((r) => (r.value - baseline) ** 2)),
            );
            if (deviation > 0) value = (current - baseline) / deviation;
            else flags.push("constant_prior_distribution");
          }
          if (op.type === "percentile")
            value =
              (100 *
                (history.filter((r) => r.value < current).length +
                  0.5 * history.filter((r) => r.value === current).length)) /
              n;
          if (op.type === "slope") {
            // Prior-only regression; fiscal quarter spacing is retained through gaps.
            const x = history.map((r) => r.fiscalQuarter - q),
              mx = mean(x),
              den = x.reduce((s, v) => s + (v - mx) ** 2, 0);
            if (den > 0)
              value =
                history.reduce(
                  (s, r, i) => s + (x[i] - mx) * (r.value - baseline),
                  0,
                ) / den;
          }
        }
      }
      return {
        ...row,
        available:
          [row.available, ...used.map((r) => r.available)]
            .filter(Boolean)
            .sort()
            .at(-1) ?? null,
        value: Number.isFinite(value) ? value : null,
        unit:
          op.type === "zscore"
            ? "standard deviations"
            : op.type === "percentile"
              ? "percentile (0–100)"
              : ["pct_qoq", "pct_yoy", "percent_mean"].includes(op.type)
                ? "ratio"
                : op.type === "growth_acceleration"
                  ? "ratio change"
                  : op.type === "slope"
                    ? (row.unit ?? "value") + "/quarter"
                    : row.unit,
        flags: [...new Set([...flags, ...used.flatMap((r) => r.flags ?? [])])],
        trace: [
          ...row.trace,
          {
            ...op,
            inputValue: current,
            n,
            baseline,
            deviation,
            first,
            last,
            excludesCurrent: [
              "difference_mean",
              "percent_mean",
              "slope",
              "zscore",
              "percentile",
            ].includes(op.type),
          },
        ],
      };
    });
  }
  return result;
}
export function crossSectionalRanks(
  rows,
  { sectorRelative = false, minimum = 5 } = {},
) {
  if (!Number.isInteger(minimum) || minimum < 2)
    throw Error("Invalid rank sample minimum");
  const grouped = new Map();
  for (const row of rows) {
    const key = row.formation + (sectorRelative ? ":" + row.sector : "");
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  const output = [];
  for (const group of grouped.values()) {
    if (new Set(group.map((r) => r.companyId)).size !== group.length)
      throw Error("Duplicate company votes");
    const valid = group.filter((r) => Number.isFinite(r.score)),
      rank = ranks(valid.map((r) => r.score));
    for (const row of group) {
      const i = valid.indexOf(row);
      output.push({
        ...row,
        preRankScore: row.score,
        scoreUnit: "percentile (0–100)",
        score:
          i >= 0 && valid.length >= minimum
            ? (100 * (rank[i] - 0.5)) / valid.length
            : null,
        rankN: valid.length,
        rankScope: sectorRelative ? "sector" : "universe",
      });
    }
  }
  return output;
}
