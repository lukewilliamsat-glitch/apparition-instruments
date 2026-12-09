import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,dirname,basename} from 'node:path';
import {randomUUID,generateKeyPairSync} from 'node:crypto';
import {createHandler} from './functions/handler.mjs';
import {database,actor} from './database.mjs';

const token='isolated-admin-acceptance-token';
const today=new Date(),isoDays=n=>new Date(today.getTime()-n*86400000).toISOString(),pence=n=>({currency:'GBP',value:(n/100).toFixed(2)});
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const order=(i,mode='FULFILLED',quantity=2)=>({
 orderId:'10-12345-'+String(10000+i),creationDate:isoDays(4),lastModifiedDate:isoDays(2),
 orderFulfillmentStatus:mode,orderPaymentStatus:'PAID',cancelStatus:{cancelState:'NONE_REQUESTED'},
 buyer:{username:'isolated-test'},pricingSummary:{total:pence(500*quantity+99),deliveryCost:pence(99),tax:pence(0)},
 lineItems:[{lineItemId:'L'+i,legacyItemId:'12345678',sku:'fixture-sku',title:'Fixture part',quantity,lineItemCost:pence(500*quantity)}],
 fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Isolated buyer',
  contactAddress:{countryCode:'GB',addressLine1:'Fixture Lane',postalCode:'AB12 3CD'}}}}]
});
const history=order(1),other=order(2),pending=order(3,'NOT_STARTED'),shortage=order(4,'NOT_STARTED',10);
pending.pricingSummary.total=pence(999);
pending.pricingSummary.priceDiscount=pence(-100);
pending.lineItems[0].discountedLineItemCost=pence(900);
const sharesStock=order(5,'NOT_STARTED',9);
const existing=Array.from({length:61},(_,i)=>order(100+i,'FULFILLED',1));
export {history,other,pending,shortage,sharesStock};
const catalogue=[{listing:'12345678',sku:'fixture-sku',alias:'alias',target:'part',units:1}];

export async function harness(webRoot){
 const db=await database();
 const sql=async(query,...args)=>(await db.query(query,args)).rows;
 const counts=async()=>({
  orders:(await sql('select count(*)::int n from public.orders'))[0].n,
  stock:(await sql('select on_hand n from public.fixture_stock'))[0].n,
  financial:(await sql('select count(*)::int n from public.fixture_finance'))[0].n,
  revisions:(await sql('select coalesce(sum(revision),0)::int n from public.fixture_finance'))[0].n,
  messages:0
 });
 const storedItem={type:'component',productId:'part',quantity:1,unitPrice:500,lineTotal:500,name:'Fixture part'};
 for(const [i,row] of existing.entries())await sql(`
  insert into public.orders(reference,sales_channel,external_reference,order_date,items,total_pence,subtotal_pence,delivery_pence,
   customer,delivery,payment_status,status,refunded_pence,dispatch_details,confirmation_email_status,status_history)
   values($1,'EBAY',$2,$3,$4,599,500,99,'{}','{}','paid','completed',0,'{}','legacy','[]')`,
  'FX-BULK-'+String(i).padStart(3,'0'),row.orderId,row.creationDate.slice(0,10),JSON.stringify([storedItem]));
 const dbId=(await sql("select id from public.orders where reference='FX-BULK-000'"))[0].id;
 const noMatch='fx-private-synthetic-not-found';
 await sql(`insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail,seen_at)
   values('production','fixture-seller',$1,'FX-BULK-000','financial','Fixture order needs review',now())`,'financial:'+dbId);
 const expires=new Date(Date.now()+86400000).toISOString();
 const privateKey=generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'}).toString();
 let postponed=false,suspended=false,forceStale=false,privacyClosed=false;
 const background=new Set(),seenApi=[],issueErrors=[],unexpected=[],providerReads=[];
 const settings={
  SUPABASE_ANON_KEY:'fixture-public',SUPABASE_SERVICE_ROLE_KEY:'fixture-private',
  EBAY116_CLIENT_ID:'fixture-app',EBAY116_CLIENT_SECRET:'fixture-secret',EBAY116_RUNAME:'fixture-return',EBAY116_SELLER:'fixture-shop',
  EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(44),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(40)
 };
 const previous=globalThis.EdgeRuntime;
 globalThis.EdgeRuntime={waitUntil(promise){background.add(promise);promise.finally(()=>background.delete(promise));}};
 const providerOrders=[history,other,pending,shortage,sharesStock,...existing];
 const fixturesById=new Map(providerOrders.map(row=>[row.orderId,row]));
 const value=async(text,...args)=>(await sql(text,...args))[0]?.value??null;
 const overview=async()=>({
  seller:'fixture-shop',catalogue,mappings:await sql('select * from marketplace116.mapping'),
  sync:{last_success:isoDays(0),through_at:isoDays(0)},notifications:postponed?[]:[{order_id:dbId,reference:'FX-BULK-000',status:'pending'}],activity:[{at:isoDays(0),action:'Provider read complete',data:{orders:65}}]
 });
 const adb=async(name,t)=>{
  if(name==='marketplace116_server'){
   switch(t.p_action){
    case 'connection':return {subject:'fixture-seller',seller:'fixture-shop',expiresAt:expires};
    case 'token':return 'fixture-seller-refresh';
    case 'overview':return overview();
    case 'syncStart':case 'syncEnd':case 'financialStage':case 'consentStart':return true;
    case 'defer':postponed=true;return true;
    case 'locals':return sql("select id,external_reference,reference from public.orders where external_reference=any($1)",t.p_data.refs??[]);
   }
  }
  if(name==='marketplace116a_admin'){
   if(t.p_action==='settings'&&forceStale){forceStale=false;await sql("update marketplace116.automation set revision=revision+1 where operation=$1",t.p_data.operation);}
   if(['settings','products','mapping','overview','dismiss','issueResolve','issueUpsert'].includes(t.p_action))
    return value('select public.marketplace116a_admin($1,$2,$3,$4) value',t.p_actor,t.p_env,t.p_action,JSON.stringify(t.p_data));
   if(t.p_action==='issueResolve'||t.p_action==='issueUpsert')return true;
   if(t.p_action==='dismiss'){
    await sql('delete from marketplace116a.issues where issue_key=$1',t.p_data.key);return true;
   }
  }
  if(name==='marketplace116b_operational'){
   if(t.p_action==='key-status')return {expiresAt:expires};
   if(t.p_action==='key-read')return {keyId:'fixture-key',expiresAt:Date.parse(expires),privateKeyPem:privateKey,jwe:'fixture..iv.data.tag'};
   if(t.p_action==='privacy-triage')return {pending:1,hasOrderEvidence:1,thinIdentity:0,unlinkedCoverageIncomplete:0,legacyOrdersWithoutAccountEvidence:0,oldest:isoDays(3)};
  }
  if(name==='marketplace116b_privacy_operator'){
   if(t.p_action==='status')return {testVerified:true,pending:privacyClosed?1:2};
   if(t.p_action==='close-test'){privacyClosed=true;return {closed:true};}
   if(t.p_action==='list')return [{arrived_at:isoDays(1),caseId:'a'.repeat(64),outcome:privacyClosed?'verified_test':'pending_review',matched_count:1,test_candidate:!privacyClosed}];
  }
  if(name==='marketplace116b_progress'){
   if(suspended)throw Object.assign(Error('simulated worker interruption'),{code:'57014'});
   return db.transaction(async tx=>{
    await tx.exec('set transaction read only');
    return (await tx.query('select public.marketplace116b_progress($1,$2) value',[t.p_actor,t.p_run])).rows[0].value;
   });
  }
  if(name==='marketplace116b_manual_sync')return value('select public.marketplace116b_manual_sync($1,$2,$3,$4,$5) value',t.p_actor,t.p_action,t.p_run,t.p_lease,JSON.stringify(t.p_data));
  if(name==='marketplace116b_apply_fulfilment')return value('select public.marketplace116b_apply_fulfilment($1,$2) value',t.p_run,t.p_order);
  if(name==='marketplace116b_finance_refs')return value('select public.marketplace116b_finance_refs($1,$2) value',t.p_actor,t.p_run);
  if(name==='marketplace116c_import_attempts')return value(
   'select public.marketplace116c_import_attempts($1,$2,$3,$4,$5,$6) value',t.p_actor,t.p_subject,t.p_action,
   JSON.stringify(t.p_rows??[]),t.p_id??null,t.p_code??null);
  if(name==='marketplace116c_commit_import')return value('select public.marketplace116c_commit_import($1,$2) value',t.p_attempt,t.p_ticket);
  if(name==='marketplace116c_order_retention')return value('select public.marketplace116c_order_retention($1,$2,$3,$4) value',
   t.p_action,t.p_order,t.p_confirmation,t.p_expected);
  if(name==='marketplace116b_stage_commercial')return value('select public.marketplace116b_stage_commercial($1,$2,$3,$4) value',t.p_actor,t.p_id,t.p_subject,JSON.stringify(t.p_proof));
  if(name==='marketplace116b_commit_commercial')return value('select public.marketplace116b_commit_commercial($1,$2) value',t.p_id,t.p_stock);
  if(name==='marketplace116b_discard_commercial')return value('select public.marketplace116b_discard_commercial($1,$2) value',t.p_actor,t.p_id);
  if(name==='command63_financial_read'){
   const b=(await sql('select document,revision from public.fixture_finance where order_id=$1',t.p_order_id))[0];
   return {document:b?.document??null,revision:b?.revision??0,orderBasisHash:'a'.repeat(64),orderBasisMatches:true};
  }
  if(name==='command63_financial_evidence')return {weighted:[{line_index:0,component_id:'part',quantity:1,unit_micro:1330000}]};
  if(name==='command63_financial_save')return value('select public.command63_financial_save($1,$2,$3,$4,$5) value',
   t.p_order_id,t.p_expected_revision,t.p_order_basis_hash,t.p_request_id,JSON.stringify(t.p_document));
  throw Error('Unexpected RMQ call '+name+' '+t.p_action);
 };
 const provider=(url,init)=>{
  providerReads.push(url.pathname);
  if(url.pathname.endsWith('/oauth2/token'))return response({access_token:'fixture-ebay',expires_in:7200,scope:'https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly https://api.ebay.com/oauth/api_scope/sell.finances https://api.ebay.com/oauth/api_scope/commerce.identity.readonly'});
  if(url.pathname.endsWith('/user'))return response({userId:'fixture-seller',username:'fixture-shop',registrationMarketplaceId:'EBAY_GB'});
  if(url.pathname.endsWith('/shipping_fulfillment'))return response({fulfillments:[{shippingCarrierCode:'ROYAL_MAIL',trackingNumber:'FIXTURE-TRACKED',shippedDate:isoDays(2)}]});
  if(url.pathname.endsWith('/order')){
   const selected=url.searchParams.get('orderIds')?.split(',');
   return response({orders:selected?selected.map(x=>fixturesById.get(x)).filter(Boolean):providerOrders.slice(0,5)});
  }
  if(url.pathname.endsWith('/transaction')){
   const rows=providerOrders.flatMap((row,i)=>[
    {transactionId:'sale-'+i,orderId:row.orderId,transactionType:'SALE',transactionStatus:'COMPLETED',bookingEntry:'CREDIT',totalFeeAmount:pence(80),amount:pence(250)},
    {transactionId:'ship-'+i,orderId:row.orderId,transactionType:'SHIPPING_LABEL',transactionStatus:'COMPLETED',bookingEntry:'DEBIT',amount:pence(91)}
   ]);
   const limit=Number(url.searchParams.get('limit'))||100,offset=Number(url.searchParams.get('offset'))||0;
   return response({transactions:rows.slice(offset,offset+limit),total:rows.length,...(offset+limit<rows.length?{next:'next'}:{})});
  }
  if(url.pathname.endsWith('/billing_activity')){
   if(!new Headers(init.headers).has('signature'))throw Error('Billing request must carry its signature');
   return response({billingActivities:[{orderId:history.orderId,billingTransactionId:'historic-ad',feeType:'AD_FEE',bookingEntry:'DEBIT',amount:pence(25)}]});
  }
  if(url.pathname.endsWith('/payout'))return response({payouts:[{payoutId:'fixture-payout',payoutDate:isoDays(1),amount:pence(799),payoutStatus:'SUCCEEDED'}]});
  throw Error('Unexpected isolated provider request '+url.pathname);
 };
 const handler=createHandler(name=>settings[name],async(url,init={})=>{
  const u=new URL(url),headers=new Headers(init.headers);
  if(u.host.endsWith('ebay.com'))return provider(u,init);
  if(u.pathname.endsWith('/auth/v1/user'))return headers.get('Authorization')==='Bearer '+token?response({id:actor}):response({},401);
  const name=u.pathname.split('/').at(-1),input=JSON.parse(init.body);
  if(headers.get('Authorization')!=='Bearer '+(name.startsWith('command63_')||['marketplace116b_commit_commercial','marketplace116b_apply_fulfilment','marketplace116c_commit_import','marketplace116c_order_retention'].includes(name)?token:'fixture-private'))
   return response({},403);
  try{return response(await adb(name,input));}
  catch(error){
   issueErrors.push([name,input.p_action??null,error.code??null,error.message]);
   if(!['22023','40001','57014','42501'].includes(error.code))unexpected.push(name+' '+error.message);
   return response({code:error.code??'FIXTURE'},error.code==='42501'?403:error.code==='57014'?503:error.code==='25006'?405:error.code==='40001'?409:400);
  }
 });
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost');
   if(req.method==='POST'&&u.pathname==='/functions/v1/marketplace116'){
    const read=[];for await(const chunk of req)read.push(chunk);
    const body=Buffer.concat(read).toString();const request=JSON.parse(body);
    if(suspended&&request.action==='syncProgress'){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"Connection interrupted. Resume synchronisation."}');return;}
    const auth=req.headers.authorization??'';
    const result=await handler(new Request('https://apparitioninstruments.co.uk',{method:'POST',headers:{Authorization:auth},body}));
    seenApi.push([request.action,result.status]);res.writeHead(result.status,{'Content-Type':'application/json'});res.end(await result.text());return;
   }
   if(req.method==='POST'&&u.pathname==='/retention-fixture/'){
    if(req.headers.authorization!=='Bearer '+token){res.writeHead(403);res.end();return;}
    const read=[];for await(const chunk of req)read.push(chunk);
    const data=JSON.parse(Buffer.concat(read));
    const result=await adb('marketplace116c_order_retention',data);
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));return;
   }
   if(u.pathname==='/retention-fixture/'){
    res.writeHead(200,{'Content-Type':'text/html'});
    res.end(`<!doctype html><meta charset="utf-8"><title>Isolated Orders</title>
     <main></main><p role="status"></p><script type="module">
     import {mountOrderRetention} from '/admin/orders/order-retention.mjs';
     const id=new URL(location.href).searchParams.get('id');
     const root=document.querySelector('main'),message=document.querySelector('[role="status"]');
     const request=async (p_action,p_order,p_confirmation,p_expected)=>{
      const response=await fetch('/retention-fixture/',{method:'POST',headers:{Authorization:'Bearer '+${JSON.stringify(token)}},
       body:JSON.stringify({p_action,p_order,p_confirmation,p_expected})});
      if(!response.ok)throw Error('Fixture action failed');
      return response.json();
     };
     const refresh=async()=>{const current=await request('preview',id);root.replaceChildren();
      mountOrderRetention({root,order:{id},archived:current.archived,request,refresh,message});};
     await refresh();
     </script>`);return;
   }
   if(u.pathname==='/admin/admin-gate.mjs'){
    res.writeHead(200,{'Content-Type':'text/javascript'});
    res.end(`import {mountAdminWorkspace,createClient} from '/admin/marketplace/workspace.mjs';
     const auth={accessToken:async()=>{if(!sessionStorage.getItem('accepted'))throw new Error('Sign in to the isolated acceptance workspace');return ${JSON.stringify(token)};}};
     const startFixture=async()=>{
      document.getElementById('fixture-sign-out')?.remove(); 
      const out=document.createElement('button');out.textContent='Sign out of acceptance session';out.id='fixture-sign-out';
      out.onclick=()=>{sessionStorage.removeItem('accepted');location.reload();};
      document.body.prepend(out);
      if(!sessionStorage.getItem('accepted')){out.remove();const start=document.createElement('button');start.textContent='Sign in to acceptance session';start.className='admin-access-gate';
       start.onclick=()=>{sessionStorage.setItem('accepted','1');location.reload();};document.body.prepend(start);return;}
      document.body.classList.add('admin-authorized');
      await mountAdminWorkspace({document,auth,services:{marketplace:createClient(auth,location.origin)}});
     };
     if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startFixture,{once:true});else await startFixture();`);
    return;
   }
   if(u.pathname==='/admin/orders/'||u.pathname.startsWith('/admin/email-templates/')||u.pathname.startsWith('/admin/ironclad/')){
    res.writeHead(200,{'Content-Type':'text/html'});res.end('<p>Internal destination '+u.pathname+'</p>');return;
   }
   const name=resolve(webRoot,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
   if(!name.startsWith(webRoot+'/')){res.writeHead(404);res.end();return;}
   const type={'.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2'}[extname(name)];
   const bytes=await readFile(name);res.writeHead(200,{'Content-Type':type??'application/octet-stream'});res.end(bytes);
  }catch(error){unexpected.push('Harness '+error.message);res.writeHead(500);res.end('Broken fixture');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {url:'http://127.0.0.1:'+server.address().port+'/admin/marketplace/',sql,counts,seenApi,providerReads,unexpected,issueErrors,
  stale:()=>{forceStale=true;},halt:()=>{suspended=true;},resume:()=>{suspended=false;},
  clearWorkers:async()=>Promise.all([...background]),close:async()=>{await Promise.all([...background]);await new Promise(done=>server.close(done));await db.close();globalThis.EdgeRuntime=previous;}};
}
