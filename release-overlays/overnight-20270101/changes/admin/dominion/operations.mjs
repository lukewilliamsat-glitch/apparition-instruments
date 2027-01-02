// Settings are read on demand from the same overview as Marketplace.
// Never infer that packing is manual from an absence of recent dispatches.
export function inspectPolicy(rows,connected){
 return rows.map(({operation,row,title})=>{
  const off=operation==='Dispatch';
  const finding=label=>({operation,label,attention:true});
  if(off&&row?.enabled===true)return finding('Enabled · should be off');
  if(typeof row?.enabled!=='boolean'||title==='Unavailable')return finding('Unverified');
  if(off)return title==='Disabled'?{operation,label:'Off as intended',attention:false}:finding('Stopped · check reason');
  if(!row.enabled)return finding(operation==='Listing stock'?'Stock updates disabled':'Import disabled');
  if(connected!==true)return finding('Check connection');
  return title==='Current'?{operation,label:'Current · '+row.minutes+' min',attention:false}:finding(title);
 });
}
export function operationsBoard({d,e,auth,stop,read}){
 const host=e('section'),controls=e('nav'),check=e('button','Check eBay jobs'),status=e('p'),rows=e('div');
 controls.className='dm-paths';controls.setAttribute('aria-label','Operations');
 for(const [label,path] of [['Packing queue','quartermaster/?section=queue'],['Orders','orders/'],['Financials','omniscience/'],['Packaging','quartermaster/?section=packaging'],['Marketplace settings','marketplace/#settings']]){
  const a=e('a',label);a.href='/admin/'+path;controls.append(a);
 }
 status.setAttribute('role','status');check.type='button';
 status.textContent='Production settings have not been checked in this view.';
 host.append(e('h2','Marketplace safeguards'),e('p','Import orders and financials, update listing quantities and mirror confirmed eBay dispatches. Pack manually. Sending dispatch updates to eBay stays off.'),controls,check,status,rows);
 let timer;
 const expire=()=>{rows.replaceChildren();status.textContent='Snapshot expired. Check again for current settings.'};
 stop.signal.addEventListener('abort',()=>{clearTimeout(timer);rows.replaceChildren()},{once:true});
 check.onclick=async()=>{
  if(stop.signal.aborted||check.disabled)return;
  check.disabled=true;clearTimeout(timer);rows.replaceChildren();status.textContent='Reading production settings…';
  try{
   const {createClient,sentinelHealth}=await import('../marketplace/workspace.mjs?build=nexus171');
   if(stop.signal.aborted)return;
   const signal=AbortSignal.any([stop.signal,AbortSignal.timeout(16000)]);
   const summary=await (read||createClient(auth))('overview',{env:'production'},signal);
   if(stop.signal.aborted)return;
   if(!Array.isArray(summary?.automation)||summary.automation.length!==6)throw Error('Incomplete response');
   const items=inspectPolicy(sentinelHealth(summary).review,summary.connected);
   const list=e('dl'),count=items.filter(r=>r.attention).length;
   for(const {operation,label,attention} of items)list.append(e('dt',operation),e('dd',label,attention?'dm-attention':'dm-expected'));
   rows.append(list);
   status.textContent=(count?count+' of 6 settings need attention.':'Four imports and listing stock current. Outbound dispatch off.')+' Checked '+new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',timeStyle:'medium'}).format(new Date())+' UK time. This checks schedules only.';
   timer=setTimeout(expire,180000);
  }catch{
   if(!stop.signal.aborted)status.textContent='Settings unavailable. Check the production environment in Marketplace.';
  }finally{check.disabled=false}
 };
 return host;
}
