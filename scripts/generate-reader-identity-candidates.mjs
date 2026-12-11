// Review-only candidate generator. It never reads production or emits runtime configuration.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { normalizedCompanyId } from '../src/company-identity-audit.js';
import { researchIdentityBridges } from '../src/fundamental-study-identities.js';

const sources = [
  'factor-universe-20261127.json',
  'company-identity-audit.json',
  'current-maintenance-reader-identities.json',
];
const read = name => readFileSync(new URL('../docs/' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const inputs = Object.fromEntries(sources.map(name => [name, read(name)]));
const digest = value => createHash('sha256').update(value).digest('hex');
const universe = JSON.parse(inputs[sources[0]]);
const audit = JSON.parse(inputs[sources[1]]);
const reviewed = JSON.parse(inputs[sources[2]]);
const exportPath = process.argv[2];
if (!exportPath) throw Error('Supply a SELECT-only stored identity metadata export');
const stored = JSON.parse(readFileSync(exportPath,'utf8'));
const bySymbol = new Map(stored.rows.map(row => [row.symbol,row]));
if (bySymbol.size !== universe.companies || stored.rows.length !== bySymbol.size) throw Error('Incomplete or duplicate stored metadata export');
const profiles = new Map();
for (const profile of stored.profiles) {
  if (!bySymbol.has(profile.symbol)) throw Error('Profile is outside the export cohort');
  if (!profiles.has(profile.symbol)) profiles.set(profile.symbol,[]);
  profiles.get(profile.symbol).push(profile);
}
const auditBySymbol = new Map(audit.rows.map(row => [row.symbol,row]));
const counts = { registryEvidenceComplete:0, issuerMatchedSecurityEvidencePending:0, identityConflict:0, documentedIssuerTransition:0, issuerEvidenceInsufficient:0 };
const gapCounts = {}, reviewCounts = {};
function increment(summary, keys) {
  for (const key of keys) summary[key]=(summary[key]??0)+1;
}
const entries = universe.entries.map(({representative:symbol,companyId:cik,symbols},index) => {
  const row = bySymbol.get(symbol);
  if (!row) throw Error('Missing exported company '+symbol);
  const statements = JSON.parse(row.statementIds);
  const history = JSON.parse(row.tickerHistory);
  const holds = JSON.parse(row.heldRules);
  const profileRows = profiles.get(symbol)??[];
  const profileCik = normalizedCompanyId(row.profileCik);
  const incoming = profileRows.map(p => normalizedCompanyId(p.cik)).filter(Boolean);
  const statementCiks = statements.map(s => normalizedCompanyId(s.cik)).filter(Boolean);
  const historyCiks = history.map(h => normalizedCompanyId(h.cik)).filter(Boolean);
  const conflicts = [];
  const flags = [];
  const gaps = [];
  if (profileCik && profileCik!==cik) conflicts.push('stored-profile-cik-mismatch');
  if (incoming.some(id=>id!==cik)) conflicts.push('retained-profile-cik-mismatch');
  if (statementCiks.some(id=>id!==cik)) conflicts.push('reported-statement-cik-mismatch');
  if (historyCiks.some(id=>id!==cik)) conflicts.push('ticker-history-cik-mismatch');
  if (reviewed[symbol] && reviewed[symbol].cik!==cik) conflicts.push('listing-cik-mismatch');
  const knownIds = new Set([cik,profileCik,...incoming,...statementCiks,...historyCiks].filter(Boolean));
  const documentedTransition = conflicts.length > 0 && !conflicts.includes('listing-cik-mismatch') &&
    researchIdentityBridges.some(bridge => bridge.symbol === symbol &&
      [...knownIds].every(id => bridge.ids.includes(id)));
  if (documentedTransition || auditBySymbol.get(symbol)?.identity?.bridge) flags.push('documented-corporate-action');
  if (symbols.length>1) flags.push('multiple-share-classes');
  if (row.quarantined || holds.length) flags.push('quarantine-or-unresolved-hold');
  if (statements.some(s=>!normalizedCompanyId(s.cik))) flags.push('unreported-or-invalid-statement-cik');
  if (!profileCik) gaps.push('missing-stored-profile-cik');
  if (!['income','balance','cash'].every(kind=>statements.some(s=>s.kind===kind&&normalizedCompanyId(s.cik)===cik))) gaps.push('missing-matching-cik-for-core-statement-kind');
  const issuerMatched = !conflicts.length && !gaps.length;
  const matchingReceipts = profileRows.filter(p=>normalizedCompanyId(p.cik)===cik);
  const identifiers = matchingReceipts.flatMap(p=>[p.isin,p.cusip,p.figi]).filter(v=>typeof v==='string'&&/^[A-Z0-9]{9,12}$/.test(v));
  if (!matchingReceipts.length) gaps.push('missing-matching-retained-profile-receipt');
  if (!identifiers.length) gaps.push('missing-security-identifier-in-matching-receipt');
  if (!matchingReceipts.some(p=>p.exchange)) gaps.push('missing-exchange-in-matching-receipt');
  if (!matchingReceipts.some(p=>p.shareClass)) gaps.push('missing-share-class-in-matching-receipt');
  const listing = reviewed[symbol];
  if (!listing) gaps.push('missing-reviewed-dated-listing-and-class', 'missing-approved-security-key-and-digest');
  const status=documentedTransition?'documentedIssuerTransition':conflicts.length?'identityConflict':!issuerMatched?'issuerEvidenceInsufficient':
    listing&&!flags.length?'registryEvidenceComplete':'issuerMatchedSecurityEvidencePending';
  counts[status]++;
  increment(gapCounts,gaps);
  increment(reviewCounts,[...conflicts,...flags]);
  return {symbol,cik,rank:index+1,status,conflicts,flags,gaps};
});
process.stdout.write(JSON.stringify({
  schemaVersion: 2, purpose: 'identity-review-only',
  sourceDigests: Object.fromEntries(sources.map(name => [name, digest(inputs[name])])),
  storedMetadataDigest: digest(JSON.stringify(stored)),
  counts, gapCounts, reviewCounts, crmNativePublication: stored.crm,
  renewal: {
    approvalWindow: 'Record a separately approved inclusive UTC window with reviewer, evidence digests and manifest version. Do not derive an approval date from financial coverage.',
    routineReview: 'Review approaching expiries in batches 30 days before expiry, or at submission for shorter windows.',
    eventReview: 'Re-review immediately on CIK, issuer, security class, listing, ticker reuse, reorganization, delisting or quarantine changes. Close affected intervals and retain prior immutable manifest versions.',
    fallback: 'Expired, unreviewed or disputed entries are ineligible. No automatic renewal or publication.',
  },
  entries,
}) + '\n');
