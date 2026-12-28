import shareEvidence from "./stock-report-share-evidence.json" with { type: "json" };
import { normalizedCompanyId } from "./company-identity-audit.js";
import { validDate } from "./technical.js";

const profileKey = "maintenance-validation-20261203-v1";
const profileObserved = "2026-12-03T22:59:59.497Z";
const profileDigest =
  "75f76e68dd6e802e7b48227f2b3f044c1fbd27cacba0137a11ad98e7d9f1fdca";

// A registry entry approves only its named issuer and exact observations on
// the same documented listed-share basis.
export function retainedShareEvidence(symbol, issuer, cutoff) {
  return shareEvidence.find(
    (entry) =>
      entry.symbol === symbol &&
      entry.issuer === issuer &&
      entry.reviewedOn <= cutoff,
  );
}

export function reviewedGaapObservation(row, evidence) {
  const approved = evidence?.gaapObservations[row?.period_end];
  return (
    !!approved &&
    row.kind === "income" &&
    row.fiscal_quarter === approved.fiscalQuarter &&
    row.revision === approved.revision &&
    row.payload.symbol === evidence.symbol &&
    normalizedCompanyId(row.payload.cik) === evidence.issuer &&
    row.payload.reportedCurrency === evidence.currency &&
    (row.payload.epsDiluted ?? row.payload.epsdiluted) === approved.eps &&
    row.observed_at === approved.observedAt
  );
}

export function retainedTrailingGaapClose(
  history,
  currency,
  trailing,
  evidence,
  cutoff,
) {
  if (
    !evidence ||
    currency !== evidence.currency ||
    trailing?.currency !== currency ||
    !trailing.scopedGaapBasisVerified ||
    trailing.epsBasis !== "GAAP" ||
    !validDate(trailing.epsAvailable)
  )
    return undefined;
  // A newer unmatched quote never substitutes for a reconciled session.
  return evidence.closes
    .filter(
      (point) =>
        point.reviewedOn <= cutoff &&
        point.date <= cutoff &&
        point.date >= evidence.shareBasisDate &&
        trailing.epsAvailable < point.date &&
        history.some(
          (row) => row.date === point.date && row.close === point.close,
        ),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
}

export async function retainedProfile(store, symbol, issuer, cutoff) {
  if (symbol !== "APH" || issuer !== "820313" || cutoff < "2026-12-03")
    return {};
  try {
    const [slot, body] = await Promise.all([
      store.read(profileKey + ":slot:16"),
      store.read(profileKey + ":body:16:0"),
    ]);
    const receipt = slot?.data;
    const profile = body?.data?.[0];
    if (
      receipt?.state !== "checked" ||
      receipt.http !== 200 ||
      receipt.endpoint !== "profile" ||
      receipt.params?.symbol !== symbol ||
      receipt.observedAt !== profileObserved ||
      !Array.isArray(body?.data) ||
      body.data.length !== 1 ||
      profile?.symbol !== symbol ||
      normalizedCompanyId(profile.cik) !== issuer ||
      profile.currency !== "USD" ||
      !Number.isFinite(profile.beta)
    )
      return {};
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(body.data)),
    );
    if (
      Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("") !== profileDigest
    )
      return {};
    return {
      // Public issuer description summarized for the app. Never return the vendor's raw text.
      description:
        "Amphenol designs and manufactures connectors, interconnect systems, antennas, sensors and specialty cable.",
      descriptionAsOf: "2026-12-03",
      beta: profile.beta,
      betaAsOf: "2026-12-03",
    };
  } catch {
    return {};
  }
}

export function retainedMarketCap(statements, symbol, issuer, cutoff) {
  const latest = statements
    .filter((row) => {
      const observedOn = row.observed_at?.slice(0, 10);
      return (
        row.kind === "metrics" &&
        row.payload.symbol === symbol &&
        row.payload.reportedCurrency === "USD" &&
        (!row.payload.cik || normalizedCompanyId(row.payload.cik) === issuer) &&
        Number.isFinite(row.payload.marketCap) &&
        row.payload.marketCap > 0 &&
        validDate(row.period_end) &&
        validDate(observedOn) &&
        row.period_end <= observedOn &&
        observedOn <= cutoff &&
        (row.available_date == null ||
          (validDate(row.available_date) && row.available_date <= cutoff))
      );
    })
    .sort(
      (a, b) =>
        a.period_end.localeCompare(b.period_end) ||
        a.observed_at.localeCompare(b.observed_at) ||
        String(a.revision).localeCompare(String(b.revision)),
    )
    .at(-1);
  return latest
    ? {
        marketCap: latest.payload.marketCap,
        marketCapCurrency: "USD",
        marketCapAsOf: latest.period_end,
        marketCapObservedOn: latest.observed_at.slice(0, 10),
        marketCapSource: "retained-quarter-end",
      }
    : {};
}
