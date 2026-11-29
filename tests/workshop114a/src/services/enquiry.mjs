import {createContactController} from '../contact/contact.mjs?v=p09a&build=afbac1358e782b588d222960eebb03f170a026bb';
import {loadCatalogue,priceLabel,composeServiceEnquiry} from './catalogue.mjs?v=114a';
export async function mountServices(document=globalThis.document,{load=loadCatalogue,request=globalThis.fetch}={}){
 const form=document.querySelector('#service-enquiry');if(!form)return;
 const notice=document.querySelector('#enquiry-status'),catalogueStatus=document.querySelector('#catalogue-status'),submit=form.querySelector('[type=submit]');let checking=false;
 const controller=createContactController({form,notice,success:document.querySelector('#enquiry-success'),request});
 const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 function render(rows){
  const selected=form.elements.service.value;form.elements.service.replaceChildren(new Option('Choose a service or package','',true,true));form.elements.service.firstChild.disabled=true;
  document.querySelectorAll('[data-service-category]').forEach(container=>{container.replaceChildren();const items=rows.filter(s=>s.category===container.dataset.serviceCategory);if(!items.length)container.append(make('p','Please enquire about work in this category.'));
   for(const service of items){const card=make('article');card.className='workshop-card';card.dataset.service=service.id;
    const price=make('p',priceLabel(service));price.className='service-price';const link=make('a','Request this service ↗');link.href='#request-service';link.addEventListener('click',()=>{form.elements.service.value=service.id;});
    card.append(make('h3',service.name),price,make('p',service.description),link);container.append(card);}
  });
  for(const s of rows)form.elements.service.append(new Option(s.name+' · '+priceLabel(s),s.id));
  if(rows.some(s=>s.id===selected))form.elements.service.value=selected;
  catalogueStatus.textContent=rows.length?'Labour prices in GBP. Final scope and price are agreed before work begins.':'No services are currently listed. Contact us to discuss your requirements.';
  submit.disabled=!rows.length;
 }
 // Capture before the shared contact handler: refresh current published wording/price,
 // compose a bounded message, then use its existing send/idempotency behaviour.
 form.addEventListener('submit',async event=>{
  event.preventDefault();event.stopImmediatePropagation();if(checking||!form.reportValidity())return;
  checking=true;submit.disabled=true;
  try{const rows=await load();form.elements.message.value=composeServiceEnquiry(Object.fromEntries(new FormData(form)),rows);await controller.submit(event);}
  catch(error){notice.textContent=error.message||'Current service details are unavailable. Please try again later.';notice.dataset.state='error';submit.disabled=false;}
  finally{checking=false;}
 },true);
 try{render(await load());}
 catch{catalogueStatus.textContent='Service prices are temporarily unavailable. Please use Contact Us to discuss your requirements.';submit.disabled=true;}
}
if(typeof document!=='undefined')mountServices().catch(()=>{});
