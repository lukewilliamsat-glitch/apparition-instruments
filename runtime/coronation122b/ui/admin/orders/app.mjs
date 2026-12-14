import {enrichFinancialRows} from './summary-acquisition.mjs?build=eclipse122-legacy-cost';
import {orderRetention,mountOrderRetention} from './order-retention.mjs?build=marketplace116c-continuation';
import {createSummaryLoader,summaryState} from './summary-loader.mjs?build=coronation122';
import {commercialOrderDay,selectOrdersByDay} from './commercial-date.mjs?build=sentinel77a-c1';
import {mountOrderDateCorrection} from './order-date-correction.mjs?build=sentinel77a-c1';
import {renderAftercareQueue,mountAftercarePanel} from './customer-aftercare.mjs?build=sentinel77a-c1';
import {mountFulfilmentCorrections, reasonDialog} from './fulfilment-corrections.mjs?build=sentinel77a-c1';
import {mountFirstDispatchPreview,reviewDispatchEmail} from './email-review.mjs?build=sentinel77a-c1';
import {mountExternalEditing,confirmDispatchEmail,requestExternalDispatch,externalRecipientAllowed} from './external-edit.mjs?build=sentinel77a-c1';
import {presentOrderDetail} from './detail-presentation.mjs?build=unification78b-81b1';
import {statusBadge} from '../application.mjs?build=unification78b-81b1';
import {currentAdminOrderRepository} from '../../backend/order-data.mjs?build=sentinel77a-c1';
import {fulfilmentLabels,paymentLabels,isPaidOrder,isCheckoutAttempt,nextFulfilment} from './lifecycle.mjs?build=sentinel77a-c1';
import {el,money,date,showOrder} from './view.mjs?build=sentinel77a-c1';
import {mountExternalOrderForm} from './external-order.mjs?build=sentinel77a-c1';
import {channels} from './model.mjs?build=sentinel77a-c1';
import {deploymentPath} from '../../deployment.mjs?build=sentinel77a-c1';
import {createAdminAuth} from '../admin-auth.mjs?build=sentinel77a-c1';
import {publicBackendConfig} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {mountFinanceReport} from './finance-ui.mjs?build=sentinel77a-c1';
import {createFinancialRepository} from './financial-record.mjs?build=sentinel77a-c1';
import {createEclipseLibraryRepository} from './eclipse-repository.mjs?build=sentinel77a-c1';
import {mountEclipseSettings} from './eclipse-settings.mjs?build=sentinel77a-c1';
import {financeSummary,partialContribution} from './eclipse-model.mjs?build=coronation122';
import {mountFinancialOrder as mountFinanceWorkbench} from './financial-order.mjs?build=coronation122b';
import {mountFulfilmentTable} from './fulfilment-table.mjs?build=nocturne91-orders';
const $=selector=>document.querySelector(selector);
let fulfilmentTable, listEpoch=0;
let records=[],aftercare=[],aftercareUnavailable=false,financeReport=null;
const aftercareView=new URLSearchParams(location.search).get('view')==='aftercare';
$('#order-create-actions').hidden=false;
$('#order-editor').hidden=true;
const creating=new URLSearchParams(location.search).get('new')==='external';
if(creating)mountExternalOrderForm({repository:currentAdminOrderRepository()});
const attempts=new URLSearchParams(location.search).get('view')==='attempts';
const archiveView=new URLSearchParams(location.search).get('view')==='archived';
let archivedOrders=null;
if(!creating&&!aftercareView&&!new URLSearchParams(location.search).has('id')){
 const archiveLink=el('a',archiveView?'Back to Orders':'Archived orders','button');
 archiveLink.href=deploymentPath(archiveView?'/admin/orders/':'/admin/orders/?view=archived');
 $('#order-create-actions').append(archiveLink);
}
for(const [key,label] of Object.entries(fulfilmentLabels)){const option=el('option',label);option.value=key;$('#order-filter').append(option);}
const orderFinancials=new Map();
let financialRows=[],financeRequest=null,financeEpoch=0,librarySettings=null;
let financeFilter=null,financeLoad=null,financeMessage=null;
const summaryLoader=createSummaryLoader({
 read:()=>createFinancialRepository(),
 enrich:(ids,value,repository,active)=>enrichFinancialRows(ids,value,repository,records,active),
 onStatus:message=>{if(financeMessage)financeMessage.textContent=message;},
 onRows:(ids,records,complete)=>{
  const byId=new Map(records.map(row=>{
   if(row.attention)return [row.orderId,{status:'Requires attention'}];
   const summary=financeSummary(row.document,row.orderBasisMatches);
   if(row.orderBasisMatches&&summary.contribution===null)
    summary.partial=partialContribution(row.document,summary.calculation);
   return [row.orderId,summary];
  }));
  for(const id of ids)orderFinancials.set(id,byId.get(id)||{status:complete?'Not recorded':'Requires attention'});
  render();
 }
});
function mountFinancialControls(){
 const section=el('div',undefined,'eclipse-finance'),actions=el('div',undefined,'eclipse-actions'),filterWrap=el('label','Financial status ');
 financeFilter=el('select');for(const state of ['All orders','Complete','Estimated','Incomplete','Requires attention','Not recorded']){const o=el('option',state);o.value=state;financeFilter.append(o);}
 filterWrap.append(financeFilter);financeLoad=el('button','Load summaries for first 20 matching orders','button');financeLoad.type='button';
 financeMessage=el('p','Financial summaries load automatically for matching orders.');financeMessage.setAttribute('role','status');actions.append(filterWrap,financeLoad);section.append(actions,financeMessage);
 $('#order-rows').closest('.admin-table-scroll').before(section);
 financeFilter.addEventListener('change',render);
 financeLoad.textContent='Retry financial summaries';
 financeLoad.addEventListener('click',()=>{summaryLoader.invalidate();void summaryLoader.load(financialRows.map(o=>o.id));});
 document.addEventListener('admin:conceal',()=>{financeEpoch++;summaryLoader.dispose();financeRequest?.dispose();financeRequest=null;orderFinancials.clear();librarySettings?.dispose();financeMessage.textContent='Sign in again to check private financial summaries.';for(const cell of document.querySelectorAll('td.eclipse-order-financials'))cell.textContent='Not checked';});
 librarySettings=mountEclipseSettings({root:$('#order-list'),repository:createEclipseLibraryRepository()});
}
const deliveryLabels={in_production:'In Production',ready_to_dispatch:'Ready to Dispatch',dispatched:'Dispatched',full_refund:'Refund Processed'};
function appendEmailStatus(order){
 mountFinanceWorkbench({root:$('#detail-content'),order});
 const section=el('section',undefined,'order-email-status');section.append(el('h3','Customer communications'));
 if(order.channel!=='WEBSITE'){mountExternalEditing(order,{root:$('#detail-content'),repository:currentAdminOrderRepository(),refresh,message:$('#order-message')});return;}
 section.append(el('p','Lifecycle and refund email delivery is not yet active. Existing order confirmations remain on the approved production path.','storage-note'));
 for(const [kind,label] of Object.entries(deliveryLabels)){
  const row=(order.emailDeliveries||[]).find(item=>item.kind===kind);
  const state=row?({pending:'Eligible / Pending',claimed:'Claimed / Requires Review',sent:'Sent',failed:'Failed / Requires Review',unknown:'Unknown / Requires Review'})[row.state]||'Requires Review':'Not yet eligible';
  section.append(el('p',label+': '+state+(row?.sent_at?' · '+date(row.sent_at):row?.attempted_at?' · Last attempt '+date(row.attempted_at):'')));
 }
 section.append(el('p','Failed and uncertain outcomes require controlled review. Manual dispatch emails require a reviewed preview; resends require a successful prior notification and a reason.','storage-note'));
 mountFirstDispatchPreview(order,{root:section,refresh,message:$('#order-message'),recipientAllowed:externalRecipientAllowed});
 $('#detail-content').append(section);
}
function appendDispatchEditor(order){
 if(!['ready_to_dispatch','dispatched'].includes(order.fulfilmentStatus)||order.paymentStatus==='refunded')return;
 const form=el('form',undefined,'dispatch-details');form.append(el('h3',order.fulfilmentStatus==='ready_to_dispatch'?'Dispatch details · Step 1':'Dispatch details'),el('p','Carrier and tracking are optional. Save any details before advancing to Dispatched; an untracked Order can be dispatched without entering anything.'));
 const inputs={};for(const [key,label,max] of [['carrier','Carrier / service',100],['trackingReference','Tracking reference',150],['trackingUrl','HTTPS tracking link',500]]){
  const field=el('label',label),input=el('input');input.name=key;input.maxLength=max;input.value=order.dispatchDetails?.[key==='trackingReference'?'tracking_reference':key==='trackingUrl'?'tracking_url':key]||'';field.append(input);form.append(field);inputs[key]=input;
 }
 inputs.trackingUrl.type='url';inputs.trackingUrl.inputMode='url';inputs.trackingUrl.placeholder='https://…';
 const values=()=>JSON.stringify(Object.values(inputs).map(input=>input.value.trim()));const savedValues=values();
 form.addEventListener('input',()=>{form.dataset.dirty=String(values()!==savedValues);});
 const button=el('button','Save dispatch details','button');button.type='submit';button.className='button';form.append(button);
 form.addEventListener('submit',async event=>{event.preventDefault();button.disabled=true;try{await currentAdminOrderRepository().recordDispatchDetails(order.id,{carrier:inputs.carrier.value.trim(),trackingReference:inputs.trackingReference.value.trim(),trackingUrl:inputs.trackingUrl.value.trim()});await refresh();$('#order-message').textContent='Dispatch information saved. No email was sent.';}catch(error){$('#order-message').textContent=error.message;button.disabled=false;}});
 $('#order-status-form').before(form);
}
function render(){
 document.querySelector('.dispatch-details')?.remove();
 const id=new URLSearchParams(location.search).get('id'),order=records.find(item=>item.id===id);
 $('#order-detail').hidden=!id;$('#order-list').hidden=!!id||aftercareView;
 const aftercareRoot=$('#aftercare-queue');if(aftercareRoot)aftercareRoot.hidden=!!id||!aftercareView||creating;
 if(creating){$('#order-list').hidden=true;$('#order-detail').hidden=true;return;}
 if(id){if(!order){$('#order-message').textContent='Order not found in shared Orders. Return to the list and refresh.';return;}$('#detail-title').textContent=order.reference;showOrder(order,$('#detail-content'));
 if(order.channel==='EBAY'){
  const block=el('section',undefined,'order-email-status'),sync=el('a','Marketplace reconciliation');sync.href=deploymentPath('/admin/marketplace/#sync-existing-orders');
  const dispatch=el('a','Dispatch notifications');dispatch.href=deploymentPath('/admin/marketplace/#dispatch');
  block.append(el('h3','eBay order'),el('p',order.externalReference||'External reference unavailable'),sync,document.createTextNode(' · '),dispatch);
  if(/^[0-9]{2}-[0-9]{5}-[0-9]{5}$/.test(order.externalReference||'')){
   const provider=el('a','View in eBay Seller Hub');provider.href='https://www.ebay.co.uk/mesh/ord/details?orderid='+encodeURIComponent(order.externalReference);provider.rel='noopener noreferrer';provider.target='_blank';
   block.append(document.createTextNode(' · '),provider);
  }
  $('#detail-content').append(block);
 }
 if(isPaidOrder(order)&&order.channel==='WEBSITE'){const invoice=el('a','Print / Save Invoice','button');invoice.href=deploymentPath('/admin/orders/invoice/?id='+encodeURIComponent(order.id));$('#detail-content').prepend(invoice);}
  if(order.channel==='WEBSITE'&&order.reference==='AI-010010'&&order.paymentStatus==='paid'&&order.confirmationEmailStatus==='legacy'){
   const button=el('button','Send one confirmation for AI-010010','button');button.type='button';
   button.addEventListener('click',async()=>{
    if(!window.confirm('Send one order confirmation to the customer email already saved on AI-010010? This cannot be undone.'))return;
    button.disabled=true;$('#order-message').textContent='Requesting one confirmation…';
    try{const token=await createAdminAuth().accessToken();const reply=await fetch(publicBackendConfig.url+'/functions/v1/send-legacy-confirmation',{method:'POST',headers:{apikey:publicBackendConfig.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({reference:'AI-010010'})});
     const result=await reply.json();if(!reply.ok)throw new Error(result.message||'Confirmation unavailable.');await refresh();$('#order-message').textContent=result.message;}
    catch(error){$('#order-message').textContent=error.message;await refresh();}
   });$('#detail-content').prepend(button);
  }
  mountOrderDateCorrection(order,{root:$('#detail-content'),repository:currentAdminOrderRepository(),refresh,message:$('#order-message')});
  if(archivedOrders)mountOrderRetention({root:$('#detail-content'),order,
   archived:archivedOrders.has(order.id),refresh,message:$('#order-message')});
  appendEmailStatus(order);if(aftercareUnavailable){const notice=el('section',undefined,'order-aftercare');notice.append(el('h3','Customer Aftercare'),el('p','Customer Aftercare is unavailable. Refresh before taking a follow-up action.','storage-note'));$('#detail-content').append(notice);}else mountAftercarePanel(order,aftercare.find(r=>r.orderId===order.id),{root:$('#detail-content'),repository:currentAdminOrderRepository(),refresh,message:$('#order-message')});appendDispatchEditor(order);mountFulfilmentCorrections(order,{repository:currentAdminOrderRepository(),refresh,message:$('#order-message')});presentOrderDetail(document,order);
  const next=nextFulfilment(order),form=$('#order-status-form');form.hidden=!next;
  const select=$('#detail-status');select.replaceChildren();if(next){const choice=el('option',fulfilmentLabels[next]);choice.value=next;select.append(choice);}
  if(next){const button=form.querySelector('button');button.textContent='Advance to '+fulfilmentLabels[next];const note=form.querySelector('p');note.textContent=order.channel!=='WEBSITE'?'External order fulfilment. Dispatch emails require your explicit confirmation; saving details never sends email.':next==='completed'?'Completed has no customer email. Payment state is unchanged.':'After customer emails are activated, this transition will create a customer '+fulfilmentLabels[next]+' update. Email delivery is currently inactive.';form.querySelector('label').firstChild.textContent=next==='dispatched'?'Step 2 · Advance fulfilment':'Advance fulfilment';}
  if(order.channel==='WEBSITE'&&order.paymentStatus==='paid'&&(!order.customer.name||!order.delivery.line1)){
   const button=el('button','Retrieve verified Stripe delivery details','button');button.type='button';
   button.addEventListener('click',async()=>{button.disabled=true;$('#order-message').textContent='Retrieving verified delivery details…';
    try{const token=await createAdminAuth().accessToken();const reply=await fetch(publicBackendConfig.url+'/functions/v1/sync-order-contact',{method:'POST',headers:{apikey:publicBackendConfig.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({reference:order.reference})});
     if(!reply.ok)throw new Error((await reply.json()).message||'Could not retrieve delivery details.');await refresh();}
    catch(error){$('#order-message').textContent=error.message;button.disabled=false;}});
   $('#detail-content').prepend(button);
  }
  if(order.paymentStatus==='partially_refunded'&&!order.partialRefundAcknowledged){
   const notice=el('p','Partially refunded: '+money(order.refundedPence)+' of '+money(order.pricing.total)+'. Fulfilment is paused until an Admin reviews this exact refund state. A further refund requires a new review.','storage-note');
   const button=el('button','Acknowledge partial refund and allow fulfilment','button');button.type='button';
   button.addEventListener('click',async()=>{if(!window.confirm('Confirm you have reviewed the current partial refund on '+order.reference+'? This does not advance fulfilment.'))return;
    button.disabled=true;try{await currentAdminOrderRepository().acknowledgePartialRefund(order.id,order.refundedPence,order.latestRefundAt);await refresh();}
    catch(error){$('#order-message').textContent=error.message;button.disabled=false;}});
   $('#detail-content').append(notice,button);
  }else if(order.paymentStatus==='refunded')$('#detail-content').append(el('p','This Order has been fully refunded. Fulfilment progression is unavailable; the existing fulfilment history is unchanged.','storage-note'));
  return;}
 if(aftercareView){if(aftercareUnavailable)$('#aftercare-queue').replaceChildren(el('h2','Customer Aftercare'),el('p','Customer Aftercare is unavailable. Refresh before taking a follow-up action.','storage-note'));else renderAftercareQueue(aftercare,{root:$('#aftercare-queue')});return;}
 const q=$('#order-search').value.toLowerCase().trim(),filter=$('#order-filter').value,channel=$('#order-channel').value;
 const matched=records.filter(item=>(archiveView?archivedOrders?.has(item.id):
  !archivedOrders?.has(item.id)&&(attempts?isCheckoutAttempt(item):isPaidOrder(item)))&&(!filter||item.fulfilmentStatus===filter)&&(!channel||item.channel===channel)&&[item.reference,item.externalReference,channels[item.channel],item.customer.name,item.customer.email].join(' ').toLowerCase().includes(q));
 let rows=[],dateError='';
 try{rows=selectOrdersByDay(matched,{from:$('#order-from').value,to:$('#order-to').value,sort:$('#order-sort').value});}catch(error){dateError=error.message;}
 $('#orders-date-feedback').textContent=dateError;
 if(!attempts){
  if(!financeFilter)mountFinancialControls();
  if(!fulfilmentTable){
   const table=$('#order-rows').closest('.admin-table-scroll');
   fulfilmentTable=mountFulfilmentTable({document,root:table,message:$('#order-message'),getOrders:()=>records,statusBadge,askReason:reasonDialog,update(changes){
    const saved=new Map(changes.map(change=>[change.id,change]));
    const left=table.scrollLeft, top=table.scrollTop;
    if(changes.length)listEpoch++;
    records=records.map(order=>{
     const change=saved.get(order.id);
     return change?{...order,status:change.status,fulfilmentStatus:change.status,updatedAt:change.updated_at}:order;
    });
    render();
    table.scrollLeft=left;
    table.scrollTop=top;
   }});
   document.addEventListener('admin:conceal',()=>{listEpoch++;fulfilmentTable.conceal();},{once:true});
  }
  financialRows=rows;
  queueMicrotask(()=>void summaryLoader.load(financialRows.map(o=>o.id)));
  financeLoad.disabled=!!financeRequest||!financialRows.length;
  if(financeFilter.value!=='All orders')rows=rows.filter(o=>summaryState(orderFinancials.get(o.id))===financeFilter.value);
 }
 $('#order-rows').replaceChildren();$('#orders-empty').hidden=!!rows.length||!!dateError;
 for(const order of rows){const row=el('tr'),cell=el('td'),link=el('a',order.reference);link.href=deploymentPath('/admin/orders/?id='+encodeURIComponent(order.id));cell.append(link);if(order.externalReference)cell.append(el('small',' · '+order.externalReference));fulfilmentTable?.addSelection(cell,order);row.append(cell,el('td',channels[order.channel]||order.channel),...[commercialOrderDay(order)||'Not recorded',order.customer.name||'Not supplied',money(order.pricing.total),paymentLabels[order.paymentStatus]||order.paymentStatus,isPaidOrder(order)?fulfilmentLabels[order.fulfilmentStatus]||order.fulfilmentStatus:'Checkout attempt'].map((value,index)=>{const cell=el('td',index===3||index===4?undefined:value,index===3||index===4?'order-state':'');if(index===3)cell.append(statusBadge(document,value,['unpaid','partially_refunded'].includes(order.paymentStatus)?'warning':'neutral'));
 const tone=['pending','ready_to_dispatch'].includes(order.fulfilmentStatus)?'warning':'neutral';
 if(index===4){if(fulfilmentTable)fulfilmentTable.renderStatus(cell,order,value,tone);else cell.append(statusBadge(document,value,tone));}if(index===4&&order.paymentStatus==='partially_refunded'&&!order.partialRefundAcknowledged)cell.append(statusBadge(document,'Refund review required','warning'));return cell;}));
 const summaryCell=el('td',undefined,'eclipse-order-financials');
 const summary=orderFinancials.get(order.id);
 summaryCell.append(el('span',attempts?'Not applicable':summary?summaryState(summary):'Loading financials…'));
 if(summary?.contribution!=null)summaryCell.append(el('small',money(summary.contribution)+' contribution'+(summary.margin!=null?' · '+summary.margin+'% margin':'')));
 else if(summary?.partial?.estimated){
  const detail=el('small',money(summary.partial.amount)+' partial contribution · estimated costs');
  detail.title='Excludes '+summary.partial.missing.join(', ');summaryCell.append(detail);
 }
 row.insertBefore(summaryCell,row.children[5]);$('#order-rows').append(row);}
 fulfilmentTable?.sync(rows);
}
async function refresh(){
 if(fulfilmentTable?.busy||document.querySelector('.external-order-edit,.external-dispatch-dialog[open]'))return;
 const epoch=++listEpoch;
 try{
  const repository=currentAdminOrderRepository();
  let unavailable=false;
  const [orders,care,archived]=await Promise.all([repository.list(),
   repository.aftercare?repository.aftercare().catch(()=>{unavailable=true;return [];}):[],
   orderRetention('list').catch(()=>null)]);
  if(epoch!==listEpoch||fulfilmentTable?.busy)return;
  [records,aftercare,aftercareUnavailable]=[orders,care,unavailable];
  archivedOrders=Array.isArray(archived)?new Set(archived):null;
  $('#order-message').textContent=archiveView&&!archivedOrders?'Archived orders could not be loaded. Refresh to try again.':'';
  render();
  if(!creating&&!aftercareView&&!attempts){financeReport||=mountFinanceReport({root:$('#order-list')});financeReport.update(records);}
 }catch(error){if(epoch===listEpoch){$('#order-message').textContent=error.message;financeReport?.unavailable();}}
}
$('#order-search').addEventListener('input',render);for(const id of ['order-filter','order-channel','order-from','order-to','order-sort'])$('#'+id).addEventListener('change',render);
$('#order-status-form').addEventListener('submit',async event=>{event.preventDefault();const id=new URLSearchParams(location.search).get('id'),order=records.find(item=>item.id===id),next=nextFulfilment(order);
 if(!order||!next||$('#detail-status').value!==next)return;
 if(next==='dispatched'&&document.querySelector('.dispatch-details')?.dataset.dirty==='true'){$('#order-message').textContent='Save your dispatch details before marking this Order Dispatched.';document.querySelector('.dispatch-details button')?.focus();return;}
 const button=$('#order-status-form button');button.disabled=true;
 try{
  let notice='',choice='no';
  if(next==='dispatched'){
   if(externalRecipientAllowed((order.customer.email||'').trim(),order.channel))choice=await confirmDispatchEmail({email:order.customer.email,channel:order.channel});
   if(choice==='cancel')return;
   if(order.channel!=='WEBSITE')await requestExternalDispatch(order,{dispatch:true,send:false});else await currentAdminOrderRepository().advanceFulfilment(order.id,next);
   notice='Order changed to Dispatched. No email has been sent.';await refresh();$('#order-message').textContent=notice;
   if(choice==='yes'){
    const current=records.find(o=>o.id===id);if(!current||current.fulfilmentStatus!=='dispatched')throw Error('Dispatch saved. Refresh the order before previewing the email.');
    const result=await reviewDispatchEmail(current,{transitionNotice:notice+' Cancelling this preview keeps the order Dispatched.'});
    await refresh();notice='Order changed to Dispatched. '+(result||'No email was sent.');
   }
  }else {await currentAdminOrderRepository().advanceFulfilment(order.id,next);await refresh();}
  if(notice)$('#order-message').textContent=notice;
 }
 catch(error){$('#order-message').textContent=error.message;}
 finally{button.disabled=false;}
});
window.addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
refresh();
