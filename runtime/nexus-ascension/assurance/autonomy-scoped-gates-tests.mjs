import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]),root=resolve(process.argv[3]),mode=process.argv[4];
const read=n=>readFileSync(resolve(root,n),'utf8'),write=(n,s)=>writeFileSync(resolve(dir,n),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact fixture anchor '+a);return s.replace(a,()=>b)};
if(mode==='interactive'){
 let s=read('autonomy-local-activation-edge-test.mjs');
 s=once(s,"canEnable:i<2,minutes:60,revision:1","canEnable:i<2,minutes:60,revision:1,failures:0,last_success:i<2?new Date(now-60000).toISOString():null");
 s=once(s,"config.EBAY116_ACTIVATION_APPROVED='false';assert.equal((await request(setting())).status,403);config.EBAY116_ACTIVATION_APPROVED='true';","config.EBAY116_ACTIVATION_APPROVED='false';\nstatus=await (await request({action:'settingsStatus'})).json();assert.deepEqual(status.automation.filter(a=>a.canAuthorize).map(a=>a.operation),['Order import','Financial reconciliation']);assert.equal(status.commercialWriteApproved,false);\nassert.equal((await request({action:'import'})).status,403);\nassert.equal((await request({action:'financeApply'})).status,403);\nassert.equal((await request(setting('Dispatch'))).status,403);");
 s=once(s,"pending=1;assert.equal((await request(setting())).status,403);pending=0;","pending=1;assert.equal((await request(setting())).status,403);status=await(await request({action:'settingsStatus'})).json();assert.equal(status.automation.filter(a=>a.canAuthorize).length,0);assert.equal(status.automation.find(a=>a.operation==='Order import').authorizationReason,'Pending privacy review.');pending=0;\nconst source=automation.find(a=>a.operation==='Order retrieval');source.last_success=new Date(now-7200001).toISOString();status=await(await request({action:'settingsStatus'})).json();assert.deepEqual(status.automation.filter(a=>a.canAuthorize).map(a=>a.operation),['Financial reconciliation']);source.last_success=new Date(now-60000).toISOString();");
 write('activation-test.mjs',s);
}else if(mode==='worker'){
 let s=read('autonomy-scheduled-test.mjs');
 s=once(s,"config.EBAY116_ACTIVATION_APPROVED='false';assert.equal((await trigger(secret)).status,204);assert.equal(calls.length,0);assert.notEqual(finishes.at(-1),'OK');config.EBAY116_ACTIVATION_APPROVED='true';","config.EBAY116_ACTIVATION_APPROVED='false';");
 s=once(s,"capability, global commercial gate, privacy","capability, explicit local authority with legacy flag off, privacy");
 write('autonomy-test.mjs',s);
 s=read('autonomy-import-worker-test.mjs');
 s=once(s,"EBAY116_ACTIVATION_APPROVED:'true'","EBAY116_ACTIVATION_APPROVED:'false'");
 write('import-test.mjs',s);
}else throw Error('mode');
