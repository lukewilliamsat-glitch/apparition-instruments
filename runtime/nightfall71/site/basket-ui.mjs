import {generatorURL,installationGuideURL} from './wiring-generator/session.mjs?build=2e3c45a6836bd5c9a1e6ec39acab027eaeb0bf8f';
import {productById,money} from './components/catalogue.mjs?build=sentinel77a-c1';
import {specLabels} from './les-paul-kits/config.mjs?build=2e3c45a6836bd5c9a1e6ec39acab027eaeb0bf8f';
import {basketCount,hasUnavailableItems,isPack,readBasket} from './commerce.mjs?build=coronation122b';
import {deploymentPath} from './deployment.mjs?build=2e3c45a6836bd5c9a1e6ec39acab027eaeb0bf8f';
export function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
export function link(text,href,cls='text-link'){const a=el('a',cls,text);a.href=deploymentPath(href);return a;}
export function emptyBasket(){const box=el('section','empty-basket');box.append(el('p','eyebrow','YOUR NEXT UPGRADE STARTS HERE'),el('h2','','Your basket is waiting.'),el('p','','Explore components and wiring kits to plan your next upgrade.'),link('Explore components ↗','/components/','button'),link('Explore wiring kits','/wiring-kits/'));return box;}
export function itemCard(item,{editable=false,onQuantity,onRemove}={}){
 const product=item.product==='component'?productById(item.sku):null;
 const article=el('article','basket-item');article.dataset.itemId=item.id;
 if(isPack(item)){
  article.append(el('h2','',item.name),el('p','checkout-quantity',editable?'Price confirmed at checkout.':'Quantity: '+item.quantity));
  if(editable){
   const label=el('label','','Quantity'),qty=el('input'),remove=el('button','','Remove offer');
   qty.type='number';qty.min='1';qty.max='99';qty.value=String(item.quantity);
   qty.addEventListener('change',()=>onQuantity(item.id,Number(qty.value),qty));label.append(qty);
   remove.type='button';remove.addEventListener('click',()=>onRemove(item.id));article.append(label,remove);
  }
  return article;
 }
 if(item.product==='component'&&!product){
  article.dataset.unavailable='true';article.append(el('h2','','Unavailable component'));
  const note=el('p','status-message','This saved component cannot currently be checked against the catalogue. Your selection is retained; no price, stock or reservation is assumed.');note.setAttribute('role','status');article.append(note);
  const details=el('dl','basket-specs');for(const [label,value]of [['Saved reference',item.sku],['Saved quantity',String(item.quantity)]]){const row=el('div');row.append(el('dt','',label),el('dd','',value));details.append(row);}article.append(details);
  if(editable){const actions=el('div','basket-actions'),remove=el('button','','Remove unavailable item');remove.type='button';remove.setAttribute('aria-label','Remove unavailable component '+item.sku);remove.addEventListener('click',()=>onRemove(item.id));actions.append(remove);article.append(actions);}return article;
 }
 const header=el('div','basket-item-header');header.append(el('h2','',product?product.name:(item.record.kitName||'Les Paul Style Wiring Kit')),el('span','item-price',money((product?product.price:item.record.pricing.total)*item.quantity)));article.append(header);
 const dl=el('dl','basket-specs');
 for(const [key,value] of Object.entries(product?{...product.specs,'Unit price':money(product.price)}:item.record.specification)){const row=el('div');row.append(el('dt','',product?key:specLabels[key]),el('dd','',value));dl.append(row);}
 article.append(dl);if(item.record?.legacyReconstructed)article.append(el('p','','This older basket entry had no saved specification. It was reconstructed using current options; review it before ordering.'));if(!product)article.append(el('p','checkout-quantity',money(item.record.pricing.total)+' per configured kit'));
 if(editable){
  const actions=el('div','basket-actions'),label=el('label','','Quantity'),input=el('input');input.type='number';input.min='1';input.max=String(product?.stock===null||!product?99:Math.max(1,product.stock));input.step='1';input.value=item.quantity;input.id=`quantity-${item.id}`;input.setAttribute('aria-label','Quantity for '+(product?product.name:'Les Paul kit'));input.addEventListener('change',()=>onQuantity(item.id,Number(input.value),input));label.append(input);
  const edit=link(product?'View component':'Edit configuration',product?'/components/#'+product.id:'/les-paul-kits/?edit='+encodeURIComponent(item.id)),remove=el('button','','Remove item');remove.type='button';remove.setAttribute('aria-label','Remove '+(product?product.name:'this Les Paul kit'));remove.addEventListener('click',()=>onRemove(item.id));actions.append(label,edit);if(!product)actions.append(link('Print specification','/wiring-kits/specification/?basket='+encodeURIComponent(item.id)),link('Installation diagram',generatorURL(item.record.diagram?.configuration||{},item.configuration)),link('Installation guide',installationGuideURL(item.record.diagram?.configuration||{},item.configuration)));actions.append(remove);article.append(actions);
 }else article.append(el('p','checkout-quantity',`Quantity: ${item.quantity}`));
 return article;
}
// Availability can change while someone is reading or tabbing through the summary.
export function refreshTotal(previous,next){
 if(!previous)return;
 const active=document.activeElement;
 const href=previous.contains(active)&&active.href;
 previous.replaceWith(next);
 if(!href)return;
 const link=[...next.querySelectorAll('a')].find(a=>a.href===href);
 if(link){link.focus({preventScroll:true});return;}
 const pause=next.querySelector('.store-pause-note');
 if(pause){pause.tabIndex=-1;pause.focus();}
}
export function totalCard(items,checkout=false,shipping=null,store=globalThis.window?.apparitionStoreState){
 const box=el('aside',`basket-total${checkout?' checkout-total':''}`);box.setAttribute('aria-label','Basket summary');box.append(el('p','eyebrow','THE COMPLETE PICTURE'),el('h2','','Your basket summary'));
 if(hasUnavailableItems(items)){const note=el('p','','Some saved items are temporarily unavailable. Remove those items deliberately or return later before checkout. Your selections stay saved; a complete checkout total cannot be confirmed.');note.setAttribute('role','status');box.append(el('p','','Saved quantity: '+basketCount(items)),note,link(checkout?'Return to your basket':'Continue exploring',checkout?'/basket/':'/components/'));return box;}
 const count=basketCount(items),packs=items.some(isPack);
 const ordinary=items.filter(x=>x.product==='component').reduce((n,x)=>n+productById(x.sku).price*x.quantity,0);
 const kits=items.filter(x=>x.product==='les-paul').reduce((n,x)=>n+x.record.pricing.total*x.quantity,0);
 const subtotal=shipping?.subtotalMinor??(packs?null:ordinary+kits);
 const delivery=checkout&&shipping?shipping.selected?.price??null:null;
 const lines=[['Items',String(count)],
  ...(shipping?.discountMinor>0?[['Before offers',money(shipping.originalMinor)],['Savings',money(shipping.discountMinor)]]:[]),
  ['Basket subtotal',subtotal===null?'Calculated at checkout':money(subtotal)],
  ['Delivery',delivery===null?'Calculated at checkout':delivery===0?'Free':money(delivery)],
  ...(delivery!==null&&subtotal!==null?[['Payable total',money(subtotal+delivery)]]:[])];
 lines.forEach(([label,value])=>{const row=el('div','total-line');row.append(el('span','',label),el('span','',value));box.append(row);});
 box.append(el('p','',checkout?'The final amount is verified on the server before Stripe checkout. Your order remains Pending and Unpaid until payment is independently confirmed.':'Your selections are saved locally for planning; no order has been placed. Delivery is calculated at checkout. Editing a kit applies current options and prices.'));
 if(store&&store.state!=='OPEN'){const note=el('section','store-pause-note');note.setAttribute('role','status');note.append(el('strong','',store.state==='ORDERS_PAUSED'?'Orders are temporarily paused':'Checkout availability is being checked'),el('p','',store.customer_message||'Please retry shortly.'),el('p','','Your basket stays saved. Stock and prices are checked again when you continue; they are not reserved.'));box.append(note);}
 if(checkout)box.append(link('Return to your basket','/basket/'));else{if(store?.state==='OPEN'||store===undefined)box.append(link('Review checkout →','/checkout/','button'));box.append(link('Continue exploring','/wiring-kits/'));}
 return box;
}
export function errorBasket(error,onReset,retry){
 const box=el('section','empty-basket');
 const unavailable=error.code==='BASKET_READ_UNAVAILABLE';
 const message=typeof error==='string'?error:error.message;
 box.append(el('h2','','Your basket needs attention.'),el('p','',message));
 const button=el('button','button secondary',unavailable?'Retry basket':'Reset saved basket');
 button.type='button';
 button.addEventListener('click',()=>{
  if(!button.isConnected)return;
  if(unavailable)return retry();
  // A different tab may have repaired the basket since this message appeared.
  try{readBasket()}catch(current){
   if(current.code!=='BASKET_READ_UNAVAILABLE'&&current.message===message)return onReset();
  }
  if(retry)retry();else window.location.reload();
 });
 box.append(button);return box;
}
