import assert from 'node:assert/strict';
import {observations,unimported} from '../../fixture/outbound.mjs';
import {mappingFor as auto} from './jobs/autonomy-orders.mjs';
import {mappingFor as manual} from './interactive/orders.mjs';
const listing='128238107353',seller='example';
const xml='<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ItemID>'+listing+'</ItemID><Seller><UserID>example</UserID></Seller><Site>UK</Site><ListingType>FixedPriceItem</ListingType><SellingStatus><ListingStatus>Active</ListingStatus></SellingStatus><Variations>'+['Single','Pair'].map((label,i)=>'<Variation><SKU>TEST-'+i+'</SKU><Quantity>54</Quantity><SellingStatus><QuantitySold>3</QuantitySold></SellingStatus><VariationSpecifics><NameValueList><Value>'+label+'</Value></NameValueList></VariationSpecifics></Variation>').join('')+'</Variations></Item></GetItemResponse>';
assert.throws(()=>observations(xml,listing,'wrong'));
const rows=observations(xml,listing,seller).map((o,i)=>({...o,target:'cde-022',units:i+1}));
assert.equal(rows[1].labels,'Pair');
for(const f of [auto,manual]){
 for(const r of rows)assert.equal(f({sku:r.sku,legacyItemId:listing},rows,[]).units,r.units);
 assert.ok(f({legacyItemId:listing,sku:'BAD'},rows,[]).issue);
 assert.ok(f({legacyItemId:listing,sku:'TEST-1'},rows,[{listing,sku:'test-1',active:false}]).issue);
}
const blocked=unimported([{orderId:'new',lineItems:[{legacyItemId:listing,sku:'TEST-0'}]}],[],[{...rows[0],pools:['a','b']}]);
assert.deepEqual([...blocked],['a','b']);
console.log('Exact seller variations, matched pair, blocked components and disabled mappings passed');
