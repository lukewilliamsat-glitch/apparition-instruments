import{a as A,b as Q,c as B,d as D,e as M,f as V,g as N,h as F,i as O,j as W,k as $,n as J}from"./part-JBSEKVMV.mjs?v=nightfall-0145";import"./part-PEKPOZ6X.mjs";import{a as j,b as z}from"./part-YSFZNLP4.mjs";import"./part-WVFVVLJJ.mjs";import{imageIdentity as _}from"../../../backend/catalogue-image-delivery.mjs?build=afbac1358e782b588d222960eebb03f170a026bb";import{imageDeliveryConfig as H}from"../../../backend/image-delivery-config.mjs?build=sentinel77a-c1";import{money as Y}from"../../../components/catalogue.mjs?build=completion-1";function K(o,e,m,y){let d=m.filter(r=>r.id!==e.id&&r.category===e.category&&Q(r)).sort((r,a)=>r.name.localeCompare(a.name,"en-GB"));if(!d.length)return;let u=o.ownerDocument,n=(r,a)=>{let k=u.createElement(r);return a!==void 0&&(k.textContent=a),k},b=n("section");b.className="product-related product-comparison";let t=n("label","Compare with "),f=n("select"),l=n("option","Choose a component");l.value="",f.append(l);for(let r of d){let a=n("option",r.productTitle?.trim()||r.name);a.value=r.id,f.append(a)}t.append(f);let h=n("div");h.className="product-comparison-result",b.append(n("h2","Compare "+N(e.category).toLowerCase()),t,h);let v=r=>new Map([["Price",Y(r.price)],["Availability",r.stock>0?"In stock":"Out of stock"],...O(r,y).filter(a=>a.label!=="SKU").map(a=>[a.label,a.value]),...A(r).map(a=>[a.label,a.value])]);f.addEventListener("change",()=>{h.replaceChildren();let r=d.find(c=>c.id===f.value);if(!r)return;let a=v(e),k=v(r),S=n("table"),E=n("thead"),C=n("tr"),I=n("tbody");S.append(n("caption","Listed specifications and prices"),E,I);for(let c of[null,e,r]){let g=n("th");if(g.scope="col",c){let w=n("a",c.productTitle?.trim()||c.name);w.href=D(c.id),g.append(w)}else g.textContent="Specification";C.append(g)}E.append(C);for(let c of new Set([...a.keys(),...k.keys()])){let g=n("tr"),w=n("th",c);w.scope="row",g.append(w,n("td",a.get(c)??"Unspecified"),n("td",k.get(c)??"Unspecified")),I.append(g)}h.append(S)}),o.append(b)}import{catalogue as T,catalogueOptions as Z,money as R}from"../../../components/catalogue.mjs?build=completion-1";import{imageSource as X}from"../../../admin/images.mjs?build=afbac1358e782b588d222960eebb03f170a026bb";import{isDemandImage as ee,mountDemandImage as te,disposeDemandImages as ne}from"../../../backend/demand-image-presentation.mjs?build=afbac1358e782b588d222960eebb03f170a026bb";import{bindPurchaseControl as ie,assertPurchaseAllowed as oe}from"../../../operations/purchase-controls.mjs?build=afbac1358e782b588d222960eebb03f170a026bb";import{createPublicComponentRepository as ae}from"../../../backend/component-data.mjs?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb";import"../../../backend/catalogue-options.mjs?build=afbac1358e782b588d222960eebb03f170a026bb";var re=(o,e,m,y)=>{let d=o.createElement(e);return m&&(d.className=m),y!==void 0&&(d.textContent=y),d};async function ce(o,e){if(o.image!==void 0)return{image:o.image};
 // The lightweight catalogue already identifies parts without a photograph.
 if(o.hasImage===false&&!o.preview)return{image:null};
 let m=()=>Promise.resolve().then(()=>e(o.id)).catch(()=>null),y=o.preview?.match?.(/^\/visual\/velocity\/([0-9a-f]{64})\.webp$/)?.[1];if(!y||H.enabled)return{image:await m()};let d,u=()=>d??=m().then(async n=>n&&await _(n)===y?X(n):null).catch(()=>null);return{image:o.preview,originalPhoto:u}}function se(o,e,{document:m=o.ownerDocument,add:y=z,options:d=[],related:u=T}={}){ne(o);let n=N(e.category),b=W[e.category],t=(i,p,s)=>re(m,i,p,s),f=t("a","product-back","← "+n);f.href=V(e.category);let l=t("div","product-layout"),h=t("div","product-visual"),v=X(e.image),r=t("div","product-image-fallback",n);if(ee(e.image))te(h,e.image,{alt:e.name,className:"product-image",fallback:r,immediate:!0});else if(v){let i=t("img","product-image");i.alt=e.name,i.fetchPriority="high",i.decoding="async",i.addEventListener("error",async()=>{let p=()=>{i.replaceWith(r),h.querySelector(".zoom")?.remove()};if(!e.originalPhoto||i.getAttribute("src")!==e.preview)return p();let s=await e.originalPhoto();if(!s)return p();i.addEventListener("error",p,{once:!0}),i.src=s},{once:!0}),i.src=v,h.append(i)}else h.append(r);let a=t("div","product-info");a.append(t("p","eyebrow",n),t("h1","",e.productTitle?.trim()||e.name));let k=e.fullDescription?.trim()||e.shortDescription?.trim()||e.description?.trim();k&&a.append(t("p","product-description",k));let S=t("p","product-stock",e.stock===0?"Out of stock":"In stock"),E=t("p","product-price",R(e.price)),C=t("button","button","Add to basket");C.type="button",C.disabled=e.stock===0,C.setAttribute("aria-describedby","product-stock"),S.id="product-stock";let I=t("label","product-quantity","Quantity "),c=t("input");c.type="number",c.required=true,c.min="1",c.max=String(Math.min(j,e.stock)),c.step="1",c.value="1",c.disabled=e.stock===0,I.append(c);let g=t("p","product-feedback");
 const clearFeedback=()=>g.replaceChildren();
 c.addEventListener("input",clearFeedback);
 c.addEventListener("change",clearFeedback);
 g.setAttribute("role","status"),g.setAttribute("aria-live","polite"),C.addEventListener("click",()=>{try{if(oe(m.defaultView),!c.reportValidity())return;y(e.id,c.valueAsNumber),g.replaceChildren(m.createTextNode("Added to your basket. "));let i=t("a","","View basket →");i.href="/basket/",g.append(i)}catch(i){g.textContent=i.message}}),a.append(S,E,I,C,g);let w=O(e,d);if(w.length){let i=t("section","product-specifications"),p=t("dl");i.append(t("h2","","Product specification"));for(let{label:s,value:P}of w){let x=t("div");x.append(t("dt","",s),t("dd","",P)),p.append(x)}i.append(p),a.append(i)}let U=A(e);if(U.length){let i=t("section","product-specifications"),p=t("dl");i.append(t("h2","","Physical / fitment specifications"));for(let{label:s,value:P}of U){let x=t("div");x.append(t("dt","",s),t("dd","",P)),p.append(x)}i.append(p),a.append(i)}let G=t("section","product-fitment");G.append(t("h2","","Before you choose"),t("p","",e.fitmentGuidance?.trim()||b.fitment)),a.append(G);for(let[i,p]of[["installationGuidance","Installation guidance"],["included","What is included"],["technicalNotes","Technical notes"]]){let s=e[i]?.trim();if(s){let P=t("section","product-fitment");P.append(t("h2","",p),t("p","",s)),a.append(P)}}if(e.qcStatement?.trim()){let i=t("section","product-fitment");i.append(t("h2","","Testing and QC"),t("p","",e.qcStatement.trim())),a.append(i)}let q=t("section","product-learning");q.append(t("h2","","Explore the circuit"));for(let[i,p]of b.links){let s=t("a","",i+" →");s.href=p,q.append(s)}a.append(q),l.append(h,a),o.replaceChildren(f,l);let L=F(e,u);if(L.length){let i=t("section","product-related");i.append(t("h2","","Other "+n.toLowerCase()));let p=t("ul");for(let s of L){let P=t("li"),x=t("a","",s.name);x.href=D(s.id),P.append(x,t("span","",s.stock===0?" · Out of stock":" · "+R(s.price))),p.append(P)}i.append(p),o.append(i)}return $(o,e),K(o,e,u,d),J(o,e,n,L,R),e.id&&import("./part-5GOGW7AG.mjs").then(i=>i.mountPacks(o,[],e.id)).catch(()=>{}),o.hidden=!1,
 bindDetail(o,C,e),{button:C,feedback:g}}
// Only the current detail mount may publish controls, metadata or offers.
const detailRuns=new WeakMap(),purchases=new WeakMap();
function retirePurchase(panel){
 const old=purchases.get(panel);
 if(!old)return;
 old.button.disabled=true;
 old.binding.dispose();
 purchases.delete(panel);
}
function bindDetail(panel,button,product){
 retirePurchase(panel);
 const binding=ie(button,{available:()=>product.stock>0&&Number.isSafeInteger(product.price)&&product.price>0});
 purchases.set(panel,{button,binding});
}
async function le({document:doc=document,location:route=location,load=()=>T,loadOptions=()=>Z,loadImage=id=>ae().imageFor(id)}={}){
 const status=doc.getElementById("product-status"),panel=doc.getElementById("product-detail");
 if(!status||!panel)return null;
 const run={};
 detailRuns.set(panel,run);
 retirePurchase(panel);
 panel.hidden=true;
 const current=()=>detailRuns.get(panel)===run&&doc.getElementById("product-detail")===panel&&doc.getElementById("product-status")===status;
 doc.getElementById("catalogue-offer")?.remove();
 try{
  const options=Promise.resolve().then(loadOptions).catch(()=>[]);
  await load();
  if(!current())return null;
  const match=route.pathname.match(/^\/products\/([^/]+)\/$/);
  const slug=match?decodeURIComponent(match[1]):null;
  const id=match?T.find(item=>B(item.id)===slug)?.id:new URLSearchParams(route.search).get("id");
  const item=M(T,id);
  if(!item){
   panel.hidden=true;
   const browse=re(doc,"a","","Browse components");
   browse.href=new URL("../../../components/",import.meta.url).pathname;
   status.replaceChildren(doc.createTextNode("This component is not currently available. "),browse);
   return null;
  }
  const [values,photo]=await Promise.all([options,ce(item,loadImage)]);
  if(!current())return null;
  const product={...item,...photo};
  const title=(item.productTitle?.trim()||item.name)+" | Apparition Instruments";
  const description=(item.shortDescription||item.cardDescription||item.description||"Explore the specification and current availability of "+item.name+".").trim();
  doc.title=title;
  doc.querySelector('meta[name="description"]').content=description.slice(0,160);
  doc.querySelector('link[rel="canonical"]').href="https://apparitioninstruments.co.uk"+D(item.id);
  se(panel,product,{document:doc,options:values});
  status.textContent="";
  try{pe(doc,product,title,description)}catch{}
  return product;
 }catch{
  if(current()){
   panel.hidden=true;
   status.textContent="Component details are temporarily unavailable. Please try again later.";
  }
  return null;
 }
}
typeof document<"u"&&document.getElementById("product-detail")&&await le();function pe(o,e,m,y){let d=o.getElementById("product-detail"),u=o.querySelector('link[rel="canonical"]');if(!d?.isConnected||d.hidden||!u||!o.head)return;let n=u.href;if(n!=="https://apparitioninstruments.co.uk/products/"+B(e.id)+"/")return;let b={"@context":"https://schema.org","@type":"Product",url:n,name:e.productTitle?.trim()||e.name,description:y.slice(0,300),offers:{"@type":"Offer",url:n,priceCurrency:"GBP",price:(e.price/100).toFixed(2),availability:"https://schema.org/"+(e.stock>0?"InStock":"OutOfStock")}};e.sku?.trim()&&(b.sku=e.sku.trim());let t=o.querySelector('meta[property="og:image"]')?.content;t===n+"image.png"&&(b.image=t);let f=o.createElement("script");f.id="catalogue-offer",f.type="application/ld+json",f.textContent=JSON.stringify(b).replaceAll("<","\\u003c");for(let[l,h]of[["title",m],["description",y.slice(0,160)],["url",n]]){let v=o.querySelector('meta[property="og:'+l+'"]');v&&(v.content=h)}o.head.append(f)}export{ce as detailPhoto,se as renderProductDetail,le as startProductDetail};
