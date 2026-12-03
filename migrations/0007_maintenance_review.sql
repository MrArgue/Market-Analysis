-- REVIEW ONLY: additive maintenance journal. Do not apply before separate rollout.
-- Frozen source tables, ingestion tables and research cache rows are untouched.
CREATE TABLE maintenance_runs (
 id TEXT PRIMARY KEY, plan_hash TEXT NOT NULL UNIQUE, manifest_hash TEXT NOT NULL,
 plan_json TEXT NOT NULL CHECK(json_valid(plan_json)),
 state TEXT NOT NULL CHECK(state IN('paused','running','ready','cancelled','blocked')),
 initial_ceiling INTEGER NOT NULL CHECK(initial_ceiling>=0),retry_ceiling INTEGER NOT NULL CHECK(retry_ceiling>=0),
 initial_used INTEGER NOT NULL DEFAULT 0 CHECK(initial_used>=0 AND initial_used<=initial_ceiling),
 retry_used INTEGER NOT NULL DEFAULT 0 CHECK(retry_used>=0 AND retry_used<=retry_ceiling),
 cursor INTEGER NOT NULL DEFAULT 0, lease_token TEXT,lease_until INTEGER NOT NULL DEFAULT 0,
 last_checkpoint INTEGER NOT NULL,error_code TEXT
);
CREATE UNIQUE INDEX maintenance_single_running ON maintenance_runs((1)) WHERE state='running';
CREATE TABLE maintenance_payloads (
 hash TEXT PRIMARY KEY,payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE TRIGGER maintenance_payload_update BEFORE UPDATE ON maintenance_payloads BEGIN SELECT RAISE(ABORT,'immutable_maintenance_payload'); END;
CREATE TRIGGER maintenance_payload_delete BEFORE DELETE ON maintenance_payloads BEGIN SELECT RAISE(ABORT,'immutable_maintenance_payload'); END;
CREATE TABLE maintenance_receipts (
 run_id TEXT NOT NULL REFERENCES maintenance_runs(id),unit_key TEXT NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal IN(1,2)),
 state TEXT NOT NULL CHECK(state IN('reserved','checked','failed','uncertain')),
 http INTEGER,response_hash TEXT REFERENCES maintenance_payloads(hash),observed_at TEXT,
 PRIMARY KEY(run_id,unit_key,ordinal)
);
CREATE TRIGGER maintenance_attempt_budget BEFORE INSERT ON maintenance_receipts BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM maintenance_runs WHERE id=NEW.run_id AND state='running' AND (CASE WHEN NEW.ordinal=1 THEN initial_used<initial_ceiling ELSE retry_used<retry_ceiling END)) THEN RAISE(ABORT,'maintenance_budget_or_state') END;
END;
CREATE TRIGGER maintenance_attempt_debit AFTER INSERT ON maintenance_receipts BEGIN
 UPDATE maintenance_runs SET initial_used=initial_used+(NEW.ordinal=1),retry_used=retry_used+(NEW.ordinal=2) WHERE id=NEW.run_id;
END;
CREATE TRIGGER maintenance_receipt_retention BEFORE DELETE ON maintenance_receipts BEGIN SELECT RAISE(ABORT,'immutable_maintenance_receipt'); END;
CREATE TRIGGER maintenance_fixed_plan BEFORE UPDATE ON maintenance_runs WHEN NEW.plan_hash!=OLD.plan_hash OR NEW.manifest_hash!=OLD.manifest_hash OR NEW.plan_json!=OLD.plan_json OR NEW.initial_ceiling!=OLD.initial_ceiling OR NEW.retry_ceiling!=OLD.retry_ceiling OR NEW.initial_used<OLD.initial_used OR NEW.retry_used<OLD.retry_used BEGIN SELECT RAISE(ABORT,'immutable_maintenance_plan'); END;
CREATE TRIGGER maintenance_checked_receipt BEFORE UPDATE ON maintenance_receipts WHEN OLD.state='checked' OR NEW.run_id!=OLD.run_id OR NEW.unit_key!=OLD.unit_key OR NEW.ordinal!=OLD.ordinal BEGIN SELECT RAISE(ABORT,'immutable_checked_receipt'); END;
CREATE TABLE maintenance_versions (
 symbol TEXT NOT NULL,dataset TEXT NOT NULL,version_hash TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),
 first_observed TEXT NOT NULL,run_id TEXT NOT NULL REFERENCES maintenance_runs(id),
 PRIMARY KEY(symbol,dataset,version_hash)
);
CREATE TRIGGER maintenance_version_update BEFORE UPDATE ON maintenance_versions BEGIN SELECT RAISE(ABORT,'immutable_maintenance_version'); END;
CREATE TRIGGER maintenance_version_delete BEFORE DELETE ON maintenance_versions BEGIN SELECT RAISE(ABORT,'immutable_maintenance_version'); END;
