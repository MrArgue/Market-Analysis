import crypto from 'node:crypto';
export const operationalKeys=Object.freeze(['INGESTION_ENABLED','INGESTION_500_ENABLED','INGESTION_FULL_ENABLED','MAINTENANCE_ENABLED','MAINTENANCE_CATCHUP_ENABLED','MAINTENANCE_CATCHUP_PLAN_HASH','MEMBERSHIP_VALIDATION_ENABLED','FORMER_CONSTITUENT_PILOT_ENABLED']);
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
export const digest=v=>crypto.createHash('sha256').update(canonical(v)).digest('hex');
export function effectiveSnapshot(settings){
 if(!Array.isArray(settings?.bindings))throw Error('Runtime settings unavailable');
 const byName=new Map();for(const b of settings.bindings){if(byName.has(b.name))throw Error('Duplicate runtime binding');byName.set(b.name,b);}
 const operational=Object.fromEntries(operationalKeys.map(k=>[k,byName.has(k)?{type:byName.get(k).type,value:byName.get(k).text??null}:null]));
 const resources=settings.bindings.filter(b=>!['plain_text','secret_text'].includes(b.type)).map(b=>{if(!['d1','queue'].includes(b.type))throw Error('Unreviewed binding type; stop without retaining credentials');return Object.fromEntries(['name','type','id','database_id','database_name','queue_name','queue_id'].filter(k=>b[k]!==undefined).map(k=>[k,b[k]]));}).sort((a,b)=>a.name.localeCompare(b.name));
 const secretNames=settings.bindings.filter(b=>b.type==='secret_text').map(b=>b.name).sort();
 const protectedText=settings.bindings.filter(b=>b.type==='plain_text'&&!operationalKeys.includes(b.name)).map(b=>({name:b.name,valueHash:digest(b.text)})).sort((a,b)=>a.name.localeCompare(b.name));
 return {schema:'deployment-effective-config-v1',operational,resources,secretNames,protectedText};
}
export function assertSame(expected,actual){if(digest(expected)!==digest(actual))throw Error('Effective configuration drift: stop; no automatic restoration or security changes');}
export function deploymentMode(env){if(!env.WORKERS_CI_BRANCH)return 'local-review';return env.WORKERS_CI_BRANCH==='main'?'production':'preview-review';}
export function assertProductionApproval(env,expected){
 if(deploymentMode(env)!=='production'||!env.WORKERS_CI_COMMIT_SHA||env.DEPLOYMENT_APPROVAL_SHA!==env.WORKERS_CI_COMMIT_SHA)throw Error('Explicit reviewed main revision required');
 if(env.DEPLOYMENT_EXPECTED_SHA256!==digest(expected))throw Error('Approved private snapshot hash required');
 if(!expected.secretNames.includes('FMP_API_KEY')||!expected.resources.some(r=>r.name==='DB')||!expected.resources.some(r=>r.name==='INGESTION_QUEUE'))throw Error('Existing bindings required');
}
export const disabledOperationalValues=Object.fromEntries(operationalKeys.map(k=>[k,k==='MAINTENANCE_CATCHUP_PLAN_HASH'?'':'disabled']));
