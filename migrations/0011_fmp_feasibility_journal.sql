-- Additive only. Production application requires separate approval.
CREATE TABLE fmp_feasibility_allocations (
  id TEXT PRIMARY KEY CHECK(length(id) BETWEEN 1 AND 64),
  digest TEXT NOT NULL UNIQUE CHECK(length(digest) = 64 AND digest NOT GLOB '*[^a-f0-9]*'),
  manifest TEXT NOT NULL CHECK(json_valid(manifest) AND length(CAST(manifest AS BLOB)) <= 65536),
  initial_ceiling INTEGER NOT NULL CHECK(initial_ceiling BETWEEN 1 AND 250),
  retry_ceiling INTEGER NOT NULL CHECK(retry_ceiling BETWEEN 0 AND initial_ceiling),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  cursor INTEGER NOT NULL DEFAULT 0 CHECK(cursor >= 0),
  state TEXT NOT NULL DEFAULT 'running' CHECK(state IN ('running','ready','blocked')),
  CHECK(json_extract(manifest,'$.id') IS id AND json_extract(manifest,'$.expiresAt') IS expires_at),
  CHECK(json_extract(manifest,'$.initialCeiling') IS initial_ceiling
    AND json_extract(manifest,'$.retryCeiling') IS retry_ceiling),
  CHECK(json_array_length(manifest,'$.slots') BETWEEN 1 AND initial_ceiling),
  CHECK(id <> 'stock-report-assessment-v1' OR (initial_ceiling = 100 AND retry_ceiling = 0))
);
CREATE UNIQUE INDEX fmp_feasibility_one_running
  ON fmp_feasibility_allocations(state) WHERE state = 'running';

CREATE TABLE fmp_feasibility_attempts (
  allocation_id TEXT NOT NULL REFERENCES fmp_feasibility_allocations(id),
  slot INTEGER NOT NULL CHECK(slot >= 0),
  ordinal INTEGER NOT NULL CHECK(ordinal IN (1,2)),
  state TEXT NOT NULL CHECK(state IN ('reserved','checked','assessed','failed','uncertain')),
  reserved_at INTEGER NOT NULL,
  finished_at INTEGER,
  http INTEGER CHECK(http BETWEEN 100 AND 599),
  retry_at INTEGER,
  summary TEXT CHECK(summary IS NULL OR (json_valid(summary) AND length(CAST(summary AS BLOB)) <= 8192)),
  PRIMARY KEY(allocation_id,slot,ordinal),
  CHECK((state = 'reserved' AND finished_at IS NULL AND http IS NULL AND summary IS NULL AND retry_at IS NULL)
     OR (state <> 'reserved' AND finished_at >= reserved_at AND finished_at IS NOT NULL AND summary IS NOT NULL)),
  CHECK(state <> 'checked' OR http IS 200),
  CHECK(state <> 'assessed' OR
    (http IS 402 AND json_extract(summary,'$.outcome') IS 'entitlement-denied') OR
    (http IS 404 AND json_extract(summary,'$.outcome') IS 'endpoint-unsupported')),
  CHECK(retry_at IS NULL OR (state = 'failed' AND coalesce(http IN (429,500,502,503,504),0) AND retry_at >= finished_at))
);
CREATE INDEX fmp_feasibility_attempts_class ON fmp_feasibility_attempts(allocation_id,ordinal);

CREATE TRIGGER fmp_feasibility_allocation_insert BEFORE INSERT ON fmp_feasibility_allocations
BEGIN
  SELECT CASE WHEN NEW.cursor <> 0 OR NEW.state <> 'running' OR NEW.expires_at <= NEW.created_at OR EXISTS(
    SELECT 1 FROM fmp_feasibility_allocations WHERE id = NEW.id OR digest = NEW.digest OR state = 'running'
  ) THEN RAISE(ABORT,'feasibility allocation cannot be replaced') END;
END;
CREATE TRIGGER fmp_feasibility_allocation_fixed
BEFORE UPDATE OF id,digest,manifest,initial_ceiling,retry_ceiling,expires_at,created_at ON fmp_feasibility_allocations
BEGIN SELECT RAISE(ABORT,'immutable feasibility allocation'); END;
CREATE TRIGGER fmp_feasibility_allocation_forward BEFORE UPDATE OF cursor,state ON fmp_feasibility_allocations
WHEN OLD.state <> 'running' OR NEW.cursor < OLD.cursor OR NEW.cursor > OLD.cursor + 1
BEGIN SELECT RAISE(ABORT,'invalid feasibility progression'); END;
CREATE TRIGGER fmp_feasibility_allocation_keep BEFORE DELETE ON fmp_feasibility_allocations
BEGIN SELECT RAISE(ABORT,'preserve feasibility allocation'); END;

CREATE TRIGGER fmp_feasibility_reservation_guard BEFORE INSERT ON fmp_feasibility_attempts
BEGIN
  SELECT CASE WHEN NEW.state <> 'reserved' OR EXISTS(
    SELECT 1 FROM fmp_feasibility_attempts
    WHERE allocation_id = NEW.allocation_id AND slot = NEW.slot AND ordinal = NEW.ordinal
  ) OR NOT EXISTS(
    SELECT 1 FROM fmp_feasibility_allocations a
    WHERE a.id = NEW.allocation_id AND a.state = 'running' AND a.cursor = NEW.slot
      AND a.expires_at > NEW.reserved_at AND NEW.slot < json_array_length(a.manifest,'$.slots')
      AND (SELECT count(*) FROM fmp_feasibility_attempts
           WHERE allocation_id = a.id AND ordinal = NEW.ordinal)
          < CASE NEW.ordinal WHEN 1 THEN a.initial_ceiling ELSE a.retry_ceiling END
      AND (NEW.ordinal = 1 OR (
        json_type(a.manifest,'$.slots[' || NEW.slot || '].retry') = 'true'
        AND EXISTS(SELECT 1 FROM fmp_feasibility_attempts p
          WHERE p.allocation_id = a.id AND p.slot = NEW.slot AND p.ordinal = 1
            AND p.state = 'failed' AND p.retry_at <= NEW.reserved_at)
      ))
  ) THEN RAISE(ABORT,'feasibility reservation denied') END;
  SELECT CASE WHEN EXISTS(
    SELECT 1 FROM market_history_cache WHERE cache_key = 'monitor-v1:provider-hold'
      AND (json_type(payload,'$.until') IS NOT 'integer' OR json_extract(payload,'$.until') > NEW.reserved_at)
  ) OR EXISTS(
    SELECT 1 FROM market_history_cache c WHERE c.cache_key = 'monitor-v1:provider-budget'
      AND (json_type(c.payload) IS NOT 'array' OR
        (SELECT count(*) FROM json_each(c.payload) WHERE value > NEW.reserved_at - 60000) >= 550)
  ) THEN RAISE(ABORT,'feasibility shared rate hold') END;
  SELECT CASE WHEN EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN ('running','queued'))
    OR EXISTS(SELECT 1 FROM historical_ingestion_jobs WHERE state IN ('running','queued'))
    OR EXISTS(SELECT 1 FROM maintenance_runs WHERE state = 'running')
    OR EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key = 'monitor-v1:approved-run:iwb'
      AND json_extract(payload,'$.state') = 'running')
    THEN RAISE(ABORT,'feasibility conflicting provider work') END;
END;

-- The durable attempt row is the lifetime debit. Its rate claim is in the same statement.
CREATE TRIGGER fmp_feasibility_claim_rate AFTER INSERT ON fmp_feasibility_attempts
BEGIN
  INSERT INTO market_history_cache VALUES('monitor-v1:provider-budget',json_array(NEW.reserved_at),NEW.reserved_at)
  ON CONFLICT(cache_key) DO UPDATE SET payload = json_insert(
    (SELECT json_group_array(value) FROM json_each(market_history_cache.payload)
       WHERE value > NEW.reserved_at - 60000), '$[#]', NEW.reserved_at
  ), fetched_at = NEW.reserved_at;
END;
CREATE TRIGGER fmp_feasibility_attempt_keep BEFORE DELETE ON fmp_feasibility_attempts
BEGIN SELECT RAISE(ABORT,'preserve feasibility debit'); END;
CREATE TRIGGER fmp_feasibility_attempt_settle_guard BEFORE UPDATE ON fmp_feasibility_attempts
WHEN OLD.state <> 'reserved' OR NEW.state = 'reserved' OR OLD.allocation_id <> NEW.allocation_id
  OR OLD.slot <> NEW.slot OR OLD.ordinal <> NEW.ordinal OR OLD.reserved_at <> NEW.reserved_at
BEGIN SELECT RAISE(ABORT,'immutable feasibility attempt'); END;
CREATE TRIGGER fmp_feasibility_attempt_settled AFTER UPDATE OF state ON fmp_feasibility_attempts
BEGIN
  UPDATE fmp_feasibility_allocations
  SET cursor = cursor + (NEW.state IN ('checked','assessed')),
    state = CASE
      WHEN NEW.state IN ('checked','assessed') AND cursor + 1 = json_array_length(manifest,'$.slots') THEN 'ready'
      WHEN NEW.state IN ('checked','assessed') THEN 'running'
      WHEN NEW.state = 'failed' AND NEW.ordinal = 1 AND NEW.retry_at IS NOT NULL
        AND json_type(manifest,'$.slots[' || cursor || '].retry') = 'true'
        AND (SELECT count(*) FROM fmp_feasibility_attempts WHERE allocation_id = NEW.allocation_id AND ordinal = 2) < retry_ceiling
        AND NEW.retry_at < expires_at THEN 'running'
      ELSE 'blocked' END
  WHERE id = NEW.allocation_id AND cursor = NEW.slot AND state = 'running';
  INSERT INTO market_history_cache
    SELECT 'monitor-v1:provider-hold',json_object('until',NEW.retry_at),NEW.finished_at
    WHERE NEW.http = 429 AND NEW.retry_at IS NOT NULL
    ON CONFLICT(cache_key) DO UPDATE SET payload = json_object('until',
      max(coalesce(json_extract(market_history_cache.payload,'$.until'),0),NEW.retry_at)),
      fetched_at = NEW.finished_at;
END;
