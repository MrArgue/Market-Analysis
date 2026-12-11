import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const [pr,wrangler]=process.argv.slice(2);
const symbols=JSON.parse(fs.readFileSync(path.join(pr,'docs/factor-universe-20261127.json'))).entries.map(r=>r.representative);
if(symbols.length!==1011||symbols.some(s=>!/^[A-Z][A-Z0-9.-]*$/.test(s)))throw Error('Unexpected universe');
const sql=[];
for(let i=0;i<symbols.length;i+=175){
 const selected=symbols.slice(i,i+175).map(s=>"('"+s+"')").join(',');
 sql.push("WITH cohort(symbol) AS (VALUES "+selected+") "+`
 SELECT c.symbol,p.cik profileCik,p.observed_at profileObserved,
 (SELECT json_group_array(json_object('cik',x.cik,'kind',x.kind,'count',x.n,'firstPeriod',x.firstPeriod,'lastPeriod',x.lastPeriod))
 FROM (SELECT json_extract(s.payload,'$.cik') cik,s.kind,count(*) n,min(s.period_end) firstPeriod,max(s.period_end) lastPeriod FROM fundamental_statements s WHERE s.symbol=c.symbol AND s.kind IN ('income','balance','cash') GROUP BY json_extract(s.payload,'$.cik'),s.kind ORDER BY s.kind,cik) x) statementIds,
 (SELECT json_group_array(json_object('cik',t.cik,'firstObserved',t.first_observed_at)) FROM (SELECT * FROM fundamental_ticker_history WHERE symbol=c.symbol ORDER BY cik) t) tickerHistory,
 EXISTS(SELECT 1 FROM market_history_cache WHERE cache_key='fundamental-dataset-quarantine-v1:'||c.symbol OR cache_key IN ('fundamental-milestone-250-queue-v1:quarantine:fundamentals:'||c.symbol,'fundamental-milestone-500-queue-v1:quarantine:fundamentals:'||c.symbol,'fundamental-full-universe-queue-v1:quarantine:fundamentals:'||c.symbol)) quarantined,
 (SELECT json_group_array(rule) FROM (SELECT e.rule FROM maintenance_exceptions e WHERE e.symbol=c.symbol AND e.dataset='financials' AND NOT EXISTS(SELECT 1 FROM maintenance_resolutions r WHERE r.symbol=e.symbol AND r.dataset=e.dataset AND r.exception_run=e.run_id AND r.unit_key=e.unit_key) ORDER BY e.rule)) heldRules
 FROM cohort c LEFT JOIN fundamental_companies p USING(symbol) ORDER BY c.symbol`);
}
sql.push("SELECT count(*) dated,max(period) latestPeriod,max(available_date) latestAvailability,sum(scored) scored FROM (SELECT json_extract(payload,'$.periodEnd') period,available_date,json_type(payload,'$.robust') IN ('integer','real') scored FROM fundamental_results WHERE symbol='CRM' AND methodology='fumo-experimental-v1' AND available_date IS NOT NULL)");
sql.push(`WITH profiles AS (
 SELECT r.finished_at observed,'ingestion' provenance,json_extract(r.receipt,'$[0]') profile FROM ingestion_attempts r JOIN ingestion_jobs j ON j.id=r.job_id WHERE r.state='checked' AND r.http=200 AND j.state='ready' AND r.request_key LIKE '%profile%' AND json_array_length(r.receipt)=1
 UNION ALL
 SELECT r.observed_at observed,'maintenance' provenance,coalesce(json_extract(p.payload,'$[0]'),json_extract(p.payload,'$.rows[0]')) profile FROM maintenance_receipts r JOIN maintenance_payloads p ON p.hash=r.response_hash JOIN maintenance_runs j ON j.id=r.run_id WHERE r.state='checked' AND r.http=200 AND j.state='ready' AND json_extract(j.plan_json,'$.units['||r.unit_key||'].endpoint')='profile'
 )
 SELECT DISTINCT json_extract(profile,'$.symbol') symbol,json_extract(profile,'$.cik') cik,json_extract(profile,'$.isin') isin,json_extract(profile,'$.cusip') cusip,json_extract(profile,'$.figi') figi,coalesce(nullif(json_extract(profile,'$.exchangeShortName'),''),nullif(json_extract(profile,'$.exchange'),'')) exchange,coalesce(nullif(json_extract(profile,'$.shareClass'),''),nullif(json_extract(profile,'$.stockClass'),'')) shareClass,observed,provenance
 FROM profiles WHERE profile IS NOT NULL ORDER BY symbol,observed,provenance,isin,cusip,figi,exchange,shareClass,cik`);
let res;
try{
 res=JSON.parse(execFileSync(process.execPath,[wrangler,'d1','execute','market-research-db','--remote','--config',path.join(pr,'wrangler.jsonc'),'--command',sql.join(';')+';','--json'],{encoding:'utf8',maxBuffer:20*1024*1024,timeout:55000,stdio:['ignore','pipe','pipe'],env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:path.join(process.env.TEMP,'reader-identity-sql.log')}}));
}catch(e){const msg=String(e.stdout??'')+' '+String(e.stderr??'');console.error((msg.match(/(?:D1_ERROR|Failed to fetch|not authenticated|Unauthorized|too many SQL variables|SQLITE_[A-Z_]+|no such [^\n]{0,90})/i)||[])[0]??e.code??'readonly export failed');process.exit(1);}
if(res.length!==sql.length||res.some(r=>!r.success||r.meta.rows_written!==0))throw Error('Incomplete SELECT-only export');
const rows=res.slice(0,-2).flatMap(r=>r.results).sort((a,b)=>a.symbol.localeCompare(b.symbol,'en'));
const profiles=res.at(-1).results.filter(r=>symbols.includes(r.symbol));
fs.writeFileSync(path.join(process.env.TEMP,'reader-identity-stored-v2.json'),JSON.stringify({rows,profiles,crm:res.at(-2).results[0]},null,2));
console.log({rows:rows.length,profiles:profiles.length,crm:res.at(-2).results[0],selects:res.length,rowsWritten:0});
