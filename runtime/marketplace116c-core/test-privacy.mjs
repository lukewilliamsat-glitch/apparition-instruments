import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {database,actor} from '../marketplace116c-continuation/database.mjs';

const db=await database();
const caseId='a'.repeat(64),key='b'.repeat(64);
try{
 await db.exec(`alter table marketplace116a.privacy_events add column event_hash text unique;
  create schema overseer_aftercare;
  create table overseer_aftercare.messages(order_id uuid references public.orders);
  insert into public.orders(reference,sales_channel,order_date,items,total_pence,subtotal_pence,delivery_pence,
  customer,delivery,payment_status,status,refunded_pence,dispatch_details,confirmation_email_status,status_history)
  values('FX-LEGACY','EBAY',current_date,'[]',0,0,0,'{}','{}','paid','completed',0,'{}','legacy','[]'),
  ('FX-SIGNED','EBAY',current_date,'[]',0,0,0,'{}','{}','paid','completed',0,'{}','legacy','[]');`);
 await db.exec(await readFile(new URL('./privacy-review.sql',import.meta.url),'utf8'));
 await db.query(`insert into marketplace116a.privacy_events(event_hash,identity_keys,outcome)
  values($1,array[$2]::text[],'pending_review')`,[caseId,key]);
 const review=async (action,ref=null,state=null)=>(await db.query(
  'select public.marketplace116c_privacy_review($1,$2,$3,$4) result',[action,caseId,ref,state])).rows[0].result;
 const noLink=await review('preview');
 assert.deepEqual(noLink.evidence,{orderMatches:0,communicationsMatches:0,fulfilmentMatches:0,financialMatches:0,
  legacyOrderCoverageGap:2,otherSourceReviewRequired:true});
 await assert.rejects(review('record','PRIV-MISSING','linked-records-reviewed'),/supported evidence outcome/);
 await db.query(`insert into marketplace116a.buyer_links select id,$1 from public.orders where reference='FX-SIGNED'`,[key]);
 await db.exec(`insert into overseer_aftercare.messages select id from public.orders where reference='FX-SIGNED';
  insert into quartermaster79.historical_packaging select id from public.orders where reference='FX-SIGNED';
  insert into public.order_financial_revisions select id from public.orders where reference='FX-SIGNED';`);
 const result=await review('record','PRIV-EXACT','retention-review');
 assert.deepEqual(result.evidence,{orderMatches:1,communicationsMatches:1,fulfilmentMatches:1,financialMatches:1,
  legacyOrderCoverageGap:1,otherSourceReviewRequired:true});
 assert.deepEqual(await review('record','PRIV-EXACT','retention-review'),result);
 assert(!JSON.stringify(result).includes(key));
 assert.equal((await db.query('select outcome from marketplace116a.privacy_events')).rows[0].outcome,'pending_review');
 assert.equal((await db.query('select actor from marketplace116a.privacy_review_audit')).rows[0].actor,actor);
 await db.exec('set role anon');
 await assert.rejects(review('preview'),/permission denied/);
 console.log('Account-specific privacy coverage and audit passed without disclosure or case closure');
}finally{await db.close();}
