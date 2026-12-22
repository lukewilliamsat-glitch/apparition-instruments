// Only approved authenticated REST resources; no new grants or writers.
const orderUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const checkedOrderId=id=>{if(typeof id!=='string'||!orderUuid.test(id))throw Error('Choose a valid shared order.');return id.toLowerCase();};
const listColumns='id,reference,created_at,updated_at,customer,items,status,payment_status,refunded_pence,latest_refund_at,sales_channel,external_reference,order_date,paid_at,fulfillment_applied_at,subtotal_pence,delivery_pence,total_pence';
const detailEmailColumns='id,automatic_delivery_eligible,resend_of,operation_id,resend_reason,order_id,kind,state,created_at,attempted_at,sent_at,attempts,recipient_email,external_requested_by,claimed_at,failure_reason';
const readOrderRows=async(transport,table,query)=>{
 const reply=await transport.send(table,{query});
 if(!reply.ok)throw Error(await errorMessage(reply));
 const rows=await reply.json();if(!Array.isArray(rows))throw Error('Invalid shared '+table+' response.');
 return rows;
};
// Stable UUID keyset, explicit bound and reject abnormal responses. Never silently
// render the first REST API page as the full order/notification history.
async function allOrderRows(transport,table,columns,filter=''){
 const rows=[],limit=100;let cursor='';
 while(true){
  const page=await readOrderRows(transport,table,'?select='+columns+filter+'&order=id.asc&limit='+limit+(cursor?'&id=gt.'+cursor:''));
  if(page.length>limit)throw Error('Unexpected '+table+' page size.');
  for(const row of page){
   const next=checkedOrderId(row.id);
   if(cursor&&next<=cursor)throw Error('Unexpected '+table+' page identity. Refresh before continuing.');
   cursor=next;rows.push(row);
   if(rows.length>5000)throw Error('More than 5,000 '+table+' records. Use the dedicated reporting workspace.');
  }
  if(page.length<limit)return rows;
 }
}
const micros=v=>Number(((String(v).match(/\.(\d{1,6})/)?.[1]||'').padEnd(6,'0')).slice(3));
const dateDescending=(a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||micros(b.created_at)-micros(a.created_at)||b.id.localeCompare(a.id);
function orderRecord(row, reviews, deliveries){ /* MAPPING */ }
async function readOrders(transport,id){
 const rows=id?await readOrderRows(transport,'orders','?select=*&id=eq.'+id+'&limit=2'):
  await allOrderRows(transport,'orders',listColumns);
 if(id&&(rows.length>1||rows.some(row=>checkedOrderId(row.id)!==id)))throw Error('Order identity did not match the selected order.');
 if(!rows.length)return [];
 const needsReviews=rows.some(row=>row.payment_status==='partially_refunded'),scope=id?'&order_id=eq.'+id:'';
 const [reviews,deliveries]=await Promise.all([
  needsReviews?allOrderRows(transport,'partial_refund_reviews','id,order_id,refunded_pence,refund_at,admin_user_id,reviewed_at',scope):[],
  allOrderRows(transport,'order_email_deliveries',id?detailEmailColumns:'id,order_id,state,automatic_delivery_eligible,external_requested_by',id?scope:'&state=in.(pending,claimed)')
 ]);
 const ids=new Set(rows.map(row=>row.id)),byOrder=new Map(),reviewByOrder=new Map();
 // A detail response must contain evidence only for the selected record.
 if(id&&[...reviews,...deliveries].some(r=>r.order_id!==id))throw Error('Order evidence identity did not match.');
 for(const entry of id?deliveries.sort(dateDescending):deliveries){if(ids.has(entry.order_id)){if(!byOrder.has(entry.order_id))byOrder.set(entry.order_id,[]);byOrder.get(entry.order_id).push(entry);}}
 for(const entry of reviews){if(ids.has(entry.order_id)){if(!reviewByOrder.has(entry.order_id))reviewByOrder.set(entry.order_id,[]);reviewByOrder.get(entry.order_id).push(entry);}}
 return rows.sort(dateDescending).map(row=>orderRecord(row,reviewByOrder.get(row.id)||[],byOrder.get(row.id)||[]));
}
