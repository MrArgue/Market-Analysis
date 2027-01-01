import { verifyAccess } from "./access.js";

export async function verifyResearchAccess(request, env, ctx) {
  const host = env.RESEARCH_ACCESS_HOST;
  const audience = env.RESEARCH_ACCESS_AUDIENCE;
  if (
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host ?? "") ||
    !/^[a-f0-9]{64}$/.test(audience ?? "") ||
    audience === env.WAREHOUSE_ACCESS_AUDIENCE ||
    audience === env.FMP_FEASIBILITY_AUDIENCE
  )
    return { status: 503, error: "Private research access is unavailable." };

  const url = new URL(request.url);
  if (url.protocol !== "https:" || url.host !== host)
    return { status: 403, error: "Use the approved research hostname." };
  if (!ctx?.access)
    return { status: 401, error: "Cloudflare Access authentication required." };
  if (ctx.access.aud !== audience)
    return { status: 403, error: "An owner research session is required." };

  return verifyAccess(request, env, ctx);
}

export function privateResearchResponse(response) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  headers.delete("ETag");
  headers.delete("Last-Modified");
  return new Response(response.body, { status: response.status, headers });
}
