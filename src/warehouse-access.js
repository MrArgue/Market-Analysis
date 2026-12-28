import { createRemoteJWKSet, jwtVerify } from "jose";

let keySet;
let keyIssuer;

export function warehouseAccessConfig(env) {
  const host = env.WAREHOUSE_ACCESS_HOST;
  const issuer = env.WAREHOUSE_ACCESS_ISSUER;
  const audience = env.WAREHOUSE_ACCESS_AUDIENCE;
  const clientId = env.WAREHOUSE_ACCESS_CLIENT_ID;
  if (
    typeof host !== "string" ||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) ||
    typeof issuer !== "string" ||
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) ||
    typeof audience !== "string" ||
    !/^[a-f0-9]{64}$/.test(audience) ||
    typeof clientId !== "string" ||
    !/^[a-f0-9]{32}\.access$/.test(clientId)
  )
    return null;
  return { host, issuer, audience, clientId };
}

export async function verifyWarehouseAccess(request, config, keys) {
  const url = new URL(request.url);
  if (url.protocol !== "https:" || url.host !== config.host) return 403;
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || token.length > 8192) return 401;
  if (!keys) {
    if (keyIssuer !== config.issuer) {
      keySet = createRemoteJWKSet(
        new URL("/cdn-cgi/access/certs", config.issuer),
        {
          timeoutDuration: 3000,
        },
      );
      keyIssuer = config.issuer;
    }
    keys = keySet;
  }
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer: config.issuer,
      audience: config.audience,
      requiredClaims: ["exp", "iat", "common_name"],
    });
    // Service Auth assertions name the service token by its client ID.
    const exactAudience =
      typeof payload.aud === "string"
        ? payload.aud === config.audience
        : Array.isArray(payload.aud) && payload.aud.length === 1;
    return payload.common_name === config.clientId &&
      exactAudience &&
      (payload.type === undefined || payload.type === "app") &&
      (payload.email === undefined || payload.email === "")
      ? 200
      : 403;
  } catch {
    return 401;
  }
}
