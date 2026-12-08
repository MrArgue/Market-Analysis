// Review only. Configuring this command in production requires separate approval.
import fs from 'node:fs';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {effectiveSnapshot,assertSame,assertProductionApproval,deploymentMode,digest} from './deployment-config.mjs';
const env=process.env,mode=deploymentMode(env),wrangler=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url));
const run=args=>{const r=spawnSync(process.execPath,[wrangler,...args],{stdio:'inherit',env:{...env,WRANGLER_SEND_METRICS:'false'}});if(r.status!==0)throw Error('Wrangler operation failed; inspect deployment state before retrying');};
try{
 if(mode!=='production'){run(['deploy','--dry-run','--config','wrangler.review.jsonc']);console.log('Review build only: no upload, activation, provider call or configuration API access.');}
 else{
  if(!env.DEPLOYMENT_EXPECTED_CONFIG_FILE)throw Error('Private approved snapshot file required');
  const expected=JSON.parse(fs.readFileSync(env.DEPLOYMENT_EXPECTED_CONFIG_FILE,'utf8'));assertProductionApproval(env,expected);
  if(!env.CLOUDFLARE_ACCOUNT_ID||!env.CLOUDFLARE_API_TOKEN)throw Error('Existing deployment credentials required; do not broaden permissions');
  const config=JSON.parse(fs.readFileSync('package.json','utf8'));void config;
  async function capture(){const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/workers/scripts/market-analysis/settings`,{headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Existing token cannot verify runtime configuration; stop without changing permissions');const data=await r.json();if(!data.success)throw Error('Runtime verification unavailable');return effectiveSnapshot(data.result);}
  const before=await capture();assertSame(expected,before);console.log('Approved effective configuration verified; hash '+digest(before));
  run(['deploy','--config','wrangler.jsonc']);
  const after=await capture();assertSame(expected,after);console.log('Post-deployment configuration verified; hash '+digest(after));
 }
}catch{console.error('Deployment/configuration verification stopped. Do not automatically retry, restore values, broaden permissions or alter Access. Inspect the saved revision and sanitized configuration comparison.');process.exitCode=1;}
