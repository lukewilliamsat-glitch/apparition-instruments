import {createKitSnapshot,validateKitSnapshot} from './les-paul-kits/snapshot.mjs?build=sentinel77a-c1';
import {productById} from './components/catalogue.mjs?build=sentinel77a-c1';
import {basketStorageKey as STORAGE_KEY,readSavedBasket} from './basket-storage.mjs?build=sentinel77a-c1&nf=71c1';
export const MAX_QUANTITY=99;
const ruleId=id=>typeof id==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
export const isPack=item=>['bundle','addon'].includes(item.product);
const packIdentity=item=>({id:item.id,product:item.product,ruleId:item.ruleId,baseProductId:item.baseProductId,quantity:item.quantity,name:String(item.name||'Commercial selection').slice(0,160)});
function validSavedComponent(sku){return typeof sku==='string'&&sku.length>0&&sku.length<=120&&sku.trim()===sku&&!/[\u0000-\u001f\u007f<>]/.test(sku)&&!['__proto__','constructor','prototype'].includes(sku)&&!/^(?:javascript|data|vbscript):/i.test(sku);}
// Saved quantities may outlive a catalogue change. Never trim or remove a
// selection implicitly. A server quote remains necessary for all purchases.
export function lineIssue(item,items=[item]){
 if(item.product!=='component')return null;
 const part=productById(item.sku);
 if(!part)return {reason:'missing'};
 if(!Number.isSafeInteger(part.price)||part.price<=0)return {reason:'price'};
 if(!Number.isSafeInteger(part.stock)||part.stock<0)return {reason:'unknown'};
 if(!part.stock)return {reason:'sold'};
 const total=items.reduce((n,x)=>n+(x.product==='component'&&x.sku===item.sku?x.quantity:0),0);
 return total>part.stock?{reason:'quantity',stock:part.stock,total,remaining:Math.max(0,part.stock-total+item.quantity)}:null;
}
export const hasUnavailableItems=items=>items.some(item=>lineIssue(item,items)!==null);

export function readBasket(){
 return parseBasket(readSavedBasket());
}
export function parseBasket(data){
 if(data?.version!==1||!Array.isArray(data.items))throw Error('Unreadable basket.');
 const seen=new Set();
 return data.items.slice(0,50).filter(item=>{
  if(!item||typeof item.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(item.id)||seen.has(item.id)||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>MAX_QUANTITY||!['les-paul','component','bundle','addon'].includes(item.product)||(isPack(item)&&(!ruleId(item.ruleId)||(item.product==='addon'&&!validSavedComponent(item.baseProductId))))||(item.product==='component'&&!validSavedComponent(item.sku)))return false;
  seen.add(item.id);return true;
 }).map(item=>isPack(item)?packIdentity(item):item.product==='les-paul'?{id:item.id,product:'les-paul',quantity:item.quantity,configuration:structuredClone((item.record||{}).configuration||item.configuration),record:item.record?validateKitSnapshot(item.record):{...createKitSnapshot(item.configuration),legacyReconstructed:true}}:{id:item.id,product:'component',sku:item.sku,quantity:item.quantity,...(!productById(item.sku)?{unavailable:true}:{})});
}
function save(items){
 items=items.map(item=>isPack(item)?packIdentity(item):item.product==='les-paul'?{...item,record:validateKitSnapshot(item.record)}:{id:item.id,product:'component',sku:item.sku,quantity:item.quantity});
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,items}));}catch{throw new Error('Your basket could not be saved. Allow site storage or free some browser storage, then try again.');}
 window.dispatchEvent(new CustomEvent('apparition:basket-changed'));
 return items;
}
export function resetBasket(){return save([]);}
export function addKit(value,editId=null,drawing={}){
 const record=createKitSnapshot(value,drawing),configuration=record.configuration,items=readBasket();
 if(editId){const item=items.find(x=>x.id===editId&&x.product==='les-paul');if(!item)throw new Error('This kit is no longer in your basket. Reload the configurator to add a new kit.');item.configuration=configuration;item.record=record;save(items);return item.id;}
 const equivalent=items.find(x=>x.product==='les-paul'&&JSON.stringify({...x.record,createdAt:null})===JSON.stringify({...record,createdAt:null}));
 if(equivalent){if(equivalent.quantity>=MAX_QUANTITY)throw new Error('The maximum quantity for one configuration is 99.');equivalent.quantity++;save(items);return equivalent.id;}
 if(items.length>=50)throw new Error('Your basket holds 50 configurations. Remove a kit before adding another.');
 const id=globalThis.crypto?.randomUUID?.()||`kit-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
 items.push({id,product:'les-paul',quantity:1,configuration,record});save(items);return id;
}
export function changeQuantity(id,quantity){if(!Number.isInteger(quantity)||quantity<1||quantity>MAX_QUANTITY)throw new Error('Enter a whole quantity between 1 and 99.');const items=readBasket(),item=items.find(x=>x.id===id);if(!item)throw new Error('This kit is no longer in your basket. Please reload the page.');if(item.product==='component')checkStock(productById(item.sku),quantity);item.quantity=quantity;return save(items);}
export function removeKit(id){return save(readBasket().filter(x=>x.id!==id));}
export function basketCount(items=readBasket()){return items.reduce((n,item)=>n+item.quantity,0);}

function checkStock(product,quantity){if(!product)throw new Error('This component is no longer listed.');if(!Number.isSafeInteger(product.price)||product.price<=0)throw new Error('This component does not have a checkout price yet.');if(product.stock!==null&&quantity>product.stock)throw new Error(product.stock===0?'This component is out of stock.':`Only ${product.stock} are listed in stock. Your basket quantity cannot exceed this.`);}
export function addComponent(sku,increment=1){
 if(!Number.isInteger(increment)||increment<1||increment>MAX_QUANTITY)throw new Error('Enter a whole quantity between 1 and 99.');
 const product=productById(sku),items=readBasket(),existing=items.find(x=>x.product==='component'&&x.sku===sku),quantity=(existing?.quantity||0)+increment;
 checkStock(product,quantity);if(quantity>MAX_QUANTITY)throw new Error('The maximum quantity per component is 99.');
 if(existing){existing.quantity=quantity;save(items);return existing.id;}
 if(items.length>=50)throw new Error('Your basket holds 50 different items. Remove an item before adding another.');
 const id=globalThis.crypto?.randomUUID?.()||`part-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
 items.push({id,product:'component',sku,quantity});save(items);return id;
}

export function addPack(pack,base=null){
 const items=readBasket(),source=base&&items.find(i=>i.id===base.id&&i.product==='component');
 if(!ruleId(pack.id)||!['bundle','addon'].includes(pack.kind)||pack.kind==='addon'&&!source)
  throw Error('This offer is no longer available for the basket.');
 const baseProductId=source?.sku;
 const prior=items.find(i=>i.product===pack.kind&&i.ruleId===pack.id&&i.baseProductId===baseProductId);
 if(prior?.quantity===MAX_QUANTITY||!prior&&items.length>=50&&source?.quantity!==1)throw Error('Your basket cannot hold another item.');
 if(source){if(source.quantity===1)items.splice(items.indexOf(source),1);else source.quantity--;}
 if(prior)prior.quantity++;
 else items.push({id:crypto.randomUUID(),product:pack.kind,ruleId:pack.id,baseProductId,quantity:1,
  name:source?productById(source.sku)?.name+' + '+pack.name:pack.name});
 return save(items);
}
