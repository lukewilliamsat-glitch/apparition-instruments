import {mirror} from '../../fixture/outbound.mjs';
import assert from 'node:assert/strict';
const listing='128238107353',sku='AI-CAP-CDE-225P-223J-200V-S01',pair='AI-CAP-CDE-225P-223J-M02';
const row={listing,sku,key:listing+':'+sku,target:'cde-022',units:1,quantity:101,attemptQuantity:101,variation:'Single Capacitor',pending:'waiting',canRecover:true,variantRoute:true,revision:'r1',priorRevision:'r1'};
async function simulate(flag='normal'){
 let count=50,i=0,writes=0;const actions=[];
 const variant=(key,price,label,n)=>'<Variation><SKU>'+key+'</SKU><Quantity>'+(n+4)+'</Quantity><StartPrice currencyID="'+(flag==='currency'?'USD':'GBP')+'">'+price+'</StartPrice><SellingStatus><QuantitySold>4</QuantitySold></SellingStatus><VariationSpecifics><NameValueList><Name>Type &amp; Size</Name><Value>'+label+'</Value></NameValueList></VariationSpecifics></Variation>';
 const response=()=>'<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ItemID>'+listing+'</ItemID><Seller><UserID>test</UserID></Seller><Currency>GBP</Currency><Site>UK</Site><ListingType>FixedPriceItem</ListingType><SKU>'+sku+'</SKU><SellingStatus><ListingStatus>Active</ListingStatus>'+(flag==='sale'?'<PromotionalSaleDetails/>':'')+'</SellingStatus><Variations>'+
 variant(sku,flag==='price'&&i>1?'5.50':'3.59',flag==='spec'?'different':'Single Capacitor',count)+variant(pair,'7.00','Precision Matched Pair (2pcs)',flag==='sibling'&&i>2?49:50)+'</Variations></Item></GetItemResponse>';
 const result=await mirror({rows:[flag==='future'?{...row,pending:null}:row],seller:'test',unlinked:new Set(flag==='unlinked'?['cde-022']:[]),
 rpc:async(name,data)=>{
  actions.push(name);
  if(name==='confirm'){assert.equal(data.receipt,'101');return true;}
  assert.equal(data.variantRead,'verified');assert.equal(data.key,row.key);return flag==='claim'?null:'waiting';
 },
 fetcher:async(url,{headers,body})=>{
  if(headers['X-EBAY-API-CALL-NAME']==='GetItem'){i++;return new Response(response());}
  writes++;
  assert.equal(headers['X-EBAY-API-CALL-NAME'],'ReviseFixedPriceItem');
  assert(body.includes('<Item><ItemID>'+listing+'</ItemID><Variations><Variation><SKU>'+sku+'</SKU><StartPrice currencyID="GBP">3.59</StartPrice><Quantity>101</Quantity>'));
  assert(body.includes('<Name>Type &amp; Size</Name><Value>Single Capacitor</Value>'));
  assert(!body.includes(pair)&&!body.includes('Delete'));
  if(flag!=='lag')count=101;
  if(flag==='lost')throw Error('lost');
  return new Response('<ReviseFixedPriceItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack></ReviseFixedPriceItemResponse>');
 }});
 return {writes,actions,result};
}
for(const f of ['currency','price','spec','sale','unlinked','claim'])assert.equal((await simulate(f)).writes,0);
for(const f of ['normal','lost','future']){
 const r=await simulate(f);
 assert.equal(r.writes,1);assert.equal(r.result.confirmed,1);
 assert.deepEqual(r.actions,[f==='future'?'attempt':'recover','confirm']);
}
for(const f of ['lag','sibling'])assert.equal((await simulate(f)).result.held,1);
console.log('Variation-only request, stable GBP price, untouched pair, sale holds, provider lag and receipt verification passed.');
