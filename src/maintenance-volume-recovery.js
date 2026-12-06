import { fingerprint, priceDelta } from './maintenance-core.js';
import { livePrices } from './maintenance-live.js';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);

// Confirmed native-Access operator only. Replays one checked immutable response,
// never calls a provider, moves a cursor, changes a budget or enables schedules.
export async function resolveStoredVolume(env,{runId,symbol},actor,now=Date.now()){
  if(actor!==env.DIAGNOSTICS_AUTHORIZED_EMAIL||env.MAINTENANCE_ENABLED!=='approved-v1')throw Error('Authorized maintenance operator required');
  const db=env.DB;
  const exception=await q(db,"SELECT * FROM maintenance_exceptions WHERE run_id=? AND symbol=? AND dataset='prices' AND rule='historical_adjustment_or_revision'",runId,symbol).first();
  if(!exception)throw Error('A recognized stored price hold is required');
  if(await q(db,'SELECT 1 n FROM maintenance_resolutions WHERE symbol=? AND dataset=\'prices\' AND exception_run=? AND unit_key=?',symbol,runId,exception.unit_key).first())return {state:'already-resolved',symbol,providerRequests:0};
  const token=crypto.randomUUID(),owner='stored-volume:'+runId;
  const idle="NOT EXISTS(SELECT 1 FROM ingestion_jobs WHERE state IN('running','queued','paused')) AND NOT EXISTS(SELECT 1 FROM maintenance_runs WHERE state IN('running','paused','blocked'))";
  const lock=await q(db,`INSERT INTO maintenance_lock SELECT 1,?,?,? WHERE ${idle} ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,token=excluded.token,lease_until=excluded.lease_until WHERE maintenance_lock.lease_until<=? AND ${idle} RETURNING owner`,owner,token,now+120000,now).first();
  if(!lock)throw Error('Processing must be idle for stored recovery');
  try{
    const size=await q(db,'SELECT 1 AS maintenance_storage_guard').run();
    if(!Number.isFinite(size.meta?.size_after)||size.meta.size_after+8000000>=6000000000)throw Error('Storage safeguard');
    const run=await q(db,'SELECT * FROM maintenance_runs WHERE id=?',runId).first(),plan=JSON.parse(run.plan_json),unit=plan.units[Number(exception.unit_key)];
    if(unit?.symbol!==symbol||unit.endpoint!=='historical-price-eod/dividend-adjusted'||run.state!=='ready')throw Error('Checked completed source identity required');
    const engineRow=await q(db,"SELECT payload FROM market_history_cache WHERE cache_key='fundamental-milestone-full-queue-v1:job'").first();
    const engine=engineRow&&JSON.parse(engineRow.payload);
    if(engine?.state!=='ready'||engine.quarantines?.some(e=>e.symbol===symbol&&['dividend-adjusted-history','profile'].includes(e.dataset)))throw Error('Frozen dataset quarantine cannot be released');
    if(![...(engine.reusedPrices??[]),...(engine.completedPrices??[])].includes(symbol))throw Error('Independently validated frozen security required');
    if(await q(db,"SELECT 1 n FROM maintenance_exceptions e WHERE e.symbol=? AND NOT(e.run_id=? AND e.dataset='prices' AND e.unit_key=?) AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key) LIMIT 1",symbol,runId,exception.unit_key).first())throw Error('Other unresolved dataset hold');
    const receipt=await q(db,'SELECT a.*,p.payload FROM maintenance_receipts a JOIN maintenance_payloads p ON p.hash=a.response_hash WHERE run_id=? AND unit_key=? AND state=\'checked\' AND http=200 ORDER BY ordinal DESC LIMIT 1',runId,exception.unit_key).first();
    if(!receipt)throw Error('Checked source receipt required');
    const raw=JSON.parse(receipt.payload);if(await fingerprint(raw)!==receipt.response_hash)throw Error('Source receipt integrity');
    const previous=await livePrices(db,symbol),market=await livePrices(db,'SPY'),details=JSON.parse(exception.details);
    if(previous.version!==details.previousVersion)throw Error('Price head changed; review saved scope');
    const expected=market.rows.filter(r=>r.date>=unit.params.from&&r.date<=unit.params.to&&r.date>=previous.rows[0].date).map(r=>r.date);
    const delta=priceDelta({symbol,previous:previous.rows,incoming:raw,from:unit.params.from,to:unit.params.to,expectedSessions:expected,identityVerified:true});
    if(delta.status!=='changed'||!delta.volumeRevisions?.length)throw Error('Only fully validated volume-only revisions can be resolved');
    const {original,...changes}=delta;
    const value={...changes,previousVersion:previous.version,lastObservation:unit.params.to,requestedThrough:unit.params.to,sourceObservedAt:receipt.observed_at,publishedAt:new Date(now).toISOString(),sourceReceipt:{runId,unitKey:exception.unit_key,hash:receipt.response_hash},resolutionOf:{runId,unitKey:exception.unit_key}};
    const version=await fingerprint(value),invalidation={status:'invalidated',reason:'provider-volume-only-v1',priceVersion:version,invalidatedAt:new Date(now).toISOString(),dependentCalculations:['OBV','technical-score','volume-derived']},invalidHash=await fingerprint(invalidation);
    const guard=`${idle} AND EXISTS(SELECT 1 FROM maintenance_lock WHERE owner=? AND token=? AND lease_until>?) AND EXISTS(SELECT 1 FROM maintenance_heads WHERE symbol=? AND dataset='prices' AND version_hash=?)`;
    const args=[owner,token,now,symbol,previous.version];
    const writes=[
      q(db,`INSERT OR IGNORE INTO maintenance_versions SELECT ?,?,?,?,?,? WHERE ${guard}`,symbol,'prices',version,JSON.stringify(value),new Date(now).toISOString(),runId,...args),
      q(db,`INSERT OR IGNORE INTO maintenance_versions SELECT ?,?,?,?,?,? WHERE ${guard}`,symbol,'volume-dependent-calculations',invalidHash,JSON.stringify(invalidation),new Date(now).toISOString(),runId,...args),
      q(db,`INSERT INTO maintenance_heads SELECT ?,?,?,?,? WHERE ${guard} ON CONFLICT(symbol,dataset) DO UPDATE SET version_hash=excluded.version_hash,validated_at=excluded.validated_at,run_id=excluded.run_id`,symbol,'volume-dependent-calculations',invalidHash,now,runId,...args),
      q(db,`INSERT INTO maintenance_audit SELECT ?,?,?,?,? WHERE ${guard}`,crypto.randomUUID(),actor,'resolve-stored-volume',now,JSON.stringify({symbol,runId,unitKey:exception.unit_key,sourceHash:receipt.response_hash,version,policy:'provider-volume-only-v1',revisions:delta.volumeRevisions}),...args),
      q(db,`INSERT INTO maintenance_resolutions SELECT ?,?,?,?,?,?,? WHERE ${guard}`,symbol,'prices',runId,exception.unit_key,version,actor,now,...args),
      q(db,`UPDATE maintenance_heads SET version_hash=?,validated_at=?,run_id=? WHERE symbol=? AND dataset='prices' AND ${guard}`,version,now,runId,symbol,...args)
    ];
    await db.batch(writes);
    const head=await q(db,"SELECT version_hash FROM maintenance_heads WHERE symbol=? AND dataset='prices'",symbol).first();
    if(head?.version_hash!==version)throw Error('Recovery scope changed; no successful publication confirmed');
    return {state:'resolved',symbol,version,through:unit.params.to,revisions:delta.volumeRevisions.length,appended:delta.accepted.length,sourceObservedAt:receipt.observed_at,providerRequests:0};
  }finally{await q(db,'UPDATE maintenance_lock SET lease_until=0 WHERE owner=? AND token=?',owner,token).run();}
}
