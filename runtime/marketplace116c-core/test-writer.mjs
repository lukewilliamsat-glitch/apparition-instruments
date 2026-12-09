import assert from 'node:assert/strict';
import {writerPreflight,activeOrderPreflight,sharedStockPreflight,dispatchPreflight} from './writer-preflight.mjs';
const base={enabled:true,claimed:'Dispatch',ready:true,lease:'fixture',account:{marketplace:'EBAY_GB',subject:'seller'},
 expectedSubject:'seller',now:1,sellerExpires:2,permissions:[]};
assert.equal(writerPreflight('Dispatch',base).allowed,false);
assert.equal(writerPreflight('Dispatch',{...base,permissions:['https://api.ebay.com/oauth/api_scope/sell.fulfillment']}).allowed,true);
assert.equal(writerPreflight('Dispatch',{...base,enabled:false}).allowed,false);
const order={date:'2026-12-09',mode:'new',fulfilment:'NOT_STARTED',payment:'PAID',cancellation:'NONE_REQUESTED',
 externalReference:'fixture-order',lines:[{sku:'fixture',quantity:1,validated:true}]};
assert.equal(activeOrderPreflight(order,Date.parse('2026-12-10')).eligible,false);
assert.equal(activeOrderPreflight(order,Date.parse('2026-12-08')).eligible,true);
const offer=(n,units=1)=>({offerId:String(n),sku:'fixture-'+n,units,cap:5,verified:true,mode:'inventory-api'});
const stock=sharedStockPreflight({available:6,preparedPairs:1,offers:[offer(1),offer(2),offer(3,2)]});
assert.deepEqual(stock.quantities.map(r=>r.quantity),[5,1,1]);
assert.equal(sharedStockPreflight({available:6,preparedPairs:1,offers:[{...offer(2),mode:'legacy'}]}).eligible,false);
const shipment={carrier:'Royal Mail',tracking:'fixture-tracking',shippedAt:'2026-12-09',lines:[{id:'L1',quantity:1}]};
const parcel={order:{state:'dispatched',externalReference:'fixture-order'},shipment,observedFulfillments:[]};
assert.equal(dispatchPreflight(parcel).eligible,true);
assert.deepEqual(dispatchPreflight({...parcel,observedFulfillments:[shipment]}),{eligible:false,existing:true});
assert.equal(dispatchPreflight({...parcel,observedFulfillments:[{...shipment,tracking:'other'}]}).eligible,false);
console.log('Writer preflight rejects unapproved scope, cutover failures, duplicate dispatch and offer over-allocation');
