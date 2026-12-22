// Explicit reads after committed writes supersede in-flight passive reads.
// Passive focus/page events are coalesced and never replace an active edit.
export function createRefreshControl({run,blocked=()=>false,clock=()=>Date.now(),cooldown=1200}){
 let pending=null,last=-Infinity,closed=false;
 function begin(automatic){
  if(closed||automatic&&(blocked()||pending||clock()-last<cooldown))return pending||Promise.resolve(false);
  const task=Promise.resolve().then(()=>closed?false:run({automatic}));pending=task;
  return task.finally(()=>{if(pending===task){pending=null;last=clock();}});
 }
 return {explicit:()=>begin(false),automatic:()=>begin(true),close(){closed=true;pending=null;}};
}
export async function readWorkspace({repository,detailId,aftercareView,creating=false,archive,tests}){
 if(creating)return {orders:[],care:[],archived:null,tests:null,unavailable:false};
 let unavailable=false;
 const care=()=>repository.aftercare().catch(()=>{unavailable=true;return []});
 if(aftercareView){const result=await care();return {orders:[],care:result,archived:null,tests:null,unavailable};}
 const [orders,careRows,archived,testIds]=await Promise.all([
  detailId?repository.get(detailId).then(row=>row?[row]:[]):repository.list(),
  detailId?care():[],
  archive().catch(()=>null),tests().catch(()=>null)
 ]);
 return {orders,care:careRows,archived,tests:testIds,unavailable};
}
