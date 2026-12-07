import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deletionHandler,endpoint} from './deletion.mjs';
import {diagnosticChallenge,withRuntimeDiagnostics} from './runtime-diagnostic.mjs';
const env=new Map(Object.entries({EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_VERIFICATION_TOKEN:'v'.repeat(64),
 EBAY116_DELETION_SALT:'s'.repeat(64),EBAY116_CLIENT_ID:'fixture-app',EBAY116_CLIENT_SECRET:'fixture-only-secret'}));
const get=key=>env.get(key);
const original=deletionHandler(get);
const logs=[];
const request=async url=>{
  assert.equal(url.origin+url.pathname,endpoint);
  const challenge=url.searchParams.get('challenge_code');
  const digest=createHash('sha256').update(challenge+get('EBAY116_DELETION_VERIFICATION_TOKEN')+endpoint).digest('hex');
  const live=Response.json({challengeResponse:digest});
  Object.defineProperty(live,'url',{value:url.href});
  return live;
};
const trace=()=>withRuntimeDiagnostics(original,{get,endpoint,request,now:()=>0,log:s=>logs.push(JSON.parse(s))});
const use=()=>new Request(endpoint+'?challenge_code='+diagnosticChallenge);
const traceHandler=trace();
const expected=await original(use());
const actual=await traceHandler(use());
assert.equal(actual.status,200);
assert.deepEqual(await actual.json(),await expected.json());
assert(logs[0].liveMatches&&logs[0].liveHttpsOk&&logs[0].liveShapeOk);
assert(Object.entries(logs[0]).every(([name,value])=>name==='event'||typeof value==='boolean'));
await traceHandler(use());
assert.equal(logs.length,1);
for(const [key,visible,valid] of [
 ['EBAY116_DELETION_ENABLED','flagVisible','enabledValid'],
 ['EBAY116_DELETION_VERIFICATION_TOKEN','tokenVisible','tokenValid'],
 ['EBAY116_DELETION_SALT','saltVisible','saltValid'],
 ['EBAY116_CLIENT_ID','clientVisible','clientValid'],
 ['EBAY116_CLIENT_SECRET','secretVisible','secretValid']
]){
  const saved=get(key);
  env.delete(key);
  assert.equal((await trace()(use())).status,404);
  assert.equal(logs.at(-1)[visible],false);
  assert.equal(logs.at(-1)[valid],false);
  assert.equal(logs.at(-1).liveAttempted,false);
  env.set(key,' ');
  assert.equal((await trace()(use())).status,404);
  assert.equal(logs.at(-1)[visible],true);
  assert.equal(logs.at(-1)[valid],false);
  env.set(key,saved);
}
const n=logs.length;
await trace()(new Request(endpoint+'?challenge_code=other'));
assert.equal(logs.length,n);
assert.equal((await trace()(new Request(endpoint,{method:'POST'}))).status,412);
assert.equal(logs.length,n);
assert(!JSON.stringify(logs).includes('fixture-only-secret'));
console.log('Contract passed for generic errors, independent HTTPS parity and private Boolean-only diagnostics.');
