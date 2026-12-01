import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHandler} from './edge/handler.mjs';
import {projectOrder,publicOrder,importPayload,reviewFingerprint,dispatchPayload,financeEvidence} from './edge/orders.mjs';
import {reviewFinance,reconcileFinance} from './edge/reconciliation.mjs';
import {ukFinanceSigner} from './edge/sign.mjs';
import {providerJSON} from './edge/provider-json.mjs';

const catalogue=[
 {listing:'123456789',sku:'single-047',alias:'old-047',target:'part-single',units:1,variation:'Single Capacitor'},
 {listing:'123456789',sku:'pair-047',target:'part-single',units:2,variation:'Matched pair',issue:'Measured set required'},
 {listing:'123456788',sku:'single-047',alias:'old-047',target:'part-single',units:1}
];
const money=value=>({currency:'GBP',value:String(value)});
const line=(id,listing,sku,total,quantity=1,variationDetails='')=>({lineItemId:id,legacyItemId:listing,title:'Synthetic component',sku,variationDetails,quantity,lineItemCost:money(total)});
const ref='01-00000-00001';
const order={
 orderId:ref,legacyOrderId:'legacy-000001',creationDate:'2026-12-01T10:00:00Z',orderPaymentStatus:'PAID',orderFulfillmentStatus:'NOT_STARTED',cancelStatus:{cancelState:'NONE'},
 pricingSummary:{total:money('3.99'),deliveryCost:money('0.99'),priceSubtotal:money('3.40'),priceDiscount:money('0.40')},
 lineItems:[line('line-001','123456789','old-047','1.00'),line('line-002','123456788','',2,2)],
 fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Synthetic buyer',contactAddress:{addressLine1:'Fixture Street',postalCode:'AA1 1AA',countryCode:'GB'}}}}]
};
const item=projectOrder(order,catalogue,[],Date.parse('2026-11-01'));
assert.deepEqual(item.issue,[]);
assert.equal(item.lines.reduce((n,x)=>n+x.qty,0),3);
assert.equal(item.lines[0].mapping.id,item.lines[1].mapping.id);
assert.equal(item.discount,40);
assert.equal(JSON.stringify(publicOrder(item)).includes('Synthetic buyer'),false);
assert.equal(JSON.stringify(publicOrder(item)).includes('Fixture Street'),false);
assert.equal(importPayload(item,'seller','request',reviewFingerprint(item)).order.items[1].unitPricePence,100);
assert.throws(()=>importPayload({...item,cost:400},'seller','request',reviewFingerprint(item)),/changed/);
assert.equal(projectOrder({...order,lineItems:[line('line-001','123456789','',3,1,'Matched pair')]},catalogue,[],1).issue.some(x=>x.includes('mappings')),true);
assert.equal(projectOrder(order,catalogue,[],Date.parse('2027-01-01')).issue.includes('Before approved import cutover'),true);
assert.equal(projectOrder({...order,orderFulfillmentStatus:'FULFILLED'},catalogue,[],1).issue.some(x=>x.includes('Fulfilment')),true);
const deliveryLines=[{lineItemId:'line-001',quantity:1}],now='2026-12-01T10:00:00Z';
assert.equal(dispatchPayload(deliveryLines,null,null,now).trackingNumber,undefined);
assert.equal(dispatchPayload(deliveryLines,'ROYAL_MAIL','verified123',now).trackingNumber,'verified123');
assert.throws(()=>dispatchPayload(deliveryLines,'ROYAL_MAIL',null,now),/together/);

const tx=(transactionId,transactionType,amount,additional={})=>financeEvidence({transactionId,transactionType,orderId:ref,amount:money(amount),bookingEntry:'DEBIT',...additional});
const evidence=[tx('sale','SALE',2,{totalFeeAmount:money('0.89')}),tx('ad','NON_SALE_CHARGE','0.29',{feeType:'AD_FEE'}),
 tx('ad-credit','NON_SALE_CHARGE','0.05',{feeType:'AD_FEE',bookingEntry:'CREDIT'}),tx('post','SHIPPING_LABEL','0.91'),
 tx('list','NON_SALE_CHARGE','0.16',{feeType:'INSERTION_FEE'}),tx('refund','REFUND','0.31')];
assert.deepEqual(evidence.map(e=>e.type),['Transaction fees','Ad fee','Ad fee','Postage','General listing expenditure','Refund']);
const sample={ref,evidence,book:{revision:2,orderBasisMatches:true,orderBasisHash:'fixture',document:{
 policyVersion:'marketplace-contribution-v2',currency:'GBP',paymentBreakdownBasis:'customer_gross',actualPaidMinor:399,
 marketplaceTaxMinor:null,marketplaceTaxState:'unknown',tax:{state:'not_applicable'},postageMinor:99,
 lines:[{id:'line-001',quantity:1,unitPriceMinor:300,priceBasis:'net',unitCostMicro:398457,costState:'estimated',costSource:'Accepted estimate'}],
 fees:[],feesComplete:true,discount:{kind:'included',minor:40},costs:{packaging:{minor:10,state:'confirmed',source:'QUARTERMASTER'},shipping:{minor:null,state:'unknown'},other:{minor:null,state:'unknown',source:''}}
}}};
assert.deepEqual(reviewFinance(sample).fields.map(f=>[f.state,f.value]),[['missing',89],['missing',24],['missing',91]]);
const selected=reconcileFinance(sample,['Transaction fees','Ad fee','Postage'],{revision:2});
assert.equal(selected.fees.length,2);
assert.equal(selected.costs.packaging.minor,10);
const protectedRecord=structuredClone(sample);
protectedRecord.book.document.costs.shipping={state:'confirmed',minor:20,source:'QUARTERMASTER'};
assert.equal(reviewFinance(protectedRecord).fields[2].state,'blocked');
assert.throws(()=>reconcileFinance(protectedRecord,['Postage'],{revision:2,includeDifferences:true}),/no longer applicable/);
const root=pathToFileURL(resolve(process.argv[2])+'/');
const {calculateEconomicsV2}=await import(new URL('admin/orders/economics-v2.mjs',root));
const econ=calculateEconomicsV2(selected);
assert.deepEqual([econ.status,econ.netRevenueMinor,econ.directCostsMinor,econ.contributionMinor,econ.marginPercent],['estimated',399,254,145,'36.34']);
assert.equal(calculateEconomicsV2({...selected,feesComplete:false}).netRevenueMinor,399);
assert.equal(calculateEconomicsV2({...selected,feesComplete:false}).contributionMinor,null);

const actor='10000000-0000-4000-8000-000000000116',env='production';
let allowed=true,configured=false,readCount=0,providerStatus=200,dbOps=[];
const get=k=>({'SUPABASE_ANON_KEY':'fixture','SUPABASE_SERVICE_ROLE_KEY':'fixture',
 EBAY116_CLIENT_ID:'local-app',EBAY116_CLIENT_SECRET:'local-secret',EBAY116_RUNAME:'local-ru',EBAY116_SELLER:'fixture',EBAY116_CUTOVER:'2026-11-01T00:00:00Z'})[k] && (configured||k.startsWith('SUPABASE')) ?
 ({'SUPABASE_ANON_KEY':'fixture','SUPABASE_SERVICE_ROLE_KEY':'fixture',EBAY116_CLIENT_ID:'local-app',EBAY116_CLIENT_SECRET:'local-secret',EBAY116_RUNAME:'local-ru',EBAY116_SELLER:'fixture',EBAY116_CUTOVER:'2026-11-01T00:00:00Z'})[k] : undefined;
const fetcher=async(url,{method='GET',body}={})=>{
 const u=new URL(url);
 if(u.pathname==='/auth/v1/user')return Response.json({id:actor});
 if(u.pathname.split('/').at(-1)==='marketplace116_server'){
  const {p_actor,p_env,p_action,p_data}=JSON.parse(body);
  assert.equal(p_actor,actor);assert.ok([env,'sandbox'].includes(p_env));if(!allowed)return Response.json({}, {status:403});
  dbOps.push(p_action);
  return Response.json({
   connection:{subject:configured?'seller':null,expiresAt:'2027-11-01T00:00:00Z'},overview:{catalogue,mappings:[]},
   token:'local-refresh',syncStart:true,locals:[],syncEnd:true,consentStart:true
  }[p_action]??null);
 }
 if(u.pathname==='/identity/v1/oauth2/token'){assert.equal(method,'POST');return Response.json({access_token:'local-access',expires_in:7200});}
 if(u.pathname==='/sell/fulfillment/v1/order'){
  readCount++;const offset=u.searchParams.get('offset');
  return Response.json({orders:[order],next:offset==='0'?'https://provider.invalid/ignored-page':null},{status:providerStatus});
 }
 throw Error('Unexpected fixture transport '+u.host+u.pathname);
};
const edge=createHandler(get,fetcher,()=>Date.parse('2026-12-02'));
const send=(body,authorization='Bearer synthetic-admin',origin='https://apparitioninstruments.co.uk')=>edge(new Request('https://app.example/functions/v1/marketplace116',{method:'POST',headers:{Authorization:authorization,Origin:origin},body:JSON.stringify(body)}));
assert.equal((await send({action:'overview'},'')).status,401);
assert.equal((await send({action:'overview'},'Bearer synthetic-admin','https://unknown.invalid')).status,405);
allowed=false;
assert.equal((await send({action:'overview'})).status,403);
allowed=true;
assert.equal((await (await send({action:'overview'})).json()).configured,false);
assert.equal((await send({action:'connect'})).status,409);
configured=true;
const consent=await (await send({action:'connect'})).json();
assert.match(consent.url,/^https:\/\/auth\.ebay\.com\/oauth2\/authorize\?/);
const data=await (await send({action:'orders',from:'2026-11-01',to:'2026-12-02'})).json();
assert.equal(readCount,2);
assert.equal(data.rows.length,1);
assert.equal(dbOps.filter(x=>x==='token').length,1);
assert.equal(dbOps.includes('import'),false);
providerStatus=403;
assert.equal((await send({action:'orders',from:'2026-11-01',to:'2026-12-02'})).status,409);
assert.equal((await send({action:'finances'})).status,409);
assert.equal((await send({action:'import',env:'sandbox'})).status,403);
const {privateKey}=generateKeyPairSync('ed25519');
const sign=ukFinanceSigner({environment:'production',now:()=>100000,vault:{signingKey:()=>({account:'seller',environment:'production',privateKeyPem:privateKey.export({type:'pkcs8',format:'pem'}),jwe:'fixture.one.two.three.four',expiresAt:200000})}});
assert.ok((await sign({method:'GET',url:'https://apiz.ebay.com/sell/finances/v1/transaction',account:'seller'})).signature);
await assert.rejects(sign({method:'POST',url:'https://apiz.ebay.com/sell/finances/v1/transaction',account:'seller'}),/unavailable|not allowed|Unsupported|GET|outside/);
assert.equal(typeof providerJSON(()=>false),'function');
console.log('MARKETPLACE provider fixtures, access boundary, matching, price evidence, UK signing, dispatch and financial calculations passed.');
