// Finite dependency mapping. Classification disputes are not issuer overrides.
export function classificationOnly(exception) {
  if (exception.details === undefined)
    return (
      exception.rule === "identity_or_classification_review" &&
      exception.endpoint === "profile" &&
      exception.identity_type === "false"
    );
  let d = exception.details;
  try {
    if (typeof d === "string") d = JSON.parse(d);
  } catch {
    return false;
  }
  return (
    exception.rule === "identity_or_classification_review" &&
    d?.endpoint === "profile" &&
    d.identityConflict === false
  );
}
export function maintenanceDataset(exception) {
  if (exception.dataset === "prices") return "dividend-adjusted-history";
  return classificationOnly(exception) ? "profiles" : "fundamental-statements";
}
export function blocksDataset(exception, dataset) {
  if (dataset === "financials" && classificationOnly(exception)) return false;
  return exception.dataset === dataset;
}
