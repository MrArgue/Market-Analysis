-- Additive only. Apply separately after implementation/deployment approval.
CREATE TABLE ingestion_jobs (
 id TEXT PRIMARY KEY,
 creation_key TEXT NOT NULL UNIQUE,
 scope TEXT NOT NULL,
 manifest_hash TEXT NOT NULL,
 manifest TEXT NOT NULL,
 recovery_bookmark TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','running','paused','cancelled','ready')),
 seq INTEGER NOT NULL DEFAULT 0 CHECK(seq>=0),
 attempt_ceiling INTEGER NOT NULL CHECK(attempt_ceiling=1350),
 consumed INTEGER NOT NULL DEFAULT 0 CHECK(consumed>=0 AND consumed<=attempt_ceiling),
 lease_token TEXT,
 lease_until INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 checkpoint_at INTEGER,
 error_code TEXT,
 retry_not_before INTEGER NOT NULL DEFAULT 0,
 retry_permitted INTEGER NOT NULL DEFAULT 0 CHECK(retry_permitted IN(0,1)),
 CHECK(length(manifest)<250000)
);
-- Paused jobs retain ownership. Cancellation permits recovery jobs only through
-- the unique frozen scope below; this milestone cannot reset its spent budget.
CREATE UNIQUE INDEX ingestion_one_scope ON ingestion_jobs(scope);
CREATE UNIQUE INDEX ingestion_one_active ON ingestion_jobs((1)) WHERE state IN('queued','running','paused');
CREATE TABLE ingestion_units (
 job_id TEXT NOT NULL REFERENCES ingestion_jobs(id),
 seq INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN('pending','done')),
 done_at INTEGER,
 PRIMARY KEY(job_id,seq)
);
CREATE TABLE ingestion_outbox (
 job_id TEXT NOT NULL,
 seq INTEGER NOT NULL,
 due_at INTEGER NOT NULL,
 send_token TEXT,
 send_until INTEGER NOT NULL DEFAULT 0,
 last_sent_at INTEGER,
 PRIMARY KEY(job_id,seq),
 FOREIGN KEY(job_id,seq) REFERENCES ingestion_units(job_id,seq)
);
CREATE INDEX ingestion_outbox_due ON ingestion_outbox(due_at);
CREATE TABLE ingestion_attempts (
 job_id TEXT NOT NULL REFERENCES ingestion_jobs(id),
 request_key TEXT NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal IN(1,2)),
 state TEXT NOT NULL CHECK(state IN('reserved','checked','failed','uncertain')),
 reserved_at INTEGER NOT NULL,
 finished_at INTEGER,
 http INTEGER,
 bytes INTEGER,
 receipt TEXT,
 retry_at INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(job_id,request_key,ordinal),
 CHECK(receipt IS NULL OR length(CAST(receipt AS BLOB))<=1500000)
);
CREATE TRIGGER ingestion_budget_guard BEFORE INSERT ON ingestion_attempts
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=NEW.job_id AND state='running' AND consumed<attempt_ceiling)
 THEN RAISE(ABORT,'ingestion budget or state rejected') END;
 END;
CREATE TRIGGER ingestion_budget_count AFTER INSERT ON ingestion_attempts
 BEGIN UPDATE ingestion_jobs SET consumed=consumed+1 WHERE id=NEW.job_id; END;
CREATE TRIGGER ingestion_frozen_job BEFORE UPDATE OF scope,manifest_hash,manifest,attempt_ceiling,creation_key ON ingestion_jobs
 BEGIN SELECT RAISE(ABORT,'immutable ingestion manifest and budget'); END;
CREATE TRIGGER ingestion_no_refund BEFORE UPDATE OF consumed ON ingestion_jobs WHEN NEW.consumed<OLD.consumed
 BEGIN SELECT RAISE(ABORT,'provider attempts cannot be refunded'); END;
