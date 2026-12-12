-- REVIEW ONLY: fixed retained staging and bounded security acquisition scopes.
-- REVIEW REQUIRED. Never run automatically during a build/deployment.
-- Data-preserving rebuild of FOUR ingestion-control tables to register the fixed full-universe budget and split retry guard.
-- Does not touch financial statements, price caches, models, research snapshots or Access.
-- Apply as ONE atomic D1 batch with both features disabled and a recovery bookmark.
-- Child tables are copied/rebuilt as well: do not disable FK enforcement or end deferral early.
PRAGMA defer_foreign_keys=ON;
CREATE TABLE ingestion_migration_guard(ok INTEGER CHECK(ok=1));
INSERT INTO ingestion_migration_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('queued','running','paused')) OR EXISTS(SELECT 1 FROM maintenance_runs WHERE state IN('running','paused','blocked')) THEN 0 ELSE 1 END;
DROP TABLE ingestion_migration_guard;
CREATE TABLE ingestion_jobs_next (
 id TEXT PRIMARY KEY,
 creation_key TEXT NOT NULL UNIQUE,
 scope TEXT NOT NULL,
 manifest_hash TEXT NOT NULL,
 manifest TEXT NOT NULL,
 recovery_bookmark TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','running','paused','cancelled','ready')),
 seq INTEGER NOT NULL DEFAULT 0 CHECK(seq>=0),
 attempt_ceiling INTEGER NOT NULL CHECK((scope='fundamental-milestone-250-queue-v1' AND attempt_ceiling=1350) OR (scope='fundamental-milestone-500-queue-v1' AND attempt_ceiling=2250) OR (scope='fundamental-milestone-full-queue-v1' AND attempt_ceiling=4691) OR (scope='historical-benchmark-staging-v1' AND attempt_ceiling=0) OR (scope='historical-security-acquisition-v1' AND attempt_ceiling=4)),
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
CREATE UNIQUE INDEX ingestion_one_scope_next ON ingestion_jobs_next(scope);
CREATE UNIQUE INDEX ingestion_one_active_next ON ingestion_jobs_next((1)) WHERE state IN('queued','running','paused');
CREATE TABLE ingestion_units_next (
 job_id TEXT NOT NULL REFERENCES ingestion_jobs_next(id),
 seq INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN('pending','done')),
 done_at INTEGER,
 PRIMARY KEY(job_id,seq)
);
CREATE TABLE ingestion_outbox_next (
 job_id TEXT NOT NULL,
 seq INTEGER NOT NULL,
 due_at INTEGER NOT NULL,
 send_token TEXT,
 send_until INTEGER NOT NULL DEFAULT 0,
 last_sent_at INTEGER,
 PRIMARY KEY(job_id,seq),
 FOREIGN KEY(job_id,seq) REFERENCES ingestion_units_next(job_id,seq)
);
CREATE INDEX ingestion_outbox_due_next ON ingestion_outbox_next(due_at);
CREATE TABLE ingestion_attempts_next (
 job_id TEXT NOT NULL REFERENCES ingestion_jobs_next(id),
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
INSERT INTO ingestion_jobs_next SELECT * FROM ingestion_jobs;
INSERT INTO ingestion_units_next SELECT * FROM ingestion_units;
INSERT INTO ingestion_outbox_next SELECT * FROM ingestion_outbox;
INSERT INTO ingestion_attempts_next SELECT * FROM ingestion_attempts;
DROP TABLE ingestion_outbox;
DROP TABLE ingestion_attempts;
DROP TABLE ingestion_units;
DROP TABLE ingestion_jobs;
ALTER TABLE ingestion_jobs_next RENAME TO ingestion_jobs;
ALTER TABLE ingestion_units_next RENAME TO ingestion_units;
ALTER TABLE ingestion_outbox_next RENAME TO ingestion_outbox;
ALTER TABLE ingestion_attempts_next RENAME TO ingestion_attempts;
DROP INDEX ingestion_one_scope_next;
DROP INDEX ingestion_one_active_next;
DROP INDEX ingestion_outbox_due_next;
CREATE UNIQUE INDEX ingestion_one_scope ON ingestion_jobs(scope);
CREATE UNIQUE INDEX ingestion_one_active ON ingestion_jobs((1)) WHERE state IN('queued','running','paused');
CREATE INDEX ingestion_outbox_due ON ingestion_outbox(due_at);
CREATE TRIGGER ingestion_budget_guard BEFORE INSERT ON ingestion_attempts
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=NEW.job_id AND state='running' AND consumed<attempt_ceiling)
 THEN RAISE(ABORT,'ingestion budget or state rejected') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM ingestion_jobs WHERE id=NEW.job_id AND scope='fundamental-milestone-full-queue-v1') AND ((NEW.ordinal=1 AND (SELECT count(*) FROM ingestion_attempts WHERE job_id=NEW.job_id AND ordinal=1)>=4599) OR (NEW.ordinal=2 AND (SELECT count(*) FROM ingestion_attempts WHERE job_id=NEW.job_id AND ordinal=2)>=92)) THEN RAISE(ABORT,'full milestone request class budget rejected') END;
 END;
CREATE TRIGGER ingestion_budget_count AFTER INSERT ON ingestion_attempts
 BEGIN UPDATE ingestion_jobs SET consumed=consumed+1 WHERE id=NEW.job_id; END;
CREATE TRIGGER ingestion_frozen_job BEFORE UPDATE OF scope,manifest_hash,manifest,attempt_ceiling,creation_key ON ingestion_jobs
 BEGIN SELECT RAISE(ABORT,'immutable ingestion manifest and budget'); END;
CREATE TRIGGER ingestion_no_refund BEFORE UPDATE OF consumed ON ingestion_jobs WHEN NEW.consumed<OLD.consumed
 BEGIN SELECT RAISE(ABORT,'provider attempts cannot be refunded'); END;

-- Foreign keys are checked at atomic commit. Keep deferral ON until then.


CREATE INDEX ingestion_attempts_class_budget ON ingestion_attempts(job_id,ordinal);

-- Restore existing maintenance ownership guards after the journal rebuild.
CREATE TRIGGER ingestion_maintenance_lock_insert BEFORE INSERT ON ingestion_jobs WHEN NEW.state IN('queued','running') AND EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)) BEGIN SELECT RAISE(ABORT,'maintenance_owns_processing'); END;
CREATE TRIGGER ingestion_maintenance_lock_update BEFORE UPDATE OF state ON ingestion_jobs WHEN NEW.state IN('queued','running') AND EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)) BEGIN SELECT RAISE(ABORT,'maintenance_owns_processing'); END;
INSERT OR IGNORE INTO historical_issuers VALUES('issuer:cik:884394','884394','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','reviewed');
INSERT INTO historical_securities VALUES('security:cusip:78462F103','issuer:cik:884394','ETF','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','not_terminal');
INSERT INTO historical_ticker_intervals VALUES('security:cusip:78462F103','SPY','NYSE ARCA','1993-01-22','2026-12-08','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','reviewed');
INSERT OR IGNORE INTO historical_issuers VALUES('issuer:cik:1064641','1064641','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','reviewed');
INSERT INTO historical_securities VALUES('security:cusip:81369Y209','issuer:cik:1064641','ETF','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','not_terminal');
INSERT INTO historical_ticker_intervals VALUES('security:cusip:81369Y209','XLV','NYSE ARCA','1998-12-22','2026-12-08','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','reviewed');
INSERT OR IGNORE INTO historical_issuers VALUES('issuer:cik:1064641','1064641','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','reviewed');
INSERT INTO historical_securities VALUES('security:cusip:81369Y605','issuer:cik:1064641','ETF','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','not_terminal');
INSERT INTO historical_ticker_intervals VALUES('security:cusip:81369Y605','XLF','NYSE ARCA','1998-12-22','2026-12-08','8930fd1665c7fde05f5a45dda276dbd26ff40eb6fea577c7bcec547b52f0dddb','reviewed');

INSERT INTO historical_issuers VALUES('issuer:cik:18926','18926','dcc4d5d340340a952996b01aed1bdfbfcc7af4d761a511404c165aa7e3e94982','reviewed');
INSERT INTO historical_securities VALUES('security:cusip:550241103','issuer:cik:18926','common','dcc4d5d340340a952996b01aed1bdfbfcc7af4d761a511404c165aa7e3e94982','unresolved');
INSERT INTO historical_ticker_intervals VALUES('security:cusip:550241103','LUMN','NYSE','2021-01-22','2024-12-31','dcc4d5d340340a952996b01aed1bdfbfcc7af4d761a511404c165aa7e3e94982','reviewed');

CREATE TRIGGER historical_security_request_scope BEFORE INSERT ON ingestion_attempts
WHEN (SELECT scope FROM ingestion_jobs WHERE id=NEW.job_id)='historical-security-acquisition-v1'
BEGIN
 SELECT CASE WHEN NEW.ordinal!=1 OR NEW.request_key NOT IN ('lumn-adjusted-price','spy-overlap','xlv-overlap','xlf-overlap')
 THEN RAISE(ABORT,'historical security request outside fixed allocation') END;
END;
