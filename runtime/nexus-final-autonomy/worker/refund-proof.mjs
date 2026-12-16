// The only evidence persisted from the additional Fulfillment read is a
// bounded commercial receipt. Never retain the full order or buyer identity.
import {pence} from './autonomy-orders.mjs';
import {syncTransaction} from './autonomy-manual-sync.mjs';

const modern = v => typeof v === 'string' && /^\d{2}-\d{5}-\d{5}$/.test(v);
const identifier = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const zero = a => a == null || pence(a) === 0;
const final = new Set(['FUNDS_AVAILABLE_FOR_PAYOUT','PAYOUT','COMPLETED']);
const empty = x => x == null || (Array.isArray(x) && !x.length);

export function checkRefund(raw, order, now) {
 if (!modern(raw?.orderId) || raw.orderId !== order?.orderId ||
     !identifier(raw.transactionId) || raw.transactionType !== 'REFUND' ||
     raw.bookingEntry !== 'DEBIT' || !final.has(raw.transactionStatus) ||
     !zero(raw.eBayCollectedTaxAmount) || !empty(raw.taxes) || raw.feeJurisdiction ||
     !zero(order.pricingSummary?.tax) || !Array.isArray(order.lineItems) ||
     !order.lineItems.length || order.lineItems.length > 10 ||
     order.lineItems.some(l => !empty(l.taxes) || !empty(l.ebayCollectAndRemitTaxes)) ||
     order.cancelStatus?.cancelState !== 'NONE_REQUESTED' || !empty(order.cancelStatus.cancelRequests)) return null;
 const events = [...(order.paymentSummary?.refunds ?? []), ...order.lineItems.flatMap(l=>l.refunds ?? [])];
 if (events.length !== 1) return null;
 const event = events[0];
 if (!identifier(event.refundId) || !['REFUNDED','COMPLETED','SUCCEEDED'].includes(event.refundStatus) ||
     ![event.refundId,event.refundReferenceId].includes(raw.transactionId) ||
     (raw.refundId != null && raw.refundId !== event.refundId) ||
     (raw.refundReferenceId != null && raw.refundReferenceId !== event.refundReferenceId)) return null;
 const date = Date.parse(event.refundDate), recorded = Date.parse(raw.transactionDate);
 if (!Number.isFinite(date) || !Number.isFinite(recorded) || date>now || recorded>now ||
     date < now-7*86400000 || recorded<now-7*86400000) return null;
 const total=pence(order.pricingSummary?.total), gross=pence(event.amount), debit=pence(raw.amount);
 if (!(total>0 && gross>0 && gross<=total && debit>0) ||
     (raw.totalFeeBasisAmount && pence(raw.totalFeeBasisAmount)!==gross) ||
     order.orderPaymentStatus!==(gross===total?'FULLY_REFUNDED':'PARTIALLY_REFUNDED')) return null;
 const lines=raw.orderLineItems ?? [];
 if(!Array.isArray(lines) || lines.length>10 || lines.some(l=>!identifier(l.lineItemId) ||
    !order.lineItems.some(original=>original.lineItemId===l.lineItemId) ||
    !Array.isArray(l.marketplaceFees) || l.marketplaceFees.length>10)) return null;
 const t=syncTransaction(raw);
 if(!t || t.aggregateFeeMinor===null || t.components.some(x=>!['FINAL_VALUE_FEE','FINAL_VALUE_FEE_PER_ORDER'].includes(x.kind) ||
     !(x.minor>0)) || new Set(t.components.map(x=>x.line+'|'+x.kind)).size!==t.components.length) return null;
 const credit=t.aggregateFeeMinor===0 && !t.components.length ? 0 : t.feeCreditMinor;
 if(!Number.isSafeInteger(credit) || credit<0 || credit+debit!==gross) return null;
 return {version:1,refundId:event.refundId,transactionId:raw.transactionId,
   at:new Date(date).toISOString(),total,gross,credit};
}

export async function confirmRefunds(transactions, qualified, readOrders, now) {
 const rows=transactions.filter(x=>x?.transactionType==='REFUND' && modern(x.orderId));
 const refs=[...new Set(rows.map(x=>x.orderId))];
 if (!refs.length || refs.length>10) return qualified;
 const batch=await readOrders(refs);
 if (!Array.isArray(batch?.orders) || batch.next || batch.orders.length!==refs.length) return qualified;
 return qualified.map(row=>{
   if (row.kind!=='REFUND' || !refs.includes(row.ref)) return row;
   const matches=rows.filter(x=>x.orderId===row.ref);
   const orders=batch.orders.filter(o=>o.orderId===row.ref);
   if(matches.length!==1 || orders.length!==1 || matches[0].transactionId!==row.id ||
      transactions.filter(t=>t.transactionId===row.id).length!==1) return row;
   const proof=checkRefund(matches[0],orders[0],now);
   return proof ? {...row,autonomyRefund:proof} : row;
 });
}
