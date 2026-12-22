const refreshStatus=$('#order-load-status');
function passiveBlocked(){
 return creating||concealed||document.visibilityState==='hidden'||fulfilmentTable?.busy||
  !!document.querySelector('.external-order-edit,.dispatch-details[data-dirty="true"],dialog[open],#order-status-form button:disabled,[data-financial-record][data-state="saving"],[data-financial-record][data-state="dirty"],[data-financial-record][data-state="uncertain"]');
}
async function performRefresh({automatic=false}={}){
 if(creating||concealed||fulfilmentTable?.busy||document.querySelector('.external-order-edit,.external-dispatch-dialog[open]')||automatic&&passiveBlocked())return false;
 const epoch=++listEpoch;
 refreshStatus.hidden=false;refreshStatus.textContent='Checking current orders…';
 try{
  const repository=currentAdminOrderRepository(),state=await readWorkspace({repository,detailId,aftercareView,creating,archive:()=>orderRetention('list'),tests:()=>testOrders('list')});
  if(epoch!==listEpoch||concealed||fulfilmentTable?.busy)return false;
  if(automatic&&passiveBlocked()){refreshStatus.textContent='Order refresh deferred until you finish the current edit.';return false;}
  [records,aftercare,aftercareUnavailable]=[state.orders,state.care,state.unavailable];
  archivedOrders=Array.isArray(state.archived)?new Set(state.archived):null;
  testOrderIds=Array.isArray(state.tests)?new Set(state.tests):null;
  const classification=aftercareView?'':!testOrderIds?'Test classification unavailable. Refresh before classifying.':!archivedOrders?'Archive status could not be loaded. Refresh before archiving.':'';
  refreshStatus.textContent=classification;refreshStatus.hidden=!classification;
  $('#order-message').textContent='';
  summaryLoader.invalidate();orderFinancials.clear();
  render();
  if(!detailId&&!aftercareView&&!attempts&&!testView){financeReport||=mountFinanceReport({root:$('#order-list')});financeReport.update(records);}
  return true;
 }catch(error){
  if(epoch===listEpoch&&!concealed){refreshStatus.hidden=false;refreshStatus.textContent='Orders could not be refreshed. Displayed records may be out of date. '+error.message;financeReport?.unavailable();}
  return false;
 }
}
const refreshControl=createRefreshControl({run:performRefresh,blocked:passiveBlocked});
function refresh(){return refreshControl.explicit();}
if(!creating){
 const reload=el('button',detailId?'Refresh order':'Refresh orders','button');reload.type='button';
 reload.addEventListener('click',async()=>{if(passiveBlocked()){refreshStatus.hidden=false;refreshStatus.textContent='Finish the current edit or dialog before refreshing.';return;}reload.disabled=true;try{await refresh();}finally{reload.disabled=false;}});
 $('#order-create-actions').append(reload);
}
document.addEventListener('admin:conceal',()=>{concealed=true;listEpoch++;refreshControl.close();summaryLoader.dispose();records=[];aftercare=[];archivedOrders=null;testOrderIds=null;resetOrderWorkspace();$('#detail-title').textContent='';$('#detail-content').replaceChildren();$('#order-rows').replaceChildren();$('#aftercare-queue').replaceChildren();refreshStatus.hidden=true;},{once:true});
