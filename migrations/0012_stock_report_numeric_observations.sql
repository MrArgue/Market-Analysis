-- Protected, immutable provider observations. No changes to the assessment journal.
CREATE TABLE stock_report_numeric_observations (
  allocation_id TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot >= 0),
  ordinal INTEGER NOT NULL CHECK(ordinal = 1),
  row_index INTEGER NOT NULL CHECK(row_index BETWEEN 0 AND 11),
  symbol TEXT NOT NULL CHECK(length(symbol) BETWEEN 1 AND 15),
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
WHEN NOT EXISTS (
  SELECT 1 FROM fmp_feasibility_attempts p JOIN fmp_feasibility_allocations a ON a.id = p.allocation_id
  WHERE p.allocation_id = NEW.allocation_id AND p.slot = NEW.slot AND p.ordinal = NEW.ordinal
    AND a.id = 'stock-report-numeric-pilot-v1' AND a.state = 'running' AND a.cursor = NEW.slot
    AND p.state = 'reserved' AND NEW.observed_at >= p.reserved_at
    AND NEW.symbol = json_extract(a.manifest, '$.slots[' || NEW.slot || '].symbol')
    AND NEW.endpoint = json_extract(a.manifest, '$.slots[' || NEW.slot || '].endpoint')
    AND NEW.row_index < json_extract(a.manifest, '$.slots[' || NEW.slot || '].limit')
    AND NEW.frequency IS json_extract(a.manifest, '$.slots[' || NEW.slot || '].period')
)
BEGIN SELECT RAISE(ABORT,'numeric observation requires matching reserved attempt'); END;
CREATE TRIGGER stock_report_numeric_no_update BEFORE UPDATE ON stock_report_numeric_observations
BEGIN SELECT RAISE(ABORT,'preserve numeric observation'); END;
CREATE TRIGGER stock_report_numeric_no_delete BEFORE DELETE ON stock_report_numeric_observations
BEGIN SELECT RAISE(ABORT,'preserve numeric observation'); END;
