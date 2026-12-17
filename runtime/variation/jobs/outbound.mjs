import {SaxesParser} from './saxes-local.mjs';
import {dispatchPlan} from './outbound-plan.mjs';
const ns='urn:ebay:apis:eBLBaseComponents',endpoint='https://api.ebay.com/ws/api.dll';
const requireValue=(ok)=>{if(!ok)throw Error('Provider evidence unavailable');};
const whole=x=>Number.isSafeInteger(x)&&x>=0;
const fits=o=>/^\d{10,20}$/.test(o.listing)&&/^[A-Za-z0-9_.-]{1,80}$/.test(o.sku);
const one=(obj,name)=>{const s=obj?.[name];requireValue(s?.length===1);return s[0];};
const evidence=(ok,reason)=>{if(!ok)throw Error(reason);};
const optional=(o,k)=>o?.[k]?.length===1?o[k][0].text:undefined;
function xmlItem(xml,write=false){
 const p=new SaxesParser({xmlns:true}),stack=[],root=Object.create(null);
 const invalid=()=>{throw Error('xml')};
 p.on('doctype',invalid);p.on('error',invalid);
 p.on('opentag',t=>{
  if(stack.length>40)invalid();
  // Ignore foreign-namespace extension subtrees, never interpret them as evidence.
  if(t.uri!==ns||(stack.length&&stack.at(-1)===null)){stack.push(null);return;}
  const parent=stack.at(-1)||root,node=Object.create(null);
  if(t.local==='StartPrice')node.currency=t.attributes?.currencyID?.value;
  (parent[t.local]??=[]).push(node);stack.push(node);
 });
 const add=s=>{const node=stack.at(-1);if(node)node.text=(node.text||'')+s;};
 p.on('text',add);p.on('cdata',add);p.on('closetag',()=>stack.pop());
 try{p.write(xml).close();}catch{throw Error('xml');}
 const body=write==='ReviseFixedPriceItem'?root.ReviseFixedPriceItemResponse:write?root.ReviseInventoryStatusResponse:root.GetItemResponse;
 const doc=body?.length===1?body[0]:null;
 const ack=optional(doc,'Ack');
 if(!(doc&&(ack==='Success'||ack==='Warning')&&(doc.Errors??[]).every(e=>optional(e,'SeverityCode')==='Warning'))){const codes=(doc?.Errors??[]).filter(e=>optional(e,'SeverityCode')!=='Warning').map(e=>optional(e,'ErrorCode')).filter(c=>/^\d{1,9}$/.test(c));throw Error(codes.length?'ack-'+codes[0]:'ack');}
 if(write)return doc;
 evidence(doc.Item?.length===1,'item');
 return doc.Item[0];
}
export function quantity(xml,o,seller){
 const item=xmlItem(xml),identity=typeof seller==='string'?{username:seller}:seller;
 const s=item.Seller?.length===1?item.Seller[0]:null;
 const username=optional(s,'UserID'),uid=optional(s,'UserID')||optional(s,'UserIDChanged');
 evidence(fits(o)&&optional(item,'ItemID')===o.listing,'listing');
 evidence(!!identity&&((identity.username&&username?.toLowerCase()===identity.username.toLowerCase())||
  (identity.userId&&(uid===identity.userId||optional(s,'ImmutableUserID')===identity.userId))),'seller');
 evidence(optional(item,'ListingType')==='FixedPriceItem'&&optional(item,'Site')==='UK','marketplace');
 evidence(optional(item.SellingStatus?.[0],'ListingStatus')==='Active','inactive');
 const variants=item.Variations?item.Variations.length===1?item.Variations[0].Variation:null:null;
 evidence(!item.Variations||Array.isArray(variants)&&variants.length>0,'variation');
 // A listing can contain other variations. Only the exact mapped SKU is usable.
 const rows=(variants||[item]).filter(v=>optional(v,'SKU')===o.sku);
 evidence(rows.length===1,'sku');
 const row=rows[0],total=optional(row,'Quantity'),sold=optional(row.SellingStatus?.[0],'QuantitySold');
 evidence(/^\d{1,9}$/.test(total)&&/^\d{1,9}$/.test(sold)&&+total>=+sold,'quantity');
 return {available:+total-Number(sold),sold:+sold};
}
async function trading(fetcher,access,call,fields){
 const response=await fetcher(endpoint,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5500),
  headers:{'Content-Type':'text/xml; charset=utf-8','X-EBAY-API-CALL-NAME':call,'X-EBAY-API-SITEID':'3','X-EBAY-API-COMPATIBILITY-LEVEL':'1489','X-EBAY-API-IAF-TOKEN':access},
  body:'<?xml version="1.0" encoding="utf-8"?><'+call+'Request xmlns="'+ns+'">'+fields+'</'+call+'Request>'});
 if(response.status!==200){await response.body?.cancel();requireValue(response.ok);return;}
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let xml='',size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;requireValue(size<=900000);xml+=decoder.decode(value,{stream:true});}return xml+decoder.decode();}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
}
const readItem=(f,t,o)=>{requireValue(fits(o));return trading(f,t,'GetItem','<DetailLevel>ReturnAll</DetailLevel><ItemID>'+o.listing+'</ItemID>');};
// Read-only discovery for the owner's second CDE 0.022 listing. Never derive a mapping from the suffix alone.
export function observations(xml,listing,seller){
 const item=xmlItem(xml),rows=item.Variations?.[0]?.Variation||[item];
 if(!rows.length||rows.length>10)throw Error('variation');
 return rows.map(row=>{
  const sku=optional(row,'SKU'),q=quantity(xml,{listing,sku},seller);
  const labels=(row.VariationSpecifics?.[0]?.NameValueList||[]).flatMap(x=>(x.Value||[]).map(v=>v.text)).join(' / ').slice(0,100);
  return {listing,sku,labels,available:q.available};
 });
}
// eBay rejected the ordinary ItemID + SKU request for this one variation
// with 21916735. An authority-bound flag is required as well as exact identity.
const escapeXML=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function variationDetails(xml,o,seller){
 const item=xmlItem(xml);
 evidence(o.listing==='128238107353'&&o.sku==='AI-CAP-CDE-225P-223J-200V-S01'&&o.target==='cde-022'&&o.units===1
  &&o.variation==='Single Capacitor'&&optional(item,'Currency')==='GBP','variation');
 const rows=one(item,'Variations').Variation;
 evidence(rows?.length===2,'variation');
 const pair='AI-CAP-CDE-225P-223J-M02';
 const specs=rows.map(v=>{
  const sku=optional(v,'SKU'),price=one(v,'StartPrice');
  const nv=one(one(v,'VariationSpecifics'),'NameValueList');
  const name=optional(nv,'Name'),value=optional(nv,'Value');
  evidence((sku===o.sku||sku===pair)&&name?.length>0&&name.length<=65&&name===name.trim()&&
    value===(sku===o.sku?o.variation:'Precision Matched Pair (2pcs)'),'variation');
  evidence(price.currency==='GBP'&&/^\d{1,7}(?:\.\d{1,2})?$/.test(price.text)&&Number(price.text)>0,'variation');
  // Do not re-submit a promotional or ambiguous price.
  const status=one(v,'SellingStatus');
  evidence(!status.PromotionalSaleDetails&&!v.DiscountPriceInfo&&!item.SellingStatus?.[0]?.PromotionalSaleDetails,'variation');
  const q=quantity(xml,{listing:o.listing,sku},seller);
  return {sku,name,value,price:price.text,sold:q.sold,otherAvailable:sku===pair?q.available:null};
 }).sort((a,b)=>a.sku.localeCompare(b.sku));
 evidence(specs[0].sku!==specs[1].sku&&specs[0].name===specs[1].name,'variation');
 const {name,value,price}=specs.find(s=>s.sku===o.sku);
 return {fingerprint:JSON.stringify([optional(item,'SKU'),specs]),
  fields:'<Item><ItemID>'+o.listing+'</ItemID><Variations><Variation><SKU>'+o.sku+'</SKU>'+
   '<StartPrice currencyID="GBP">'+price+'</StartPrice><Quantity>'+o.quantity+'</Quantity>'+
   '<VariationSpecifics><NameValueList><Name>'+escapeXML(name)+'</Name><Value>'+escapeXML(value)+
   '</Value></NameValueList></VariationSpecifics></Variation></Variations></Item>'};
}
export async function mirror({rows,rpc,access,fetcher,seller,unlinked}){
 const report={examined:rows.length,confirmed:0,held:0,aligned:0,reasons:{}},changes=[],listingReads=new Map();
 const reasonCodes=new Set(['xml','ack','item','listing','seller','marketplace','inactive','variation','sku','quantity','transport','pending','zero','unimported','changed','claim','readback','batch']);
 const hold=reason=>{report.held++;const code=reasonCodes.has(reason)||/^ack-\d{1,9}$/.test(reason)?reason:'transport';report.reasons[code]=(report.reasons[code]||0)+1;};
 requireValue(rows.length>0&&rows.length<=40);
 report.readings=[];
 for(const o of rows){
  requireValue(fits(o)&&whole(o.quantity)&&[1,2].includes(o.units));
  if(!listingReads.has(o.listing))listingReads.set(o.listing,readItem(fetcher,access,o));
  let before;
  try{before=quantity(await listingReads.get(o.listing),o,seller);}catch(e){hold(e?.message);continue;}
  report.readings.push({key:o.key,available:before.available,expected:o.quantity});
  if(o.pending){
   if(o.attemptQuantity===before.available){
    if(await rpc('confirm',{key:o.key,id:o.pending,receipt:String(before.available)}))report.confirmed++;
    else hold('pending');
    continue;
   }
   // Only a positive, unchanged absolute target may be recovered. The database
   // rechecks the lease, revision, two prior readings and one-time claim.
   if(o.canRecover!==true||!o.revision||o.priorRevision!==o.revision||o.quantity!==o.attemptQuantity){
    hold('pending');continue;
   }
  }
  if(before.available===o.quantity){report.aligned++;continue;}
  if(!o.quantity||o.quantity>999999||(o.pools||[o.target]).some(x=>unlinked.has(x))){hold(!o.quantity?'zero':(o.pools||[o.target]).some(x=>unlinked.has(x))?'unimported':'quantity');continue;}
  let detail;
  if(o.variantRoute){
   try{detail=variationDetails(await listingReads.get(o.listing),o,seller);}catch{hold('variation');continue;}
  }
  changes.push({o,before,detail});
 }
 // Apply reductions before increases. Each listing/SKU is a view onto the same pool.
 const count=new Map();
 for(const {o} of changes)count.set(o.target,(count.get(o.target)||0)+1);
 changes.sort((a,b)=>Number(a.o.quantity>a.before.available)-Number(b.o.quantity>b.before.available)||
   count.get(b.o.target)-count.get(a.o.target)||a.o.target.localeCompare(b.o.target));
 for(const {o,before,detail} of changes.slice(0,3)){
  let check,proof;
  try{
   const fresh=await readItem(fetcher,access,o);
   check=quantity(fresh,o,seller);
   if(detail)proof=variationDetails(fresh,o,seller);
  }catch(e){hold(detail?'variation':e?.message);continue;}
  if(detail&&detail.fingerprint!==proof.fingerprint){hold('changed');continue;}
  if(check.available!==before.available||check.sold!==before.sold){hold('changed');continue;}
  const claim=detail?{...o,variantRead:'verified'}:o;
  const id=o.pending?await rpc('recover',{...claim,observedAvailable:check.available}):await rpc('attempt',claim);if(!id){hold('claim');continue;}
  const fields='<InventoryStatus><ItemID>'+o.listing+'</ItemID><Quantity>'+o.quantity+'</Quantity><SKU>'+o.sku+'</SKU></InventoryStatus>';
  let failure='readback';
  const call=detail?'ReviseFixedPriceItem':'ReviseInventoryStatus';
  try{xmlItem(await trading(fetcher,access,call,proof?.fields??fields),call);}
  catch(e){failure=e?.message||'transport';}
  // An HTTP success, warning or lost acknowledgement never substitutes for GetItem.
  let after;
  try{
   const live=await readItem(fetcher,access,o);
   after=quantity(live,o,seller);
   if(detail&&detail.fingerprint!==variationDetails(live,o,seller).fingerprint){hold('changed');continue;}
  }catch(e){hold(e?.message);continue;}
  report.readings.find(x=>x.key===o.key).available=after.available;
  if(after.available===o.quantity&&await rpc('confirm',{id,key:o.key,receipt:String(after.available)}))report.confirmed++;
  else hold(failure);
 }
 for(let i=3;i<changes.length;i++)hold('batch');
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
   for(const x of exact.length===1?exact:local)for(const pool of x.pools||[x.target])blocked.add(pool);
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
