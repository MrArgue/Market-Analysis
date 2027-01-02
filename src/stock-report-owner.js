import { stockReportNumericId } from "./stock-report-capture.js";
import { fmpConsensusAdjustment } from "./stock-report-current.js";
import { validDate } from "./technical.js";

export const ownerStockReportKey = "stock-report:owner-current:v1:";

const observedRows = `SELECT o.slot,o.row_index,o.endpoint,o.frequency,o.target_date,o.observed_at,o.values_json
FROM stock_report_numeric_observations o
JOIN fmp_feasibility_allocations a ON o.allocation_id=a.id
JOIN stock_report_numeric_policy p ON p.allocation_id=a.id AND p.manifest_digest=a.digest
JOIN fmp_feasibility_attempts t ON t.allocation_id=a.id AND t.slot=o.slot AND t.ordinal=o.ordinal
WHERE a.id=? AND a.digest=? AND a.state='ready' AND p.retain_until>?
  AND t.state='checked' AND t.http=200 AND o.symbol=? AND o.requested_issuer_cik=?
  AND NOT EXISTS (SELECT 1 FROM stock_report_numeric_purge x WHERE x.allocation_id=a.id)
ORDER BY o.slot,o.row_index LIMIT 301`;

export async function readOwnerCurrentSnapshot(
  db,
  store,
  { symbol, issuer, now },
) {
  const cutoff = new Date(now).toISOString().slice(0, 10);
  try {
    const review = (await store.read(ownerStockReportKey + symbol))?.data;
    if (
      review?.symbol !== symbol ||
      review.issuer !== issuer ||
      review.issuerVerified !== true ||
      review.allocationId !== stockReportNumericId ||
      !/^[a-f0-9]{64}$/.test(review.manifestDigest ?? "") ||
      review.publication?.scope !== "owner" ||
      typeof review.publication.reference !== "string" ||
      !review.publication.reference.trim() ||
      review.publication.reference.length > 160 ||
      !validDate(review.publication.reviewedOn) ||
      review.publication.reviewedOn > cutoff ||
      !validDate(review.publication.validThrough) ||
      review.publication.validThrough < cutoff ||
      !/^[A-Z]{3}$/.test(review.currency ?? "") ||
      typeof review.shareBasis !== "string" ||
      !review.shareBasis.trim() ||
      !Array.isArray(review.estimates) ||
      review.estimates.length > 18
    )
      return null;

    const { results } = await db
      .prepare(observedRows)
      .bind(review.allocationId, review.manifestDigest, now, symbol, issuer)
      .all();
    if (!results?.length || results.length > 300) return null;
    const byKey = new Map(
      results.map((row) => [row.slot + ":" + row.row_index, row]),
    );
    const seen = new Set();
    const evidence = (ref, endpoint) => {
      if (!Number.isInteger(ref?.slot) || !Number.isInteger(ref.rowIndex))
        return null;
      const key = ref.slot + ":" + ref.rowIndex;
      const row = byKey.get(key);
      if (
        !row ||
        seen.has(key) ||
        row.endpoint !== endpoint ||
        !Number.isSafeInteger(row.observed_at) ||
        row.observed_at <= 0 ||
        row.observed_at > now
      )
        return null;
      const observedAt = new Date(row.observed_at).toISOString();
      if (observedAt.slice(0, 10) > review.publication.reviewedOn) return null;
      seen.add(key);
      return {
        row,
        values: JSON.parse(row.values_json),
        time: {
          observedAt,
          validThrough: review.publication.validThrough,
          currency: review.currency,
          shareBasis: review.shareBasis,
        },
      };
    };
    const estimates = review.estimates.flatMap((ref) => {
      const source = evidence(ref, "analyst-estimates");
      if (!source) return [];
      const { row, values, time } = source;
      // The review reference must still clear the EPS share basis. FMP's Data
      // FAQ identifies Analyst Estimates EPS as non-GAAP.
      const adjusted = ["Adjusted", "Unverified"].includes(ref.basis);
      return [
        {
          ...time,
          frequency: row.frequency === "annual" ? "FY" : row.frequency,
          id: ref.id,
          date: row.target_date,
          basis: adjusted ? "Adjusted" : null,
          adjustmentDefinition: adjusted ? fmpConsensusAdjustment : null,
          eps: adjusted ? values.epsAvg : null,
          epsAnalysts: values.numAnalystsEps,
          revenue: values.revenueAvg,
          revenueAnalysts: values.numAnalystsRevenue,
          revenueBasisVerified: ref.revenueBasisVerified,
          cohort: ref.cohort,
        },
      ];
    });
    const quote = evidence(review.quote, "quote");
    const timestamp = quote?.values?.timestamp;
    const millis =
      Number.isSafeInteger(timestamp) &&
      timestamp > 0 &&
      timestamp <= 8640000000000000
        ? timestamp < 100000000000
          ? timestamp * 1000
          : timestamp
        : null;
    const target = evidence(review.target, "price-target-consensus");
    const rating = evidence(review.recommendations, "grades-consensus");
    const dividend = evidence(review.dividendYield, "ratios-ttm");
    const unit = review.dividendYield?.unit;
    if (!estimates.length && !quote && !target && !rating && !dividend)
      return null;
    return {
      symbol,
      issuer,
      currency: review.currency,
      shareBasis: review.shareBasis,
      fiscalPeriods: review.fiscalPeriods,
      publication: review.publication,
      estimates,
      quote: millis !== null && {
        ...quote.time,
        kind: review.quote.kind,
        session: review.quote.session,
        price: quote.values.price,
        quotedAt: new Date(millis).toISOString(),
      },
      target: target && {
        ...target.time,
        low: target.values.targetLow,
        high: target.values.targetHigh,
        median: target.values.targetMedian,
        consensus: target.values.targetConsensus,
      },
      recommendations: rating && {
        ...rating.values,
        ...rating.time,
        definitionVerified: review.recommendations.definitionVerified,
      },
      dividendYield: dividend &&
        ["fraction", "percent"].includes(unit) && {
          ...dividend.time,
          unit: "fraction",
          zeroVerified: review.dividendYield.zeroVerified,
          value:
            typeof dividend.values.dividendYieldTTM === "number"
              ? dividend.values.dividendYieldTTM /
                (unit === "percent" ? 100 : 1)
              : null,
        },
    };
  } catch {
    return null;
  }
}
