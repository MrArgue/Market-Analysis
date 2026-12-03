import { validationSymbols } from "./ingestion-manifest.js";
// Queue redelivery is not authorization for a new external request.
export class IngestionStop extends Error {
  constructor(code, retryAt = 0) {
    super(code);
    this.code = code;
    this.retryAt = retryAt;
  }
}
export function retryAfter(value, now) {
  const seconds = /^\d+$/.test(value ?? "") ? Number(value) : null;
  const until = seconds === null ? Date.parse(value) : now + seconds * 1000;
  return Math.max(now + 60000, Number.isFinite(until) ? until : now + 60000);
}
export function ingestionProvider({
  env,
  jobId,
  token,
  guard,
  clock = Date.now,
  fetchImpl = fetch,
  onStop = () => {},
  attemptBudgets = null,
}) {
  const db = env.DB;
  const first = (q, ...args) =>
    db
      .prepare(q)
      .bind(...args)
      .first();
  const run = (q, ...args) =>
    db
      .prepare(q)
      .bind(...args)
      .run();
  const stop = (code, at = 0) => {
    onStop(code, at);
    throw new IngestionStop(code, at);
  };
  return async function request(key, details, url, options) {
    try {
      await guard("request");
      const prior = await first(
        "SELECT * FROM ingestion_attempts WHERE job_id=? AND request_key=? ORDER BY ordinal DESC LIMIT 1",
        jobId,
        key,
      );
      if (prior?.state === "checked")
        return { rows: JSON.parse(prior.receipt), attempt: prior.ordinal };
      if (prior && ["reserved", "uncertain"].includes(prior.state))
        return stop("uncertain_provider_outcome");
      const now = clock(),
        job = await first("SELECT * FROM ingestion_jobs WHERE id=?", jobId);
      if (
        prior &&
        (job.retry_permitted !== 1 ||
          prior.ordinal >= 2 ||
          ![429, 500, 502, 503, 504].includes(prior.http))
      )
        return stop("provider_retry_not_authorized");
      if (prior?.retry_at > now) return stop("rate_hold", prior.retry_at);
      const hold = await first(
        "SELECT payload FROM market_history_cache WHERE cache_key='monitor-v1:provider-hold'",
      );
      if (hold && JSON.parse(hold.payload).until > now)
        return stop("rate_hold", JSON.parse(hold.payload).until);
      if (job.consumed >= job.attempt_ceiling) return stop("budget_exhausted");
      if (attemptBudgets) {
        const split = await first(
          "SELECT sum(CASE WHEN ordinal=1 THEN 1 ELSE 0 END) initial,sum(CASE WHEN ordinal=2 THEN 1 ELSE 0 END) retries FROM ingestion_attempts WHERE job_id=?",
          jobId,
        );
        if (
          prior
            ? (split.retries ?? 0) >= attemptBudgets.retries
            : (split.initial ?? 0) >= attemptBudgets.initial
        )
          return stop("budget_exhausted");
      }
      const limit =
        env.INGESTION_ENABLED === "validation-27" ? 27 : job.attempt_ceiling;
      if (
        env.INGESTION_ENABLED === "validation-27" &&
        (job.consumed >= 27 || !validationSymbols.includes(details.symbol))
      )
        return stop("validation_checkpoint");
      const rate = await first(
        "INSERT INTO market_history_cache(cache_key,payload,fetched_at) VALUES('monitor-v1:provider-budget',json_array(?),?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_insert((SELECT json_group_array(value) FROM json_each(market_history_cache.payload) WHERE value>?), '$[#]', ?),fetched_at=? WHERE (SELECT count(*) FROM json_each(market_history_cache.payload) WHERE value>?)<550 RETURNING cache_key",
        now,
        now,
        now - 60000,
        now,
        now,
        now - 60000,
      );
      if (!rate) return stop("rate_hold", now + 60000);
      // Reservation and lifetime budget debit are one SQLite statement/trigger.
      const ordinal = (prior?.ordinal ?? 0) + 1;
      const claim = await first(
        "INSERT INTO ingestion_attempts(job_id,request_key,ordinal,state,reserved_at) SELECT ?,?,?,'reserved',? FROM ingestion_jobs WHERE id=? AND state='running' AND lease_token=? AND lease_until>? AND consumed<attempt_ceiling AND consumed<? RETURNING ordinal",
        jobId,
        key,
        ordinal,
        now,
        jobId,
        token,
        now,
        limit,
      );
      if (!claim) return stop("claim_rejected");
      let response;
      try {
        response = await fetchImpl(url, {
          ...options,
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        await run(
          "UPDATE ingestion_attempts SET state='uncertain',finished_at=? WHERE job_id=? AND request_key=? AND ordinal=?",
          clock(),
          jobId,
          key,
          ordinal,
        );
        return stop("uncertain_provider_outcome");
      }
      if (!response.ok) {
        const at =
          response.status === 429
            ? retryAfter(response.headers.get("Retry-After"), clock())
            : 0;
        await response.body?.cancel();
        await guard("commit");
        await run(
          "UPDATE ingestion_attempts SET state='failed',http=?,retry_at=?,finished_at=? WHERE job_id=? AND request_key=? AND ordinal=?",
          response.status,
          at,
          clock(),
          jobId,
          key,
          ordinal,
        );
        if (at)
          await run(
            "INSERT INTO market_history_cache VALUES('monitor-v1:provider-hold',?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=json_object('until',MAX(COALESCE(json_extract(market_history_cache.payload,'$.until'),0),json_extract(excluded.payload,'$.until'))),fetched_at=excluded.fetched_at",
            JSON.stringify({ until: at }),
            clock(),
          );
        return stop(
          [402, 403].includes(response.status)
            ? "provider_access_denied"
            : "provider_http_failure",
          at,
        );
      }
      // A partially received, malformed, oversized or unsaved response is never
      // automatically requested again. The reserved debit remains consumed.
      let text = "",
        bytes = 0,
        rows;
      try {
        const reader = response.body.getReader(),
          decoder = new TextDecoder();
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.byteLength;
          if (bytes > 1700000) {
            await reader.cancel();
            throw Error();
          }
          text += decoder.decode(chunk.value, { stream: true });
        }
        text += decoder.decode();
        rows = JSON.parse(text);
        if (
          !Array.isArray(rows) ||
          rows.length > 3000 ||
          text.includes(env.FMP_API_KEY)
        )
          throw Error();
        text = JSON.stringify(rows);
        if (new TextEncoder().encode(text).length > 1500000) throw Error();
      } catch {
        return stop("uncertain_provider_outcome");
      }
      await guard("commit");
      await run(
        "UPDATE ingestion_attempts SET state='checked',http=200,receipt=?,bytes=?,finished_at=? WHERE job_id=? AND request_key=? AND ordinal=? AND state='reserved'",
        text,
        bytes,
        clock(),
        jobId,
        key,
        ordinal,
      );
      return { rows, attempt: ordinal };
    } catch (error) {
      if (error instanceof IngestionStop) throw error;
      onStop("storage_or_lease_interrupted", 0);
      throw new IngestionStop("storage_or_lease_interrupted");
    }
  };
}
