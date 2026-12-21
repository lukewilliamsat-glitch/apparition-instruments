import {link,node,button,stockURL} from './list.mjs?v=refine1';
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
  if(error.code==='40001')throw Error('Stock, identity or references changed. Review again.');
  if(r.status===404)throw Error('The full reference check awaits database activation. Permanent deletion is unavailable.');
  throw Error('Could not verify '+(confirm?'deletion':'all references')+'. Refresh the catalogue before continuing.');
 }
 const data=await r.json();
 if(confirm){
  if(data?.deleted!==true||data.componentId!==id)throw Error('Deletion could not be confirmed. Refresh before retrying.');
 }else if(data?.record?.id!==id||!Number.isSafeInteger(data.record.quantity)||!Array.isArray(data.links))throw Error('Incomplete reference check. Refresh before continuing.');
 return data;
}
export async function reviewDeletion(p,edit,done){
 const dialog=node('dialog',null,'cc-review'),title=node('h2','Review deletion'),state=node('div'),actions=node('div',null,'cc-actions');
 title.id='cc-review-title';dialog.setAttribute('aria-labelledby',title.id);
 const close=button('Close',()=>dialog.close()),check=button('Recheck',inspect),archive=button('Edit visibility',()=>{dialog.close();edit(p.id)});
 const message=node('p');message.setAttribute('role','status');
 const remove=button('Delete permanently',async()=>{
  if(!record||!confirm('Permanently delete '+record.name+' ('+record.sku+') and its empty inventory record? This cannot be undone.'))return;
  pending=true;remove.disabled=close.disabled=archive.disabled=check.disabled=true;
  try{await review(p.id,record);dialog.close();await done(p.id)}
  catch(e){message.textContent=e.message;remove.hidden=true}
  finally{pending=false;close.disabled=archive.disabled=check.disabled=false}
 });remove.className='destructive';
 let record=null,pending=false;
 dialog.oncancel=e=>{if(pending)e.preventDefault()};
 dialog.onclose=()=>dialog.remove();
 actions.append(close,archive,check,remove);
 dialog.append(title,node('strong',p.name+' · '+p.sku),state,message,actions);
 document.body.append(dialog);dialog.showModal();close.focus();await inspect();
 async function inspect(){
  record=null;state.replaceChildren();check.disabled=true;remove.hidden=true;message.textContent='Checking live references…';
  try{
   const data=await review(p.id);
   if(!dialog.open)return;
   if(data.record.sku!==p.sku||data.record.name!==p.name)throw Error('This component changed. Reload the catalogue.');
   record=data.record;
   const qty=record.quantity,links=data.links;
   state.append(node('h3','Physical stock · '+qty+' '+record.stock_unit+(record.stock_unit==='item'&&qty!==1?'s':'')));
   if(record.active)state.append(node('p','Active component. Deactivating retains its inventory and sales history.'));
   if(qty)state.append(node('p','Stock remains on hand. Keep the record inactive or reconcile the physical count in IRONCLAD.'),link('Review stock ↗',stockURL(p.id)));
   state.append(node('h3','Linked records · '+links.length));
   const list=node('ul');
   for(const {label,kind,key} of links){
    const li=node('li',sections[kind]+' · ');li.append(link(label+' ↗',destination(kind,key,p.id)));list.append(li);
   }
   state.append(list);
   if(links.some(x=>x.kind==='vault'))state.append(button('Edit model association',()=>{dialog.close();edit(p.id,5)}));
   message.textContent=qty||links.length?'Deletion blocked. Keep historical records intact. Switching Active off retains stock and history.':'No protected references or physical stock found. Both will be rechecked on deletion.';
   remove.hidden=!!(qty||links.length);remove.disabled=false;
  }catch(e){message.textContent=e.message;record=null}
  finally{check.disabled=false}
 }
}
