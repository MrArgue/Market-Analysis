import {createPrivateKey, createPublicKey, sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {historicalPlanHash} from '../src/historical-ingestion.js';
import {bulkApprovalMessage,validateBulkManifest} from '../src/historical-manifest.js';

const [action,keyFile,manifestFile] = process.argv.slice(2);
if (!['public-key','sign'].includes(action) || !keyFile || (action==='sign'&&!manifestFile)) {
  throw new Error('Usage: node scripts/historical-manifest-approval.mjs public-key <private-key.pem> | sign <private-key.pem> <manifest.json>');
}
const key = createPrivateKey(readFileSync(keyFile));
if (key.asymmetricKeyType !== 'ed25519') throw new Error('An Ed25519 approval key is required');
if (action==='public-key') {
  console.log(createPublicKey(key).export({format:'jwk'}).x);
} else {
  const manifest=validateBulkManifest(JSON.parse(readFileSync(manifestFile,'utf8')));
  const manifestHash=await historicalPlanHash(manifest);
  const approvalSignature=sign(null,bulkApprovalMessage(manifestHash),key).toString('base64url');
  // Send the protected registration payload without persisting the private key.
  console.log(JSON.stringify({confirm:true,manifestHash,manifest,approvalSignature}));
}
