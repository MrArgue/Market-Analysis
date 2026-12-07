import fs from 'node:fs';import {createHash} from 'node:crypto';
const root='../../outputs/obos-tech',old='../../outputs/technical-cagr',read=p=>JSON.parse(fs.readFileSync(p)),hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');let counts={priorResults:0,sourceFiles:0,companyCaches:0};
for(const [p,h] of Object.entries(read(root+'/prior-result-hashes.json'))){if(hash(p)!==h)throw Error('Prior result changed: '+p);counts.priorResults++;}
for(const x of read(old+'/dataset-manifest-private.json')){const p=old+'/'+x.kind+'/'+x.symbol+'.json';if(hash(p)!==x.sha256)throw Error('Source changed: '+p);counts.sourceFiles++;}
const manifest=read(root+'/input-manifest-private.json');if(hash(root+'/analysis-plan.json')!==manifest.planHash)throw Error('Plan changed');if(hash('src/technical.js')!==manifest.technicalHash)throw Error('Technical engine changed');
for(const x of manifest.items){if(hash(x.arrayFile)!==x.arrayHash||hash(x.forwardFile)!==x.forwardHash)throw Error('Cache changed: '+x.symbol);counts.companyCaches++;}
if(!counts.companyCaches)throw Error('No cache entries verified; inspect manifest schema');
const report={...counts,planHash:manifest.planHash,providerRequests:0,priorOutputsUnchanged:true,sourceFilesUnchanged:true,cacheIntegrity:true};fs.writeFileSync(root+'/verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));

