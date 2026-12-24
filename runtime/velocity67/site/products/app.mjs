import {imageIdentity} from '../backend/catalogue-image-delivery.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {imageDeliveryConfig} from '../backend/image-delivery-config.mjs?build=sentinel77a-c1';
import {mountProductComparison} from './compare.mjs?build=completion-1';
import {refineProductPresentation} from './presentation.mjs?build=coronation122';
import {catalogue,catalogueOptions,refreshCatalogue,money} from '../components/catalogue.mjs?build=completion-1';
import {imageSource} from '../admin/images.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {isDemandImage,mountDemandImage,disposeDemandImages} from '../backend/demand-image-presentation.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {addComponent,MAX_QUANTITY} from '../commerce.mjs?build=coronation122';
import {bindPurchaseControl,assertPurchaseAllowed} from '../operations/purchase-controls.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {createPublicComponentRepository} from '../backend/component-data.mjs?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb';
import {createPublicOptionRepository} from '../backend/catalogue-options.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {categoryName,categoryPath,productContext,productDetails,productURL,productSlug,resolveProduct,physicalRows,relatedProducts} from './model.mjs?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb';

import {detail} from '../collection/design.mjs?build=completion-1';
const element=(doc,tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
// The catalogue only sets preview for an identity in its published WebP set.
// Keep the full photograph off the critical path. Never enlarge a different
// revision if the image changes between loading the detail and opening zoom.
export async function detailPhoto(product,loadImage){
 if(product.image!==undefined)return {image:product.image};
 const read=()=>Promise.resolve().then(()=>loadImage(product.id)).catch(()=>null);
 const key=product.preview?.match?.(/^\/visual\/velocity\/([0-9a-f]{64})\.webp$/)?.[1];
 if(!key||imageDeliveryConfig.enabled)return {image:await read()};
 let pending;
 const originalPhoto=()=>pending??=read().then(async value=>{
  if(value&&await imageIdentity(value)===key)return imageSource(value);
  return null;
 }).catch(()=>null);
 return {image:product.preview,originalPhoto};
}
export function renderProductDetail(root,product,{document:doc=root.ownerDocument,add=addComponent,options=[],related=catalogue}={}){
 disposeDemandImages(root);
 const category=categoryName(product.category),context=productContext[product.category],e=(tag,cls,text)=>element(doc,tag,cls,text);
 const back=e('a','product-back','← '+category);back.href=categoryPath(product.category);
 const layout=e('div','product-layout'),visual=e('div','product-visual'),source=imageSource(product.image),fallback=e('div','product-image-fallback',category);
 if(isDemandImage(product.image))mountDemandImage(visual,product.image,{alt:product.name,className:'product-image',fallback,immediate:true});else if(source){
  const img=e('img','product-image');img.alt=product.name;img.fetchPriority='high';img.decoding='async';
  img.addEventListener('error',async()=>{
   const replace=()=>{img.replaceWith(fallback);visual.querySelector('.zoom')?.remove();};
   if(!product.originalPhoto||img.getAttribute('src')!==product.preview)return replace();
   const full=await product.originalPhoto();
   if(!full)return replace();
   img.addEventListener('error',replace,{once:true});img.src=full;
  },{once:true});
  img.src=source;visual.append(img);
 }else visual.append(fallback);
 const info=e('div','product-info');info.append(e('p','eyebrow',category),e('h1','',product.productTitle?.trim()||product.name));
 const description=product.fullDescription?.trim()||product.shortDescription?.trim()||product.description?.trim();if(description)info.append(e('p','product-description',description));
 const stock=e('p','product-stock',product.stock===0?'Out of stock':'In stock'),price=e('p','product-price',money(product.price));
 const button=e('button','button','Add to basket');button.type='button';button.disabled=product.stock===0;button.setAttribute('aria-describedby','product-stock');stock.id='product-stock';
 const orderQuantity=e('label','product-quantity','Quantity '),quantity=e('input');
 quantity.type='number';quantity.min='1';quantity.max=String(Math.min(MAX_QUANTITY,product.stock));quantity.step='1';quantity.value='1';quantity.disabled=product.stock===0;
 orderQuantity.append(quantity);
 const feedback=e('p','product-feedback');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 button.addEventListener('click',()=>{try{assertPurchaseAllowed(doc.defaultView);if(!quantity.reportValidity())return;add(product.id,quantity.valueAsNumber);feedback.replaceChildren(doc.createTextNode('Added to your basket. '));const basket=e('a','','View basket →');basket.href='/basket/';feedback.append(basket);}catch(error){feedback.textContent=error.message;}});
 info.append(stock,price,orderQuantity,button,feedback);
 const details=productDetails(product,options);if(details.length){const section=e('section','product-specifications'),dl=e('dl');section.append(e('h2','','Product specification'));for(const {label,value} of details){const row=e('div');row.append(e('dt','',label),e('dd','',value));dl.append(row);}section.append(dl);info.append(section);}
 const physical=physicalRows(product);if(physical.length){const section=e('section','product-specifications'),dl=e('dl');section.append(e('h2','','Physical / fitment specifications'));for(const {label,value} of physical){const row=e('div');row.append(e('dt','',label),e('dd','',value));dl.append(row);}section.append(dl);info.append(section);}
 const fitment=e('section','product-fitment');fitment.append(e('h2','','Before you choose'),e('p','',product.fitmentGuidance?.trim()||context.fitment));info.append(fitment);
 for(const [key,title] of [['installationGuidance','Installation guidance'],['included','What is included'],['technicalNotes','Technical notes']]){const value=product[key]?.trim();if(value){const section=e('section','product-fitment');section.append(e('h2','',title),e('p','',value));info.append(section);}}
 if(product.qcStatement?.trim()){const section=e('section','product-fitment');section.append(e('h2','','Testing and QC'),e('p','',product.qcStatement.trim()));info.append(section);}
 const links=e('section','product-learning');links.append(e('h2','','Explore the circuit'));for(const [label,url] of context.links){const a=e('a','',label+' →');a.href=url;links.append(a);}info.append(links);
 layout.append(visual,info);root.replaceChildren(back,layout);
 const alternatives=relatedProducts(product,related);if(alternatives.length){const section=e('section','product-related');section.append(e('h2','','Other '+category.toLowerCase()));const list=e('ul');for(const item of alternatives){const li=e('li'),link=e('a','',item.name);link.href=productURL(item.id);li.append(link,e('span','',item.stock===0?' · Out of stock':' · '+money(item.price)));list.append(li);}section.append(list);root.append(section);}
 refineProductPresentation(root,product);
 mountProductComparison(root,product,related,options);
 detail(root,product,category,alternatives,money);
 if(product.id)void import('../commercial/packs.mjs?build=omni1').then(m=>m.mountPacks(root,[],product.id)).catch(()=>{});
 root.hidden=false;
 bindPurchaseControl(button,{available:()=>product.stock>0&&Number.isSafeInteger(product.price)&&product.price>0});
 return {button,feedback};
}
export async function startProductDetail({document:doc=document,location:loc=location,load=()=>catalogue,loadOptions=()=>catalogueOptions,loadImage=id=>createPublicComponentRepository().imageFor(id)}={}){
 const status=doc.getElementById('product-status'),root=doc.getElementById('product-detail');
 doc.getElementById('catalogue-offer')?.remove();
 try{const pendingOptions=Promise.resolve().then(loadOptions).catch(()=>[]);await load();const match=loc.pathname.match(/^\/products\/([^/]+)\/$/),id=match?catalogue.find(p=>productSlug(p.id)===decodeURIComponent(match[1]))?.id:new URLSearchParams(loc.search).get('id'),product=resolveProduct(catalogue,id);
  if(!product){status.textContent='This component is not currently available. Browse the component collection for current products.';root.hidden=true;return null;}
  const title=(product.productTitle?.trim()||product.name)+' | Apparition Instruments',description=(product.shortDescription||product.cardDescription||product.description||'Explore the specification and current availability of '+product.name+'.').trim();
  doc.title=title;doc.querySelector('meta[name="description"]').content=description.slice(0,160);
  doc.querySelector('link[rel="canonical"]').href='https://apparitioninstruments.co.uk'+productURL(product.id);
  const [options,photo]=await Promise.all([pendingOptions,detailPhoto(product,loadImage)]);
  const detail={...product,...photo};
  renderProductDetail(root,detail,{document:doc,options});status.textContent='';try{publishOffer(doc,detail,title,description)}catch{}return detail;
 }catch(error){root.hidden=true;status.textContent='Component details are temporarily unavailable. Please try again later.';return null;}
}
if(typeof document!=='undefined'&&document.getElementById('product-detail'))await startProductDetail();

// Use the validated detail already on screen. Metadata must never block purchase.
function publishOffer(doc,item,title,description){
 const root=doc.getElementById('product-detail');
 const link=doc.querySelector('link[rel="canonical"]');
 if(!root?.isConnected||root.hidden||!link||!doc.head)return;
 const url=link.href;
 if(url!=='https://apparitioninstruments.co.uk/products/'+productSlug(item.id)+'/')return;
 const value={'@context':'https://schema.org','@type':'Product',url,
  name:item.productTitle?.trim()||item.name,description:description.slice(0,300),
  offers:{'@type':'Offer',url,priceCurrency:'GBP',price:(item.price/100).toFixed(2),
   availability:'https://schema.org/'+(item.stock>0?'InStock':'OutOfStock')}};
 if(item.sku?.trim())value.sku=item.sku.trim();
 const img=doc.querySelector('meta[property="og:image"]')?.content;
 if(img===url+'image.png')value.image=img;
 const tag=doc.createElement('script');
 tag.id='catalogue-offer';tag.type='application/ld+json';
 tag.textContent=JSON.stringify(value).replaceAll('<','\\u003c');
 for(const [key,text] of [['title',title],['description',description.slice(0,160)],['url',url]]){
  const meta=doc.querySelector('meta[property="og:'+key+'"]');
  if(meta)meta.content=text;
 }
 doc.head.append(tag);
}
