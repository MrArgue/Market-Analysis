-- REVIEW ONLY. Install after the additive historical registry (0008).
-- Apply 0008 and 0009 in one atomic D1 batch after exclusive-ownership preflight.
-- Existing ingestion tables, rows, indexes and triggers are preserved.
CREATE TABLE ingestion_migration_guard(ok INTEGER CHECK(ok=1));
INSERT INTO ingestion_migration_guard
SELECT CASE WHEN
 EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER))
 OR EXISTS(SELECT 1 FROM maintenance_runs WHERE state IN('running','paused','blocked'))
 OR EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER))
THEN 0 ELSE 1 END;
DROP TABLE ingestion_migration_guard;
CREATE TABLE historical_ingestion_jobs (
 id TEXT PRIMARY KEY,
 creation_key TEXT NOT NULL UNIQUE,
 scope TEXT NOT NULL,
 manifest_hash TEXT NOT NULL,
 manifest TEXT NOT NULL,
 recovery_bookmark TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','running','paused','cancelled','ready')),
 seq INTEGER NOT NULL DEFAULT 0 CHECK(seq>=0),
 attempt_ceiling INTEGER NOT NULL CHECK((scope='historical-benchmark-staging-v1' AND attempt_ceiling=0) OR (scope='historical-security-acquisition-v1' AND attempt_ceiling=4)),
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
-- Paused jobs retain ownership. The unique scope is retained on cancellation
-- so creating a replacement job cannot reset the allocation.
CREATE UNIQUE INDEX historical_ingestion_one_scope ON historical_ingestion_jobs(scope);
CREATE UNIQUE INDEX historical_ingestion_one_active ON historical_ingestion_jobs((1)) WHERE state IN('queued','running','paused');
CREATE TABLE historical_ingestion_units (
 job_id TEXT NOT NULL REFERENCES historical_ingestion_jobs(id),
 seq INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN('pending','done')),
 done_at INTEGER,
 PRIMARY KEY(job_id,seq)
);
CREATE TABLE historical_ingestion_outbox (
 job_id TEXT NOT NULL,
 seq INTEGER NOT NULL,
 due_at INTEGER NOT NULL,
 send_token TEXT,
 send_until INTEGER NOT NULL DEFAULT 0,
 last_sent_at INTEGER,
 PRIMARY KEY(job_id,seq),
 FOREIGN KEY(job_id,seq) REFERENCES historical_ingestion_units(job_id,seq)
);
CREATE INDEX historical_ingestion_outbox_due ON historical_ingestion_outbox(due_at);
CREATE TABLE historical_ingestion_attempts (
 job_id TEXT NOT NULL REFERENCES historical_ingestion_jobs(id),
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
CREATE TRIGGER historical_ingestion_budget_guard BEFORE INSERT ON historical_ingestion_attempts
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE id=NEW.job_id AND state='running' AND consumed<attempt_ceiling)
 THEN RAISE(ABORT,'ingestion budget or state rejected') END;
 END;
CREATE TRIGGER historical_ingestion_budget_count AFTER INSERT ON historical_ingestion_attempts
 BEGIN UPDATE historical_ingestion_jobs SET consumed=consumed+1 WHERE id=NEW.job_id; END;
CREATE TRIGGER historical_ingestion_frozen_job BEFORE UPDATE OF id,scope,manifest_hash,manifest,attempt_ceiling,creation_key,recovery_bookmark ON historical_ingestion_jobs
 BEGIN SELECT RAISE(ABORT,'immutable ingestion manifest and budget'); END;
CREATE TRIGGER historical_ingestion_no_refund BEFORE UPDATE OF consumed ON historical_ingestion_jobs WHEN NEW.consumed<OLD.consumed
 BEGIN SELECT RAISE(ABORT,'provider attempts cannot be refunded'); END;
CREATE TRIGGER historical_ingestion_existing_registration
BEFORE INSERT ON historical_ingestion_jobs
WHEN EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE id=NEW.id OR scope=NEW.scope OR creation_key=NEW.creation_key)
BEGIN SELECT RAISE(ABORT,'historical registration cannot be replaced'); END;
CREATE TRIGGER historical_ingestion_existing_attempt
BEFORE INSERT ON historical_ingestion_attempts
WHEN EXISTS(
 SELECT 1 FROM historical_ingestion_attempts
 WHERE job_id=NEW.job_id AND request_key=NEW.request_key AND ordinal=NEW.ordinal
)
BEGIN SELECT RAISE(ABORT,'historical attempt cannot be replaced'); END;

CREATE TRIGGER historical_ingestion_no_delete_job BEFORE DELETE ON historical_ingestion_jobs
BEGIN SELECT RAISE(ABORT,'historical registration cannot be reset'); END;
CREATE TRIGGER historical_ingestion_no_delete_attempt BEFORE DELETE ON historical_ingestion_attempts
BEGIN SELECT RAISE(ABORT,'historical attempt cannot be removed'); END;
CREATE TRIGGER historical_ingestion_frozen_attempt
BEFORE UPDATE OF job_id,request_key,ordinal,reserved_at ON historical_ingestion_attempts
BEGIN SELECT RAISE(ABORT,'historical attempt identity is immutable'); END;
CREATE TRIGGER historical_ingestion_settled_attempt
BEFORE UPDATE ON historical_ingestion_attempts WHEN OLD.state!='reserved'
BEGIN SELECT RAISE(ABORT,'historical settled attempt is immutable'); END;

-- Enforce ownership at the write boundary in both directions.
CREATE TRIGGER historical_exclusive_insert BEFORE INSERT ON historical_ingestion_jobs
WHEN NEW.state IN ('queued','running','paused') AND (
   EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER))
   OR EXISTS(SELECT 1 FROM maintenance_runs WHERE state IN ('running','paused','blocked'))
   OR EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER))
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER historical_exclusive_update BEFORE UPDATE OF state ON historical_ingestion_jobs
WHEN NEW.state IN ('queued','running','paused') AND (
   EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER))
   OR EXISTS(SELECT 1 FROM maintenance_runs WHERE state IN ('running','paused','blocked'))
   OR EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER))
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER legacy_exclusive_insert BEFORE INSERT ON ingestion_jobs
WHEN NEW.state IN ('queued','running','paused') AND EXISTS(
   SELECT 1 FROM historical_ingestion_jobs
   WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER legacy_exclusive_update BEFORE UPDATE OF state ON ingestion_jobs
WHEN NEW.state IN ('queued','running','paused') AND EXISTS(
   SELECT 1 FROM historical_ingestion_jobs
   WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER maintenance_run_exclusive_insert BEFORE INSERT ON maintenance_runs
WHEN NEW.state IN ('running','paused','blocked') AND EXISTS(
   SELECT 1 FROM historical_ingestion_jobs
   WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER maintenance_run_exclusive_update BEFORE UPDATE OF state ON maintenance_runs
WHEN NEW.state IN ('running','paused','blocked') AND EXISTS(
   SELECT 1 FROM historical_ingestion_jobs
   WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER maintenance_lease_exclusive_insert BEFORE INSERT ON maintenance_lock
WHEN NEW.lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER) AND EXISTS(
   SELECT 1 FROM historical_ingestion_jobs
   WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

CREATE TRIGGER maintenance_lease_exclusive_update BEFORE UPDATE OF lease_until ON maintenance_lock
WHEN NEW.lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER) AND EXISTS(
   SELECT 1 FROM historical_ingestion_jobs
   WHERE state IN ('queued','running','paused') OR lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)
 )
BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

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

CREATE TRIGGER historical_security_request_scope BEFORE INSERT ON historical_ingestion_attempts
WHEN (SELECT scope FROM historical_ingestion_jobs WHERE id=NEW.job_id)='historical-security-acquisition-v1'
BEGIN
 SELECT CASE WHEN NEW.ordinal!=1 OR NEW.request_key NOT IN ('lumn-adjusted-price','spy-overlap','xlv-overlap','xlf-overlap')
 THEN RAISE(ABORT,'historical security request outside fixed allocation') END;
END;
