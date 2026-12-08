import {mountAdminWorkspace as mountLegacy} from './entry.mjs?build=nocturne89-nexus';
import {productionTransport} from './workshop.mjs?build=quartermaster116b';
import {publicBackendConfig as backend} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';

const base='/admin/quartermaster/';
const validId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const labels={confirmed:'Verified historical cost',estimated:'Estimated packaging cost',unknown:'Packaging cost unavailable'};
const stockLabels={accounted:'Stock already accounted for',adjust:'Apply validated stock adjustment',review:'Stock treatment requires review'};
const gbp=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const pounds=value=>value==null?'Unavailable':gbp.format(value/100);

function amount(input) {
 const value=input.value.trim();
 if(!value)return null;
 if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(value))throw Error('Use a valid GBP amount with up to two decimal places.');
 return Math.round(Number(value)*100);
}

export function mountAdminWorkspace(context) {
 const {document,auth}=context;
 const root=document.querySelector('#quartermaster-workshop');
 if(!root)return;
 const params=new URL(document.location.href).searchParams;
 const id=params.get('order');
 if(!id&&params.get('section')!=='historical')return mountLegacy(context);
 const stop=new AbortController();
 let legacy;
 const el=(tag,text,attrs={})=>Object.assign(document.createElement(tag),{textContent:text??''},attrs);
 const link=(text,href)=>el('a',text,{href});
 const option=(value,text)=>el('option',text,{value});
 const button=(text)=>el('button',text,{type:'button'});
 const field=(label,input)=>{const wrapper=el('label',label+' ');wrapper.append(input);return wrapper;};
 const back=id?'/admin/orders/?id='+encodeURIComponent(id):'/admin/orders/';
 const nav=el('nav','',{className:'qm-nav'});
 nav.append(link(id?'Back to this order':'Orders',back),link('Packing queue',base+'?section=queue'));
 if(id)nav.append(link('Historical packaging',base+'?section=historical'));
 const status=el('p','Checking packing availability…',{role:'status'});
 const content=el('div','',{className:'workshop-record'});
 root.replaceChildren(nav,el('h1','QUARTERMASTER'),status,content);
 const request=productionTransport({backend,auth,boundedJSON,fetcher:document.defaultView.fetch.bind(document.defaultView)});
 const call=(action,data={})=>request('history',{p_action:action,p_data:data},
  AbortSignal.any([stop.signal,AbortSignal.timeout(14000)]));
 const report=error=>{if(!stop.signal.aborted)status.textContent=error.message||'Historical packing could not be loaded.';};

 function saved(row) {
  content.replaceChildren(el('h2','Saved historical evidence'),
   el('p',labels[row.cost_state]+' · '+pounds(row.packaging_minor)),
   el('p',stockLabels[row.stock_treatment]),
   el('p','Postage evidence · '+pounds(row.postage_minor)),
   el('p',row.evidence),
   el('p','Recorded '+new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(row.recorded_at))));
  const items=el('ul');
  for(const item of row.materials)items.append(el('li',item.quantity+' × '+item.title));
  if(items.children.length)content.append(items);
 }

 async function historical(route) {
  status.textContent=id?'Historical packing review for '+route.reference+'.':
   'Assign packaging evidence to selected completed orders.';
  if(route?.history){saved(route.history);return;}
  content.append(el('p','Historical review keeps fulfilment closed. Packaging estimates use current evidenced batch prices and are identified in ECLIPSE.'));
  const {materials,batches}=await call('catalogue');
  if(stop.signal.aborted)return;
  const list=el('div');
  const chosen=new Set(id?[id]:[]);
  let page=0;
  const form=el('form','',{className:'qm-history-form'});
  const previewBox=el('section');
  const previewButton=el('button','Preview assignment',{type:'submit'});
  let pending=false;
  const clearPreview=()=>previewBox.replaceChildren();
  if(!id){
   const search=el('input','',{type:'search',maxLength:100,placeholder:'Order reference, product or SKU'});
   const channel=el('select');
   for(const value of ['', 'EBAY','WEBSITE','DIRECT'])channel.append(option(value,value||'All channels'));
   const filters=el('form','',{className:'qm-history-form'});
   filters.append(field('Search',search),field('Sales channel',channel),el('button','Filter',{type:'submit'}));
   content.append(filters,list);
   async function loadList() {
    list.replaceChildren(el('p','Loading completed orders…'));
    const orders=await call('list',{search:search.value,channel:channel.value,page});
    if(stop.signal.aborted)return;
    list.replaceChildren();
    if(!orders.length)list.append(el('p','No historical orders match these filters.'));
    for(const row of orders){
     const line=el('div','',{className:'qm-history-order'});
     const box=el('input','',{type:'checkbox',checked:chosen.has(row.id),disabled:Boolean(row.costState)});
     box.setAttribute('aria-label','Select '+row.reference);
     box.addEventListener('change',()=>{if(box.checked)chosen.add(row.id);else chosen.delete(row.id);clearPreview();});
     line.append(box,link(row.reference,base+'?order='+encodeURIComponent(row.id)),
      el('span',row.channel+(row.date?' · '+row.date:'')+' · '+(labels[row.costState]??'Packaging unrecorded')));
     list.append(line);
    }
    if(page>0){
     const previous=button('Previous page');previous.onclick=()=>{page--;void loadList().catch(report);};list.append(previous);
    }
    if(orders.length===50){
     const next=button('Next page');next.onclick=()=>{page++;void loadList().catch(report);};list.append(next);
    }
   }
   filters.onsubmit=event=>{event.preventDefault();page=0;chosen.clear();clearPreview();void loadList().catch(report);};
   void loadList().catch(report);
  }
  const rows=el('div');
  const treatment=el('select','',{required:true});
  treatment.append(option('','Choose stock treatment'));
  for(const [key,label] of Object.entries(stockLabels))treatment.append(option(key,label));
  const evidence=el('textarea','',{required:true,minLength:3,maxLength:500,rows:3});
  const verified=el('input','',{inputMode:'decimal'});
  const postage=el('input','',{inputMode:'decimal'});
  function addMaterial() {
   if(rows.children.length>=10)return;
   const row=el('div','',{className:'qm-history-material'});
   const material=el('select');
   material.append(option('','Select QUARTERMASTER material'));
   for(const item of materials)material.append(option(item.sku,item.title));
   const qty=el('input','',{type:'number',min:'1',max:'999',step:'1',value:'1'});
   const batch=el('select');
   const batchField=field('Purchase batch',batch);
   const remove=button('Remove material');
   const update=()=>{
    batch.replaceChildren(option('','Select a purchase batch'));
    for(const item of batches.filter(item=>item.sku===material.value)){
     batch.append(option(item.id,item.reference+' ('+item.remaining+' remaining)'));
    }
   };
   material.addEventListener('change',update);update();
   batchField.hidden=treatment.value!=='adjust';
   treatment.addEventListener('change',()=>{batchField.hidden=treatment.value!=='adjust';});
   remove.onclick=()=>{row.remove();clearPreview();};
   row.values=()=>material.value?{sku:material.value,quantity:Number(qty.value),batch:batch.value||null}:null;
   row.append(field('Packaging material',material),field('Quantity per order',qty),batchField,remove);
   rows.append(row);
  }
  addMaterial();
  const add=button('Add material');add.onclick=addMaterial;
  form.append(el('h2',id?'Record historical packing evidence':'Assign an existing packaging configuration'),
   rows,add,field('Stock treatment',treatment));
  if(id)form.append(field('Verified packaging total (£), if evidenced',verified),field('Actual postage (£), if evidenced',postage));
  form.append(field('Supporting evidence or reason for the estimate',evidence),previewButton);
  form.addEventListener('input',clearPreview);
  form.addEventListener('change',clearPreview);
  content.append(form,previewBox);

  form.onsubmit=async event=>{
   event.preventDefault();
   if(pending)return;
   clearPreview();
   if(!chosen.size||chosen.size>50){status.textContent='Select between one and fifty orders.';return;}
   pending=true;previewButton.disabled=true;
   try {
    const data={orders:[...chosen],materials:[...rows.children].map(row=>row.values()).filter(Boolean),
     stock:treatment.value,evidence:evidence.value,verifiedMinor:id?amount(verified):null,postageMinor:id?amount(postage):null};
    const preview=await call('preview',data);
    if(stop.signal.aborted)return;
    const request=document.defaultView.crypto.randomUUID();
    const selected=el('ul');
    for(const row of preview.orders)selected.append(el('li',row.reference));
    for(const row of preview.skipped)selected.append(el('li',(row.reference??'Selected order')+' · '+row.reason));
    previewBox.append(el('h2','Review historical assignment'),
      el('p',preview.orders.length+' eligible orders · '+labels[preview.costState]+' per order · '+pounds(preview.packagingMinor)),
      el('p',stockLabels[preview.stock]+' · Postage '+pounds(preview.postageMinor)),selected);
    for(const item of preview.materials){
     previewBox.append(el('p',item.title+' · '+item.quantity+' per order · stock change '+item.adjustment));
    }
    status.textContent='Review the costs and stock treatment before applying.';
    if(!preview.orders.length)return;
    const apply=button('Apply historical assignment');
    previewBox.append(apply);
    apply.onclick=async()=>{
     apply.disabled=true;pending=true;previewButton.disabled=true;
     try{
      const result=await call('apply',{...data,preview,request});
      if(stop.signal.aborted)return;
      status.textContent='Historical evidence saved for '+result.applied+' order'+(result.applied===1?'':'s')+'.';
      clearPreview();
      if(id){
       const route=await call('route',{order:id});
       if(!stop.signal.aborted&&route.history)saved(route.history);
      }else{
       chosen.clear();
       for(const box of list.querySelectorAll('input:checked')){box.checked=false;box.disabled=true;}
      }
     }catch(error){report(error);apply.disabled=false;}
     finally{pending=false;previewButton.disabled=false;}
    };
   }catch(error){report(error);}
   finally{pending=false;previewButton.disabled=false;}
  };
 }

 async function load(){
  if(!id){await historical(null);return;}
  if(!validId.test(id)){status.textContent='Choose a valid order from Orders.';return;}
  const route=await call('route',{order:id});
  if(stop.signal.aborted)return;
  if(route.route==='active'){legacy=mountLegacy(context);return;}
  if(route.route==='historical'){await historical(route);return;}
  if(route.route==='recorded'){
   status.textContent='Verified packing record for '+route.reference+'.';
   content.append(el('p',route.recorded.sku+' · '+pounds(route.recorded.minor)));
   return;
  }
  status.textContent='This order is not eligible for packing. Check its payment and fulfilment status in Orders.';
 }
 void load().catch(report);
 function lock(){stop.abort();legacy?.lock();root.replaceChildren();}
 return {lock,destroy:lock};
}
