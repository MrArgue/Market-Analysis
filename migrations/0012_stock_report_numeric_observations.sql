-- Additive to 0011. This migration does not register or authorize an allocation.
CREATE TABLE stock_report_numeric_policy (
  allocation_id TEXT PRIMARY KEY CHECK(allocation_id = 'stock-report-numeric-pilot-v1'),
  manifest_digest TEXT NOT NULL CHECK(length(manifest_digest) = 64 AND manifest_digest NOT GLOB '*[^a-f0-9]*'),
  license_ref TEXT NOT NULL CHECK(length(trim(license_ref)) BETWEEN 1 AND 160),
  approved_at INTEGER NOT NULL CHECK(approved_at > 0),
  retain_until INTEGER NOT NULL CHECK(retain_until > approved_at)
);

CREATE TABLE stock_report_numeric_purge (
  allocation_id TEXT PRIMARY KEY REFERENCES stock_report_numeric_policy(allocation_id),
  reason TEXT NOT NULL CHECK(reason IN ('expired', 'licensed-removal')),
  approval_ref TEXT NOT NULL CHECK(length(trim(approval_ref)) BETWEEN 1 AND 160),
  purged_at INTEGER NOT NULL CHECK(purged_at > 0),
  removed_rows INTEGER NOT NULL CHECK(removed_rows >= 0)
);

CREATE TRIGGER stock_report_numeric_policy_keep_insert BEFORE INSERT ON stock_report_numeric_policy
WHEN EXISTS (SELECT 1 FROM stock_report_numeric_policy WHERE allocation_id=NEW.allocation_id)
BEGIN SELECT RAISE(ABORT,'preserve numeric retention authorization'); END;
CREATE TRIGGER stock_report_numeric_policy_keep_update BEFORE UPDATE ON stock_report_numeric_policy
BEGIN SELECT RAISE(ABORT,'preserve numeric retention authorization'); END;
CREATE TRIGGER stock_report_numeric_policy_keep_delete BEFORE DELETE ON stock_report_numeric_policy
BEGIN SELECT RAISE(ABORT,'preserve numeric retention authorization'); END;
CREATE TRIGGER stock_report_numeric_purge_keep_update BEFORE UPDATE ON stock_report_numeric_purge
BEGIN SELECT RAISE(ABORT,'preserve numeric removal receipt'); END;
CREATE TRIGGER stock_report_numeric_purge_keep_delete BEFORE DELETE ON stock_report_numeric_purge
BEGIN SELECT RAISE(ABORT,'preserve numeric removal receipt'); END;

CREATE TRIGGER stock_report_numeric_allocation_license BEFORE INSERT ON fmp_feasibility_allocations
WHEN NEW.id = 'stock-report-numeric-pilot-v1' AND NOT EXISTS (
  SELECT 1 FROM stock_report_numeric_policy p
  WHERE p.allocation_id = NEW.id AND p.manifest_digest = NEW.digest
    AND p.approved_at <= NEW.created_at AND p.retain_until > NEW.expires_at
    AND NOT EXISTS (SELECT 1 FROM stock_report_numeric_purge WHERE allocation_id = p.allocation_id)
)
BEGIN SELECT RAISE(ABORT,'numeric retention approval required'); END;

CREATE TRIGGER stock_report_numeric_attempt_license BEFORE INSERT ON fmp_feasibility_attempts
WHEN NEW.allocation_id = 'stock-report-numeric-pilot-v1' AND NOT EXISTS (
  SELECT 1 FROM stock_report_numeric_policy p JOIN fmp_feasibility_allocations a ON a.id=p.allocation_id
  WHERE p.allocation_id = NEW.allocation_id AND p.manifest_digest = a.digest
    AND p.approved_at <= NEW.reserved_at AND p.retain_until > NEW.reserved_at
    AND NOT EXISTS (SELECT 1 FROM stock_report_numeric_purge WHERE allocation_id = p.allocation_id)
)
BEGIN SELECT RAISE(ABORT,'numeric retention approval required'); END;

CREATE TABLE stock_report_numeric_observations (
  allocation_id TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot >= 0),
  ordinal INTEGER NOT NULL CHECK(ordinal = 1),
  row_index INTEGER NOT NULL CHECK(row_index BETWEEN 0 AND 11),
  symbol TEXT NOT NULL CHECK(length(symbol) BETWEEN 1 AND 15),
  requested_issuer_cik TEXT NOT NULL CHECK(requested_issuer_cik = CASE symbol WHEN 'APH' THEN '820313' WHEN 'AAPL' THEN '320193' WHEN 'JPM' THEN '19617' WHEN 'AMZN' THEN '1018724' ELSE '' END AND length(requested_issuer_cik) > 0),
  endpoint TEXT NOT NULL CHECK(endpoint IN ('analyst-estimates','quote','grades-consensus','price-target-consensus','ratios-ttm')),
  frequency TEXT CHECK(frequency IN ('annual','quarter')),
  target_date TEXT,
  observed_at INTEGER NOT NULL CHECK(observed_at > 0),
  values_json TEXT NOT NULL CHECK(json_valid(values_json) AND json_type(values_json) = 'object' AND length(CAST(values_json AS BLOB)) <= 1024),
  PRIMARY KEY(allocation_id,slot,ordinal,row_index),
  FOREIGN KEY(allocation_id,slot,ordinal) REFERENCES fmp_feasibility_attempts(allocation_id,slot,ordinal),
  CHECK((endpoint = 'analyst-estimates' AND frequency IS NOT NULL AND length(target_date) = 10 AND target_date IS NOT NULL)
     OR (endpoint <> 'analyst-estimates' AND frequency IS NULL AND target_date IS NULL))
);
CREATE INDEX stock_report_numeric_security_vintage
  ON stock_report_numeric_observations(symbol, endpoint, frequency, target_date, observed_at DESC);
CREATE INDEX stock_report_numeric_cross_section
  ON stock_report_numeric_observations(endpoint, frequency, target_date, observed_at DESC, symbol);
CREATE TRIGGER stock_report_numeric_reservation
BEFORE INSERT ON stock_report_numeric_observations
WHEN EXISTS (SELECT 1 FROM stock_report_numeric_observations
  WHERE allocation_id=NEW.allocation_id AND slot=NEW.slot AND ordinal=NEW.ordinal AND row_index=NEW.row_index)
OR NOT EXISTS (
  SELECT 1 FROM fmp_feasibility_attempts p JOIN fmp_feasibility_allocations a ON a.id = p.allocation_id
  WHERE p.allocation_id = NEW.allocation_id AND p.slot = NEW.slot AND p.ordinal = NEW.ordinal
    AND a.id = 'stock-report-numeric-pilot-v1' AND a.state = 'running' AND a.cursor = NEW.slot
    AND p.state = 'reserved' AND NEW.observed_at >= p.reserved_at
    AND EXISTS (SELECT 1 FROM stock_report_numeric_policy v WHERE v.allocation_id=a.id
      AND v.manifest_digest=a.digest AND v.retain_until > NEW.observed_at
      AND NOT EXISTS (SELECT 1 FROM stock_report_numeric_purge WHERE allocation_id=v.allocation_id))
    AND NEW.symbol = json_extract(a.manifest, '$.slots[' || NEW.slot || '].symbol')
    AND NEW.endpoint = json_extract(a.manifest, '$.slots[' || NEW.slot || '].endpoint')
    AND NEW.row_index < json_extract(a.manifest, '$.slots[' || NEW.slot || '].limit')
    AND NEW.frequency IS json_extract(a.manifest, '$.slots[' || NEW.slot || '].period')
)
BEGIN SELECT RAISE(ABORT,'numeric observation requires matching reserved attempt'); END;
CREATE TRIGGER stock_report_numeric_no_update BEFORE UPDATE ON stock_report_numeric_observations
BEGIN SELECT RAISE(ABORT,'preserve numeric observation'); END;
CREATE TRIGGER stock_report_numeric_no_delete BEFORE DELETE ON stock_report_numeric_observations
WHEN NOT EXISTS (SELECT 1 FROM stock_report_numeric_purge WHERE allocation_id=OLD.allocation_id)
BEGIN SELECT RAISE(ABORT,'preserve numeric observation'); END;

CREATE TRIGGER stock_report_numeric_purge_authorized BEFORE INSERT ON stock_report_numeric_purge
WHEN EXISTS (SELECT 1 FROM stock_report_numeric_purge WHERE allocation_id=NEW.allocation_id)
OR NOT EXISTS (
  SELECT 1 FROM stock_report_numeric_policy p
  WHERE p.allocation_id = NEW.allocation_id
    AND NEW.purged_at >= p.approved_at
    AND (NEW.reason = 'licensed-removal' OR NEW.purged_at >= p.retain_until)
    AND NOT EXISTS (
      SELECT 1 FROM fmp_feasibility_allocations
      WHERE id = NEW.allocation_id AND state = 'running'
    )
    AND NOT EXISTS (
      SELECT 1 FROM fmp_feasibility_attempts
      WHERE allocation_id = NEW.allocation_id AND state = 'reserved'
    )
    AND NEW.removed_rows = (
      SELECT count(*) FROM stock_report_numeric_observations WHERE allocation_id = NEW.allocation_id
    )
)
BEGIN SELECT RAISE(ABORT,'numeric removal requires a sealed allocation and verified row count'); END;
CREATE TRIGGER stock_report_numeric_purge_rows AFTER INSERT ON stock_report_numeric_purge
BEGIN DELETE FROM stock_report_numeric_observations WHERE allocation_id = NEW.allocation_id; END;
