import {validDate} from './technical.js';
import {historicalPlanHash, HistoricalStop, validateHistoricalPlan} from './historical-ingestion.js';

export const bulkScopePrefix = 'historical-bulk-';
export const bulkApprovalKey = 'HISTORICAL_BULK_APPROVAL_PUBLIC_KEY';
export const maxManifestBytes = 230000;
export const isManifestHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const invalid = code => { throw new HistoricalStop(code); };
const only = (object, keys) => object && Object.keys(object).every(key => keys.includes(key));
export const bulkApprovalMessage = hash => new TextEncoder().encode('market-analysis/historical-bulk/v1:' + hash);
function decodeBase64url(value, length) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) invalid('historical_manifest_approval_required');
  const bytes = Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')), char => char.charCodeAt(0));
  if (bytes.length !== length) invalid('historical_manifest_approval_required');
  return bytes;
}
async function verifyApproval(publicKey, signature, hash) {
  if (publicKey?.length !== 43 || signature?.length !== 86) invalid('historical_manifest_approval_required');
  const key = await crypto.subtle.importKey('raw', decodeBase64url(publicKey,32), 'Ed25519', false, ['verify']);
  if (!await crypto.subtle.verify('Ed25519',key,decodeBase64url(signature,64),bulkApprovalMessage(hash))) {
    invalid('historical_manifest_approval_required');
  }
}
const validKey = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);

export function validateBulkManifest(plan) {
  validateHistoricalPlan(plan);
  if (!plan.id.startsWith(bulkScopePrefix) || !validKey(plan.id) || !plan.units.length ||
      !Number.isInteger(plan.batchSize) || plan.batchSize < 1 || plan.batchSize > 4 ||
      !Number.isSafeInteger(plan.responseCapBytes) || plan.responseCapBytes < 1 || plan.responseCapBytes > 2_000_000 ||
      !Number.isSafeInteger(plan.aggregateRawCapBytes) || plan.aggregateRawCapBytes < plan.responseCapBytes ||
      plan.aggregateRawCapBytes > 500_000_000 ||
      plan.retentionReserveBytes < Math.max(50_000_000, Math.ceil(plan.responseCapBytes * 4 / 3)) ||
      plan.retentionReserveBytes >= plan.maxDatabaseBytes ||
      !only(plan, ['schema','id','initialCeiling','retryCeiling','maxDatabaseBytes','responseCapBytes','aggregateRawCapBytes','retentionReserveBytes','batchSize','identities','units'])) {
    invalid('invalid_bulk_manifest');
  }
  const retrievals = plan.units.filter(unit => unit.mode === 'retrieve');
  if (plan.initialCeiling !== retrievals.length || plan.retryCeiling > retrievals.length ||
      plan.initialCeiling + plan.retryCeiling > 3000 ||
      (plan.initialCeiling + plan.retryCeiling > 0 && plan.aggregateRawCapBytes < plan.responseCapBytes)) {
    invalid('bulk_budget_mismatch');
  }

  const tickersBySymbol = new Map();
  const identities = new Map();
  for (const identity of plan.identities) {
    if (!only(identity, ['securityId','issuerId','cik','securityType','mappingReviewed','evidenceHash','tickers']) ||
        identity.issuerId !== 'issuer:cik:' + identity.cik || !/^[1-9][0-9]{0,9}$/.test(identity.cik) ||
        !/^security:cusip:[0-9A-Z]{9}$/.test(identity.securityId) ||
        !['common','ETF','ADR','preferred'].includes(identity.securityType) ||
        identity.mappingReviewed !== true || !isManifestHash(identity.evidenceHash)) {
      invalid('unsafe_bulk_identity');
    }
    identities.set(identity.securityId, identity);
    for (const interval of identity.tickers) {
      if (!only(interval, ['symbol','exchange','from','to','evidenceHash']) ||
          typeof interval.exchange !== 'string' || !/^[A-Z0-9 .-]{2,24}$/.test(interval.exchange) ||
          !isManifestHash(interval.evidenceHash)) invalid('unsafe_bulk_identity');
      const others = tickersBySymbol.get(interval.symbol) ?? [];
      if (others.some(other => other.from <= interval.to && other.to >= interval.from)) invalid('overlapping_bulk_ticker');
      tickersBySymbol.set(interval.symbol, [...others, interval]);
    }
  }

  const requests = new Set();
  const expectedCoverage = new Set();
  for (const unit of plan.units) {
    if (!validKey(unit.key) || !only(unit, ['key','securityId','dataset','endpoint','mode','params','coverage','evidenceKey','evidenceHash'])) {
      invalid('invalid_bulk_unit');
    }
    const {params} = unit;
    if (unit.mode === 'reuse') {
      if (!isManifestHash(unit.evidenceHash) || !/^[A-Za-z0-9:._-]{1,250}$/.test(unit.evidenceKey)) invalid('invalid_bulk_evidence');
    } else if (unit.evidenceKey !== undefined || unit.evidenceHash !== undefined) invalid('invalid_bulk_evidence');
    if (unit.dataset === 'financial') {
      const coverage = unit.coverage;
      if (!only(coverage, ['from','to']) ||
          !identities.get(unit.securityId).tickers.some(ticker => ticker.symbol === params.symbol &&
            ticker.from <= coverage.from && ticker.to >= coverage.to) ||
          !validDate(coverage.from) || !validDate(coverage.to) ||
          coverage.from > coverage.to || !Number.isInteger(params.limit) ||
          (unit.endpoint === 'earnings' ? params.period !== undefined : params.period !== 'quarter')) {
        invalid('unreviewed_financial_coverage');
      }
    } else if (unit.coverage !== undefined) invalid('invalid_bulk_unit');
    if (unit.dataset === 'prices' && Date.parse(params.to) - Date.parse(params.from) > 1830 * 86400000) {
      invalid('bulk_price_window_too_wide');
    }
    const request = unit.endpoint + JSON.stringify(Object.entries(params).sort(([a],[b]) => a.localeCompare(b)));
    if (requests.has(request)) invalid('duplicate_bulk_request');
    requests.add(request);
    expectedCoverage.add(unit.securityId);
  }
  if (expectedCoverage.size !== identities.size || new TextEncoder().encode(JSON.stringify(plan)).length > maxManifestBytes) {
    invalid('invalid_bulk_manifest');
  }
  return plan;
}

export async function loadBulkManifest(env, hash) {
  if (!isManifestHash(hash)) return null;
  const row = await env.DB.prepare('SELECT manifest FROM historical_manifest_approvals WHERE manifest_hash=?').bind(hash).first();
  if (!row) return null;
  const plan = validateBulkManifest(JSON.parse(row.manifest));
  if (await historicalPlanHash(plan) !== hash) invalid('approved_manifest_integrity');
  return plan;
}

export async function registerBulkManifest(env, input, actor, clock = Date.now) {
  if (!actor || actor !== env.DIAGNOSTICS_AUTHORIZED_EMAIL || input.confirm !== true ||
      !isManifestHash(input.manifestHash)) invalid('historical_manifest_approval_required');
  await verifyApproval(env[bulkApprovalKey],input.approvalSignature,input.manifestHash);
  const plan = validateBulkManifest(input.manifest);
  if (await historicalPlanHash(plan) !== input.manifestHash) invalid('historical_manifest_hash_mismatch');
  const previous = await loadBulkManifest(env, input.manifestHash);
  if (!previous) {
    await env.DB.prepare('INSERT INTO historical_manifest_approvals(manifest_hash,scope,manifest,approval_signature,approved_at,actor) VALUES(?,?,?,?,?,?)')
      .bind(input.manifestHash, plan.id, JSON.stringify(plan), input.approvalSignature, clock(), actor).run();
  }
  return {scope: plan.id, manifestHash: input.manifestHash, units: plan.units.length,
    initialCeiling: plan.initialCeiling, retryCeiling: plan.retryCeiling, providerRequests: 0};
}
