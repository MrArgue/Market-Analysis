// Current views only. No provider calls, writes, or frozen-study imports.
import {fingerprint} from './maintenance-core.js';
import {validDate} from './technical.js';
import {classificationOnly} from './maintenance-dependencies.js';
import {normalizedCompanyId as cik} from './company-identity-audit.js';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);

async function validatedIdentity(registry, symbol, company, cutoff) {
 const identity = registry && Object.hasOwn(registry, symbol) ? registry[symbol] : null;
 if (identity?.status !== 'reviewed') return null;
 const {issuerId,securityId,cik:registrant,shareClass,exchange,from,to,evidenceUrl,evidenceHash}=identity;
 if (cik(registrant) !== registrant || registrant !== cik(company.cik) ||
     issuerId !== 'issuer:sec:'+registrant || !['common','class-a-common'].includes(shareClass) ||
     securityId !== 'security:sec:'+registrant+':'+shareClass || !['NYSE','Nasdaq'].includes(exchange) ||
     typeof evidenceUrl !== 'string' || !evidenceUrl.startsWith('https://www.sec.gov/Archives/edgar/data/'+registrant+'/') ||
     !validDate(from) || !validDate(to) || cutoff < from || cutoff > to) return null;
 const digest=await fingerprint({symbol,issuerId,securityId,cik:registrant,shareClass,exchange,from,to,evidenceUrl});
 return digest===evidenceHash ? identity : null;
}
export async function currentFinancialStatements({env,symbol,company,baseline,cutoff,mode='current',methodology,maxObservations=1000}){
 const fallback=reason=>({rows:baseline,source:'immutable-baseline',reason,providerRequests:0});
 if(mode!=='current')return fallback('historical-or-frozen-reader');
 if(env.MAINTENANCE_READERS_ENABLED!=='approved-current-v1')return fallback('current-reader-disabled');
 if(!validDate(cutoff)||!methodology||!cik(company?.cik))return fallback('incomplete-reader-identity');
 try{
  // The registry is reviewed deployment configuration, never a public query value.
  const registry=typeof env.MAINTENANCE_READER_IDENTITIES==='string'?JSON.parse(env.MAINTENANCE_READER_IDENTITIES):env.MAINTENANCE_READER_IDENTITIES;
  const identity=await validatedIdentity(registry,symbol,company,cutoff);
  if(!identity)return fallback('unverified-permanent-security-identity');
  const db=env.DB,head=await q(db,"SELECT h.*,v.payload FROM maintenance_heads h JOIN maintenance_versions v USING(symbol,dataset,version_hash) WHERE h.symbol=? AND h.dataset='financials'",symbol).first();
  if(!head)return fallback('no-validated-financial-head');
  if(!Number.isFinite(head.validated_at)||new Date(head.validated_at).toISOString().slice(0,10)>cutoff)return fallback('head-after-requested-cutoff');
  const hold=(await q(db,"SELECT e.* FROM maintenance_exceptions e WHERE e.symbol=? AND e.dataset='financials' AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key)",symbol).all()).results;
  if(hold.some(e=>!classificationOnly(e)))return fallback('unresolved-financial-exception');
  const value=JSON.parse(head.payload);
  if(value.status!=='changed'||value.baseline!=='fundamental_statements'||!Array.isArray(value.observationHashes)||value.observationHashes.length>maxObservations||await fingerprint(value)!==head.version_hash||await fingerprint(baseline)!==value.baselineHash)return fallback('incompatible-financial-version');
  const run=await q(db,'SELECT state,plan_json FROM maintenance_runs WHERE id=?',head.run_id).first();
  if(run?.state!=='ready')return fallback('head-job-not-complete');
  const plan=JSON.parse(run.plan_json),units=plan.units?.filter(u=>u.symbol===symbol)??[];
  if(!units.length||units.some(u=>cik(u.companyId)!==cik(company.cik)))return fallback('source-plan-issuer-conflict');
  const added=[];
  const excludedUndated={};
  for(const hash of value.observationHashes){
   const stored=await q(db,'SELECT payload FROM maintenance_observations WHERE hash=?',hash).first();if(!stored)return fallback('missing-immutable-observation');
   const row=JSON.parse(stored.payload),source=typeof row.payload==='string'?JSON.parse(row.payload):row.payload;
   if(await fingerprint(row)!==hash||row.symbol!==symbol||source?.cik!==undefined&&cik(source.cik)!==cik(company.cik)||!Number.isFinite(Date.parse(row.observed_at))||!validDate(row.period_end)||row.period_end>cutoff||!['income','balance','cash','metrics','earnings'].includes(row.kind))return fallback('observation-identity-hash-or-temporal-failure');
   const observedDate=new Date(row.observed_at).toISOString().slice(0,10);
   if(observedDate>cutoff)return fallback('observation-identity-hash-or-temporal-failure');
   if(row.available_date===null){
    excludedUndated[row.kind]=(excludedUndated[row.kind]??0)+1;
    continue;
   }
   if(!validDate(row.available_date)||row.available_date<row.period_end||row.available_date>cutoff)return fallback('observation-identity-hash-or-temporal-failure');
   // The effective date can only be later than a known source date.
   added.push({...row,available_date:row.available_date>observedDate?row.available_date:observedDate});
  }
  if(!added.length)return {...fallback('no-dated-maintenance-observations'),excludedUndated};
  // No cached metric/model substitution. Callers use their existing calculator
  // and settings on current source revisions. A–F artifacts remain untouched.
  return {rows:[...baseline,...added],source:'validated-maintenance',excludedUndated,providerRequests:0,issuerId:identity.issuerId,securityId:identity.securityId,methodology,versionHash:head.version_hash,dependencyKey:await fingerprint({baselineHash:value.baselineHash,versionHash:head.version_hash,methodology,cutoff,identityHash:identity.evidenceHash}),validatedAt:head.validated_at,lastFinancialPeriod:value.lastFinancialPeriod,latestIncludedPeriod:added.map(row=>row.period_end).sort().at(-1),notice:'Current source revisions; not point-in-time original-vintage history.'};
 }catch{return fallback('maintenance-reader-unavailable-or-invalid');}
}
