CREATE TABLE fundamental_companies (
  symbol TEXT PRIMARY KEY,
  cik TEXT,
  name TEXT NOT NULL,
  sector TEXT NOT NULL,
  industry TEXT,
  observed_at TEXT NOT NULL
);
CREATE TABLE fundamental_ticker_history (
  cik TEXT NOT NULL,
  symbol TEXT NOT NULL REFERENCES fundamental_companies(symbol),
  first_observed_at TEXT NOT NULL,
  PRIMARY KEY (cik, symbol)
);
CREATE TABLE fundamental_statements (
  symbol TEXT NOT NULL REFERENCES fundamental_companies(symbol),
  kind TEXT NOT NULL CHECK (kind IN ('income','balance','cash','metrics','earnings')),
  fiscal_quarter INTEGER NOT NULL,
  period_end TEXT NOT NULL,
  filing_date TEXT,
  accepted_at TEXT,
  earnings_date TEXT,
  available_date TEXT,
  observed_at TEXT NOT NULL,
  source TEXT NOT NULL,
  revision TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (symbol, kind, fiscal_quarter, revision)
);
CREATE TABLE fundamental_results (
  symbol TEXT NOT NULL REFERENCES fundamental_companies(symbol),
  methodology TEXT NOT NULL,
  fiscal_quarter INTEGER NOT NULL,
  available_date TEXT,
  eligible_session TEXT,
  payload TEXT NOT NULL,
  PRIMARY KEY (symbol, methodology, fiscal_quarter)
);
CREATE TABLE fundamental_ingestion (
  symbol TEXT PRIMARY KEY,
  cursor INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  lease_token TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0
);
