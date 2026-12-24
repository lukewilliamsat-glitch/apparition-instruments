// Sales classification comes from the same private projection as OMNISCIENCE.
// Only read snapshots for in-scope IDs. No email, name, address or delivery fields.
import {financeRepository} from '../omniscience/watchtower-repository.mjs?build=grand1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
import {commercialOrderDay,londonDay} from '../orders/commercial-date.mjs?build=sentinel77a-c1';
import {collectPages} from './stock-read.mjs?build=grand1';
const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const mismatch=()=>{throw Error('Sales records changed or were incomplete. Refresh to check again.');};

export async function readDemand({auth,config,request,signal,today=londonDay(),finance}){
 if(config.enabled===false||config.url!=='https://acdxpxvksvdwfajntzfx.supabase.co')throw Error('Planning requires the configured Admin data source.');
 finance??=financeRepository({auth,config,request});
 const orders=[],seen=new Set();
 let excluded=0;
 for(const end of [1,31,61]){
  const range={from:shift(today,-end-29),to:shift(today,-end)};
  const period=await finance.period(range,signal);
  signal.throwIfAborted();
  if(period.complete!==true||!Array.isArray(period.rows)||period.rows.length>500)mismatch();
  const include=[];
  for(const row of period.rows){
   if(!uuid.test(row.id)||seen.has(row.id)||row.day<range.from||row.day>range.to||
      typeof row.currentEvidence?.excluded!=='boolean')mismatch();
   seen.add(row.id);
   if(row.currentEvidence.excluded){excluded++;continue;}
   include.push(row);
  }
  for(let start=0;start<include.length;start+=20){
   const batch=include.slice(start,start+20);
   const query='?select=id,items,sales_channel,payment_status,refunded_pence,total_pence,order_date,created_at,paid_at,status&id=in.('+batch.map(r=>r.id).join(',')+')&limit=21';
   const outer=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
   const token=await auth.accessToken({signal:outer,bounded:true});
   const response=await request(config.url+'/rest/v1/orders'+query,{method:'GET',signal:outer,cache:'no-store',
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json',apikey:config.publishableKey,Authorization:'Bearer '+token}});
   const data=await boundedJSON(response,2097152,{signal:outer});
   if(!Array.isArray(data)||data.length!==batch.length)mismatch();
   for(const r of batch){
    const o=data.find(x=>x.id===r.id);
    if(!o||r.channel!==(o.sales_channel||'WEBSITE')||r.total!==o.total_pence||r.refund!==(o.refunded_pence??0)||
       r.day!==commercialOrderDay({channel:r.channel,orderDate:o.order_date,paidAt:o.paid_at,createdAt:o.created_at}))mismatch();
    if(!['paid','partially_refunded'].includes(o.payment_status)||['cancelled','canceled','refunded'].includes(o.status)||r.total<=r.refund){excluded++;continue;}
    orders.push({day:r.day,items:o.items,channel:r.channel,partial:r.refund>0});
   }
  }
 }
 return {orders,excluded};
}

export async function loadPlan(repo,signal,today=londonDay()){
 const page=(name,key)=>collectPages(p=>repo.read(name,p,signal),key,signal);
 const inventory=await page('inventory','component_id');
 const reports=await Promise.allSettled([repo.demand(signal,today),page('suppliers','id'),repo.checks(signal)]);
 signal.throwIfAborted();
 const [sales,suppliers,checks]=reports.map(r=>r.status==='fulfilled'?r.value:null);
 return {today,inventory,sales,suppliers:suppliers?.filter(s=>s.active)??[],supplierRead:!!suppliers,
  inactive:Array.isArray(checks?.inactive)?new Set(checks.inactive):null};
}
