// Browser-only fixtures for the protected build. Every request is intercepted by
// the local UNITY fixture, including routes that this suite does not override.
const {launch,page}=require('../unity/fixture.cjs');
const items=[
 {id:'item-a',product:'component',sku:'cde-022',quantity:2},
 {id:'item-b',product:'component',sku:'bleed-duncan',quantity:1}
];
const rates=[
 {id:'standard',name:'Standard delivery',description:'Royal Mail standard service',dispatchDays:2,deliveryDays:3,price:165},
 {id:'tracked',name:'Tracked delivery',description:'Royal Mail tracked service',dispatchDays:2,deliveryDays:2,price:365}
];
async function open(b,w,path,{mode='calm',root='static',saved=items,payment='paid',height=850}={}){
 const ctx=await page(b,w,mode,'/404.html',height,root);
 const {p}=ctx;
 const actions=[];let attempts=0;
 if(mode==='member')await p.route('**/account/client.mjs*',r=>r.fulfill({
  contentType:'application/javascript',
  body:"export const customerAuth={getSession:async()=>({data:{session:{access_token:'fixture'}}}),getUser:async()=>({data:{user:{email:'player@example.test',email_confirmed_at:'2026-10-01'}}}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}};"
 }));
 if(saved)await p.evaluate(items=>localStorage.setItem('apparition.basket.v1',JSON.stringify({version:1,items})),saved);
 await p.route('**/functions/v1/**',r=>{
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
  const request=r.request(),url=new URL(request.url());
  const send=(json,status=200)=>r.fulfill({json,headers,status});
  if(request.method()==='OPTIONS')return send({});
  if(mode==='member'&&url.pathname.endsWith('/my-orders')){
   const order={reference:'AI-001042',paymentStatus:'paid',createdAt:'2026-12-14',confirmedAt:'2026-12-14',
    status:'in_production',totalPence:1462,pricing:{subtotal:1297,delivery:165,total:1462},
    items:[{name:'CDE 225P · 0.022µF',quantity:2,unitPrice:399,lineTotal:798},{name:'Duncan-style treble bleed',quantity:1,unitPrice:499,lineTotal:499}]};
   return send(url.searchParams.has('reference')?{order}:{orders:[order]});
  }
  if(url.pathname.endsWith('/checkout-status'))return send({reference:'AI-001042',paymentStatus:payment},payment==='error'?503:200);
  if(!url.pathname.endsWith('/create-checkout'))return r.fallback();
  const data=request.postDataJSON();
  actions.push(data);
  if(data.action!=='quote')return send({message:'Test checkout stopped before payment'},409);
  if(mode==='retry'&&!attempts++)return send({message:'Delivery estimate unavailable'},503);
  const lines=data.items.map(item=>{
   const cap=item.sku==='cde-022',unitMinor=cap?399:499,quantity=item.quantity;
   return {name:cap?'CDE 225P · 0.022µF':'Duncan-style treble bleed',quantity,unitMinor,lineMinor:unitMinor*quantity};
  });
  const subtotalMinor=lines.reduce((n,l)=>n+l.lineMinor,0);
  return send({quoteId:'c'.repeat(64),subtotalMinor,originalMinor:subtotalMinor+(data.code?100:0),discountMinor:data.code?100:0,lines,delivery:mode==='free'?[{...rates[0],price:0}]:rates});
 });
 await p.goto('https://fixture.test'+path,{waitUntil:'domcontentloaded'});
 return {...ctx,actions};
}
module.exports={open,launch};
