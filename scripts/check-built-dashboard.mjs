// Validate the actual Wrangler artifact, including keep-names transformations.
// Fixture trusted context only; no network, provider or database is available.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const {default:worker}=await import(pathToFileURL(resolve(process.argv[2]??'dist/index.js')));
const env={DIAGNOSTICS_AUTHORIZED_EMAIL:'fixture@example.test',DB:{prepare(){throw Error('No storage access for assets');}}};
const ctx={access:{getIdentity:async()=>({email:env.DIAGNOSTICS_AUTHORIZED_EMAIL})}};
const response=await worker.fetch(new Request('https://example.test/diagnostics/data-management.js'),env,ctx);assert.equal(response.status,200);
const elements=new Map(),actions=['start','enable','disable','pause','resume','cancel'].map(action=>({dataset:{action},disabled:false,addEventListener(){}}));
const document={getElementById(id){if(!elements.has(id))elements.set(id,{value:'',checked:false,disabled:false,listeners:{},addEventListener(name,fn){this.listeners[name]=fn;}});return elements.get(id);},querySelectorAll(){return actions;}};
new Script(await response.text()).runInNewContext({document,fetch(){throw Error('No automatic requests');},confirm(){throw Error('No automatic confirmation');},console});
assert.equal(typeof elements.get('read').listeners.click,'function');assert.ok(actions.every(b=>b.disabled));assert.equal(elements.get('catchup-start').disabled,true);
console.log('Compiled dashboard initialized; all actions disabled and no requests on load.');
