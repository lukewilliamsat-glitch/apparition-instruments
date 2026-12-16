import assert from 'node:assert/strict';
import {checkRefund,confirmRefunds} from './refund-proof.mjs';
import {financeEvidence} from './orders.mjs';
const now=Date.parse('2026-12-16T11:00:00Z'), at='2026-12-16T10:00:00Z';
const gbp=value=>({currency:'GBP',value}),ref='01-12345-12345';
const signed={orderId:ref,transactionId:'RF-1',transactionType:'REFUND',bookingEntry:'DEBIT',transactionStatus:'PAYOUT',
 transactionDate:at,amount:gbp('0.90'),totalFeeAmount:gbp('0.10'),totalFeeBasisAmount:gbp('1.00'),
 orderLineItems:[{lineItemId:'L1',marketplaceFees:[{feeType:'FINAL_VALUE_FEE',amount:gbp('0.10')}]}]};
const order={orderId:ref,cancelStatus:{cancelState:'NONE_REQUESTED'},orderPaymentStatus:'PARTIALLY_REFUNDED',
 pricingSummary:{total:gbp('7.00'),tax:gbp('0.00')},lineItems:[{lineItemId:'L1'}],
 paymentSummary:{refunds:[{refundDate:at,refundId:'RF-1',refundStatus:'REFUNDED',amount:gbp('1.00')}]},
 buyer:{username:'private-test-value'}};
const expected={version:1,refundId:'RF-1',transactionId:'RF-1',at:new Date(at).toISOString(),total:700,gross:100,credit:10};
assert.deepEqual(checkRefund(signed,order,now),expected);
const raw=financeEvidence(signed);
const ok=await confirmRefunds([signed],[raw],async refs=>{assert.deepEqual(refs,[ref]);return {orders:[order]}},now);
assert.deepEqual(ok,[{...raw,autonomyRefund:expected}]);
assert.equal(JSON.stringify(ok).includes('private-test-value'),false);
let cases=0;
for(const mutate of [
 (t,o)=>o.orderId='01-22222-22222',t=>t.amount=gbp('1.00'),t=>t.totalFeeAmount=null,t=>t.totalFeeAmount=gbp('0.09'),
 t=>t.bookingEntry='CREDIT',t=>t.transactionId='DIFFERENT',t=>t.transactionStatus='PENDING',
 t=>t.orderLineItems[0].marketplaceFees[0].feeType='AD_FEE',t=>t.orderLineItems[0].lineItemId='L2',
 t=>t.eBayCollectedTaxAmount=gbp('1.00'),t=>t.amount.currency='USD',t=>t.refundId='mismatch',
 (t,o)=>o.paymentSummary.refunds[0].refundStatus='FAILED',(t,o)=>o.paymentSummary.refunds[0].refundDate='2025-01-01',
 (t,o)=>o.lineItems[0].refunds=o.paymentSummary.refunds,(t,o)=>o.pricingSummary.tax=gbp('0.01'),
 (t,o)=>o.cancelStatus.cancelState='CANCEL_REQUESTED',(t,o)=>o.orderPaymentStatus='FULLY_REFUNDED']){
 const [t,o]=structuredClone([signed,order]);mutate(t,o);assert.equal(checkRefund(t,o,now),null,String(mutate));cases++;
}
for(const batch of [{orders:[order],next:'another'},{orders:[order,order]},{orders:[]}]){
 assert.deepEqual(await confirmRefunds([signed],[raw],async()=>batch,now),[raw]);
}
assert.deepEqual(await confirmRefunds([signed,signed],[raw],async()=>({orders:[order]}),now),[raw]);
assert.deepEqual(await confirmRefunds([],[],()=>assert.fail('unexpected provider read'),now),[]);
console.log('Refund proof, minimisation, replay, bounds and',cases,'negative controls passed');
