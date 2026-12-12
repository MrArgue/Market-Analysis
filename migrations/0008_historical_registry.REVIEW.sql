-- PROPOSAL ONLY. Not an approved production migration. No source table rebuild.
-- Registry supports exact security/issuer identities; a ticker is never a PK.
-- A separate fixed-scope journal registration is required before executable job creation.
CREATE TABLE historical_issuers (
 issuer_id TEXT PRIMARY KEY, cik TEXT NOT NULL, evidence_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN('unresolved','reviewed','rejected')),
 UNIQUE(issuer_id,cik)
);
CREATE TABLE historical_securities (
 security_id TEXT PRIMARY KEY, issuer_id TEXT NOT NULL REFERENCES historical_issuers(issuer_id),
 security_type TEXT NOT NULL, evidence_hash TEXT NOT NULL,
 terminal_status TEXT NOT NULL CHECK(terminal_status IN('unresolved','not_terminal','reviewed'))
);
CREATE TABLE historical_ticker_intervals (
 security_id TEXT NOT NULL REFERENCES historical_securities(security_id),
 symbol TEXT NOT NULL, exchange TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT NOT NULL,
 evidence_hash TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('unresolved','reviewed','rejected')),
 CHECK(valid_from<=valid_to), PRIMARY KEY(security_id,symbol,valid_from,evidence_hash)
);
CREATE TABLE historical_membership_intervals (
 index_id TEXT NOT NULL, security_id TEXT NOT NULL REFERENCES historical_securities(security_id),
 effective_from TEXT NOT NULL, effective_to TEXT NOT NULL, evidence_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN('unresolved','reviewed','rejected')),
 CHECK(effective_from<=effective_to), PRIMARY KEY(index_id,security_id,effective_from,evidence_hash)
);
CREATE TABLE historical_dataset_versions (
 security_id TEXT NOT NULL REFERENCES historical_securities(security_id), dataset TEXT NOT NULL,
 endpoint TEXT NOT NULL, source_hash TEXT NOT NULL, source_key TEXT NOT NULL,
 observed_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('retained','validated-structure','quarantined')),
 technical_eligible INTEGER NOT NULL DEFAULT 0 CHECK(technical_eligible IN(0,1)),
 fundamental_eligible INTEGER NOT NULL DEFAULT 0 CHECK(fundamental_eligible IN(0,1)),
 details TEXT NOT NULL, PRIMARY KEY(security_id,dataset,endpoint,source_hash),
 CHECK(status!='quarantined' OR (technical_eligible=0 AND fundamental_eligible=0))
);
CREATE INDEX historical_ticker_lookup ON historical_ticker_intervals(symbol,valid_from,valid_to);
CREATE INDEX historical_membership_lookup ON historical_membership_intervals(index_id,effective_from,effective_to);
-- Deliberately no automatic alias acceptance, publication trigger, or old journal changes.
