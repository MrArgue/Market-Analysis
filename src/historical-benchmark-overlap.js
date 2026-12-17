import {validDate} from './technical.js';
import securityPlan from './historical-security-plan.json' with {type:'json'};

const boundary = '2015-11-20';
const fields = ['adjOpen', 'adjHigh', 'adjLow', 'adjClose'];

function pricesBySession(source, unit) {
  const {symbol, from, to} = unit.params;
  if (source?.securityId !== unit.securityId || source?.endpoint !== unit.endpoint
      || !/^[0-9a-f]{64}$/.test(source.sha256 ?? '') || !Array.isArray(source.rows)) return null;

  const sessions = new Map();
  for (const row of source.rows) {
    if (!validDate(row?.date) || (row.symbol !== undefined && row.symbol !== symbol)) return null;
    if (row.date < from || row.date > to) continue;
    if (sessions.has(row.date) || !fields.every(field => Number.isFinite(row[field]) && row[field] > 0)
        || row.adjHigh < Math.max(row.adjOpen, row.adjClose, row.adjLow)
        || row.adjLow > Math.min(row.adjOpen, row.adjClose, row.adjHigh)) return null;
    sessions.set(row.date, row);
  }
  return sessions;
}

// Input provenance must come from the verified retained bytes and approved bridge receipt.
// The comparison never rescales adjusted observations or changes a frozen benchmark.
export function compareHistoricalBenchmark(symbol, {early, late, bridge} = {}) {
  const unit = securityPlan.units.find(unit => unit.key.endsWith('-overlap') && unit.params.symbol === symbol);
  if (!unit) return {compatible: false, reason: 'no_fixed_overlap_unit'};

  const sources = [early, late, bridge].map(source => pricesBySession(source, unit));
  if (sources.some(source => !source)) return {compatible: false, reason: 'invalid_source_or_basis'};

  const [earlySessions, lateSessions, bridgeSessions] = sources;
  const compare = (reference, onSide) => {
    const expected = [...reference.keys()].filter(onSide).sort();
    const actual = [...bridgeSessions.keys()].filter(onSide).sort();
    const sessionMatch = expected.length === actual.length && expected.every((date, index) => date === actual[index]);
    const overlap = expected.filter(date => bridgeSessions.has(date));
    const mismatches = overlap.filter(date =>
      fields.some(field => reference.get(date)[field] !== bridgeSessions.get(date)[field]));
    return {sessions: overlap.length, sessionMatch, mismatches};
  };
  const before = compare(earlySessions, date => date < boundary);
  const after = compare(lateSessions, date => date >= boundary);
  const compatible = [before, after].every(side =>
    side.sessions >= 20 && side.sessionMatch && side.mismatches.length === 0);

  return {compatible, boundary, before, after, researchEligible: false,
    sourceHashes: {early: early.sha256, late: late.sha256, bridge: bridge.sha256}};
}
