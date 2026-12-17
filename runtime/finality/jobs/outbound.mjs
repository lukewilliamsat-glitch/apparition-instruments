import {SaxesParser} from './saxes-local.mjs';
import {dispatchPlan} from './outbound-plan.mjs';
const ns='urn:ebay:apis:eBLBaseComponents',endpoint='https://api.ebay.com/ws/api.dll';
const requireValue=(ok)=>{if(!ok)throw Error('Provider evidence unavailable');};
const whole=x=>Number.isSafeInteger(x)&&x>=0;
const fits=o=>/^\d{10,20}$/.test(o.listing)&&/^[A-Za-z0-9_.-]{1,80}$/.test(o.sku);
const one=(obj,name)=>{const s=obj?.[name];requireValue(s?.length===1);return s[0];};
function xmlItem(xml){
 const p=new SaxesParser({xmlns:true}),stack=[],root=Object.create(null);
 const invalid=()=>{throw Error('Unverified listing')};
 p.on('doctype',invalid);p.on('error',invalid);
 p.on('opentag',t=>{
  if(t.uri!==ns||stack.length>24)invalid();
  const parent=stack.at(-1)||root,node=Object.create(null);
  (parent[t.local]??=[]).push(node);stack.push(node);
 });
 const add=s=>{if(stack.length){const node=stack.at(-1);node.text=(node.text||'')+s;}};
 p.on('text',add);p.on('cdata',add);p.on('closetag',()=>stack.pop());p.write(xml).close();
 const doc=one(root,'GetItemResponse');
 requireValue(one(doc,'Ack').text==='Success'&&!doc.Errors);
 return one(doc,'Item');
}
export function quantity(xml,o,seller){
 const item=xmlItem(xml);
 requireValue(fits(o)&&seller&&one(item,'ItemID').text===o.listing&&one(one(item,'Seller'),'UserID').text===seller&&
 one(item,'ListingType').text==='FixedPriceItem'&&one(item,'Site').text==='UK'&&one(one(item,'SellingStatus'),'ListingStatus').text==='Active');
 const variants=item.Variations?one(item,'Variations').Variation:null;
 requireValue(!!o.variation===!!variants);
 const rows=(variants||[item]).filter(v=>one(v,'SKU').text===o.sku);
 requireValue(rows.length===1);
 const row=rows[0],total=one(row,'Quantity').text,sold=one(one(row,'SellingStatus'),'QuantitySold').text;
 requireValue(/^\d{1,9}$/.test(total)&&/^\d{1,9}$/.test(sold)&&+total>=+sold);
 return {available:+total-Number(sold),sold:+sold};
}
async function trading(fetcher,access,call,fields){
 const response=await fetcher(endpoint,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5500),
  headers:{'Content-Type':'text/xml; charset=utf-8','X-EBAY-API-CALL-NAME':call,'X-EBAY-API-SITEID':'3','X-EBAY-API-COMPATIBILITY-LEVEL':'1489','X-EBAY-API-IAF-TOKEN':access},
  body:'<'+call+'Request xmlns="'+ns+'">'+fields+'</'+call+'Request>'});
 if(call!=='GetItem'||response.status!==200){await response.body?.cancel();requireValue(response.ok);return;}
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let xml='',size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;requireValue(size<=900000);xml+=decoder.decode(value,{stream:true});}return xml+decoder.decode();}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
}
const readItem=(f,t,o)=>{requireValue(fits(o));return trading(f,t,'GetItem','<ItemID>'+o.listing+'</ItemID><DetailLevel>ReturnAll</DetailLevel>');};
export async function mirror({rows,rpc,access,fetcher,seller,unlinked}){
 const report={examined:rows.length,confirmed:0,held:0},changes=[],listingReads=new Map();
 requireValue(rows.length>0&&rows.length<=40);
 for(const o of rows){
  requireValue(fits(o)&&whole(o.quantity)&&[1,2].includes(o.units));
  if(!listingReads.has(o.listing))listingReads.set(o.listing,readItem(fetcher,access,o));
  let before;
  const xml=await listingReads.get(o.listing);
  try{before=quantity(xml,o,seller);}catch{report.held++;continue;}
  if(o.pending){
   if(o.attemptQuantity===before.available&&await rpc('confirm',{key:o.key,id:o.pending,receipt:String(before.available)}))report.confirmed++;
   else report.held++;
   continue;
  }
  if(before.available===o.quantity)continue;
  if(!o.quantity||o.quantity>999999||unlinked.has(o.target)){report.held++;continue;}
  changes.push({o,before});
 }
 // Apply reductions before increases. Each listing/SKU is a view onto the same pool.
 changes.sort((a,b)=>Number(a.o.quantity>a.before.available)-Number(b.o.quantity>b.before.available));
 for(const {o,before} of changes.slice(0,3)){
  const check=quantity(await readItem(fetcher,access,o),o,seller);
  if(check.available!==before.available||check.sold!==before.sold){report.held++;continue;}
  const id=await rpc('attempt',o);if(!id){report.held++;continue;}
  const fields='<InventoryStatus><ItemID>'+o.listing+'</ItemID><SKU>'+o.sku+'</SKU><Quantity>'+o.quantity+'</Quantity></InventoryStatus>';
  try{await trading(fetcher,access,'ReviseInventoryStatus',fields);}catch{}
  const after=quantity(await readItem(fetcher,access,o),o,seller);
  if(after.available===o.quantity&&await rpc('confirm',{id,key:o.key,receipt:String(after.available)}))report.confirmed++;
  else report.held++;
 }
 report.held+=Math.max(0,changes.length-3);
 return report;
}
export function unimported(raw,locals,rows){
 const linked=new Set(locals.map(x=>x.external_reference?.toLowerCase())),blocked=new Set();
 for(const o of raw){
  if([o.orderId,o.legacyOrderId].some(x=>x&&linked.has(x.toLowerCase()))||o.cancelStatus?.cancelState==='CANCELED')continue;
  requireValue(Array.isArray(o.lineItems)&&o.lineItems.length);
  for(const line of o.lineItems){
   requireValue(line.legacyItemId);
   const local=rows.filter(x=>x.listing===line.legacyItemId),exact=local.filter(x=>x.sku===line.sku);
   for(const x of exact.length===1?exact:local)blocked.add(x.target);
  }
 }
 return blocked;
}
export async function dispatch({rows,rpc,access,fetcher,read,clock}){
 const report={examined:0,held:0,confirmed:0};
 for(const local of rows.slice(0,3)){
  report.examined++;
  if(!/^\d{2}-\d{5}-\d{5}$/.test(local.ref)){report.held++;continue;}
  const path='/sell/fulfillment/v1/order/'+local.ref,route=path+'/shipping_fulfillment';
  const observe=async()=>{
   const instant=clock(),observedAt=new Date(instant).toISOString();
   const [o,f]=await Promise.all([read(path),read(route)]);
   requireValue(o?.orderId===local.ref&&Array.isArray(o.lineItems)&&Array.isArray(f?.fulfillments)&&!f.next&&
    (f.total==null||f.total===f.fulfillments.length));
   return dispatchPlan({local:{...local,payment:'paid',refund:0,archived:false,privacyClear:true,packed:true,shipmentConfirmed:true},
    order:{ref:o.orderId,sellerVerified:true,observedAt,payment:o.orderPaymentStatus,
     cancellation:o.cancelStatus?.cancelRequests?.length?'REVIEW':o.cancelStatus?.cancelState,
     fulfillment:o.orderFulfillmentStatus,refunded:!o.paymentSummary||!Array.isArray(o.paymentSummary.refunds??[])||(o.paymentSummary.refunds?.length??0)>0,
     lines:o.lineItems.map(v=>({...v,status:v.lineItemFulfillmentStatus}))},
    fulfillments:{complete:true,observedAt,rows:f.fulfillments.map(v=>({id:v.shippedDate&&Number.isFinite(Date.parse(v.shippedDate))?v.fulfillmentId:null,carrier:v.shippingCarrierCode,tracking:v.trackingNumber,lines:v.lineItems}))},now:clock()});
  };
  let p=await observe(),id=local.pending;
  if(p.status==='planned'&&!id){
   const next=await observe();
   if(next.status!=='planned'||JSON.stringify(next.payload)!==JSON.stringify(p.payload)){report.held++;continue;}
   id=await rpc('attempt',{key:local.key,revision:local.revision});if(!id){report.held++;continue;}
   try{
    const r=await fetcher('https://api.ebay.com'+route,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(6500),
     headers:{Authorization:'Bearer '+access,'Content-Type':'application/json','X-EBAY-C-MARKETPLACE-ID':'EBAY_GB'},body:JSON.stringify(p.payload)});
    await r.body?.cancel();
   }catch{}
   p=await observe();
  }
  if(p.status==='already-confirmed'&&(!id||await rpc('confirm',{key:local.key,revision:local.revision,id,receipt:p.receiptId})))report.confirmed++;
  else report.held++;
 }
 return report;
}
