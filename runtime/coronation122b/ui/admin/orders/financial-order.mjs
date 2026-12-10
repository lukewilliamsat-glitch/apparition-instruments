import {mountProfitability} from './profitability.mjs?build=coronation122b';
import {financeActivation} from './finance-activation.mjs?build=sentinel77a-c1';
import {financeDraft,mountFinanceWorkbench} from './finance-ui.mjs?build=coronation122b';
import {createFinancialRepository,createFinancialSession} from './financial-record.mjs?build=marketplace116';
import {withTrustedFacts} from './eclipse-model.mjs?build=sentinel77a-c1';
const sessions=new WeakMap();
const evidenceHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export function financialPersistenceAccess(activation,order){
 if(activation?.enabled!==true&&activation?.controlledOrderId!==order?.id)return false;
 const controlled=activation.enabled!==true;
 if(controlled&&(order.id!=='3db324c2-4f60-45b6-b78c-29a3eceeb826'||order.reference!=='AI-010019'||order.channel!=='DIRECT'||order.externalReference!=='Test Order Reference'))throw Error('Controlled financial test order identity does not match.');
 if(!evidenceHash(activation.backendEvidenceSHA256)||(!controlled&&!evidenceHash(activation.livePersistenceEvidenceSHA256))||(controlled&&activation.livePersistenceEvidenceSHA256!==null))throw Error('Financial activation evidence is incomplete.');
 return controlled?'controlled':'active';
}
export function mountFinancialOrder({root,order,document:d=globalThis.document,activation=financeActivation,repository,historicalCosts,componentCosts,workshop}={}){
 const access=financialPersistenceAccess(activation,order);
 if(!access)return mountFinanceWorkbench({root,order,document:d});
 if(order.channel==='WEBSITE'&&(!order.paidAt||!order.providerBacked||!['paid','partially_refunded','refunded'].includes(order.paymentStatus)))return null;
 const prior=sessions.get(root),items=JSON.stringify(order.items);
 const basis=JSON.stringify([order.items,order.pricing,order.refundedPence,order.paidAt,order.paymentStatus]);
 if(prior&&prior.orderId===order.id){if(!prior.host.isConnected)root.append(prior.host);if(prior.sourceBasis!==basis)prior.markStale();return prior;}
 prior?.dispose();
 const financialRepository=repository||createFinancialRepository();

 const node=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const host=node('section'),message=node('p','Loading financial record…'),actions=node('div'),reload=node('button','Reload saved record'),reconcile=node('button','Check original save receipt'),history=node('details'),historyBody=node('ol'),content=node('div');
 host.className='finance-record';host.dataset.financialRecord='';if(access==='controlled')host.append(node('p','Controlled acceptance: AI-010019 only. All entered financial values are internal test evidence. General financial saving remains disabled.'));message.setAttribute('role','status');message.setAttribute('aria-live','polite');history.append(node('summary','Financial revision history'),historyBody);for(const b of [reload,reconcile])b.type='button';actions.append(reload,reconcile);const audit=node('a','Financial audit'); const auditUrl=new URL(d.defaultView.location.href);
 auditUrl.searchParams.set('financeAudit','1'); audit.href=auditUrl.href;
 if(auditUrl.href!==d.defaultView.location.href)actions.append(audit);
 if(auditUrl.searchParams.get('financeAudit')==='1'&&d.defaultView.location.search.includes('financeAudit=1')){history.open=true;host.append(message,actions,history,content);}
 else host.append(message,actions,content);root.append(host);
 let view=null,disposed=false,lastRevision=-1,stale=false,session,mounting=false;
 const beforeUnload=e=>{if(session?.snapshot().dirty||session?.snapshot().status==='uncertain'||view?.hasUnresolvedApproval?.()){e.preventDefault();e.returnValue='';}};
 const update=s=>{
  if(disposed||mounting)return;
  message.textContent=s.message;host.dataset.state=s.status;
  reload.disabled=!!view?.working||['loading','saving','uncertain'].includes(s.status);reconcile.hidden=s.status!=='uncertain';reconcile.disabled=!s.canReconcile;
  if(s.record&&lastRevision!==s.record.revision&&!['saving','uncertain'].includes(s.status)){
   view?.dispose();lastRevision=s.record.revision;
   showView(s.draft);
   historyBody.replaceChildren();for(const revision of s.record.history||[]){historyBody.append(node('li','Revision '+revision.revision+' · '+revision.recorded_at+' · '+revision.actor_id));}
  }
  s=session.snapshot();
  const locked=stale||['loading','saving','uncertain','expired','denied','unavailable'].includes(s.status);
  if(view){
   view.setSession(s,locked||s.status==='conflict');
   view.panel.dataset.financialRevision=String(s.record?.revision??0);
  }
 };
 function showView(initialDocument){
  mounting=true;
  try {
   view=mountProfitability({root:content,order,document:d,initialDocument,
    persistence:{save:()=>session.save(),reload:()=>session.load(),
     update:value=>session.edit(value),
     onWork:working=>{reload.disabled=working||['loading','saving','uncertain'].includes(session.snapshot().status);}},
    recordedEvidence:()=>financialRepository.evidence(order.id)});
  }finally{mounting=false;}
 }
 session=createFinancialSession({orderId:order.id,initialDraft:withTrustedFacts(financeDraft(order),order),repository:financialRepository,onChange:update});
 const reloadSaved=async()=>{if(view?.working)return;const s=session.snapshot();if(s.dirty&&!d.defaultView.confirm('Discard local financial inputs and reload the saved record?'))return;lastRevision=-1;await session.load({discard:true});};
 reload.addEventListener('click',reloadSaved);reconcile.addEventListener('click',()=>session.reconcile());
 const dispose=()=>{if(disposed)return;disposed=true;session.dispose();view?.dispose();host.remove();sessions.delete(root);d.removeEventListener('admin:conceal',dispose);d.defaultView.removeEventListener('beforeunload',beforeUnload);};
 d.addEventListener('admin:conceal',dispose,{once:true});d.defaultView.addEventListener('beforeunload',beforeUnload);
 const result={host,orderId:order.id,sourceItems:items,dispose,session,markStale(){stale=true;message.textContent='The original sold items changed. Your local financial draft is retained. Download it, then reopen this order to review the new basis.';for(const b of content.querySelectorAll('button'))if(!b.matches('[data-finance-download]'))b.disabled=true;reload.disabled=true;}};
 sessions.set(root,result);void session.load();return result;
}
