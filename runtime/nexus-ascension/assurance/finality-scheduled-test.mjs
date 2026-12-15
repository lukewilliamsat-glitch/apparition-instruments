import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {createHandler} from './handler.mjs';
const now=Date.parse('2026-12-15T10:34:00Z'),clock=()=>now,job='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222',secret='a'.repeat(64);
const pair=generateKeyPairSync('ed25519'),signing={privateKeyPem:pair.privateKey.export({type:'pkcs8',format:'pem'}),jwe:'fixture..protected.iv.tag',expiresAt:now+90*86400000};
const config={SUPABASE_SERVICE_ROLE_KEY:'fixture-backend',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'fixture',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(32),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32)};
const ad={transactionId:'fixture-ad',transactionType:'NON_SALE_CHARGE',feeType:'AD_FEE',bookingEntry:'DEBIT',amount:{value:'0.24',currency:'GBP'}};
const ref='12-12345-12345',other='13-12345-12345';
let staged=[],finish=[],calls=[],payoutFails=false,claimed=0;
const handler=createHandler(k=>config[k],async(url,options)=>{
 const u=new URL(url);
 if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'){
  const body=JSON.parse(options.body);
  if(u.pathname.endsWith('/marketplace116b_operational')){
   if(body.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(secret).digest('hex'));
   if(body.p_action==='key-read')return Response.json(signing);
  }
  if(u.pathname.endsWith('/marketplace116a_job')){
   if(body.p_action==='begin'){claimed++;return Response.json({actor,operation:'Financial retrieval'});}
   if(body.p_action==='finish'){finish.push(body.p_code);return Response.json(true);}
  }
  if(u.pathname.endsWith('/marketplace116b_privacy_operator')&&body.p_action==='status')return Response.json({testVerified:true,pending:0});
  if(u.pathname.endsWith('/marketplace116_server')){
   if(body.p_action==='connection')return Response.json({subject:'fixture-seller',expiresAt:new Date(now+86400000).toISOString()});
   if(body.p_action==='overview')return Response.json({catalogue:[],mappings:[]});
   if(body.p_action==='token')return Response.json('fixture-refresh');
   if(body.p_action==='financialStage'){staged.push(...body.p_data.rows);calls.push('stage');return Response.json(true);}
  }
  throw Error('Unexpected RPC '+u.pathname+' '+body.p_action);
 }
 if(u.hostname==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token')return Response.json({access_token:'fixture-access',expires_in:3600});
 if(u.hostname==='apiz.ebay.com'&&u.pathname.endsWith('/transaction')){
  assert.equal(options.method,'GET');assert(options.headers.signature);calls.push('transactions');
  return Response.json({transactions:[ad,ad,{...ad,orderId:ref},{...ad,orderId:ref,references:[{referenceType:'ORDER_ID',referenceId:other}]},{...ad,transactionId:'fixture-line',references:[{referenceType:'ORDER_LINE_ITEM_ID',referenceId:'line-1'}]}]});
 }
 if(u.hostname==='apiz.ebay.com'&&u.pathname.endsWith('/payout')){calls.push('payout');return payoutFails?new Response(null,{status:500}):Response.json({payouts:[]});}
 throw Error('Unexpected fixture route');
},clock,{scheduled:true});
const trigger=key=>handler(new Request('https://scheduler.invalid',{method:'POST',headers:{'x-marketplace-scheduler':key},body:JSON.stringify({job})}));
assert.equal((await trigger('b'.repeat(64))).status,401);assert.equal(claimed,0);
assert.equal((await trigger(secret)).status,204);
assert.deepEqual(finish,['OK']);assert.deepEqual(calls,['transactions','stage','payout']);
assert.deepEqual(staged.map(r=>r.d4Proof?.state),['absent','direct','conflict','line-unverified']);assert.equal(staged[1].ref,ref);assert.equal(staged[2].ref,'');
payoutFails=true;staged=[];calls=[];
assert.equal((await trigger(secret)).status,204);assert.deepEqual(calls,['transactions','stage','payout']);assert.equal(staged.length,4);assert.equal(finish.at(-1),'Provider temporarily unavailable');
console.log('Actual scheduled handler: scheduler challenge, signed retrieval, distinct observation capture and payout-failure independence passed.');
