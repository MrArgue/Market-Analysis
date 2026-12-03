import {
  ingestionSeriesCounts,
  validationFailure,
  failureRequestKey,
} from "./ingestion-diagnostics.js";
import {
  ingestionMilestones,
  hashManifest,
  inheritedQuarantines,
} from "./ingestion-milestones.js";
import { createExpansionOperator } from "./fundamental-expansion.js";
import { ingestionProvider, IngestionStop } from "./ingestion-provider.js";
import {
  commitAutomaticQuarantine,
  reconciliationRows,
} from "./automatic-quarantine.js";
import {
  financialQuarantineReview,
  approveFinancialQuarantine,
} from "./ingestion-quarantine.js";

const enabled = (env) =>
  ["approved-v1", "validation-27"].includes(env.INGESTION_ENABLED) &&
  !!env.INGESTION_QUEUE?.send;
const stmt = (env, q, ...args) => env.DB.prepare(q).bind(...args);
const get = (env, q, ...args) => stmt(env, q, ...args).first();
const run = (env, q, ...args) => stmt(env, q, ...args).run();
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
function createIngestionService(ingestionManifest) {
  const ingestionSpec = ingestionManifest.spec;
  const ingestionManifestHash = () => hashManifest(ingestionManifest);
  const prefix = ingestionSpec.id + ":";
  const json = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  const view = (job) =>
    job
      ? {
          id: job.id,
          universe: ingestionSpec.id,
          target: ingestionSpec.target,
          manifestHash: job.manifest_hash,
          state: job.state,
          unitsCompleted: job.seq,
          providerAttempts: job.consumed,
          providerRemaining: job.attempt_ceiling - job.consumed,
          attemptCeiling: job.attempt_ceiling,
          lastCheckpoint: job.checkpoint_at,
          error: job.error_code,
          retryNotBefore: job.retry_not_before,
          retryPermitted: !!job.retry_permitted,
        }
      : null;
  async function engineJob(env) {
    const row = await get(
      env,
      "SELECT payload FROM market_history_cache WHERE cache_key=?",
      prefix + "job",
    );
    return row ? JSON.parse(row.payload) : null;
  }
  async function enqueueIntent(env, id, seq, now) {
    await env.DB.batch([
      stmt(
        env,
        "INSERT OR IGNORE INTO ingestion_units(job_id,seq,state) VALUES(?,?,'pending')",
        id,
        seq,
      ),
      stmt(
        env,
        "INSERT OR IGNORE INTO ingestion_outbox(job_id,seq,due_at) VALUES(?,?,?)",
        id,
        seq,
        now,
      ),
    ]);
  }

  // Call only after the existing native Access + same-origin POST guards.
  async function ingestionOperator(env, input, clock = Date.now, actor = null) {
    if (["create", "resume"].includes(input.action) && !enabled(env))
      return json(
        { error: "Server ingestion is not enabled; no operation started." },
        503,
      );
    try {
      const now = clock();
      let job = await get(
        env,
        "SELECT * FROM ingestion_jobs WHERE scope=?",
        ingestionSpec.id,
      );
      if (input.action === "quarantine") {
        if (!actor || actor !== env.DIAGNOSTICS_AUTHORIZED_EMAIL)
          return json({ error: "Verified diagnostic operator required." }, 403);
        const result = await approveFinancialQuarantine(
          env.DB,
          job,
          job ? await engineJob(env) : null,
          ingestionManifest,
          input,
          actor,
          now,
        );
        return json(result.data, result.status);
      }
      if (input.action === "status") {
        const engine = job ? await engineJob(env) : null;
        const priorRecord =
          !engine && ingestionSpec.previousScope
            ? await get(
                env,
                "SELECT payload FROM market_history_cache WHERE cache_key=?",
                ingestionSpec.previousScope + ":job",
              )
            : null;
        const retainedExceptions = priorRecord
          ? await inheritedQuarantines(
              JSON.parse(priorRecord.payload),
              ingestionSpec,
            )
          : [];
        const counts = job
          ? await stmt(
              env,
              "SELECT state,count(*) n FROM ingestion_attempts WHERE job_id=? GROUP BY state",
              job.id,
            ).all()
          : { results: [] };
        const requestClasses =
          job && ingestionSpec.initialAttemptCeiling
            ? await stmt(
                env,
                "SELECT ordinal,count(*) n FROM ingestion_attempts WHERE job_id=? GROUP BY ordinal",
                job.id,
              ).all()
            : { results: [] };
        const receiptKey = failureRequestKey(engine);
        const receipt =
          receiptKey && job
            ? await get(
                env,
                "SELECT state,ordinal,http,json_array_length(receipt) row_count FROM ingestion_attempts WHERE job_id=? AND request_key=? ORDER BY ordinal DESC LIMIT 1",
                job.id,
                receiptKey,
              )
            : null;
        const decisions = job
          ? await stmt(
              env,
              "SELECT payload FROM market_history_cache WHERE cache_key>=? AND cache_key<? ORDER BY cache_key LIMIT 5",
              prefix + "decision:fundamentals:",
              prefix + "decision:fundamentals:\uffff",
            ).all()
          : { results: [] };
        const pendingMarker = receiptKey?.startsWith("financial:")
          ? await get(
              env,
              "SELECT payload FROM market_history_cache WHERE cache_key=?",
              prefix +
                "quarantine:fundamentals:" +
                engine.work[engine.cursor].symbol,
            )
          : null;
        const pending = pendingMarker
          ? JSON.parse(pendingMarker.payload)
          : null;
        const exceptions = engine?.quarantines ?? retainedExceptions;
        const reconciliation =
          engine && ingestionSpec.target === 1011
            ? reconciliationRows(
                engine,
                (
                  await stmt(
                    env,
                    "SELECT job_id,request_key,ordinal,state,http FROM ingestion_attempts",
                  ).all()
                ).results,
                validationFailure(engine),
                pending,
              )
            : [];
        return json({
          quarantineReview: pending
            ? null
            : await financialQuarantineReview(
                env.DB,
                job,
                engine,
                ingestionManifest,
              ),
          quarantineDecisions: decisions.results.map((r) =>
            JSON.parse(r.payload),
          ),
          validationFailure: validationFailure(engine, receipt),
          job: view(job),
          executionMode: env.INGESTION_ENABLED ?? "disabled",
          companiesCompleted: engine
            ? engine.reusedCompanies.length +
              engine.completedCompanies.filter(
                (s) => !engine.reusedCompanies.includes(s),
              ).length
            : 0,
          preflight:
            engine?.state === "preparing" ? engine.preflightPhase : null,
          currentUnit:
            engine?.state === "preparing"
              ? {
                  type: "preflight",
                  phase: engine.preflightPhase,
                  index: engine.preflightCursor,
                }
              : (engine?.work[engine.cursor] ??
                (engine?.state === "ready"
                  ? null
                  : { type: "coverage", index: engine?.coverageCursor ?? 0 })),
          attemptStates: Object.fromEntries(
            counts.results.map((r) => [r.state, r.n]),
          ),
          ...(ingestionSpec.initialAttemptCeiling
            ? {
                initialAttemptsConsumed:
                  requestClasses.results.find((r) => r.ordinal === 1)?.n ?? 0,
                retryAttemptsConsumed:
                  requestClasses.results.find((r) => r.ordinal === 2)?.n ?? 0,
              }
            : {}),
          workUnits: engine?.work.length ?? 0,
          coverageCompleted: engine?.coverageCursor ?? 0,
          ...ingestionSeriesCounts(engine, ingestionManifest.members),
          companiesWithBoth: engine
            ? new Set(
                [
                  ...engine.reusedCompanies,
                  ...engine.completedCompanies,
                ].filter((symbol) =>
                  [
                    ...(engine.reusedPrices ?? []),
                    ...(engine.completedPrices ?? []),
                  ].includes(symbol),
                ),
              ).size
            : 0,
          exceptions:
            pending &&
            !exceptions.some(
              (q) =>
                q.symbol === pending.symbol && q.dataset === pending.dataset,
            )
              ? [...exceptions, pending]
              : exceptions,
          companiesProcessed: engine
            ? engine.reusedCompanies.length +
              engine.completedCompanies.length +
              (engine.quarantines ?? []).filter(
                (q) => q.dataset === "fundamental-statements",
              ).length
            : 0,
          warnings: engine?.quality ?? [],
          datasetReconciliation: reconciliation,
          providerRequests: 0,
        });
      }
      const keys = [
        "action",
        "confirm",
        "id",
        "creationKey",
        "recoveryBookmark",
        "retryProvider",
      ];
      if (
        input.confirm !== true ||
        Object.keys(input).some((k) => !keys.includes(k)) ||
        !["create", "pause", "resume", "cancel"].includes(input.action)
      )
        return json({ error: "Explicit fixed-universe action required." }, 400);
      if (input.action === "create") {
        if (
          !/^[a-zA-Z0-9_-]{16,80}$/.test(input.creationKey ?? "") ||
          !/^[-a-zA-Z0-9_: .]{10,160}$/.test(input.recoveryBookmark ?? "")
        )
          return json(
            { error: "Creation key and recovery bookmark required." },
            400,
          );
        if (job)
          return job.creation_key === input.creationKey
            ? ingestionOperator(env, { action: "status" }, clock)
            : json(
                {
                  error:
                    "This frozen milestone already exists; its budget cannot reset.",
                },
                409,
              );
        const meter = await env.DB.prepare("SELECT 1 AS ok").run(),
          bytes = meter.meta?.size_after;
        if (
          !Number.isFinite(bytes) ||
          bytes <= 0 ||
          bytes + (ingestionSpec.requiredHeadroomBytes ?? 450000000) >
            ingestionSpec.maxDatabaseBytes
        )
          return json({ error: "Verified database headroom required." }, 507);
        const old = await get(
          env,
          "SELECT payload FROM market_history_cache WHERE cache_key='fundamental-milestone-100-v1:job'",
        );
        if (!old || JSON.parse(old.payload).state !== "ready")
          return json(
            { error: "Completed 100-company checkpoint required." },
            409,
          );
        if (ingestionSpec.previousScope) {
          const prior = await get(
            env,
            "SELECT * FROM ingestion_jobs WHERE scope=?",
            ingestionSpec.previousScope,
          );
          const priorEngine = await get(
            env,
            "SELECT payload FROM market_history_cache WHERE cache_key=?",
            ingestionSpec.previousScope + ":job",
          );
          const unsettled =
            prior &&
            (await get(
              env,
              "SELECT 1 n FROM ingestion_attempts WHERE job_id=? AND state!='checked' LIMIT 1",
              prior.id,
            ));
          const accounting =
            prior &&
            (await get(
              env,
              "SELECT count(*) n,count(DISTINCT request_key) keys FROM ingestion_attempts WHERE job_id=?",
              prior.id,
            ));
          if (
            !prior ||
            prior.state !== "ready" ||
            prior.consumed !== ingestionSpec.previousAttempts ||
            accounting?.n !== prior.consumed ||
            accounting?.keys !== prior.consumed ||
            prior.manifest_hash !==
              (await hashManifest(
                Object.values(ingestionMilestones).find(
                  (m) => m.spec.id === ingestionSpec.previousScope,
                ),
              )) ||
            (ingestionSpec.previousJobId &&
              prior.id !== ingestionSpec.previousJobId) ||
            (ingestionSpec.previousSequence &&
              prior.seq !== ingestionSpec.previousSequence) ||
            !priorEngine ||
            unsettled
          )
            return json(
              {
                error:
                  "Verified completed predecessor checkpoint and accounting required.",
              },
              409,
            );
          try {
            await inheritedQuarantines(
              JSON.parse(priorEngine.payload),
              ingestionSpec,
            );
          } catch {
            return json(
              { error: "Prior quarantine register requires review." },
              409,
            );
          }
        }
        const id = crypto.randomUUID(),
          hash = await ingestionManifestHash();
        // Atomic uniqueness protects simultaneous create requests; the same key
        // returns the existing job if the HTTP acknowledgement was lost.
        await env.DB.batch([
          stmt(
            env,
            "INSERT OR IGNORE INTO ingestion_jobs(id,creation_key,scope,manifest_hash,manifest,recovery_bookmark,state,attempt_ceiling,created_at,updated_at) VALUES(?,?,?,?,?,?,'queued',?,?,?)",
            id,
            input.creationKey,
            ingestionSpec.id,
            hash,
            JSON.stringify(ingestionManifest),
            input.recoveryBookmark,
            ingestionSpec.providerCeiling,
            now,
            now,
          ),
          stmt(
            env,
            "INSERT OR IGNORE INTO ingestion_units(job_id,seq,state) SELECT id,0,'pending' FROM ingestion_jobs WHERE creation_key=?",
            input.creationKey,
          ),
          stmt(
            env,
            "INSERT OR IGNORE INTO ingestion_outbox(job_id,seq,due_at) SELECT id,0,? FROM ingestion_jobs WHERE creation_key=?",
            now,
            input.creationKey,
          ),
        ]);
        job = await get(
          env,
          "SELECT * FROM ingestion_jobs WHERE scope=?",
          ingestionSpec.id,
        );
        if (!job || job.creation_key !== input.creationKey)
          return json({ error: "Another job owns this milestone." }, 409);
      } else {
        if (!job || job.id !== input.id)
          return json({ error: "Saved job ID required." }, 409);
        if (input.action === "pause")
          await run(
            env,
            "UPDATE ingestion_jobs SET state='paused',updated_at=? WHERE id=? AND state IN('queued','running')",
            now,
            job.id,
          );
        if (input.action === "cancel")
          await run(
            env,
            "UPDATE ingestion_jobs SET state='cancelled',updated_at=? WHERE id=? AND state NOT IN('ready','cancelled')",
            now,
            job.id,
          );
        if (input.action === "resume") {
          if (
            job.error_code === "validation_checkpoint" &&
            env.INGESTION_ENABLED !== "approved-v1"
          )
            return json(
              {
                error:
                  "Validation checkpoint retained; enable full mode only after successful validation.",
              },
              409,
            );
          if (job.state !== "paused")
            return json({ error: "Only a paused job may resume." }, 409);
          if (
            [
              "uncertain_provider_outcome",
              "budget_exhausted",
              "provider_access_denied",
            ].includes(job.error_code)
          )
            return json(
              {
                error:
                  "Outcome/budget/access review required; resume cannot override this stop.",
              },
              409,
            );
          if (
            job.error_code === "provider_http_failure" &&
            input.retryProvider !== true
          )
            return json(
              {
                error:
                  "Explicit provider retry confirmation required; it consumes the existing budget.",
              },
              409,
            );
          const uncertain = await get(
            env,
            "SELECT 1 AS n FROM ingestion_attempts WHERE job_id=? AND state IN('reserved','uncertain') LIMIT 1",
            job.id,
          );
          if (uncertain)
            return json(
              {
                error:
                  "Uncertain provider outcome requires separate reconciliation.",
              },
              409,
            );
          if (job.retry_not_before > now)
            return json(
              { error: "Provider retry delay has not elapsed." },
              429,
            );
          await run(
            env,
            "UPDATE ingestion_jobs SET state='queued',updated_at=?,error_code=NULL,retry_permitted=? WHERE id=? AND state='paused'",
            now,
            input.retryProvider === true ? 1 : 0,
            job.id,
          );
          await enqueueIntent(env, job.id, job.seq, now);
        }
      }
      // Sending is best effort; the committed outbox survives queue outages.
      try {
        await repairIngestion(env, clock);
      } catch {}
      job = await get(
        env,
        "SELECT * FROM ingestion_jobs WHERE scope=?",
        ingestionSpec.id,
      );
      return ingestionOperator(env, { action: "status" }, clock);
    } catch {
      return json(
        { error: "Ingestion storage unavailable; saved state is retained." },
        503,
      );
    }
  }

  async function repairIngestion(env, clock = Date.now) {
    if (!enabled(env)) return;
    const now = clock();
    // No new jobs or provider requests: dispatch only an approved current unit.
    const candidates = await stmt(
      env,
      "SELECT o.job_id,o.seq,j.manifest_hash FROM ingestion_outbox o JOIN ingestion_jobs j ON j.id=o.job_id JOIN ingestion_units u ON u.job_id=o.job_id AND u.seq=o.seq WHERE j.scope=? AND j.state IN('queued','running') AND j.seq=o.seq AND j.lease_until<=? AND j.retry_not_before<=? AND u.state='pending' AND o.due_at<=? AND o.send_until<=? LIMIT 1",
      ingestionSpec.id,
      now,
      now,
      now,
      now,
    ).all();
    for (const row of candidates.results) {
      const token = crypto.randomUUID();
      const claimed = await get(
        env,
        "UPDATE ingestion_outbox SET send_token=?,send_until=? WHERE job_id=? AND seq=? AND send_until<=? RETURNING job_id",
        token,
        now + 60000,
        row.job_id,
        row.seq,
        now,
      );
      if (!claimed) continue;
      try {
        await env.INGESTION_QUEUE.send(
          { jobId: row.job_id, seq: row.seq, manifestHash: row.manifest_hash },
          { contentType: "json" },
        );
        await run(
          env,
          "UPDATE ingestion_outbox SET last_sent_at=?,due_at=?,send_until=0,send_token=NULL WHERE job_id=? AND seq=? AND send_token=?",
          clock(),
          clock() + 180000,
          row.job_id,
          row.seq,
          token,
        );
      } catch {
        await run(
          env,
          "UPDATE ingestion_outbox SET due_at=?,send_until=0,send_token=NULL WHERE job_id=? AND seq=? AND send_token=?",
          clock() + 60000,
          row.job_id,
          row.seq,
          token,
        );
      }
    }
  }

  async function consumeIngestion(
    batch,
    env,
    {
      clock = Date.now,
      fetchImpl = fetch,
      engineFactory = createExpansionOperator,
    } = {},
  ) {
    if (!enabled(env)) {
      for (const message of batch.messages) message.ack();
      return;
    }
    for (const message of batch.messages) {
      const b = message.body;
      if (
        !b ||
        Object.keys(b).sort().join(",") !== "jobId,manifestHash,seq" ||
        typeof b.jobId !== "string" ||
        !Number.isSafeInteger(b.seq) ||
        b.seq < 0 ||
        b.manifestHash !== (await ingestionManifestHash())
      ) {
        message.ack();
        continue;
      }
      const token = crypto.randomUUID(),
        now = clock();
      let job;
      try {
        job = await get(
          env,
          "UPDATE ingestion_jobs SET state='running',lease_token=?,lease_until=?,updated_at=? WHERE id=? AND manifest_hash=? AND seq=? AND state IN('queued','running') AND lease_until<=? AND retry_not_before<=? RETURNING *",
          token,
          now + 180000,
          now,
          b.jobId,
          b.manifestHash,
          b.seq,
          now,
          now,
        );
        if (!job) {
          message.ack();
          continue;
        }
        let failure = null,
          retryAt = 0;
        const guard = async (phase) => {
          const current = await get(
            env,
            "SELECT state,lease_token,lease_until FROM ingestion_jobs WHERE id=?",
            job.id,
          );
          if (
            !enabled(env) ||
            current?.lease_token !== token ||
            current.lease_until <= clock()
          )
            throw new IngestionStop("lease_lost");
          if (phase !== "commit" && current.state !== "running")
            throw new IngestionStop("operator_stopped");
        };
        const requestUnit = ingestionProvider({
          env,
          jobId: job.id,
          token,
          guard,
          clock,
          fetchImpl,
          attemptBudgets: ingestionSpec.initialAttemptCeiling
            ? {
                initial: ingestionSpec.initialAttemptCeiling,
                retries: ingestionSpec.retryAttemptCeiling,
              }
            : null,
          onStop: (code, at) => {
            failure = code;
            retryAt = at;
          },
        });
        let saved = await engineJob(env);
        const previousEngine =
          !saved && ingestionSpec.previousScope
            ? JSON.parse(
                (
                  await get(
                    env,
                    "SELECT payload FROM market_history_cache WHERE cache_key=?",
                    ingestionSpec.previousScope + ":job",
                  )
                ).payload,
              )
            : null;
        const engine = engineFactory(ingestionManifest, {
          boundedPreflight: true,
          inheritedQuarantines: previousEngine
            ? await inheritedQuarantines(previousEngine, ingestionSpec)
            : [],
          inheritedQuality: previousEngine?.quality ?? [],
          datasetQuarantine: true,
          automaticDatasetQuarantine: ingestionSpec.target === 1011,
          commitAutomaticQuarantine: (q) =>
            commitAutomaticQuarantine(env.DB, job, token, q, clock()),
          jobId: job.id,
          guard,
          requestUnit,
          readPriceReceipt: async (symbol, index) => {
            const row = await get(
              env,
              "SELECT receipt FROM ingestion_attempts WHERE job_id=? AND request_key=? AND state='checked' ORDER BY ordinal DESC LIMIT 1",
              job.id,
              "price:" + symbol + ":" + index,
            );
            return row
              ? { state: "checked", rows: JSON.parse(row.receipt) }
              : null;
          },
          attempts: async () =>
            Number(
              (
                await get(
                  env,
                  "SELECT consumed FROM ingestion_jobs WHERE id=?",
                  job.id,
                )
              ).consumed,
            ),
        });

        if (saved && saved.id !== job.id)
          throw new IngestionStop("engine_identity_conflict");
        const seq = saved?.engineSequence ?? 0;
        if (seq !== b.seq && seq !== b.seq + 1)
          throw new IngestionStop("checkpoint_conflict");
        if (seq === b.seq) {
          const response = await engine(
            env,
            {
              confirm: true,
              action:
                !saved || saved.state === "preparing"
                  ? "start"
                  : saved.state === "paused"
                    ? "retry"
                    : "step",
              id: job.id,
              recoveryBookmark: job.recovery_bookmark,
            },
            fetchImpl,
            clock,
          );
          if (!response.ok) {
            const result = await response.json();
            // Legacy per-engine lock may survive a terminated invocation.
            if (result.error === "Another milestone step is active") {
              failure = "rate_hold";
              retryAt = clock() + 120000;
            }
            const code = failure ?? "engine_validation_failed";
            const temporary = code === "rate_hold";
            await run(
              env,
              "UPDATE ingestion_jobs SET state=CASE WHEN state IN('paused','cancelled') THEN state ELSE ? END,error_code=?,retry_not_before=?,lease_token=NULL,lease_until=0,updated_at=? WHERE id=? AND lease_token=?",
              temporary ? "queued" : "paused",
              code,
              retryAt,
              clock(),
              job.id,
              token,
            );
            await run(
              env,
              "UPDATE ingestion_outbox SET due_at=?,send_until=0 WHERE job_id=? AND seq=?",
              temporary ? retryAt : clock(),
              job.id,
              b.seq,
            );
            message.ack();
            continue;
          }
          saved = await engineJob(env);
        }
        if (saved?.engineSequence !== b.seq + 1)
          throw new IngestionStop("checkpoint_conflict");
        await guard("commit");
        const next = b.seq + 1,
          state = saved.state === "ready" ? "ready" : "queued";
        // Checkpoint, completion and next dispatch intent commit together.
        await env.DB.batch([
          stmt(
            env,
            "UPDATE ingestion_jobs SET seq=?,state=CASE WHEN state IN('paused','cancelled') THEN state ELSE ? END,checkpoint_at=?,updated_at=?,error_code=NULL,retry_permitted=0,lease_token=NULL,lease_until=0 WHERE id=? AND lease_token=? AND seq=?",
            next,
            state,
            clock(),
            clock(),
            job.id,
            token,
            b.seq,
          ),
          stmt(
            env,
            "UPDATE ingestion_units SET state='done',done_at=? WHERE job_id=? AND seq=? AND EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=? AND seq=?)",
            clock(),
            job.id,
            b.seq,
            job.id,
            next,
          ),
          stmt(
            env,
            "DELETE FROM ingestion_outbox WHERE job_id=? AND seq=? AND EXISTS(SELECT 1 FROM ingestion_units WHERE job_id=? AND seq=? AND state='done')",
            job.id,
            b.seq,
            job.id,
            b.seq,
          ),
          stmt(
            env,
            "INSERT OR IGNORE INTO ingestion_units(job_id,seq,state) SELECT id,seq,'pending' FROM ingestion_jobs WHERE id=? AND seq=? AND state NOT IN('ready','cancelled')",
            job.id,
            next,
          ),
          stmt(
            env,
            "INSERT OR IGNORE INTO ingestion_outbox(job_id,seq,due_at) SELECT id,seq,? FROM ingestion_jobs WHERE id=? AND seq=? AND state IN('queued','running')",
            clock(),
            job.id,
            next,
          ),
        ]);
        message.ack();
        await repairIngestion(env, clock);
      } catch (error) {
        if (job) {
          try {
            await run(
              env,
              "UPDATE ingestion_jobs SET state=CASE WHEN state='cancelled' THEN state ELSE 'paused' END,error_code=?,updated_at=?,lease_token=NULL,lease_until=0 WHERE id=? AND lease_token=?",
              error instanceof IngestionStop
                ? error.code
                : "storage_interrupted",
              clock(),
              job.id,
              token,
            );
          } catch {}
        }
        // Infrastructure retry rechecks the same unit/receipts, never blindly calls
        // the provider. Cron can also recover a lost/dead-lettered wakeup.
        message.retry({ delaySeconds: 180 });
      }
    }
  }

  return { ingestionOperator, consumeIngestion, repairIngestion };
}
const services = Object.fromEntries(
  Object.entries(ingestionMilestones).map(([target, manifest]) => [
    target,
    createIngestionService(manifest),
  ]),
);
function scopedEnv(env, target) {
  const flag =
    target === 1011
      ? "INGESTION_FULL_ENABLED"
      : target === 500
        ? "INGESTION_500_ENABLED"
        : null;
  return flag
    ? {
        ...env,
        INGESTION_ENABLED:
          env[flag] === "approved-v1" ? "approved-v1" : "disabled",
      }
    : env;
}
export async function ingestionOperator(
  env,
  input,
  clock = Date.now,
  actor = null,
) {
  const target = input.milestone ?? 250;
  if (!Number.isInteger(target) || !services[target])
    return json({ error: "Unknown fixed milestone." }, 400);
  const { milestone, ...action } = input;
  const response = await services[target].ingestionOperator(
    scopedEnv(env, target),
    action,
    clock,
    actor,
  );
  const data = await response.json();
  return json(
    {
      ...data,
      milestone: target,
      approvedTarget: ingestionMilestones[target].spec.target,
      approvedProviderBudget: ingestionMilestones[target].spec.providerCeiling,
      ...(target === 1011
        ? {
            initialProviderBudget:
              ingestionMilestones[target].spec.initialAttemptCeiling,
            retryProviderBudget:
              ingestionMilestones[target].spec.retryAttemptCeiling,
          }
        : {}),
    },
    response.status,
  );
}
export async function consumeIngestion(batch, env, options = {}) {
  for (const message of batch.messages) {
    let target;
    for (const [key, manifest] of Object.entries(ingestionMilestones))
      if (message.body?.manifestHash === (await hashManifest(manifest)))
        target = Number(key);
    if (!target) {
      message.ack();
      continue;
    }
    await services[target].consumeIngestion(
      { messages: [message] },
      scopedEnv(env, target),
      options,
    );
  }
}
export async function repairIngestion(env, clock = Date.now) {
  for (const target of Object.keys(ingestionMilestones).map(Number))
    await services[target].repairIngestion(scopedEnv(env, target), clock);
}
