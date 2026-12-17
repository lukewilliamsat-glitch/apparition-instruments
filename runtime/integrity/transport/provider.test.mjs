import assert from 'node:assert/strict';
import {quantity,mirror,dispatch,unimported} from './outbound.mjs';
const a={listing:'123456789012',key:'single',sku:'CAP',quantity:76,units:1,target:'cde-047'};
const b={...a,listing:'123456789013',key:'single2',variation:'Single'},c={...b,sku:'PAIR',key:'pair',variation:'Pair',quantity:38,units:2};
const rows=[a,b,c],counts={single:72,single2:80,pair:35};
function xml(row){
 const variant=x=>'<SKU>'+x.sku+'</SKU><Quantity>'+(counts[x.key]+3)+'</Quantity><SellingStatus><QuantitySold>3</QuantitySold><ListingStatus>Active</ListingStatus></SellingStatus>';
 return '<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ItemID>'+row.listing+'</ItemID><Seller><UserID>seller</UserID></Seller><Site>UK</Site><ListingType>FixedPriceItem</ListingType>'+
 (row.variation?'<SellingStatus><ListingStatus>Active</ListingStatus></SellingStatus><Variations><Variation>'+variant(b)+'</Variation><Variation>'+variant(c)+'</Variation></Variations>':variant(a))+'</Item></GetItemResponse>';
}
assert.throws(()=>quantity(xml(a),a,'other'));assert.throws(()=>quantity(xml(b),a,'seller'));
assert.equal(quantity(xml(a).replace('<Ack>Success</Ack>','<Ack>Warning</Ack><Errors><SeverityCode>Warning</SeverityCode></Errors>'),a,{username:'SELLER',userId:'immutable'}).available,72);
assert.equal(quantity(xml(a).replace('<UserID>seller</UserID>','<UserID>immutable</UserID>'),a,{username:'seller',userId:'immutable'}).available,72);
assert.throws(()=>quantity(xml(a).replace('<Ack>Success</Ack>','<Ack>Warning</Ack><Errors><SeverityCode>Error</SeverityCode></Errors>'),a,'seller'),/ack/);
assert.throws(()=>quantity(xml(a).replace('<Ack>Success</Ack>','<Ack>Failure</Ack><Errors><SeverityCode>Error</SeverityCode><ErrorCode>931</ErrorCode><LongMessage>private data</LongMessage></Errors>'),a,'seller'),/^Error: ack-931$/);
const reject=await mirror({rows:[a],seller:'seller',unlinked:new Set(),rpc:async()=>{throw Error('No write allowed');},fetcher:async()=>new Response('<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Failure</Ack><Errors><SeverityCode>Error</SeverityCode><ErrorCode>931</ErrorCode><LongMessage>private data</LongMessage></Errors></GetItemResponse>')});
assert.deepEqual(reject.reasons,{'ack-931':1});
assert.throws(()=>quantity(xml(a).replace('<SKU>CAP</SKU>' ,'<SKU>OTHER</SKU>'),a,'seller'),/sku/);
assert.equal(quantity(xml(a).replace('<ItemID>','<extension xmlns="urn:extension">x</extension><ItemID>'),a,'seller').available,72);
const sale={orderId:'01-12345-67890',lineItems:[{legacyItemId:b.listing,sku:b.sku}]};
assert(unimported([sale],[],rows).has(a.target));assert.equal(unimported([sale],[{external_reference:sale.orderId}],rows).size,0);
const writes=[],confirmed=[];
const stock={rows,seller:'seller',unlinked:new Set(),rpc:async(action,v)=>action==='attempt'?v.key:!!confirmed.push(v.receipt),fetcher:async(url,{body,headers})=>{
 assert.equal(url,'https://api.ebay.com/ws/api.dll');
 const row=rows.find(x=>body.includes('<ItemID>'+x.listing+'</ItemID>')&&(!body.includes('<SKU>')||body.includes('<SKU>'+x.sku+'</SKU>')));
 if(headers['X-EBAY-API-CALL-NAME']==='GetItem'){assert.equal(body,'<?xml version="1.0" encoding="utf-8"?><GetItemRequest xmlns="urn:ebay:apis:eBLBaseComponents"><DetailLevel>ReturnAll</DetailLevel><ItemID>'+row.listing+'</ItemID></GetItemRequest>');return new Response(xml(row));}
 assert.equal(headers['X-EBAY-API-CALL-NAME'],'ReviseInventoryStatus');
 assert.equal(body,'<?xml version="1.0" encoding="utf-8"?><ReviseInventoryStatusRequest xmlns="urn:ebay:apis:eBLBaseComponents"><InventoryStatus><ItemID>'+row.listing+'</ItemID><Quantity>'+row.quantity+'</Quantity><SKU>'+row.sku+'</SKU></InventoryStatus></ReviseInventoryStatusRequest>');
 writes.push(row.key);counts[row.key]=Number(body.match(/<Quantity>(\d+)<\/Quantity>/)[1]);throw Error('lost response');
}};
assert.equal((await mirror({...stock,unlinked:new Set([a.target])})).held,3);assert.equal(writes.length,0);
assert.equal((await mirror(stock)).confirmed,3);assert.deepEqual(writes,['single2','single','pair']);assert.deepEqual(counts,{single:76,single2:76,pair:38});
await mirror(stock);assert.equal(writes.length,3);
assert.equal((await mirror({...stock,rows:[{...a,quantity:0}]})).held,1);
assert.equal((await mirror({...stock,rows:[{...a,pending:'pending',attemptQuantity:72}]})).held,1);
assert.equal(writes.length,3);
const now=Date.now(),shippedAt=new Date(now-20000).toISOString(),lines=[{lineItemId:'line1',quantity:1}];
const l={ref:sale.orderId,revision:'v1',key:'order1',carrier:'RoyalMail',tracking:'XX123GB',shippedAt,lines};
let posted=0,fulfilled=[],receipts=0;
const args={rows:[l],clock:Date.now,read:async path=>path.endsWith('shipping_fulfillment')?{fulfillments:fulfilled}:
 {orderId:l.ref,orderPaymentStatus:'PAID',cancelStatus:{cancelState:'NONE_REQUESTED'},orderFulfillmentStatus:'NOT_STARTED',lineItems:lines.map(x=>({...x,lineItemFulfillmentStatus:'NOT_STARTED'})),paymentSummary:{refunds:[]}},
 rpc:async action=>action==='attempt'?'intent':!!++receipts,fetcher:async(url,init)=>{
 assert.equal(url,'https://api.ebay.com/sell/fulfillment/v1/order/'+l.ref+'/shipping_fulfillment');
 posted++;fulfilled=[{...JSON.parse(init.body),fulfillmentId:'ship1'}];throw Error('lost response');
 }};
assert.equal((await dispatch({...args,rows:[{...l,pending:'prior'}]})).held,1);
assert.equal((await dispatch({...args,rpc:async()=>null})).held,1);
assert.equal((await dispatch(args)).confirmed,1);assert.equal(receipts,1);
assert.equal((await dispatch(args)).confirmed,1);assert.equal(posted,1);
fulfilled[0].trackingNumber='other';assert.equal((await dispatch(args)).held,1);assert.equal(posted,1);
console.log('Shared listings, two-unit offers, seller scope, unimported sales, readback, lost responses, dispatch collision and no-retry cases passed.');
