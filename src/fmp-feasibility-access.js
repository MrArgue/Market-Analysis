import { createRemoteJWKSet, jwtVerify } from "jose";

let cachedIssuer;
let cachedKeys;

export function feasibilityAccessConfig(env) {
  const {
    FMP_FEASIBILITY_HOST: host,
    FMP_FEASIBILITY_ISSUER: issuer,
    FMP_FEASIBILITY_AUDIENCE: audience,
    FMP_FEASIBILITY_CLIENT_ID: clientId,
  } = env;
  if (
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host ?? "") ||
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer ?? "") ||
    !/^[a-f0-9]{64}$/.test(audience ?? "") ||
    !/^[a-f0-9]{32}\.access$/.test(clientId ?? "") ||
    audience === env.WAREHOUSE_ACCESS_AUDIENCE ||
    clientId === env.WAREHOUSE_ACCESS_CLIENT_ID
  )
    return null;
  return { host, issuer, audience, clientId };
}

export async function verifyFeasibilityAccess(request, env, keys) {
  const config = feasibilityAccessConfig(env);
  if (!config) return 503;
  const { host, issuer, audience, clientId } = config;
  const url = new URL(request.url);
  if (url.protocol !== "https:" || url.host !== host) return 403;
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || token.length > 8192) return 401;
  if (!keys) {
    if (cachedIssuer !== issuer) {
      cachedKeys = createRemoteJWKSet(
        new URL("/cdn-cgi/access/certs", issuer),
        { timeoutDuration: 3000 },
      );
      cachedIssuer = issuer;
    }
    keys = cachedKeys;
  }
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer,
      audience,
      requiredClaims: ["exp", "iat", "common_name"],
    });
    const exact =
      payload.aud === audience ||
      (Array.isArray(payload.aud) && payload.aud.length === 1);
    return exact &&
      payload.common_name === clientId &&
      (payload.type === undefined || payload.type === "app") &&
      (payload.email === undefined || payload.email === "")
      ? 200
      : 403;
  } catch {
    return 401;
  }
}
