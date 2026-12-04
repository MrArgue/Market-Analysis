-- REVIEW ONLY: additive maintenance journal. Do not apply before separate rollout.
-- Frozen source tables, ingestion tables and research cache rows are untouched.
CREATE TABLE maintenance_policy (
 id TEXT PRIMARY KEY CHECK(id='default'),enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),
 config TEXT NOT NULL CHECK(json_valid(config)),policy_hash TEXT NOT NULL,authorized_by TEXT NOT NULL,authorized_at INTEGER NOT NULL
);
CREATE TABLE maintenance_months (
 month TEXT PRIMARY KEY,initial_ceiling INTEGER NOT NULL,retry_ceiling INTEGER NOT NULL,
 initial_used INTEGER NOT NULL DEFAULT 0 CHECK(initial_used>=0 AND initial_used<=initial_ceiling),
 retry_used INTEGER NOT NULL DEFAULT 0 CHECK(retry_used>=0 AND retry_used<=retry_ceiling),
 repair_ceiling INTEGER NOT NULL DEFAULT 2000,repair_used INTEGER NOT NULL DEFAULT 0 CHECK(repair_used>=0 AND repair_used<=repair_ceiling)
);
CREATE TRIGGER maintenance_month_fixed BEFORE UPDATE ON maintenance_months WHEN NEW.initial_ceiling!=OLD.initial_ceiling OR NEW.retry_ceiling!=OLD.retry_ceiling OR NEW.repair_ceiling!=OLD.repair_ceiling OR NEW.initial_used<OLD.initial_used OR NEW.retry_used<OLD.retry_used OR NEW.repair_used<OLD.repair_used BEGIN SELECT RAISE(ABORT,'immutable_month_budget'); END;
CREATE TABLE maintenance_runs (
 id TEXT PRIMARY KEY, plan_hash TEXT NOT NULL UNIQUE, manifest_hash TEXT NOT NULL,
 plan_json TEXT NOT NULL CHECK(json_valid(plan_json)),
 state TEXT NOT NULL CHECK(state IN('paused','running','ready','cancelled','blocked')),
 initial_ceiling INTEGER NOT NULL CHECK(initial_ceiling>=0),retry_ceiling INTEGER NOT NULL CHECK(retry_ceiling>=0),
 initial_used INTEGER NOT NULL DEFAULT 0 CHECK(initial_used>=0 AND initial_used<=initial_ceiling),
 retry_used INTEGER NOT NULL DEFAULT 0 CHECK(retry_used>=0 AND retry_used<=retry_ceiling),
 cursor INTEGER NOT NULL DEFAULT 0, lease_token TEXT,lease_until INTEGER NOT NULL DEFAULT 0,
 last_checkpoint INTEGER NOT NULL,error_code TEXT,
 budget_month TEXT REFERENCES maintenance_months(month),policy_hash TEXT,kind TEXT,schedule_key TEXT UNIQUE,
 retry_not_before INTEGER NOT NULL DEFAULT 0,operator_paused INTEGER NOT NULL DEFAULT 0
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
 SELECT CASE WHEN EXISTS(SELECT 1 FROM maintenance_runs r WHERE r.id=NEW.run_id AND r.budget_month IS NOT NULL AND NOT EXISTS(SELECT 1 FROM maintenance_months m WHERE m.month=r.budget_month AND (CASE WHEN NEW.ordinal=1 THEN m.initial_used<m.initial_ceiling ELSE m.retry_used<m.retry_ceiling END))) THEN RAISE(ABORT,'maintenance_month_budget') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM maintenance_runs r JOIN maintenance_months m ON m.month=r.budget_month WHERE r.id=NEW.run_id AND r.kind='price-repair' AND m.repair_used>=m.repair_ceiling) THEN RAISE(ABORT,'maintenance_repair_budget') END;
END;
CREATE TRIGGER maintenance_attempt_debit AFTER INSERT ON maintenance_receipts BEGIN
 UPDATE maintenance_runs SET initial_used=initial_used+(NEW.ordinal=1),retry_used=retry_used+(NEW.ordinal=2) WHERE id=NEW.run_id;
 UPDATE maintenance_months SET initial_used=initial_used+(NEW.ordinal=1),retry_used=retry_used+(NEW.ordinal=2) WHERE month=(SELECT budget_month FROM maintenance_runs WHERE id=NEW.run_id);
 UPDATE maintenance_months SET repair_used=repair_used+1 WHERE month=(SELECT budget_month FROM maintenance_runs WHERE id=NEW.run_id AND kind='price-repair');
END;
CREATE TRIGGER maintenance_receipt_retention BEFORE DELETE ON maintenance_receipts BEGIN SELECT RAISE(ABORT,'immutable_maintenance_receipt'); END;
CREATE TRIGGER maintenance_fixed_plan BEFORE UPDATE ON maintenance_runs WHEN NEW.plan_hash!=OLD.plan_hash OR NEW.manifest_hash!=OLD.manifest_hash OR NEW.plan_json!=OLD.plan_json OR NEW.initial_ceiling!=OLD.initial_ceiling OR NEW.retry_ceiling!=OLD.retry_ceiling OR NEW.initial_used<OLD.initial_used OR NEW.retry_used<OLD.retry_used BEGIN SELECT RAISE(ABORT,'immutable_maintenance_plan'); END;
CREATE TRIGGER maintenance_fixed_binding BEFORE UPDATE ON maintenance_runs WHEN OLD.budget_month IS NOT NULL AND (NEW.budget_month IS NOT OLD.budget_month OR NEW.policy_hash IS NOT OLD.policy_hash OR NEW.kind IS NOT OLD.kind OR NEW.schedule_key IS NOT OLD.schedule_key) BEGIN SELECT RAISE(ABORT,'immutable_maintenance_binding'); END;
CREATE TRIGGER maintenance_checked_receipt BEFORE UPDATE ON maintenance_receipts WHEN OLD.state='checked' OR NEW.run_id!=OLD.run_id OR NEW.unit_key!=OLD.unit_key OR NEW.ordinal!=OLD.ordinal BEGIN SELECT RAISE(ABORT,'immutable_checked_receipt'); END;
CREATE TABLE maintenance_versions (
 symbol TEXT NOT NULL,dataset TEXT NOT NULL,version_hash TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),
 first_observed TEXT NOT NULL,run_id TEXT NOT NULL REFERENCES maintenance_runs(id),
 PRIMARY KEY(symbol,dataset,version_hash)
);
CREATE TRIGGER maintenance_version_update BEFORE UPDATE ON maintenance_versions BEGIN SELECT RAISE(ABORT,'immutable_maintenance_version'); END;
CREATE TRIGGER maintenance_version_delete BEFORE DELETE ON maintenance_versions BEGIN SELECT RAISE(ABORT,'immutable_maintenance_version'); END;
CREATE TABLE maintenance_outbox(run_id TEXT NOT NULL REFERENCES maintenance_runs(id),seq INTEGER NOT NULL,due_at INTEGER NOT NULL,sent_at INTEGER,PRIMARY KEY(run_id,seq));
CREATE TABLE maintenance_lock(id INTEGER PRIMARY KEY CHECK(id=1),owner TEXT NOT NULL,token TEXT NOT NULL,lease_until INTEGER NOT NULL);
CREATE TRIGGER ingestion_maintenance_lock_insert BEFORE INSERT ON ingestion_jobs WHEN NEW.state IN('queued','running') AND EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)) BEGIN SELECT RAISE(ABORT,'maintenance_owns_processing'); END;
CREATE TRIGGER ingestion_maintenance_lock_update BEFORE UPDATE OF state ON ingestion_jobs WHEN NEW.state IN('queued','running') AND EXISTS(SELECT 1 FROM maintenance_lock WHERE lease_until>CAST(unixepoch('subsec')*1000 AS INTEGER)) BEGIN SELECT RAISE(ABORT,'maintenance_owns_processing'); END;
CREATE TABLE maintenance_heads(symbol TEXT NOT NULL,dataset TEXT NOT NULL,version_hash TEXT NOT NULL,validated_at INTEGER NOT NULL,run_id TEXT NOT NULL REFERENCES maintenance_runs(id),PRIMARY KEY(symbol,dataset),FOREIGN KEY(symbol,dataset,version_hash) REFERENCES maintenance_versions(symbol,dataset,version_hash));
CREATE TABLE maintenance_observations(hash TEXT PRIMARY KEY,payload TEXT NOT NULL CHECK(json_valid(payload)));
CREATE TRIGGER maintenance_observation_update BEFORE UPDATE ON maintenance_observations BEGIN SELECT RAISE(ABORT,'immutable_observation'); END;
CREATE TRIGGER maintenance_observation_delete BEFORE DELETE ON maintenance_observations BEGIN SELECT RAISE(ABORT,'immutable_observation'); END;
CREATE TABLE maintenance_audit(id TEXT PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,at INTEGER NOT NULL,details TEXT NOT NULL CHECK(json_valid(details)));
CREATE TABLE maintenance_exceptions(run_id TEXT NOT NULL REFERENCES maintenance_runs(id),symbol TEXT NOT NULL,dataset TEXT NOT NULL,unit_key TEXT NOT NULL,rule TEXT NOT NULL,details TEXT NOT NULL CHECK(json_valid(details)),created_at INTEGER NOT NULL,PRIMARY KEY(run_id,symbol,dataset,unit_key));
CREATE TABLE maintenance_resolutions(symbol TEXT NOT NULL,dataset TEXT NOT NULL,exception_run TEXT NOT NULL,unit_key TEXT NOT NULL,version_hash TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(symbol,dataset,exception_run,unit_key));
CREATE TRIGGER maintenance_resolution_update BEFORE UPDATE ON maintenance_resolutions BEGIN SELECT RAISE(ABORT,'immutable_resolution'); END;
CREATE TRIGGER maintenance_resolution_delete BEFORE DELETE ON maintenance_resolutions BEGIN SELECT RAISE(ABORT,'immutable_resolution'); END;
CREATE TRIGGER maintenance_audit_update BEFORE UPDATE ON maintenance_audit BEGIN SELECT RAISE(ABORT,'immutable_operator_audit'); END;
CREATE TRIGGER maintenance_audit_delete BEFORE DELETE ON maintenance_audit BEGIN SELECT RAISE(ABORT,'immutable_operator_audit'); END;
