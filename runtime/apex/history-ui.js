 const selectedFilters=()=>Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value]));
 // A filter change cancels its previous request; stale results never repaint
 // the newer scope. Saved evidence from a prior scope is explicitly cleared.
 for(const input of Object.values(controls))input.addEventListener('change',()=>{
  epoch++;reportReader?.dispose();reportReader=null;saved.clear();loadSaved.disabled=false;
  help.textContent='Filters changed. Load saved finance for these matching orders.';paint();
 });
 loadSaved.addEventListener('click',async()=>{
  if(!activation.enabled||!activation.backendEvidenceSHA256||!activation.livePersistenceEvidenceSHA256)return;
  let ids;try{ids=historyOrderIds(records,selectedFilters());}catch(e){help.textContent=e.message;return;}
  const current=++epoch;loadSaved.disabled=true;reportReader?.dispose();saved.clear();paint();
  if(!ids.length){help.textContent='No matching external orders.';loadSaved.disabled=false;return;}
  const reader=repositoryFactory();reportReader=reader;
  try{
   const result=await loadHistory(ids,reader,{current:()=>!disposed&&current===epoch,progress:({checked,requested})=>{help.textContent='Checking saved finance '+checked+' of '+requested+' matching orders…';}});
   if(disposed||current!==epoch)return;
   saved=result.saved;
   help.textContent='Saved finance found for '+saved.size+' of '+ids.length+' matching orders. '+(result.complete?'All matching identities checked.':result.oversized+' records exceeded the bounded response and remain unavailable.')+' Unknown and conflicting records remain excluded.';paint();
  }catch(e){if(!disposed&&current===epoch){saved.clear();help.textContent=e.message+' No financial totals were assumed.';paint();}}
  finally{reader.dispose();if(reportReader===reader)reportReader=null;if(!disposed&&current===epoch)loadSaved.disabled=false;}
 });
