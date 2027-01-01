export const ownerEmail = "owner@example.test";
export const researchAudience = "c".repeat(64);
export const ownerContext = {
  access: {
    aud: researchAudience,
    getIdentity: async () => ({ email: ownerEmail }),
  },
};
export function ownerBindings(host, env = {}) {
  return {
    ...env,
    RESEARCH_ACCESS_HOST: host,
    RESEARCH_ACCESS_AUDIENCE: researchAudience,
    DIAGNOSTICS_AUTHORIZED_EMAIL: ownerEmail,
  };
}
// Browser harnesses intercept offline HTTP requests and simulate an HTTPS Worker.
export function ownerFetch(worker, request, env = {}) {
  const url = new URL(request.url);
  if (url.protocol === "http:") {
    url.protocol = "https:";
    url.port = "";
    request = new Request(url, request);
  }
  return worker.fetch(request, ownerBindings(url.host, env), ownerContext);
}
