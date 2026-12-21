import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {allocateShared} from '../../static/admin/ironclad/model.mjs';
const {purchaseAmounts,assignAmounts}=new Function('allocateShared',readFileSync('runtime/ironclad4/cost.mjs','utf8')+';return {purchaseAmounts,assignAmounts}')(allocateShared);
const add=(a,b)=>a+b;
let tests=0;
for(const mode of ['quantity','value'])for(const freight of [0,1,125,220,1199])for(const tax of [0,1,763,1594])for(const delta of [-1,0,57])for(const kind of ['adjustment','exchange']){
 const lines=[{gbpMinor:1692,quantity:12},{gbpMinor:2124,quantity:10}];
 const d={method:mode,charges:{freight,duty:52,extra:11,credit:24,nonRecoverableTax:tax},lines};
 const paid=3816+freight+tax+39+delta;
 const t=purchaseAmounts(d,paid,kind);
 assert.deepEqual(t.vat,allocateShared(tax,[1692,2124]));
 assert.equal(t.delivery.reduce(add),freight);
 assert.equal(t.shares.reduce(add)+3816,paid);
 assignAmounts(d,t);
 const persisted=d.method==='manual'?lines.map(l=>l.allocationMinor):allocateShared(paid-3816,lines.map(l=>d.method==='value'?l.gbpMinor:l.quantity));
 assert.deepEqual(persisted,t.shares);
 if(kind==='exchange'&&delta)assert.equal(d.method,'value');
 tests++;
}
console.log('PASS',tests,'invoice and allocation cases');
