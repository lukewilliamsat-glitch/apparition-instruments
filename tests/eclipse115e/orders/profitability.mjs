import {action,breakdown,element,heading,metrics,statusRegion} from '../nocturne-ui.mjs?build=nocturne90';
import {commercialOrderDay} from './commercial-date.mjs?build=sentinel77a-c1';
import {mountFinancialInputs} from './financial-inputs.mjs?build=eclipse115e';
import {financeSummary} from './eclipse-model.mjs?build=sentinel77a-c1';
import {applyRecordedEvidence} from './evidence.mjs?build=eclipse115e';

export function mountProfitability({root,order,document:d,initialDocument,recordedEvidence,persistence,exceptions}){
 const panel=element(d,'section',null,'nocturne-panel');
 const title=heading(d,'ECLIPSE','Order profitability',order.reference+' · '+commercialOrderDay(order));
 const primary=action(d,'Save financial record',()=>submit(),true),status=statusRegion(d);
 const cards=element(d,'div'),columns=element(d,'div',null,'nocturne-columns'),review=element(d,'p',null,'nocturne-review');
 const inputsHost=element(d,'div'),extra=element(d,'details',null,'nocturne-exceptions'),extraContent=element(d,'fieldset');
 extra.append(element(d,'summary','Advanced reconciliation and recorded evidence'),extraContent);
 const evidenceView=element(d,'div');extra.append(evidenceView);
 let draft=structuredClone(initialDocument),snapshot,locked=true,disposed=false,loading=false,busy=false;
 let evidence=null,missing=[],conflicts=[],message='',exceptionEditor,exceptionValid=true;
 const inputs=mountFinancialInputs({document:d,root:inputsHost,order,getDraft:()=>draft,edit:editDraft,feedbackChanged:paint});
 inputs.rebuild(false);title.actions.append(primary);panel.append(title.header,cards,columns,review,inputsHost,status,extra);root.append(panel);
 function protectedPostage(){return evidence?.shipping?.minor!=null&&draft.costs.shipping.source===evidence.shipping.source;}
 function editDraft(value){draft=value;persistence.update(value,!!financeSummary(value).calculation);paint();}
 extra.addEventListener('toggle',()=>{
  if(extra.open&&!exceptionEditor&&exceptions){
   inputs.show(false);exceptionEditor=exceptions(extraContent,draft,(value,valid)=>{exceptionValid=valid;editDraft(value);});
  }else if(!extra.open&&exceptionEditor){
   if(!exceptionValid){extra.open=true;return;}
   exceptionEditor.dispose();exceptionEditor=null;inputs.rebuild(protectedPostage());inputs.show(true);
  }
  paint();
 });
 function paint(){
  if(disposed)return;
  const result=financeSummary(draft,snapshot?.record?.orderBasisMatches!==false),c=result.calculation;
  const state=conflicts.length?'Needs review':result.status;
  const money=new Intl.NumberFormat('en-GB',{style:'currency',currency:draft.currency});
  const amount=v=>Number.isSafeInteger(v)?money.format(v/100):'Unknown';
  const source=row=>row?.state==='unknown'?'Missing evidence':row?.source?.startsWith('QUARTERMASTER packing ')?'QUARTERMASTER · consumed packaging batch':row?.source?.startsWith('QUARTERMASTER postage ')?'QUARTERMASTER · recorded actual postage':row?.source||row?.state||'';
  const ad=draft.fees.filter(f=>f.category==='advertising');
  const ads=ad.length&&ad.every(f=>f.state!=='unknown')&&!draft.fees.some(f=>f.includes?.includes('advertising'))?c?.feesByCategory.advertising:null;
  const transaction=draft.fees.filter(f=>['marketplace','payment'].includes(f.category));
  const historicalCombined=transaction.some(f=>f.includes?.length||f.category==='marketplace'&&f.source!=='Admin recorded this separated fee for the order.');
  const transactionTotal=transaction.length&&!historicalCombined&&transaction.every(f=>f.state!=='unknown')?transaction.reduce((n,f)=>n+(c?.fees.find(x=>x.id===f.id)?.minor??0),0):null;
  cards.replaceChildren(metrics(d,'Profitability summary',[
   ['Net sales revenue',amount(c?.netRevenueMinor)],['Contribution profit',amount(result.contribution),state],
   ['Contribution margin',result.margin==null?'Unknown':result.margin+'%']
  ]));
  const discounts=draft.discount.kind==='included'?draft.discount.minor:c?.orderDiscountMinor;
  const lineDiscounts=draft.lines.reduce((n,line)=>n+(line.discountMinor??0),0);
  columns.replaceChildren(breakdown(d,'Income',[
   ['Product income',amount(c?.productRevenueMinor)],['Customer postage income',amount(draft.postageMinor)],
   ['Discounts',amount(discounts==null?null:discounts+lineDiscounts),draft.adjustments.some(a=>a.id==='eclipse115e-discount')?'Additional revenue reduction':'Already reflected in recorded prices'],
   ['Refunds',amount(c?.refundMinor)],['Net sales revenue',amount(c?.netRevenueMinor)]
  ]),breakdown(d,'Direct costs',[
   ['Component acquisition costs',amount(c?.cogsMinor),draft.lines.some(l=>l.costState==='unknown')?'Missing order-specific batch evidence':draft.lines.some(l=>l.costState==='estimated')?'Includes historical allocation estimates':'Recorded order acquisition snapshots'],
   ['Packaging costs',amount(c?.fulfilmentCosts.packaging),source(draft.costs.packaging)],
   ['Actual postage',amount(c?.fulfilmentCosts.shipping),source(draft.costs.shipping)],
   ['Transaction fees',amount(transactionTotal),historicalCombined?'Historical selling charges require separation in advanced reconciliation':''],
   ['Advertising fees',amount(ads)],
   ...(historicalCombined?[['Historical selling charges',amount(c?.knownFeesMinor),'Retained once in total direct costs']]:[]),
   ['Total direct costs',amount(c?.directCostsMinor)]
  ]));
  const qualifiers=[...missing,...conflicts,...(c?.unknown??[]),...(result.error?[result.error]:[])];
  review.textContent=loading?'Loading recorded order costs…':state+(qualifiers.length?' · '+qualifiers[0]:'');
  evidenceView.replaceChildren();
  for(const line of draft.lines)evidenceView.append(element(d,'p',line.label+' · '+(line.costSource||'Missing order-specific acquisition evidence')));
  for(const text of [...new Set(qualifiers)])evidenceView.append(element(d,'p',text));
  if(evidence)for(const key of ['packaging','shipping'])if(evidence[key])evidenceView.append(element(d,'p','QUARTERMASTER '+key+' '+amount(evidence[key].minor)+' · '+evidence[key].source));
  evidenceView.append(element(d,'p','Other direct costs '+amount(draft.costs.other.minor)+' · '+source(draft.costs.other)));
  status.textContent=message;
  const disabled=locked||busy||loading;
  inputs.setDisabled(disabled||!!exceptionEditor);extraContent.disabled=disabled;
  primary.disabled=disabled||!snapshot?.canSave||!c||!(exceptionEditor?exceptionValid:inputs.valid());
 }
 async function submit(){
  if(primary.disabled||disposed)return;
  busy=true;persistence.onWork(true);paint();
  try{persistence.update(draft,!!financeSummary(draft).calculation);await persistence.save();}
  catch{if(!disposed)message='The record could not be saved. Your inputs are retained.';}
  finally{busy=false;if(!disposed){persistence.onWork(false);paint();}}
 }
 async function loadEvidence(){
  loading=true;paint();
  try{
   const value=await recordedEvidence();
   if(disposed)return;
   if(value.orderBasisHash!==snapshot.record.orderBasisHash)throw Error('The order changed while loading cost evidence.');
   evidence=value;
   const result=applyRecordedEvidence(draft,value);draft=result.document;missing=result.missing;conflicts=result.conflicts;
   persistence.update(draft,!!financeSummary(draft).calculation);
  }catch{if(!disposed)message='Recorded costs could not be retrieved. Saved snapshots and unknown values are retained.';}
  finally{loading=false;if(!disposed){inputs.rebuild(protectedPostage());paint();}}
 }
 paint();
 return {panel,setSession(value,isLocked){
  const first=!snapshot;snapshot=value;locked=isLocked;paint();
  if(first&&!locked&&value.record?.orderBasisMatches!==false)void loadEvidence();
 },draft:()=>structuredClone(draft),hasUnresolvedApproval:()=>false,get working(){return busy||loading;},
 dispose(){disposed=true;exceptionEditor?.dispose();panel.remove();}};
}
