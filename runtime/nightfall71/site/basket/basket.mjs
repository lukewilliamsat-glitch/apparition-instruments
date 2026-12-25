import {mountPacks} from '../commercial/packs.mjs?build=nightfall-0645';
import {readBasket,changeQuantity,removeKit,resetBasket} from '../commerce.mjs?build=coronation122b';
import {el,itemCard,totalCard,refreshTotal,emptyBasket,errorBasket} from '../basket-ui.mjs?build=nightfall-0645';
const content=document.querySelector('#basket-content'),status=document.querySelector('#basket-status');
window.apparitionStoreState||={state:'UNAVAILABLE',customer_message:'Checking current store availability…'};
function showError(error){status.textContent=error.message;}
const controls=new Set();
let renderedItems=null;
function releaseControls(){
 for(const binding of controls)binding.dispose();
 controls.clear();
}
// Storage events can arrive after an edit. Check just the displayed row so
// additions to other lines can still be merged by the existing basket writer.
function rowKey(item){
 // Older kits are reconstructed with a new timestamp on each read.
 if(item.record?.legacyReconstructed)return JSON.stringify({...item,record:{...item.record,createdAt:null}});
 return JSON.stringify(item);
}
function currentRow(list,item){
 if(!list.isConnected)return false;
 const saved=readBasket().find(row=>row.id===item.id);
 if(saved&&rowKey(saved)===rowKey(item))return true;
 render();
 status.textContent='Your basket changed. Review the latest items before trying again.';
 return false;
}
function render(event){
 const activeId=document.activeElement?.id;
 try{
  const items=readBasket(),snapshot=JSON.stringify(items);
  const summary=content.querySelector('.basket-total');
  // A status poll must update permission without discarding a quantity edit.
  if(event?.type==='apparition:store-status'&&snapshot===renderedItems&&summary){
   refreshTotal(summary,totalCard(items));return;
  }
  renderedItems=snapshot;
  releaseControls();content.replaceChildren();if(!items.length){content.append(emptyBasket());const offer=document.createElement('div');content.append(offer);void mountPacks(offer,items,null,controls);return;}const layout=el('div','basket-layout'),list=el('div','basket-items');
  for(const item of items)list.append(itemCard(item,{editable:true,
   onQuantity(id,value,input){
    try{
     if(!currentRow(list,item))return;
     changeQuantity(id,value);status.textContent='Quantity updated.';
    }catch(error){input.value=item.quantity;showError(error);}
   },
   onRemove(id){
    try{
     if(!currentRow(list,item))return;
     removeKit(id);status.textContent='Item removed from your basket.';
     const next=content.querySelector('.basket-actions a')||content.querySelector('a');next?.focus();
    }catch(error){showError(error);}
   }
  }));
 layout.append(list,totalCard(items));content.append(layout);const offer=document.createElement('div');content.append(offer);void mountPacks(offer,items,null,controls);if(activeId)document.getElementById(activeId)?.focus();
 }catch(error){releaseControls();renderedItems=null;content.replaceChildren(errorBasket(error,()=>{try{resetBasket();status.textContent='Saved basket reset.';}catch(e){showError(e);}},render));}
}
window.addEventListener('apparition:store-status',render);window.addEventListener('storage',event=>{
 if(event.key===null||event.key==='apparition.basket.v1')render();
});window.addEventListener('apparition:basket-changed',render);window.addEventListener('pageshow',render);render();
