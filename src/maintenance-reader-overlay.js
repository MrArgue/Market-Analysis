// Review-only, opt-in adapter. No public route invokes this module yet.
// Published immutable research inputs are always returned without a live read.
import {validDate} from './technical.js';
export async function currentDataset({mode,baseline,readHead,readVersion,identity,dataset,methodology,cutoff,basis}){
 if(mode!=='current')return {value:baseline,source:'frozen-or-baseline',reason:'immutable-research'};
 if(!identity?.issuerId||!identity?.securityId||!dataset||!methodology||!basis||!validDate(cutoff)||typeof readHead!=='function'||typeof readVersion!=='function')return {value:baseline,source:'baseline',reason:'incomplete-compatibility-request'};
 const head=await readHead(identity.securityId,dataset);
 if(!head)return {value:baseline,source:'baseline',reason:'no-maintenance-head'};
 if(head.quarantined||head.held||head.issuerId!==identity.issuerId||head.securityId!==identity.securityId||head.dataset!==dataset||head.methodology!==methodology||!validDate(head.cutoff)||head.cutoff>cutoff||head.basis!==basis)return {value:baseline,source:'baseline',reason:'incompatible-or-held-head'};
 const version=await readVersion(head.versionHash);
 if(!version||version.hash!==head.versionHash||version.validated!==true||version.issuerId!==head.issuerId||version.securityId!==head.securityId||version.methodology!==methodology||version.basis!==basis||version.cutoff!==head.cutoff)return {value:baseline,source:'baseline',reason:'invalid-version'};
 return {value:version.value,source:'validated-maintenance',versionHash:head.versionHash,contentDate:head.contentDate,validatedAt:head.validatedAt};
}
// Price-dependent technical/OBV readers need one coherent joined session/basis;
// do not silently mix a live stock head with a stale/mismatched benchmark vintage.
export function compatiblePriceBundle(versions){
 return Array.isArray(versions)&&versions.length===3&&versions.every(v=>v&&v.validated&&!v.quarantined&&!v.held&&typeof v.basis==='string'&&v.basis.length>0&&validDate(v.cutoff)&&typeof v.volumeBasis==='string'&&v.volumeBasis.length>0&&v.basis===versions[0].basis&&v.cutoff===versions[0].cutoff&&v.volumeBasis===versions[0].volumeBasis&&typeof v.hash==='string'&&v.hash.length>0);
}
