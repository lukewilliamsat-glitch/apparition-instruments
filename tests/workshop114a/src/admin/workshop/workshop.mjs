import {publicBackendConfig as config} from '../../backend/public-config.mjs?build=workshop114a';
import {categories,parsePounds,priceLabel,readJSON,validateCatalogue} from '../../services/catalogue.mjs?v=114a';
export function createWorkshopRepository(auth,{request=fetch}={}){
 const send=async(name,body,signal)=>{
  const token=await auth.accessToken();const response=await request(config.url+'/rest/v1/rpc/'+name,{method:body?'POST':'GET',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',credentials:'omit',signal});return readJSON(response);
 };
 return {async list(signal){return validateCatalogue(await send('workshop114a_admin_catalogue',null,signal),{admin:true});},save:(body,signal)=>send('workshop114a_service_save',body,signal)};
}
export async function mountAdminWorkspace({document:d,auth,services}={}){
 const repository=services?.workshop||createWorkshopRepository(auth),form=d.querySelector('#service-editor'),status=d.querySelector('#workshop-status'),list=d.querySelector('#service-list'),search=d.querySelector('#service-search'),filter=d.querySelector('#service-filter'),save=form.querySelector('[type=submit]');
 let rows=[],current=null,locked=false,busy=false,dirty=false;const pending=new Set();
 const note=(message,error=false)=>{status.textContent=message;status.dataset.state=error?'error':'ready';};
 const lock=()=>{locked=true;for(const c of pending)c.abort();pending.clear();rows=[];current=null;list.replaceChildren();form.reset();form.hidden=true;for(const control of d.querySelectorAll('main button,main input,main select,main textarea'))control.disabled=true;note('Admin session ended. Sign in again to manage services.',true);};
 let mustReload=false;
 const signal=()=>{const c=new AbortController();pending.add(c);return c;};
 const canDiscard=()=>!dirty||d.defaultView.confirm('Discard your unsaved service changes?');
 const draft=()=>({name:form.elements.name.value.trim(),description:form.elements.description.value.trim(),category:form.elements.category.value,pricing:form.elements.pricing.value,price_pence:form.elements.pricing.value==='quote'?null:parsePounds(form.elements.price.value),display_order:Number(form.elements.display_order.value),status:form.elements.status.value});
 const reflect=()=>{const quote=form.elements.pricing.value==='quote';d.querySelector('#service-price-field').hidden=quote;form.elements.price.required=!quote;d.querySelector('#service-dirty').textContent=dirty?'Unsaved changes. Select Save to update the catalogue.':'No unsaved changes.';try{const value=draft();d.querySelector('#service-preview').textContent=(value.name||'Service')+' · '+priceLabel(value)+' · '+value.status;}catch{d.querySelector('#service-preview').textContent='Enter a valid GBP price to preview this service.';}};
 function paint(){list.replaceChildren();const matching=rows.filter(s=>(filter.value==='all'||s.status===filter.value)&&(s.name+' '+s.description).toLowerCase().includes(search.value.toLowerCase()));
  for(const s of matching){const button=d.createElement('button');button.type='button';button.className='service-item';button.setAttribute('aria-pressed',String(current?.id===s.id));const title=d.createElement('strong'),detail=d.createElement('span');title.textContent=s.name;detail.textContent=priceLabel(s)+' · '+categories[s.category]+' · '+s.status+' · '+s.display_order;button.append(title,detail);button.disabled=busy||mustReload;button.addEventListener('click',()=>{if(!busy&&!mustReload&&canDiscard())edit(s);});list.append(button);}
  if(!matching.length){const empty=d.createElement('p');empty.textContent='No services match this view.';list.append(empty);}}
 function edit(s){if(locked)return;current={...s};form.hidden=false;form.reset();for(const name of ['name','description','category','pricing','display_order','status'])form.elements.namedItem(name).value=String(s[name]);form.elements.price.value=s.price_pence===null?'':(s.price_pence/100).toFixed(2);d.querySelector('#editor-heading').textContent=s.revision?'Edit service':'Add service';dirty=false;reflect();paint();}
 async function reload(){if(locked||busy)return;busy=true;const c=signal();note('Loading services…');try{const incoming=await repository.list(c.signal);if(locked)return;rows=incoming;mustReload=false;current=null;dirty=false;form.hidden=true;paint();note(rows.length+' services loaded.');}catch(error){if(!locked){note(error.message||'Could not load the catalogue.',true);if([401,403].includes(error.status))lock();}}finally{pending.delete(c);busy=false;if(!locked)paint();}}
 form.addEventListener('input',()=>{dirty=true;reflect();});form.addEventListener('change',()=>{dirty=true;reflect();});
 search.addEventListener('input',paint);filter.addEventListener('change',paint);
 d.querySelector('#new-service').addEventListener('click',()=>{if(!busy&&!locked&&!mustReload&&canDiscard())edit({id:'service-'+crypto.randomUUID(),name:'',description:'',category:'setup',pricing:'quote',price_pence:null,display_order:Math.min(9999,(rows.at(-1)?.display_order||0)+10),status:'hidden',revision:0});});
 d.querySelector('#reload-services').addEventListener('click',()=>{if(canDiscard())reload();});
 form.addEventListener('submit',async event=>{event.preventDefault();if(locked||busy||mustReload||!current||!form.reportValidity())return;let value;try{value=draft();}catch(error){note(error.message,true);return;}busy=true;for(const control of form.elements)control.disabled=true;paint();const c=signal();note('Saving…');
  try{const saved=await repository.save({p_id:current.id,p_expected_revision:current.revision,p_service:value,p_request_id:crypto.randomUUID()},c.signal);if(locked)return;
   validateCatalogue({schema:1,services:[saved]},{admin:true});rows=rows.filter(s=>s.id!==saved.id).concat(saved).sort((a,b)=>a.display_order-b.display_order||a.id.localeCompare(b.id));edit(saved);note(saved.status==='published'?'Saved. This service is now public.':'Saved. This service is excluded from the public catalogue.');}
  catch(error){if(!locked){note(error.message||'The save could not be confirmed. Reload the catalogue before making another change.',true);mustReload=true;form.hidden=true;current=null;dirty=false;if([401,403].includes(error.status))lock();}}
  finally{pending.delete(c);busy=false;for(const control of form.elements)control.disabled=locked;paint();}
 });
 const unload=event=>{if(dirty&&!locked){event.preventDefault();event.returnValue='';}};d.defaultView.addEventListener('beforeunload',unload);
 d.addEventListener('admin:conceal',lock);const unsubscribe=auth?.subscribe?.(lock);await reload();
 return {lock,destroy(){lock();unsubscribe?.();d.removeEventListener('admin:conceal',lock);d.defaultView.removeEventListener('beforeunload',unload);}};
}
