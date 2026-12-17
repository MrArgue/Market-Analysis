-- Apply once using the standard atomic D1 migration runner, after the combined PR #88 entry.
-- Only the historical journals are rebuilt. Keep their original rows and legacy job/attempt guards.
CREATE TABLE historical_migration_check(ok INTEGER CHECK(ok=1));
INSERT INTO historical_migration_check
SELECT CASE WHEN
 EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE state IN ('queued','running','paused') OR lease_until>unixepoch('subsec')*1000)
 OR EXISTS(SELECT 1 FROM historical_ingestion_attempts WHERE state IN ('reserved','uncertain'))
 OR EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN ('queued','running','paused') OR lease_until>unixepoch('subsec')*1000)
 OR EXISTS(SELECT 1 FROM maintenance_runs WHERE state IN ('running','paused','blocked'))
 OR EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>unixepoch('subsec')*1000)
 OR EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key GLOB 'monitor-v1:lease:*' AND fetched_at>unixepoch('subsec')*1000)
THEN 0 ELSE 1 END;
CREATE TABLE historical_journal_copy_jobs AS SELECT * FROM historical_ingestion_jobs;
CREATE TABLE historical_journal_copy_units AS SELECT * FROM historical_ingestion_units;
CREATE TABLE historical_journal_copy_outbox AS SELECT * FROM historical_ingestion_outbox;
CREATE TABLE historical_journal_copy_attempts AS SELECT * FROM historical_ingestion_attempts;
DROP TRIGGER legacy_exclusive_insert;
DROP TRIGGER legacy_exclusive_update;
DROP TRIGGER maintenance_run_exclusive_insert;
DROP TRIGGER maintenance_run_exclusive_update;
DROP TRIGGER maintenance_lease_exclusive_insert;
DROP TRIGGER maintenance_lease_exclusive_update;
DROP TABLE historical_ingestion_attempts;
DROP TABLE historical_ingestion_outbox;
DROP TABLE historical_ingestion_units;
DROP TABLE historical_ingestion_jobs;

CREATE TABLE historical_manifest_approvals (
 manifest_hash TEXT PRIMARY KEY CHECK(length(manifest_hash)=64 AND manifest_hash NOT GLOB '*[^0-9a-f]*'),
 scope TEXT UNIQUE NOT NULL CHECK(substr(scope,1,16)='historical-bulk-'),
 manifest TEXT NOT NULL CHECK(json_valid(manifest) AND length(CAST(manifest AS BLOB))<=230000),
 approval_signature TEXT NOT NULL CHECK(length(approval_signature)=86),
 approved_at INTEGER NOT NULL,
 actor TEXT NOT NULL,
 CHECK(json_extract(manifest,'$.id') IS scope),
 CHECK(json_type(manifest,'$.initialCeiling') IS 'integer' AND json_type(manifest,'$.retryCeiling') IS 'integer'),
 CHECK(json_extract(manifest,'$.initialCeiling')>=0 AND json_extract(manifest,'$.retryCeiling')>=0),
 CHECK(json_extract(manifest,'$.initialCeiling')+json_extract(manifest,'$.retryCeiling')<=3000)
);
CREATE TRIGGER historical_manifest_immutable_update BEFORE UPDATE ON historical_manifest_approvals
 BEGIN SELECT RAISE(ABORT,'immutable historical approval'); END;
CREATE TRIGGER historical_manifest_immutable_delete BEFORE DELETE ON historical_manifest_approvals
 BEGIN SELECT RAISE(ABORT,'immutable historical approval'); END;
CREATE TRIGGER historical_manifest_immutable_insert BEFORE INSERT ON historical_manifest_approvals
 WHEN EXISTS(SELECT 1 FROM historical_manifest_approvals WHERE manifest_hash=NEW.manifest_hash OR scope=NEW.scope)
 BEGIN SELECT RAISE(ABORT,'immutable historical approval'); END;

CREATE TABLE historical_ingestion_jobs (
 id TEXT PRIMARY KEY,
 creation_key TEXT NOT NULL UNIQUE,
 scope TEXT NOT NULL,
 manifest_hash TEXT NOT NULL,
 manifest TEXT NOT NULL,
 recovery_bookmark TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','running','paused','cancelled','ready')),
 seq INTEGER NOT NULL DEFAULT 0 CHECK(seq>=0),
 attempt_ceiling INTEGER NOT NULL CHECK((scope='historical-benchmark-staging-v1' AND attempt_ceiling=0) OR (scope='historical-security-acquisition-v1' AND attempt_ceiling=4)
   OR (substr(scope,1,16)='historical-bulk-' AND attempt_ceiling BETWEEN 0 AND 3000)),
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

INSERT INTO historical_ingestion_jobs SELECT * FROM historical_journal_copy_jobs;
DROP TABLE historical_journal_copy_jobs;
INSERT INTO historical_ingestion_units SELECT * FROM historical_journal_copy_units;
DROP TABLE historical_journal_copy_units;
INSERT INTO historical_ingestion_outbox SELECT * FROM historical_journal_copy_outbox;
DROP TABLE historical_journal_copy_outbox;
INSERT INTO historical_ingestion_attempts SELECT * FROM historical_journal_copy_attempts;
DROP TABLE historical_journal_copy_attempts;
CREATE INDEX historical_attempts_budget_class ON historical_ingestion_attempts(job_id,ordinal);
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


CREATE TRIGGER historical_security_request_scope BEFORE INSERT ON historical_ingestion_attempts
WHEN (SELECT scope FROM historical_ingestion_jobs WHERE id=NEW.job_id)='historical-security-acquisition-v1'
BEGIN
 SELECT CASE WHEN NEW.ordinal!=1 OR NEW.request_key NOT IN ('lumn-adjusted-price','spy-overlap','xlv-overlap','xlf-overlap')
 THEN RAISE(ABORT,'historical security request outside fixed allocation') END;
END;


CREATE TRIGGER historical_bulk_registration BEFORE INSERT ON historical_ingestion_jobs
WHEN substr(NEW.scope,1,16)='historical-bulk-'
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM historical_manifest_approvals a WHERE a.manifest_hash=NEW.manifest_hash
   AND a.scope=NEW.scope AND a.manifest=NEW.manifest
   AND NEW.attempt_ceiling=json_extract(a.manifest,'$.initialCeiling')+json_extract(a.manifest,'$.retryCeiling')
 ) OR EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE lease_until>NEW.created_at)
   OR NEW.consumed<>0 OR NEW.seq<>0 OR NEW.state<>'queued'
 THEN RAISE(ABORT,'historical bulk approval required') END;
END;

CREATE TRIGGER historical_bulk_attempt_scope BEFORE INSERT ON historical_ingestion_attempts
WHEN EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE id=NEW.job_id AND substr(scope,1,16)='historical-bulk-')
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM historical_ingestion_jobs j
  JOIN historical_manifest_approvals a ON a.manifest_hash=j.manifest_hash AND a.scope=j.scope
  WHERE j.id=NEW.job_id AND j.state='running' AND j.lease_until>NEW.reserved_at
   AND json_extract(a.manifest,'$.units['||j.seq||'].mode')='retrieve'
   AND json_extract(a.manifest,'$.units['||j.seq||'].key')=NEW.request_key
   AND NEW.state='reserved'
   AND (SELECT count(*) FROM historical_ingestion_attempts WHERE job_id=j.id AND ordinal=NEW.ordinal)
       < json_extract(a.manifest,CASE NEW.ordinal WHEN 1 THEN '$.initialCeiling' ELSE '$.retryCeiling' END)
   AND (NEW.ordinal=1 OR (j.retry_permitted=1 AND EXISTS(
     SELECT 1 FROM historical_ingestion_attempts x WHERE x.job_id=j.id AND x.request_key=NEW.request_key
     AND x.ordinal=1 AND x.state='failed' AND x.http IN(429,500,502,503,504) AND x.retry_at<=NEW.reserved_at
   )))
 ) THEN RAISE(ABORT,'historical bulk attempt outside approved allocation') END;
END;

-- A paused sector checkpoint remains dormant. Prevent simultaneous live refreshes.
CREATE TRIGGER historical_bulk_sector_insert BEFORE INSERT ON historical_ingestion_jobs
WHEN substr(NEW.scope,1,16)='historical-bulk-' AND EXISTS(
 SELECT 1 FROM market_history_cache WHERE
  (cache_key GLOB 'monitor-v1:approved-run:*' AND json_extract(payload,'$.state')='running')
  OR (cache_key GLOB 'monitor-v1:lease:*' AND fetched_at>unixepoch('subsec')*1000)
) BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;
CREATE TRIGGER historical_bulk_sector_update BEFORE UPDATE OF state ON historical_ingestion_jobs
WHEN substr(NEW.scope,1,16)='historical-bulk-' AND NEW.state IN('queued','running') AND EXISTS(
 SELECT 1 FROM market_history_cache WHERE
  (cache_key GLOB 'monitor-v1:approved-run:*' AND json_extract(payload,'$.state')='running')
  OR (cache_key GLOB 'monitor-v1:lease:*' AND fetched_at>unixepoch('subsec')*1000)
) BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;
CREATE TRIGGER historical_bulk_monitor_insert BEFORE INSERT ON market_history_cache
WHEN NEW.cache_key GLOB 'monitor-v1:approved-run:*' AND json_extract(NEW.payload,'$.state')='running' AND EXISTS(
 SELECT 1 FROM historical_ingestion_jobs WHERE substr(scope,1,16)='historical-bulk-' AND (state IN('queued','running','paused') OR lease_until>unixepoch('subsec')*1000)
) BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;
CREATE TRIGGER historical_bulk_monitor_update BEFORE UPDATE OF payload ON market_history_cache
WHEN NEW.cache_key GLOB 'monitor-v1:approved-run:*' AND json_extract(NEW.payload,'$.state')='running' AND EXISTS(
 SELECT 1 FROM historical_ingestion_jobs WHERE substr(scope,1,16)='historical-bulk-' AND (state IN('queued','running','paused') OR lease_until>unixepoch('subsec')*1000)
) BEGIN SELECT RAISE(ABORT,'concurrent_job_ownership'); END;

INSERT INTO historical_migration_check SELECT CASE WHEN EXISTS(SELECT 1 FROM pragma_foreign_key_check) THEN 0 ELSE 1 END;
DROP TABLE historical_migration_check;
-- Registry updates are additive and tied to the frozen approved manifest.
CREATE TRIGGER historical_manifest_registry BEFORE INSERT ON historical_manifest_approvals
BEGIN
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM json_each(NEW.manifest,'$.identities') i
  JOIN historical_issuers h ON h.issuer_id=json_extract(i.value,'$.issuerId')
  WHERE h.cik<>json_extract(i.value,'$.cik') OR h.status<>'reviewed'
 ) OR EXISTS(
  SELECT 1 FROM json_each(NEW.manifest,'$.identities') i
  JOIN historical_securities h ON h.security_id=json_extract(i.value,'$.securityId')
  WHERE h.issuer_id<>json_extract(i.value,'$.issuerId') OR h.security_type<>json_extract(i.value,'$.securityType')
 ) OR EXISTS(
  SELECT 1 FROM json_each(NEW.manifest,'$.identities') i, json_each(i.value,'$.tickers') t
  JOIN historical_ticker_intervals h ON h.symbol=json_extract(t.value,'$.symbol')
  WHERE h.valid_to>=json_extract(t.value,'$.from') AND h.valid_from<=json_extract(t.value,'$.to')
   AND (h.security_id<>json_extract(i.value,'$.securityId') OR h.exchange<>json_extract(t.value,'$.exchange') OR h.status<>'reviewed')
 ) THEN RAISE(ABORT,'historical identity registry conflict') END;
 INSERT OR IGNORE INTO historical_issuers(issuer_id,cik,evidence_hash,status)
 SELECT json_extract(value,'$.issuerId'),json_extract(value,'$.cik'),json_extract(value,'$.evidenceHash'),'reviewed'
 FROM json_each(NEW.manifest,'$.identities');
 INSERT OR IGNORE INTO historical_securities(security_id,issuer_id,security_type,evidence_hash,terminal_status)
 SELECT json_extract(value,'$.securityId'),json_extract(value,'$.issuerId'),json_extract(value,'$.securityType'),
        json_extract(value,'$.evidenceHash'),'unresolved'
 FROM json_each(NEW.manifest,'$.identities');
 INSERT OR IGNORE INTO historical_ticker_intervals(security_id,symbol,exchange,valid_from,valid_to,evidence_hash,status)
 SELECT json_extract(i.value,'$.securityId'),json_extract(t.value,'$.symbol'),json_extract(t.value,'$.exchange'),
        json_extract(t.value,'$.from'),json_extract(t.value,'$.to'),json_extract(t.value,'$.evidenceHash'),'reviewed'
 FROM json_each(NEW.manifest,'$.identities') i, json_each(i.value,'$.tickers') t;
END;
