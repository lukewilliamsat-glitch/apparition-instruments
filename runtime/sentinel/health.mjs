// Use only already-authorised Marketplace responses. Enabled is a setting,
// and a successful dispatch poll is not proof that a parcel was dispatched.
export const sentinelOperations=['Order retrieval','Order import','Listing stock','Financial retrieval','Financial reconciliation','Dispatch'];
export function sentinelHealth(data,now=Date.now()){
 const rows=Array.isArray(data?.automation)?data.automation:[];
 const find=name=>rows.find(row=>row.operation===name);
 const age=value=>typeof value==='string'&&value.trim()?now-Date.parse(value):NaN;
 const importer=find('Order import');
 const importerAge=age(importer?.last_success);
 const blocked=importer&&(!importer.enabled||Number(importer.failures)>0||importerAge< -60000||importerAge>=1200000||!Number.isFinite(importerAge));
 const review=sentinelOperations.map(operation=>{
  const row=find(operation),elapsed=age(row?.last_success),late=age(row?.next_due);
  const n=Number.isSafeInteger(row?.failures)&&row.failures>0?row.failures:0;
  const problem=typeof row?.last_error==='string'?row.last_error.trim():'';
  const result=(title,detail,tone='amber')=>({operation,row,title,detail,tone,failures:n});
  if(!row||typeof row.enabled!=='boolean')return result('Unavailable','Refresh to load the current settings.','unknown');
  if(!row.enabled){
   if(problem.startsWith('Automation stopped for review')){
    const detail=problem.endsWith(' - lease')?'A work lease expired. Check job activity and receipts before restarting.':
     problem.endsWith(' - privacy')?'Resolve the privacy hold before restarting.':'Check activity and resolve the stop reason before restarting.';
    return result('Safety stop',detail);
   }
   return result('Disabled',row.canAuthorize?'Authorisation is available in Settings.':'No scheduled runs.','off');
  }
  if(!data.connected)return result('Connection required','Check the seller connection in Settings.');
  if(['Listing stock','Dispatch'].includes(operation)){
   if(!importer)return result('Unverified','Order import status is unavailable.');
   if(blocked)return result('Waiting for import','Requires a successful order import within 20 minutes.');
  }
  if(problem==='Unstarted job expired. Retry scheduled'){
   if(!Number.isFinite(late))return result('Review required','No retry time recorded.');
   if(late>180000)return result('Overdue','The replacement job is more than three minutes overdue.');
   return result('Retry scheduled','The previous job never started. A fresh attempt is scheduled.');
  }
  if(problem||n)return result('Review required',problem||'Review recent Marketplace activity.');
  if(!Number.isFinite(late)||!Number.isInteger(row.minutes)||row.minutes<1)return result('Unverified','A valid schedule is unavailable.');
  if(late>180000)return result('Overdue','The scheduled start is more than three minutes overdue.');
  if(!Number.isFinite(elapsed))return result('Awaiting first run','No successful run recorded.','unknown');
  if(elapsed< -60000)return result('Check clock','Last success is in the future.');
  if(elapsed>(row.minutes*2+3)*60000)return result('Stale','No recent success. Check the scheduler.');
  return result('Current','Every '+row.minutes+' min','green');
 });
 return {review,current:review.filter(x=>x.tone==='green').length,alerts:review.filter(x=>x.tone==='amber').length};
}
