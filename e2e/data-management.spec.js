import {test,expect} from '@playwright/test';
import {dataManagementPage as sourcePage,dataManagementCss as sourceCss} from '../src/data-management.js';
import {dataManagementClient as sourceClient} from '../src/data-management-client.js';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
let dataManagementPage=sourcePage,dataManagementCss=sourceCss,dataManagementClient=sourceClient;
if(process.env.DASHBOARD_BUILT_BUNDLE){const {default:worker}=await import(pathToFileURL(resolve(process.env.DASHBOARD_BUILT_BUNDLE)));const env={DIAGNOSTICS_AUTHORIZED_EMAIL:'fixture@example.test'},ctx={access:{getIdentity:async()=>({email:env.DIAGNOSTICS_AUTHORIZED_EMAIL})}};[dataManagementPage,dataManagementCss,dataManagementClient]=await Promise.all(['',' .css',' .js'].map(async suffix=>(await worker.fetch(new Request('https://example.test/diagnostics/data-management'+suffix.trim()),env,ctx)).text()));}
function status(){return {state:'configured',observedAt:'2026-12-05T18:00:00Z',executionEnabled:true,schedulesEnabled:false,policy:{hash:'policy-fixture',enabled:false,options:{manualOnly:true,monthlyInitial:24,monthlyRetry:0,kinds:['prices']}},jobs:[],months:[{month:'2026-12',initial_ceiling:24,initial_used:20,retry_ceiling:0,retry_used:0}],freshness:[{symbol:'APH',dataset:'prices',lastPriceObservation:'2026-12-03',validated_at:1796403640000}],exceptions:[],symbols:['APH','CRM','MSFT'],limits:{freshnessRows:100,maintenanceExceptionTotal:0},overview:{health:'Database read succeeded',bytes:3418349568,frozen:{financial:1000,target:1011,validatedStockHistories:1004,both:997,cutoff:'2026-11-20'},quarantines:[],eligibility:'Dataset coverage is not historical metric eligibility.',liveHeadCounts:[{dataset:'prices',count:4}]}};}
async function setup(page,s=status(),failure=null){const calls=[];let posts=0;
  await page.route('http://127.0.0.1:8798/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;calls.push({path,method:req.method()});
    if(path==='/diagnostics/data-management')return route.fulfill({body:dataManagementPage,contentType:'text/html'});
    if(path.endsWith('.css'))return route.fulfill({body:dataManagementCss,contentType:'text/css'});
    if(path.endsWith('.js'))return route.fulfill({body:dataManagementClient,contentType:'text/javascript'});
    if(path.endsWith('/status'))return route.fulfill(failure??{json:s});
    if(path==='/diagnostics/maintenance-control'){
      posts++;const body=req.postDataJSON();
      if(body.action==='enable')s.policy.enabled=true;
      if(body.action==='disable')s.policy.enabled=false;
      if(body.action==='resolve-volume-revision'){s.exceptions[0].resolved=1;s.exceptions[0].resolution='Resolved with retained resolution record';return route.fulfill({json:{state:'resolved',providerRequests:0}});}
      if(body.action==='start'){s.jobs=[{id:'same-durable-job',kind:'prices',state:'ready',cursor:4,total_units:4,initial_used:4,retry_used:0,last_checkpoint:1796486437899}];s.months[0].initial_used=24;return route.fulfill({json:{id:'same-durable-job',providerRequests:0}});}
      return route.fulfill({json:s});
    }
    return route.fulfill({status:404,body:'Not found'});
  });
  await page.goto('http://127.0.0.1:8798/diagnostics/data-management');
  return {calls,posts:()=>posts};
}
for(const [name,width] of [['desktop',1440],['mobile',390]])test(name+' saved budgets, readable layout, no work on load',async({page})=>{
  await page.setViewportSize({width,height:950});const t=await setup(page);
  expect(t.calls.filter(c=>c.path.endsWith('/status')).length).toBe(0);expect(t.posts()).toBe(0);
  await expect(page.getByRole('button',{name:'Refresh Selected Dataset'})).toBeDisabled();
  await page.getByRole('button',{name:'Read Saved Status',exact:true}).click();
  await expect(page.locator('#budgets')).toContainText('24');await expect(page.locator('#budgets')).not.toContainText('60000');
  await expect(page.locator('#policy')).toContainText('Manual Only');
  await page.locator('#companies').fill('APH,CRM,MSFT');await expect(page.locator('[data-action=start]')).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:fileURLToPath(new URL('../../../outputs/maintenance-canary/dashboard-'+name+'.png',import.meta.url)),fullPage:true});
});
for(const [name,failure,message] of [['auth',{status:401,json:{error:'Cloudflare Access authentication required'}},'Authentication failed'],['html',{status:200,contentType:'text/html',body:'Sign in'},'did not return JSON'],['backend',{status:503,json:{error:'Saved status could not be read'}},'Saved status could not be read']])test(name+' failure keeps work disabled',async({page})=>{
  const t=await setup(page,status(),failure);await page.locator('#read').click();await expect(page.locator('#feedback')).toContainText(message);await expect(page.locator('[data-action=start]')).toBeDisabled();expect(t.posts()).toBe(0);
});
test('single confirmed submission, completion feedback and exhausted budget',async({page})=>{
  const s=status();s.policy.enabled=true;const t=await setup(page,s);await page.locator('#read').click();await page.locator('#companies').fill('APH,CRM,MSFT');
  page.on('dialog',dialog=>dialog.accept());await page.locator('[data-action=start]').click();
  await expect(page.locator('#feedback')).toContainText('same-durable-job');await expect(page.locator('#feedback')).toContainText('already completed');expect(t.posts()).toBe(1);await expect(page.locator('[data-action=start]')).toBeDisabled();
  await expect(page.locator('#job-table')).toContainText('Completed (Review Exceptions)');
});
test('invalid companies and insufficient request envelope cannot submit',async({page})=>{
  const s=status();s.policy.enabled=true;s.months[0].initial_used=23;const t=await setup(page,s);await page.locator('#read').click();
  await page.locator('#companies').fill('UNRECOGNIZED');await expect(page.locator('[data-action=start]')).toBeDisabled();
  await page.locator('#companies').fill('APH');await expect(page.locator('[data-action=start]')).toBeDisabled();expect(t.posts()).toBe(0);
});
test('catch-up remains disabled despite checked bandwidth until separately authorized',async({page})=>{
  const s=status();s.catchup={creationEnabled:false,withinProposedCeiling:true,planHash:'fixture-catchup',session:'2026-12-04',companies:1000,priceRequests:1012,financialRequests:5000,profileRequests:1000,reusedPrices:['APH','CRM','MSFT','SPY'],initial:7012,retries:141,total:7153};
  const t=await setup(page,s);await page.locator('#read').click();await expect(page.locator('#catchup-plan')).toContainText('Creation blocked');await page.locator('#bandwidth-confirm').check();await expect(page.locator('#catchup-start')).toBeDisabled();expect(t.posts()).toBe(0);
});
test('stored recovery confirms scope and reports resolution without starting provider work',async({page})=>{
  const s=status();s.exceptions=[{run_id:'held-job',symbol:'UNSEEN',dataset:'prices',rule:'historical_adjustment_or_revision',endpoint:'historical-price-eod/dividend-adjusted',dates:['2026-12-03'],resolved:0,resolution:'Held'}];
  const t=await setup(page,s);await page.locator('#read').click();await page.locator('#volume-hold').selectOption('held-job|UNSEEN');page.on('dialog',d=>d.accept());await page.locator('#volume-resolve').click();await expect(page.locator('#feedback')).toContainText('Provider requests: 0');expect(t.posts()).toBe(1);await expect(page.locator('#volume-resolve')).toBeDisabled();
});

test('recognized blocked catch-up shows security/rule/action and enables only verified saved-response recovery',async({page})=>{
 const s=status();s.policy.enabled=true;s.months[0].initial_used=24;
 s.catchup={authorizationEnabled:true,creationEnabled:false,withinProposedCeiling:true,existingJobId:'saved-catchup',planHash:'fixture-catchup',session:'2026-12-04',companies:1000,priceRequests:1012,financialRequests:5000,profileRequests:1000,reusedPrices:[],initial:7012,retries:141,total:7153};
 s.jobs=[{id:'saved-catchup',kind:'catch-up',state:'blocked',cursor:102,total_units:7012,initial_used:103,initial_ceiling:7012,retry_used:0,retry_ceiling:141,error_code:'maintenance_integrity_or_validation_failure',recoveryAllowed:true,recovery:{symbol:'BAC',endpoint:'historical-price-eod/dividend-adjusted',validationRule:'historical_adjustment_or_revision',action:'Resume Selected Job will replay the stored response, hold the new dataset and continue.'}}];
 const t=await setup(page,s);await page.locator('#read').click();await page.locator('#job').selectOption('saved-catchup');await expect(page.locator('#job-table')).toContainText('BAC');await expect(page.locator('#job-table')).toContainText('historical_adjustment_or_revision');await expect(page.locator('[data-action=resume]')).toBeEnabled();await expect(page.locator('#catchup-start')).toBeDisabled();expect(t.posts()).toBe(0);
 s.jobs[0].recoveryAllowed=false;await page.locator('#read').click();await expect(page.locator('[data-action=resume]')).toBeDisabled();expect(t.posts()).toBe(0);
});
