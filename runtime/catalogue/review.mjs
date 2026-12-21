import {link,node,button,stockURL} from './list.mjs?v=delete1';
import {publicBackendConfig as config} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {createAdminAuth} from './admin-auth.mjs?build=sentinel77a-c1';
const auth=createAdminAuth();
const enc=encodeURIComponent;
const sections={vault:'Specimen Vault',assembly:'Assembly or kit',bundle:'Bundles',market:'Marketplace',recipe:'FOUNDRY',purchase:'Procurement',supplier:'Supplier',inventory:'Stock',movements:'Movements',batches:'Acquisitions',sets:'Matching',stocktakes:'Stocktake',measurement:'Measurements',order:'Orders'};
function destination(kind,id,component){
 const key=enc(id),cid=enc(component);
 return ({vault:'/admin/specimen-vault/?specimen='+key,assembly:'/admin/?view=assemblies&q='+key,bundle:'/admin/bundles/?edit='+key,
  market:'/admin/marketplace/',recipe:'/admin/ironclad/?view=manufacturing&output='+key,purchase:'/admin/ironclad/?view=purchases&q='+key,
  supplier:'/admin/ironclad/?view=suppliers',sets:'/admin/artificer/?component='+cid+'#precision-matching',order:'/admin/orders/?id='+key,measurement:'/circuit-forge/',inventory:stockURL(component)})[kind]||
   '/admin/ironclad/?view='+enc(kind)+'&component='+cid;
}
async function review(id,confirm){
 const token=await auth.accessToken();
 const r=await fetch(config.url+'/rest/v1/rpc/command_catalogue_review',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000),
  headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:'Bearer '+token},body:JSON.stringify({p_component_id:id,p_confirm:confirm??null})});
 if(!r.ok){
  const error=await r.json().catch(()=>({}));
  if(error.code==='40001')throw Error('This component changed. Check again before deleting.');
  if(r.status===404)throw Error('Could not check this component. Reload the catalogue.');
  throw Error('Could not verify '+(confirm?'deletion':'all references')+'. Refresh the catalogue before continuing.');
 }
 const data=await r.json();
 if(confirm){
  if(data?.deleted!==true||data.componentId!==id)throw Error('Deletion could not be confirmed. Refresh before retrying.');
 }else if(data?.record?.id!==id||!Number.isSafeInteger(data.record.quantity)||data.record.quantity<0||!Array.isArray(data.links))throw Error('Incomplete reference check. Refresh before continuing.');
 return data;
}
export async function reviewDeletion(p,edit,done){
 if(document.querySelector('.cc-review[open]'))return;
 const dialog=node('dialog',null,'cc-review'),title=node('h2','Delete component?');
 const state=node('div'),actions=node('div',null,'cc-actions'),message=node('p');
 dialog.id='cc-delete';title.id='cc-review-title';message.id='cc-review-message';message.setAttribute('role','status');
 dialog.setAttribute('aria-labelledby',title.id);dialog.setAttribute('aria-describedby',message.id);
 const identity=node('div',null,'cc-target');identity.append(node('strong',p.name),node('code',p.sku));
 let record=null,pending=false;
 const close=button('Cancel',()=>dialog.close()),check=button('Check again',inspect);
 const remove=button('Delete component',async()=>{
  if(pending||!record||!dialog.open)return;
  pending=true;remove.disabled=close.disabled=true;message.textContent='Deleting component…';
  try{
   await review(p.id,record);
   record=null;dialog.close();await done(p.id);
  }catch(e){
   record=null;remove.hidden=true;check.hidden=false;
   message.textContent=e.message||'Could not confirm deletion. Refresh the catalogue.';
  }finally{pending=false;close.disabled=false}
 });
 remove.className='destructive';
 dialog.oncancel=e=>{if(pending)e.preventDefault()};
 dialog.onclose=()=>dialog.remove();
 actions.append(close,check,remove);
 dialog.append(title,identity,message,state,actions);
 document.body.append(dialog);dialog.showModal();close.focus();await inspect();
 async function inspect(){
  record=null;title.textContent='Delete component?';state.replaceChildren();close.textContent='Cancel';
  check.hidden=remove.hidden=remove.disabled=true;message.textContent='Checking stock and linked records…';
  try{
   const data=await review(p.id);
   if(!dialog.open)return;
   const item=data.record,qty=item.quantity;
   if(item.sku!==p.sku||item.name!==p.name)throw Error('This component changed. Reload the catalogue.');
   // Older servers can still remove empty, entirely unlinked records.
   const links=data.blockers??data.links;
   if(!Array.isArray(links)||('blockers' in data&&(!item.version||typeof data.cleanup?.tracked!=='boolean')))throw Error('Check incomplete. Please retry.');
   if(!qty&&!links.length){
    message.textContent='This permanently removes the component from the catalogue and inventory. Stock is zero.';
    if(data.cleanup?.tracked)state.append(node('p','The stock history will be kept in the audit log.'));
    if(data.cleanup?.specimen)state.append(node('p','The link to '+data.cleanup.specimen+' will be removed. The model stays in the Specimen Vault.'));
    record=item;remove.disabled=remove.hidden=false;return;
   }
   title.textContent='Component still in use';close.textContent='Close';
   const count=qty+' '+item.stock_unit+(item.stock_unit==='item'&&qty!==1?'s':'');
   if(qty){
    message.textContent='There '+(qty===1?'is ':'are ')+count+' on hand. Check the physical count before deleting.';
    state.append(link('View stock in IRONCLAD ↗',stockURL(p.id)));
   }else message.textContent='This component is linked to '+[...new Set(links.map(x=>sections[x.kind]||'another record'))].join(', ')+'.';
   if(links.length){
    const refs=node('details'),list=node('ul');
    refs.append(node('summary','Linked records · '+links.length),list);
    for(const {label,kind,key} of links){
     const li=node('li',(sections[kind]||'Record')+' · ');li.append(link(label+' ↗',destination(kind,key,p.id)));list.append(li);
    }
    state.append(refs);
   }
   if(item.active)state.append(button('Edit visibility',()=>{dialog.close();edit(p.id)}));
   check.hidden=false;
  }catch(e){message.textContent=e.message;record=null;check.hidden=false}
 }
}
