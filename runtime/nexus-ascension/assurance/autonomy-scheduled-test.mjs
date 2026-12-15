import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createHandler} from './handler.mjs';
const now=Date.parse('2026-12-15T11:50:00Z'),job='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222',secret='a'.repeat(64);
const config={SUPABASE_SERVICE_ROLE_KEY:'fixture-backend',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'fixture',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(32),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32),EBAY116_ACTIVATION_APPROVED:'true'};
let calls=[],finishes=[],operation='Financial reconciliation',pending=0,claimEnabled=true;
const handler=createHandler(k=>config[k],async(url,options)=>{
 const u=new URL(url);assert.equal(u.hostname,'acdxpxvksvdwfajntzfx.supabase.co','No external provider traffic allowed in reconciliation fixture');
 const b=JSON.parse(options.body);
 if(u.pathname.endsWith('/marketplace116b_operational')&&b.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(secret).digest('hex'));
 if(u.pathname.endsWith('/marketplace116a_job')){
  if(b.p_action==='begin')return Response.json(claimEnabled?{actor,operation}:null);
  if(b.p_action==='finish'){finishes.push(b.p_code);return Response.json(true);}
 }
 if(u.pathname.endsWith('/marketplace116_server')&&b.p_action==='connection')return Response.json({subject:'fixture-seller',expiresAt:new Date(now+86400000).toISOString()});
 if(u.pathname.endsWith('/marketplace116b_privacy_operator')&&b.p_action==='status')return Response.json({testVerified:true,pending});
 if(u.pathname.endsWith('/marketplace116a_autonomy_finance')){assert.deepEqual(b,{p_job:job});calls.push(b);return Response.json({examined:1,applied:1,deferred:0});}
 throw Error('Unexpected fixture route');
},()=>now,{scheduled:true});
const trigger=key=>handler(new Request('https://scheduler.invalid',{method:'POST',headers:{'x-marketplace-scheduler':key},body:JSON.stringify({job})}));
assert.equal((await trigger('b'.repeat(64))).status,401);assert.equal(calls.length,0);
claimEnabled=false;assert.equal((await trigger(secret)).status,204);assert.equal(calls.length,0);claimEnabled=true;
config.EBAY116_ACTIVATION_APPROVED='false';assert.equal((await trigger(secret)).status,204);assert.equal(calls.length,0);assert.notEqual(finishes.at(-1),'OK');config.EBAY116_ACTIVATION_APPROVED='true';
pending=1;assert.equal((await trigger(secret)).status,204);assert.equal(calls.length,0);pending=0;
operation='Listing stock';assert.equal((await trigger(secret)).status,409);assert.equal(calls.length,0);operation='Financial reconciliation';
assert.equal((await trigger(secret)).status,204);assert.equal(calls.length,1);assert.equal(finishes.at(-1),'OK');
console.log('Leased reconciliation route: scheduler challenge, capability, global commercial gate, privacy, exact job identity and unsupported-operation guard passed.');
