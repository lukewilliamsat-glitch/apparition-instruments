import assert from 'node:assert/strict';
import {mirror} from '../../fixture/outbound.mjs';
import {financeStart} from '../../fixture/handler.mjs';
const listing='123456789012',sku='ONE',row={key:listing+':'+sku,listing,sku,units:1,target:'cap',revision:'stable',priorRevision:'stable',quantity:101,attemptQuantity:101,pending:'intent',canRecover:true};
async function run(change={},options={}){
 const calls=[];let available=50,writes=0,reads=0;
 const data=await mirror({rows:[{...row,...change}],seller:'seller',unlinked:new Set(options.block?['cap']:[]),
  rpc:async(action,o)=>{
   calls.push(action);
   if(action==='confirm'){assert.equal(o.id,'intent');assert.equal(o.receipt,'101');return true;}
   assert.equal(action,'recover');assert.equal(o.observedAvailable,50);
   return options.deny?null:'intent';
  },
  fetcher:async(url,{headers,body})=>{
   if(headers['X-EBAY-API-CALL-NAME']==='GetItem'){
    if(options.sale&&++reads===2)available--;
    return new Response('<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ItemID>'+listing+'</ItemID><Seller><UserID>seller</UserID></Seller><Site>UK</Site><ListingType>FixedPriceItem</ListingType><SellingStatus><ListingStatus>Active</ListingStatus></SellingStatus><Variations><Variation><SKU>ONE</SKU><Quantity>'+(available+1)+'</Quantity><SellingStatus><QuantitySold>1</QuantitySold></SellingStatus></Variation></Variations></Item></GetItemResponse>');
   }
   writes++;
   assert.match(body,/<Quantity>101<\/Quantity><SKU>ONE<\/SKU>/);
   if(options.reject)return new Response('<ReviseInventoryStatusResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Failure</Ack><Errors><SeverityCode>Error</SeverityCode><ErrorCode>194</ErrorCode><LongMessage>private</LongMessage></Errors></ReviseInventoryStatusResponse>');
   if(!options.lag)available=101;
   if(options.lost)throw Error('lost');
   return new Response('<ReviseInventoryStatusResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack></ReviseInventoryStatusResponse>');
  }});
 return {calls,writes,data};
}
for(const input of [{canRecover:false},{priorRevision:'stale'},{quantity:102},{attemptQuantity:102},{quantity:0,attemptQuantity:0}])
 assert.equal((await run(input)).writes,0);
for(const input of [{sale:true},{block:true},{deny:true}])assert.equal((await run({},input)).writes,0);
for(const opts of [{},{lost:true}]){
 const result=await run({},opts);
 assert.deepEqual(result.calls,['recover','confirm']);assert.equal(result.writes,1);
 assert.equal(result.data.confirmed,1);assert.equal(result.data.readings[0].available,101);
}
assert.deepEqual((await run({},{lag:true})).data.reasons,{readback:1});
const fail=await run({},{reject:true});
assert.deepEqual(fail.data.reasons,{'ack-194':1});assert(!JSON.stringify(fail).includes('private'));
assert.equal(financeStart('2026-12-17T15:03:00Z'),'2026-11-19T15:03:00.000Z');
assert.equal(financeStart('2026-12-17T15:10:00Z'),'2026-12-10T15:10:00.000Z');
console.log('Stock recovery, changes during read, missing claims, lost and failed acknowledgements and delayed fee windows passed.');
