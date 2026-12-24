// OMNISCIENCE II. Reconciled observations and independent price simulations.
// All currency fields are GBP pence. All rates are integer basis points.
const integer=(n,lo=0,hi=100_000_000)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
const productKey=v=>typeof v==='string'&&v.trim()&&v.length<=200?v:null;
const keyOf=i=>[productKey(i?.productId),productKey(i?.sku)];
const channels=['WEBSITE','EBAY'];
const mean=(n,d)=>d?Number((BigInt(n)*2n+BigInt(d))/(2n*BigInt(d))):null;
const blank=()=>({orders:0,units:0,lines:0,covered:0,contribution:0,estimated:0,mixed:0,review:0,
  acquisition:0,costUnits:0,matchedSales:0,matchedUnits:0,refunded:0});
function observe(g,r,item,single) {
 g.orders++;
 g.units+=item.quantity;
 g.lines+=item.lineTotal;
 if(!single){g.mixed++;return;}
 if(r.refund>0)g.refunded++;
 if(['hold','provisional'].includes(r.advertisingEvidence?.calculationPolicy)){g.review++;return;}
 if(r.kind==='estimated'||r.estimatedCost===true){g.estimated++;return;}
 if(r.kind!=='complete'||!integer(r.contribution,-1e12,1e12)){g.review++;return;}
 g.covered++;
 g.contribution+=r.contribution;
 // Refunds affect realised contribution. Never use them for a new sale's price/cost.
 if(r.refund===0){
  if(integer(r.acquisition,0,1e12)){g.acquisition+=r.acquisition;g.costUnits+=item.quantity;}
  g.matchedUnits+=item.quantity;g.matchedSales+=item.lineTotal;
 }
}
export function summariseSales(records){
 const result={products:[],outside:0,excluded:0,unidentified:0};
 const seen=new Set(),groups=new Map();
 if(!Array.isArray(records)||records.length>500)return null;
 for(const r of records){
  if(!r||!productKey(r.orderId)||seen.has(r.orderId))return null;
  seen.add(r.orderId);
  if(r.archived!==false||r.classifiedTest!==false){result.excluded++;continue;}
  if(!channels.includes(r.channel)||r.currency!=='GBP'){result.outside++;continue;}
  if(!Array.isArray(r.items)||!r.items.length||r.items.length>100){result.unidentified++;continue;}
  const byKey=new Map();
  for(const item of r.items){
   const [id,sku]=keyOf(item);
   if((!id&&!sku)||!integer(item.quantity,1,1e6)||!integer(item.lineTotal,0,1e12)){
    result.unidentified++;continue;
   }
   const identity=JSON.stringify([id,sku]);
   const part=byKey.get(identity)??{id,sku,quantity:0,lineTotal:0};
   part.quantity+=item.quantity;part.lineTotal+=item.lineTotal;byKey.set(identity,part);
  }
  for(const [identity,item] of byKey){
   const product=groups.get(identity)??{id:item.id,sku:item.sku,title:item.sku||item.id,WEBSITE:blank(),EBAY:blank()};
   const g=product[r.channel];
   observe(g,r,item,r.items.length===1);
   if(!Number.isSafeInteger(g.lines))return null;
   groups.set(identity,product);
  }
 }
 const labels=new Map();
 for(const p of groups.values())labels.set(p.title,(labels.get(p.title)||0)+1);
 for(const p of groups.values()){
  if(labels.get(p.title)>1)p.title+=' · '+(p.id||'No product ID');
  const a=p.WEBSITE,b=p.EBAY;
  for(const g of [a,b])g.average=mean(g.matchedSales,g.matchedUnits);
  p.averageCost=mean(a.acquisition+b.acquisition,a.costUnits+b.costUnits);
  result.products.push(p);
 }
 result.products.sort((a,b)=>b.EBAY.units+b.WEBSITE.units-a.EBAY.units-a.WEBSITE.units||a.title.localeCompare(b.title));
 return result;
}
export function underTarget(summary,target){
 requireValue(integer(target),'Enter a valid contribution target.');
 const review=[];
 for(const [index,product] of summary.products.entries())for(const channel of channels){
  const g=product[channel];
  if(g.covered&&g.contribution<target*g.covered){
   review.push({index,channel,title:product.title,covered:g.covered,orders:g.orders,contribution:g.contribution,
    shortfall:target*g.covered-g.contribution});
  }
 }
 return review.sort((a,b)=>b.shortfall-a.shortfall);
}

export function pennies(raw){
 const value=String(raw).trim();
 requireValue(/^(?:\d{1,7}(?:\.\d{1,2})?|\.\d{1,2})$/.test(value),'Use up to two decimal places.');
 const [pounds,pence='']=value.split('.');
 const n=Number(pounds||0)*100+Number(pence.padEnd(2,'0'));
 requireValue(integer(n),'Use a value between £0 and £1,000,000.');
 return n;
}

const unit=10000n,maxPrice=100_000_000;
const ceil=(n,d)=>n<=0n?0n:(n+d-1n)/d;
const ratio=(gross,bps)=>Number(ceil(BigInt(gross)*BigInt(bps),unit));
const goods=(price,count,discount)=>{
 const listed=price*count;
 // Match the single eligible line promotion: nearest penny, one penny retained per unit.
 return Math.max(count,listed-Number((BigInt(listed)*BigInt(discount)+5000n)/unit));
};
function validate(s){
 for(const key of ['cost','packaging','other','postage','buyerPostage','fixed','target','overhead']){
  requireValue(integer(s[key]),'Enter each cost in GBP. Enter 0 only for a known zero.');
 }
 requireValue(integer(s.price,1),'Enter a positive item price.');
 requireValue(s.threshold===null||integer(s.threshold),'Enter a free delivery threshold or leave blank.');
 requireValue(integer(s.quantity,1,99)&&integer(s.volume,1,100000),'Use 1–99 items and 1–100,000 orders.');
 for(const key of ['fee','ad','margin','discount'])requireValue(integer(s[key],0,9999),'Use percentages below 100%.');
 requireValue(s.fee+s.ad<10000,'Combined fees must be below 100%.');
}
const burden=(s,n)=>s.cost*n+s.packaging+s.postage+s.other+s.fixed;
function evaluate(s,price=s.price,n=s.quantity,discount=s.discount,threshold=s.threshold){
 const subtotal=goods(price,n,discount);
 const free=threshold!==null&&subtotal>=threshold;
 const delivery=free?0:s.buyerPostage,gross=subtotal+delivery;
 const fees=ratio(gross,s.fee+s.ad);
 const contribution=gross-burden(s,n)-fees;
 const minimum=Math.max(s.target,ratio(gross,s.margin));
 const affordable=Number((BigInt(gross-burden(s,n)-minimum)*unit)/BigInt(gross))-s.fee;
 const maxAd=gross-burden(s,n)<minimum||affordable<0?null:Math.min(9999-s.fee,affordable);
 return {subtotal,delivery,gross,free,contribution,minimum,met:contribution>=minimum,
  discount:price*n-subtotal,fees:fees+s.fixed,maxAd};
}
// Floors must be solved on EACH side of the shipping threshold. A one-penny
// increase can remove the buyer's postage payment, reducing contribution.
function floorFor(s,delivery,low,high){
 const n=s.quantity,retained=unit-BigInt(s.fee+s.ad),rate=BigInt(s.margin);
 const burdenPence=BigInt(burden(s,n));
 const target=BigInt(s.target);
 if(low>high||rate>retained||(rate===retained&&burdenPence>0n))return null;
 let gross=ceil((burdenPence+target)*unit,retained);
 if(rate<retained){
  const marginFloor=ceil(burdenPence*unit,retained-rate);
  if(marginFloor>gross)gross=marginFloor;
 }
 const divisor=BigInt(n)*BigInt(10000-s.discount);
 // With a 1bp gap or more, 10,000 additional gross pence guarantee
 // that separate margin rounding is covered. Equal rates require exact
 // divisibility and repeat every 10,000 consecutive gross pence.
 const exact=rate===retained;
 const first=Number(gross);
 if(!Number.isSafeInteger(first)||first>high+delivery)return null;
 // For equal rates the search may skip compliant totals when qty > 1.
 // The price grid cycles after 10,000²/gcd(n*(10000-discount),10,000²).
 if(exact) return exactFloor(s,low,high,delivery,first);
 for(let pass=0;pass<=10000;pass++){
  const due=Math.max(low,Number(gross)-delivery);
  if(due>high)return null;
  // Invert floor((unit-discount)*listed/10000 + .4999) including the per-unit cap.
  const price=due<=n?1:Number(ceil(BigInt(due)*unit-4999n,divisor));
  if(price>maxPrice)return null;
  const at=evaluate(s,price);
  if(at.subtotal>high||at.subtotal<low)return null;
  if(at.met)return price;
  gross=ceil((burdenPence+BigInt(at.minimum))*unit,retained);
 }
 throw Error('Unable to resolve penny rounding.');
}
function exactFloor(s,low,high,delivery,first){
 // Equal fee headroom and requested margin with zero physical costs.
 // At exact divisibility no rounding residue is left over.
 let a=10000,b=s.margin;
 while(b)[a,b]=[b,a%b];
 const step=10000/a;
 const n=s.quantity,scale=n*(10000-s.discount);
 let due=Math.ceil(Math.max(low+delivery,first)/step)*step-delivery;
 // Enumerate *unit-price residues*, not a scan to £1M.
 let best=null;
 for(let residue=1;residue<=10000;residue++){
  const base=Math.floor((residue*scale+4999)/10000)+delivery;
  const need=Math.max(0,Math.ceil((due+delivery-base)/scale));
  const k=solveCycle(scale,step,base,need);
  if(k===null)continue;
  const price=residue+10000*k;
  if(price>maxPrice||best!==null&&price>=best)continue;
  const at=evaluate(s,price);
  if(at.subtotal>=low&&at.subtotal<=high&&at.met)best=price;
 }
 if(n>=low&&n<=high&&evaluate(s,1).met)return 1;
 return best;
}
function solveCycle(scale,step,base,lower){
 let a=scale,b=step,x=1,y=0;
 while(b){
  const t=Math.floor(a/b);
  [a,b]=[b,a%b];[x,y]=[y,x-t*y];
 }
 if(base%a)return null;
 const m=step/a;
 const k=(((-base/a*x)%m)+m)%m;
 return k+Math.max(0,Math.ceil((lower-k)/m))*m;
}
function floors(s){
 const cap=maxPrice*s.quantity;
 const paid=s.threshold===0?null:floorFor(s,s.buyerPostage,s.quantity,s.threshold===null?cap:s.threshold-1);
 const free=s.threshold===null?null:floorFor(s,0,Math.max(s.quantity,s.threshold),cap);
 const price=paid===null?free:free===null?paid:Math.min(paid,free);
 return {price,paid,free};
}
export function scenario(s){
 validate(s);
 const now=evaluate(s);
 const candidates=Array.from({length:99},(_,i)=>evaluate(s,s.price,i+1,s.discount,0));
 const lastMiss=candidates.reduce((n,o)=>o.met?n:o.subtotal,0);
 const viable=candidates.findIndex(o=>o.subtotal>lastMiss);
 const threshold=viable<0?null:{units:viable+1,spend:candidates[viable].subtotal};
 const volume=[...new Set([10,50,100,s.volume])].sort((a,b)=>a-b).map(orders=>{
  const contribution=now.contribution*orders;
  const after=contribution-s.overhead;
  requireValue(Number.isSafeInteger(after),'Reduce the volume or price for this projection.');
  return {orders,contribution,after};
 });
 const minimum=floors(s);
 return {now,volume,minimum,threshold,breakEven:floors({...s,margin:0,target:0}).price,
  overheadOrders:now.contribution<=0?null:Math.ceil(s.overhead/now.contribution),
  withoutPromo:evaluate(s,s.price,s.quantity,0),
  withWelcome:evaluate(s,s.price,s.quantity,1000),
  alwaysPaid:evaluate(s,s.price,s.quantity,s.discount,null),
  alwaysFree:candidates[s.quantity-1]};
}
