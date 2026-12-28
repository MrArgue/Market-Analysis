# Protected Warehouse read API

The Market Analysis Worker serves fixed queries under `/diagnostics/warehouse/v1/` using the existing D1 binding. The Warehouse service identity has a separate authorization check from the human diagnostics identity. Version 1 is off until the dedicated Access application and Worker configuration are in place.

## Read operations

All operations use GET and return private, uncached JSON. Supply one uppercase symbol. Prices also accept `^GSPC` for the stored index close. Dates are inclusive ISO calendar dates. The date window applies to fiscal period end for statements and earnings events, publication date for separately reviewed adjusted EPS, and session date for prices.

| Path suffix | Parameters and response |
| --- | --- |
| `financials` | `symbol`, `from`, `to`, optional `kind` and pagination. Kinds are `income` (default), `balance`, `cash`, `earnings`, `metrics`, and `reviewed-adjusted`. Returns selected source fields, dates, revisions, original reported CIK and currency where stored. |
| `identity` | `symbol` and optional pagination for issuer history. Returns the stored company profile, dated ticker/CIK evidence, exact-symbol profile receipt fields when the ready ingestion journal retains a matching receipt, and reviewed issuer-transition references where applicable. Market statistics are dated observations. |
| `prices` | `symbol`, `from`, `to`, optional `basis=close` (default) or `basis=total`, and pagination. Reads exact stored daily series with freshness and identity checks. The normal close cache has an unverified adjustment basis. The adjusted series requires the Warehouse's verified adjustment label. Use SPY for an ETF total series. |
| `coverage` | `symbol`, `from`, `to`, optional `kind`. Returns numeric field counts by revision and fiscal period, date ranges, source labels and missing availability, plus financial-head validation metadata where present. The reviewed adjusted EPS view counts periods and dates by recorded availability. Zero is a populated number. |
| `status` | No parameters. Returns projected saved operational state and checkpoints for maintenance, the IWB monitor, historical ingestion and the full baseline. |

Financials and coverage use `version=baseline` by default. `version=current` uses the existing current reader's approved gate, reviewed registry, ready source run, immutable hashes, issuer checks and dated observations. The Warehouse route bounds this lookup to 24 referenced observations. A failed eligibility or size check reports a baseline fallback and reason. Coverage counts stored revisions separately from fiscal periods. A current revision is not evidence of original-vintage availability.

Earnings-event actuals and estimates have unverified accounting basis. Reviewed adjusted diluted EPS comes only from the existing reviewed evidence input and carries the listed-share basis. A reported cash value retains its original sign and source field name, including the investing and financing aliases used by the Stock Report. The API returns the individual fields without reconciling disagreements or deriving display totals. Held financial and price datasets and unresolved issuer joins withhold values. XOM's documented bridge is exposed in identity review metadata. The route retains the original legal issuer IDs and leaves cross-issuer joins unresolved. The API projects individual fields and excludes raw provider receipts, private evidence URLs, recovery bookmarks and credential values.

A page defaults to 50 rows and accepts 1–100. Pass `nextOffset` as `offset` with the same filters until it is null. Pagination follows a deterministic order within a retained snapshot. If a mutable input changes while paging, restart the read. Offsets are limited to 0–999. Dates cannot exceed the current UTC day. Windows are limited to 3,660 days for financials/coverage and 1,096 days for daily prices. The API caps the request URL at 1,024 characters, the response at 128 KiB, and query materialization per operation. It permits at most 30 authorized reads per minute and two concurrent reads per Worker isolate. The limits are per isolate. `429` includes `Retry-After`, and `422` asks the client to reduce the range or page size.

Example paths for an approved audit:

```text
/diagnostics/warehouse/v1/financials?symbol=APH&kind=earnings&from=2020-01-01&to=2026-12-01
/diagnostics/warehouse/v1/financials?symbol=APH&kind=reviewed-adjusted&from=2020-01-01&to=2026-12-01
/diagnostics/warehouse/v1/identity?symbol=XOM
/diagnostics/warehouse/v1/status
```

## Setup after separate approval

1. In **Workers & Pages → market-analysis → Settings → Builds**, confirm the effective production branch is `main` and **Builds for preview branches** is off. Confirm other integrations have no reviewed-branch deploy triggers. Preserve the existing production and preview settings.
2. In **Cloudflare Zero Trust → Access controls → Service credentials → Service Tokens**, issue one expiring service token dedicated to the Warehouse. In **Applications**, configure a more-specific self-hosted Access application for `market-analysis.philargue.workers.dev/diagnostics/warehouse/v1/*`. Use a **Service Auth** policy with **Include → Service Token → the dedicated token**. The app needs its own audience. Preserve the email-only existing diagnostics applications. Check effective path precedence and ensure the Warehouse token has no matching policy on operator paths. If the current hostname cannot support that separation, stop activation.
3. In the existing Worker's **Settings → Variables and Secrets**, prepare the following values only after the scoped Access policy and rollout are approved. Leave them unset in previews. The application requires all four.

   | Variable | Value |
   | --- | --- |
   | `WAREHOUSE_ACCESS_HOST` | `market-analysis.philargue.workers.dev` |
   | `WAREHOUSE_ACCESS_ISSUER` | Exact `https://<team>.cloudflareaccess.com` issuer |
   | `WAREHOUSE_ACCESS_AUDIENCE` | The Warehouse application's audience tag |
   | `WAREHOUSE_ACCESS_CLIENT_ID` | The dedicated service token client ID, ending in `.access` |

   The Worker validates Cloudflare's signed RS256 Access assertion against the team's rotating public keys, expiry, issuer, single application audience and bound service identity. It expects an application assertion with the service client ID in `common_name` and no human email. Confirm that contract using a successful approved smoke read, without logging the assertion. Keep the client secret out of Worker configuration and the repository.
4. In the private Codex Cloud environment keep **Restricted** networking, and allow only the existing production Worker hostname as the new custom host. Add Personal vault **HTTP secrets** for the Access client ID and secret. Expose their HTTP placeholders to the client as `WAREHOUSE_HTTP_CLIENT_ID` and `WAREHOUSE_HTTP_CLIENT_SECRET`, both scoped to that hostname. The client sends these placeholders as `CF-Access-Client-Id` and `CF-Access-Client-Secret`. The Cloud proxy supplies the real values. Use the Warehouse GET path scope if the editor offers path rules. Cloudflare's independent path policy remains required. Do not use shell-visible secret values, the Cloudflare API hostname, a D1 API token, or a human Access session.
5. After separately approved deployment and credential activation, make one authenticated GET to `status` and one bounded symbol read. Verify anonymous access fails, other audiences and alternate Worker/preview hosts fail, and the service identity is denied by the human diagnostics identity-only GET. Use local fixtures for production action-method rejection. Do not send an operator POST as a smoke test. Check public research still loads and human diagnostics still accepts the authorized operator. Repeat the status read in a fresh private Cloud task. Report status codes and high-level counts without auth headers or licensed data. To suspend the service after separate authorization, remove the dedicated Access grant or unset its Worker configuration.

Example smoke request after approval. Use the placeholder bindings from step 4 and the approved hostname as `WAREHOUSE_HOST`. Keep TLS verification enabled. Leave tracing and redirects disabled.

```sh
curl --silent --show-error --max-time 15 --output /dev/null --write-out '%{http_code}\n' \
  --header "CF-Access-Client-Id: ${WAREHOUSE_HTTP_CLIENT_ID:?}" \
  --header "CF-Access-Client-Secret: ${WAREHOUSE_HTTP_CLIENT_SECRET:?}" \
  "https://${WAREHOUSE_HOST:?}/diagnostics/warehouse/v1/status"
```

[Cloudflare Access service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) · [Access application token fields](https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/application-token/) · [Official Access token validation](https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/).

## Review and verification

The local fixtures use signed assertions and an in-memory migrated SQLite database switched to query-only before serving data. They verify auth failures, operator isolation, inputs and limits, provenance projections, and quarantine/issuer behavior. Run `node --test test/warehouse-api.test.js test/current-reader.test.js` and `npm run build`. The review Worker can also be bundled with `npx wrangler deploy --config wrangler.review.jsonc --dry-run`. Both commands build only.

PR #105 includes main `f594f00da661f431f60a3bac22932dea3104f1ea` (Stock Report PR #104). The Stock Report implementation, fixtures and reviewed evidence match that base. Warehouse coverage adds its newly recognized investing cash-flow field as an individual raw projection. This release uses the existing bindings and schema. It requires no D1 migration.

The checked-in GitHub workflow performs validation and a dry-run build. The December 27 owner-verified Builds checkpoint records preview builds off and production builds on `main`. The Cloud environment could not independently recheck the effective dashboard settings. Confirm those settings and the exact approved head before separately authorizing any production rollout. Keep Historical Phase 2 and existing operational controls at their saved checkpoints. The existing Stock Report FMP allocation remains 100 initial attempts and zero retries. [Deployment safeguards](deployment-config-preservation.md)
