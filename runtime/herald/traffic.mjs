// Run privately, outside Pages. Emits only aggregate traffic. The caller controls storage and scheduling.
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function query(dates){
 return 'query($tag: String!) { viewer { accounts(filter: {accountTag:$tag}) {'+
  dates.map((date,i)=>'d'+i+':rumPageloadEventsAdaptiveGroups(limit:1000,filter:{date:"'+date+'",requestHost_in:["apparitioninstruments.co.uk","www.apparitioninstruments.co.uk"],requestPath_notlike:"/admin%"}){count dimensions{date requestPath refererHost} sum{visits}}').join(' ')+'}}}';
}
export function clean(hits,date){
 if(!Array.isArray(hits)||hits.length>=1000)throw Error('Coverage missing or truncated');
 const groups=new Map();
 for(const hit of hits){
  let {requestPath:path,refererHost:source}=hit.dimensions;
  const views=hit.count,visits=hit.sum.visits;
  if(hit.dimensions.date!==date||![views,visits].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid daily group');
  path=path.split(/[?#]/)[0];
  if(/^\/(admin|account|invoice|checkout\/success)(\/|$)/.test(path))continue;
  if(!/^\/(?:[a-z0-9-]+\/)*$/.test(path)||path.length>180)path='/other/';
  source=!source?'Direct / unknown':/^(www\.)?apparitioninstruments\.co\.uk$/i.test(source)?'Internal':/^[a-z0-9][a-z0-9.-]{0,84}$/i.test(source)?source:'Other';
  const key=path+'|'+source,prev=groups.get(key)||{date,path,source,views:0,visits:0};
  prev.views+=views;prev.visits+=visits;groups.set(key,prev);
 }
 return [...groups.values()];
}
export async function collect(end,days,load){
 if(!/^\d{4}-\d\d-\d\d$/.test(end)||!Number.isInteger(days)||days<1||days>90||Date.parse(end)+86400000>Date.now())throw Error('Use completed UTC dates, up to 90 days.');
 const dates=Array.from({length:days},(_,i)=>new Date(Date.parse(end)-(days-1-i)*86400000).toISOString().slice(0,10));
 const rows=[];
 for(let i=0;i<dates.length;i+=5){
  const part=dates.slice(i,i+5),response=await load(query(part));
  if(response.errors?.length||response.data?.viewer?.accounts?.length!==1)throw Error('Cloudflare coverage unavailable');
  const result=response.data.viewer.accounts[0];
  part.forEach((date,j)=>rows.push(...clean(result['d'+j],date)));
 }
 if(rows.length>5000)throw Error('Reduce range');
 return {kind:'traffic',range:{from:dates[0],to:end},provider:'Cloudflare Web Analytics · UTC estimates',rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {CF_ANALYTICS_TOKEN:token,CF_ACCOUNT_ID:tag}=process.env;
 if(!token||!tag)throw Error('Use a read-only analytics token and account ID.');
 const data=await collect(process.argv[2],Number(process.argv[3]||60),async query=>{
  const r=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{tag}}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Analytics read failed');return r.json();
 });
 const csv=['date,source,path,views,visits',...data.rows.map(x=>[x.date,x.source,x.path,x.views,x.visits].join(','))].join('\n');
 await writeFile('HERALD-'+data.range.from+'-'+data.range.to+'.csv',csv,{mode:0o600,flag:'wx'});
}
