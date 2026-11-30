// This metadata never grants access. The existing native identity guard decides.
const reasons = new Map([
  [
    "Authorized diagnostic identity is not configured.",
    "configuration_missing",
  ],
  ["Cloudflare Access authentication required.", "runtime_context_missing"],
  ["Cloudflare Access identity is unavailable.", "identity_missing"],
  ["This identity is not authorized for diagnostics.", "identity_denied"],
  [
    "Cloudflare Access identity could not be verified.",
    "identity_verification_failed",
  ],
]);
const paths = new Map([
  ["/diagnostics", "page"],
  ["/diagnostics/client.js", "client"],
  ["/diagnostics/auth-check", "auth_check"],
  ["/diagnostics/milestone-100", "milestone_100"],
]);
export function diagnosticAuthEvent(request, auth) {
  const rawRay = request.headers.get("cf-ray") ?? "";
  const ray = /^[a-f0-9]{16,32}(?:-[A-Z0-9]{2,6})?$/.test(rawRay)
    ? rawRay
    : null;
  return {
    event: "diagnostics_auth_v1",
    route: paths.get(new URL(request.url).pathname) ?? "other_diagnostics",
    method: ["GET", "POST", "HEAD", "OPTIONS"].includes(request.method)
      ? request.method
      : "OTHER",
    status: [200, 401, 403, 503].includes(auth.status) ? auth.status : 500,
    result:
      auth.status === 200
        ? "authorized"
        : (reasons.get(auth.error) ?? "unknown_failure"),
    ray,
    // Presence is untrusted diagnostic metadata, never authentication evidence.
    assertionHeaderPresent: request.headers.has("cf-access-jwt-assertion"),
  };
}
export function logDiagnosticAuth(request, env, auth, logger = console.info) {
  if (env.DIAGNOSTICS_AUTH_TELEMETRY !== "enabled") return;
  try {
    logger(JSON.stringify(diagnosticAuthEvent(request, auth)));
  } catch {
    /* Observability must never alter an authorization result. */
  }
}
