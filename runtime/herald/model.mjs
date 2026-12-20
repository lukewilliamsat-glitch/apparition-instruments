import {commercialSummary,periodRows} from '../omniscience/commercial-summary.mjs';
import {londonDay,validBusinessDate} from '../orders/commercial-date.mjs?build=sentinel77a-c1';
export const host='https://apparitioninstruments.co.uk';
export const integer=Number.isSafeInteger;
export const pos=n=>integer(n)&&n>=0&&n<=1e11;
export const need=(ok,msg)=>{if(!ok)throw Error(msg)};
export const day=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
export const recent=(n=30,today=londonDay())=>({from:day(today,-n),to:day(today,-1)});
export const days=r=>(Date.parse(r.to)-Date.parse(r.from))/86400000+1;
export const earlier=r=>({from:day(r.from,-days(r)),to:day(r.from,-1)});
export const within=(d,r)=>d>=r.from&&d<=r.to;
export const sum=(arr,get)=>arr.reduce((n,r)=>n+get(r),0);
export const ratio=(a,b)=>b>0?a/b:null;
const text=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
export function sales(payload,r){
 need(payload?.version===1&&/^[a-f0-9]{64}$/.test(payload.scopeRevision)&&Array.isArray(payload.records)&&payload.records.length<=500&&periodRows(payload.records,r),'Invalid period evidence.');
 const all=payload.records.filter(x=>!x.classifiedTest&&!x.archived);
 need(all.every(x=>pos(x.total)&&pos(x.refund)&&validBusinessDate(x.day)),'Invalid amounts.');
 const rows=all.filter(x=>x.currency==='GBP'),group=channel=>rows.filter(x=>x.channel===channel);
 const verified=x=>x.kind==='complete'&&integer(x.contribution)&&Math.abs(x.contribution)<=1e11;
 const total=lines=>({n:lines.length,net:sum(lines,x=>x.total-x.refund),covered:lines.filter(verified).length,contribution:sum(lines.filter(verified),x=>x.contribution)});
 const commercial=commercialSummary(rows,r);
 const ad=group('EBAY').filter(x=>x.advertisingEvidence?.observedPair===true&&x.advertisingEvidence.calculationPolicy!=='hold'&&integer(x.adMinor));
 const paired=ad.filter(x=>x.adMinor>0&&verified(x));
 const channels=Object.fromEntries(['WEBSITE','EBAY','DIRECT'].map(k=>[k,total(group(k))]));
 const daily=Array.from({length:days(r)},(_,i)=>{const date=day(r.from,i);return {date,...total(rows.filter(x=>x.day===date))}});
 return {...total(rows),channels,daily,products:commercial.products,excluded:payload.records.length-all.length,other:all.length-rows.length,
  ads:{...commercial.ads[0],paired:total(paired),cost:sum(paired,x=>x.adMinor)},missingLines:commercial.excludedLines};
}
export function catalogue(rows){
 need(Array.isArray(rows)&&rows.length<1000&&rows.every(x=>/^[a-z0-9-]{1,80}$/i.test(x.id)&&text(x.name,260)&&pos(x.stock)&&pos(x.sale_price)&&x.sale_price>0&&x.individually===true),'Catalogue unavailable.');
 need(new Set(rows.map(r=>r.id.toLowerCase())).size===rows.length,'Ambiguous catalogue.');
 return rows.map(x=>({id:x.id.toLowerCase(),sku:x.sku,name:x.product_content?.productTitle?.trim()||x.name,price:x.sale_price,stock:x.stock,path:'/products/'+x.id.toLowerCase()+'/'}));
}
export const channels={instagram:'Instagram',facebook:'Facebook',youtube:'YouTube',newsletter:'Newsletter',editorial:'Workshop article',ebay:'eBay listing'};
export const stages=['Idea','Draft','Review','Ready','Archived'];
export const urlOK=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&s.length<=600}catch{return false}};
export const pathOK=s=>typeof s==='string'&&/^\/(?:[a-z0-9-]+\/)*$/.test(s)&&s.length<=180&&!/^\/(account|admin|invoice|checkout\/success)\//.test(s);
export function validatePlan(p){
 need(text(p.title,110)&&Object.hasOwn(channels,p.channel)&&stages.includes(p.stage)&&validBusinessDate(p.date)&&pathOK(p.path)&&typeof p.notes==='string'&&p.notes.length<=3000&&text(p.id,80)&&/^[a-z0-9_-]{1,90}$/.test(p.code),'Check the title, date, destination and campaign code.');
 return p;
}
export function campaignURL(p){
 validatePlan(p);const url=new URL(p.path,host);url.search=new URLSearchParams({utm_source:p.channel,utm_medium:p.channel==='newsletter'?'email':p.channel==='editorial'?'referral':p.channel==='ebay'?'marketplace':'organic_social',utm_campaign:p.code});
 return url.href;
}
export function checkPeer(p){
 need(text(p.label,140)&&text(p.product,80)&&urlOK(p.url)&&pos(p.pence)&&p.pence>0&&pos(p.pack)&&p.pack>0&&p.pack<=1000&&validBusinessDate(p.date)&&p.date<=londonDay()&&text(p.note,300)&&text(p.id,80)&&typeof p.like==='boolean','Check the reference, date, price, quantity and HTTPS source.');
 return p;
}
export function planState(data){
 need(Array.isArray(data?.plans)&&Array.isArray(data.peers)&&data.plans.length<=160&&data.peers.length<=120,'Invalid planner or capacity reached.');
 data.plans.forEach(validatePlan);data.peers.forEach(checkPeer);
 for(const list of [data.plans,data.peers])need(new Set(list.map(x=>x.id)).size===list.length,'Duplicate records.');
 need(new Set(data.plans.map(x=>x.code)).size===data.plans.length,'Use a different campaign code.');
 return data;
}
// Provider snapshots are aggregate only. Coverage is explicit, never inferred from the first or last hit.
export function snapshot(data){
 const r=data?.range;
 need(validBusinessDate(r?.from)&&validBusinessDate(r?.to)&&r.to<londonDay()&&days(r)>0&&days(r)<=366&&Array.isArray(data.rows)&&data.rows.length<=5000,'Check the completed dates and row limit.');
 const keys=new Set();
 for(const x of data.rows){
  need(within(x.date,r)&&validBusinessDate(x.date),'A date falls outside this report.');
  if(data.kind==='traffic'){
   need(text(x.source,85)&&pathOK(x.path)&&pos(x.visits)&&pos(x.views),'Invalid traffic row.');
  }else if(data.kind==='search'){
   need(text(x.query,160)&&pos(x.clicks)&&pos(x.impressions)&&x.impressions>=x.clicks,'Invalid search row.');
  }else throw Error('Unknown report type.');
  const key=JSON.stringify([x.date,x.source,x.path,x.query]);need(!keys.has(key),'Duplicate aggregate. Combine the rows first.');keys.add(key);
 }
 need(['traffic','search'].includes(data.kind)&&text(data.provider,58),'Supply the provider.');
 return data;
}
export function parseCSV(input,kind,range,provider){
 need(typeof input==='string'&&input.length<=400000,'Use an export under 400,000 characters.');
 const fields=kind==='traffic'?['date','source','path','views','visits']:['date','query','clicks','impressions'];
 const table=[];let line=[],s='',quoted=false;
 for(let i=0;i<=input.length;i++){
  const c=input[i]??'\n';
  if(c==='"'){
   if(quoted&&input[i+1]==='"'){s+='"';i++}else quoted=!quoted;
  }else if(!quoted&&(c===','||c==='\n')){
   line.push(s.trim());s='';
   if(c==='\n'){if(line.some(Boolean))table.push(line);line=[]}
  }else s+=c;
 }
 need(!quoted&&table.shift()?.join(',').toLowerCase()===fields.join(',')&&table.length,'Expected '+fields.join(','));
 const rows=table.map(cols=>{
  need(cols.length===fields.length,'Wrong column count.');
  return Object.fromEntries(fields.map((f,i)=>{
   const number=i>=fields.length-2;need(!number||/^\d+$/.test(cols[i]),'Counts must be whole numbers.');
   return [f,number?Number(cols[i]):cols[i]];
  }));
 });
 return snapshot({kind,range,provider,rows});
}
function ranked(rows,key,metric){
 const m=new Map();for(const x of rows)m.set(x[key],(m.get(x[key])||0)+x[metric]);
 return [...m.entries()].sort((a,b)=>b[1]-a[1]);
}
export function measure(data,r){
 if(!data||data.range.from>r.from||data.range.to<r.to)return null;
 const rows=data.rows.filter(x=>within(x.date,r));
 if(data.kind==='search'){
  const clicks=sum(rows,x=>x.clicks),impressions=sum(rows,x=>x.impressions),byQ=new Map(ranked(rows,'query','clicks'));
  return {clicks,impressions,queries:ranked(rows,'query','impressions').map(([q,n])=>[q,n,byQ.get(q)])};
 }
 return {visits:sum(rows,x=>x.visits),views:sum(rows,x=>x.views),sources:ranked(rows,'source','visits').filter(x=>x[1]),pages:ranked(rows,'path','views')};
}
