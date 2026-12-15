import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const read=n=>readFile(new URL(n,import.meta.url),'utf8');
const v=JSON.parse(await read('edge-full-release-candidate.json')).packages.marketplace116;
const folder=await mkdtemp(join(tmpdir(),'nexus-coverage-'));
try{
 for(const [name,content] of Object.entries({...v.originals,...v.replacements,'handler.mjs':await read('resolution-coverage-handler.mjs'),'resolution-coverage.mjs':await read('resolution-coverage.mjs')}))await writeFile(join(folder,name),content);
 const load=n=>import(pathToFileURL(join(folder,n)).href);
 const {coverageReport}=await load('resolution-coverage.mjs');
 const {buyerHashes}=await load('deletion.mjs');
 const {createHandler}=await load('handler.mjs');
 assert.equal(typeof createHandler,'function');
 const salt='fixture_salt_not_a_real_secret_000001';
 const buyer={userId:'FixtureID',username:'FixtureUser',eiasToken:'FixtureLegacy'};
 const keys=buyerHashes(salt,buyer);
 const rows=[{ref:'FixtureOrder1',keys:keys.slice(0,1)},{ref:'FixtureOrder2',keys:[]},{ref:'FixtureOrder3',keys:[]},{ref:'FixtureOrder4',keys:[]},{ref:'FixtureOrder5',keys:[]},{ref:'FixtureOrder5',keys:[]},{ref:null,keys:[]}];
 let calls=0,observed=[];
 const args={inventory:async()=>({rows,revision:'fixture-1'}),matches:async k=>{observed=k;return {pending:100,observedMatches:1,recordedMatches:0}},salt,
 readBatch:async refs=>{calls++;assert.deepEqual(refs,['FixtureOrder1','FixtureOrder2','FixtureOrder3','FixtureOrder4']);return {status:200,body:{orders:[{orderId:'FixtureOrder1',buyer},{orderId:'FixtureOrder2',buyer:{username:'FixtureTwo'}},{orderId:'FixtureOrder3',buyer:{}},{orderId:'UnrelatedOrder',buyer:{userId:'Other'}}]}}}};
 const result=await coverageReport(args);
 assert.equal(calls,1);assert.deepEqual(result.counts,{orders:7,exact:3,unavailable:1,ambiguous:2,invalidReference:1,withoutIdentity:1,storedAgreement:1,missingStoredKeys:1,newKeys:2,storedKeysNotObserved:0});
 assert.deepEqual(result.namespaces,{id:1,username:2,eias:1});assert.equal(observed.length,4);assert.equal(result.snapshotStable,true);assert.equal(result.mayClose,false);assert.equal(result.mayActivate,false);
 assert(!JSON.stringify(result).includes('Fixture'));assert(!JSON.stringify(result).includes(keys[0]));
 let n=0;const changed=await coverageReport({...args,inventory:async()=>({rows,revision:String(++n)})});assert.equal(changed.snapshotStable,false);assert.equal(changed.mayClose,false);
 const paged=await coverageReport({...args,readBatch:async()=>({status:200,body:{orders:[],next:'more'}})});assert.equal(paged.counts.unavailable,4);
 const failed=await coverageReport({...args,readBatch:async()=>{throw Error('fixture')}});assert.equal(failed.counts.unavailable,4);
 await assert.rejects(()=>coverageReport({...args,inventory:async()=>({rows:Array(101).fill(rows[0]),revision:'large'})}));
 const handler=createHandler(()=>undefined,async()=>{throw Error('No network allowed')},Date.now);
 const unauth=await handler(new Request('https://fixture.invalid',{method:'POST',body:JSON.stringify({action:'privacyIdentityCoverage'})}));assert.equal(unauth.status,401);
 console.log('Coverage adapter: exact seller-reference matching, missing/duplicate/paginated/failed evidence, typed presence, snapshot drift, data minimisation and unauthenticated denial passed');
}finally{await rm(folder,{recursive:true,force:true});}
