import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const {createHandler}=await import(pathToFileURL(resolve(root,'handler.mjs')));
const {ukFinanceSigner}=await import(pathToFileURL(resolve(root,'sign.mjs')));
const {evaluateTransaction,positiveTransaction,verifiedOrderLines}=await import(pathToFileURL(resolve(root,'transaction-diagnostic.mjs')));
const owner='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112',order='11000000-1111-4111-8111-000000000055',ref='11-11111-11111';
const now=Date.now(),pair=generateKeyPairSync('ed25519'),key=pair.privateKey.export({format:'pem',type:'pkcs8'}).toString();
const env={NEXUS_BILLING_DIAGNOSTIC_ENABLED:'true',NEXUS_BILLING_DIAGNOSTIC_OWNER:owner,SUPABASE_ANON_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'apparitioninstruments',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(40),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(40)};
let actor=owner,linked=true,reads=[],mode='positive',target='AI-010106';
const row={orderId:ref,transactionId:positiveTransaction,transactionType:'NON_SALE_CHARGE',feeType:'AD_FEE',amount:{currency:'GBP',value:'0.24'},bookingEntry:'DEBIT'};
const page=rows=>({offset:0,total:rows.length,count:rows.length,transactions:rows});
const fetcher=async(url,options)=>{
 const u=new URL(url),method=options.method??'GET';reads.push([u.host,u.pathname,method]);
 if(u.pathname==='/auth/v1/user')return Response.json({id:actor});
 if(u.host.endsWith('.supabase.co')){
  const x=JSON.parse(options.body),name=u.pathname.split('/').pop();
  if(name==='marketplace116_server'&&x.p_action==='connection')return Response.json({subject:'seller',seller:'apparitioninstruments',expiresAt:new Date(now+3600000).toISOString()});
  if(name==='marketplace116b_privacy_operator'&&x.p_action==='status')return Response.json({testVerified:true});
  if(name==='nexus_ascension_billing_order'){assert.equal(x.p_actor,owner);assert.equal(x.p_order,order);assert.equal(x.p_subject,'seller');return Response.json(linked?{ref,reference:target}:null);}
  if(name==='marketplace116b_operational'&&x.p_action==='key-read'){if(mode==='key-read')return new Response(null,{status:503});return Response.json(mode==='key-unavailable'?{expiresAt:now-1}:{privateKeyPem:mode==='signature'?'invalid':key,jwe:'a.b.c.d.e',expiresAt:now+3600000});}
  if(name==='marketplace116_server'&&x.p_action==='token')return Response.json('synthetic-refresh');
  assert.fail('unexpected database action '+name+':'+x.p_action);
 }
 if(u.host==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token'){assert.equal(method,'POST');if(mode==='oauth-token')return new Response(null,{status:401});return Response.json({access_token:'synthetic-token',expires_in:3600});}
 if(u.host==='api.ebay.com'&&u.pathname==='/sell/fulfillment/v1/order/'+ref){assert.equal(method,'GET');return Response.json({orderId:ref,lineItems:[{lineItemId:'line-1'}]});}
 assert.equal(u.host,'apiz.ebay.com');assert.equal(u.pathname,'/sell/finances/v1/transaction');assert.equal(method,'GET');
 assert.deepEqual(u.searchParams.getAll('filter'),['transactionId:{'+positiveTransaction+'}','transactionType:{NON_SALE_CHARGE}']);assert.equal(u.searchParams.get('limit'),'20');assert.ok(options.headers.signature);assert.equal(options.redirect,'error');
 const params=options.headers['signature-input'].slice(5),base='"x-ebay-signature-key": '+options.headers['x-ebay-signature-key']+'\n"@method": GET\n"@path": '+u.pathname+'\n"@authority": '+u.host+'\n"@signature-params": '+params;
 assert.ok(verify(null,Buffer.from(base,'ascii'),pair.publicKey,Buffer.from(options.headers.signature.slice(6,-1),'base64')),'Actual API hostname must be signed');
 if(mode==='failure')return new Response(null,{status:503});
 if(mode==='forbidden')return new Response(null,{status:403});
 if(mode==='transport')throw Error('private synthetic failure: do not expose');
 if(mode==='no-content')return new Response(null,{status:204});
 const r=mode==='typed'?{...row,orderId:undefined,references:[{referenceType:'order_id',referenceId:ref}]}:mode==='line'?{...row,orderId:undefined,references:[{referenceType:'order_line_item_id',referenceId:'line-1'}]}:mode==='absent'?{...row,orderId:undefined}:mode==='conflict'?{...row,references:[{referenceType:'order_id',referenceId:'22-22222-22222'}]}:mode==='wrong'?{...row,transactionId:'other'}:row;
 return Response.json(page(mode==='empty'?[]:mode==='duplicate'?[row,row]:[r]));
};
const call=async(extra={})=>{const h=createHandler(k=>env[k],fetcher,()=>now);const r=await h(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic',Origin:'https://apparitioninstruments.co.uk'},body:JSON.stringify({action:'nexusTransactionDiagnostic',id:order,...extra})}));return {status:r.status,data:await r.json()};};
const good=await call();assert.equal(good.data.minor,24);assert.equal(good.data.attribution,'direct');
for(const [m,attr] of [['typed','typed-order'],['line','typed-line'],['absent','absent'],['conflict','conflict']]){
 mode=m;const v=await call();assert.equal(v.data.attribution,attr,m);assert.equal(v.data.observedMinor,24);assert.equal(v.data.minor,['typed','line'].includes(m)?24:null);
}
for(const m of ['empty','no-content','wrong','duplicate','failure']){mode=m;const v=await call();assert.equal(v.data.minor,null,m);assert.equal(v.data.zeroConfirmed,false);}
mode='positive';reads=[];target='AI-010055';assert.equal((await call()).status,403);assert.ok(!reads.some(x=>x[0].endsWith('ebay.com')));target='AI-010106';
reads=[];actor=other;assert.equal((await call()).status,403);assert.equal(reads.length,1);actor=owner;
reads=[];delete env.NEXUS_BILLING_DIAGNOSTIC_ENABLED;assert.equal((await call()).status,403);assert.equal(reads.length,1);env.NEXUS_BILLING_DIAGNOSTIC_ENABLED='true';
linked=false;assert.equal((await call()).status,403);linked=true;
assert.equal((await call({transactionId:'other'})).status,400);
assert.equal((await call({env:'sandbox'})).status,403);
assert.throws(()=>evaluateTransaction(page([{...row,amount:{currency:'USD',value:'0.24'}}]),ref));
assert.equal(evaluateTransaction(page([{...row,bookingEntry:'CREDIT'}]),ref).minor,null);
assert.equal(evaluateTransaction(page([{...row,feeType:'UNKNOWN'}]),ref).minor,null);
assert.equal(evaluateTransaction(page([{...row,orderId:undefined,references:[{referenceType:'item_id',referenceId:ref}]}]),ref).minor,null);
assert.throws(()=>verifiedOrderLines({orderId:'22-22222-22222',lineItems:[{lineItemId:'line-1'}]},ref));
assert.equal(evaluateTransaction(page([{...row,references:[{referenceType:'order_line_item_id',referenceId:'wrong'}]}]),ref,new Set(['line-1'])).minor,null);
console.log('D3 exact signed transaction with repeated filters, direct/typed order/verified line, absent/conflict, empty/204, credit/currency, wrong/duplicate IDs, permission, fixed scope and no-write passed');
