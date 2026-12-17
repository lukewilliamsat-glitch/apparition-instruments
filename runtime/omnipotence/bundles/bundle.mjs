import {publicBackendConfig as config} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {moneyInput} from '../../commercial/offers.mjs?build=omni1';
const money=n=>n==null?'Unknown':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);
export function estimate(parts,products,mode,value){
 let gross=0,cost=0,capacity=Infinity;
 for(const p of parts){
  const c=products.find(c=>c.id===p.componentId),q=p.quantity;
  if(!c||!Number.isInteger(q)||q<1||q>99)throw Error('Check component quantities.');
  gross+=c.price*q;
  capacity=Math.min(capacity,Math.floor((c.available??0)/q));
  cost=c.unitMicro==null||cost==null?null:cost+c.unitMicro*q;
 }
 const price=mode==='sum'?gross:mode==='fixed'?value:gross-(mode==='percent'?Math.round(gross*value/10000):value);
 return {price,cost:cost==null||!parts.length?null:Math.round(cost/10000),capacity:parts.length?capacity:0};
}
export async function mountAdminWorkspace({document:d,auth}){
 const $=id=>d.getElementById(id),el=(t,x)=>{let n=d.createElement(t);n.textContent=x;return n};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
 const notice=(x,error=false)=>{$('notice').textContent=x;$('notice').className=error?'error':''};
 const rpc=async(name,body={})=>{
  const token=await auth.accessToken({bounded:true});
  const r=await fetch(config.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(12000)});
  const json=await r.json();if(!r.ok)throw Error(json?.message||'Unable to save. Reload to check the latest version.');return json;
 };
 let products=[],rules=[],current,parts=[],dirty=false,busy=false,parent=null;
 const from=new URLSearchParams(location.search).get('component');
 const canLeave=()=>!busy&&(!dirty||confirm('Discard unsaved changes?'));
 function changed(){dirty=true;notice('Unsaved changes');metrics()}
 function amount(){return $('mode').value==='sum'?0:moneyInput($('amount').value)}
 function metrics(){
  const mode=$('mode').value;$('amount').disabled=$('valuebox').hidden=mode==='sum';$('unit').textContent=mode==='percent'?'Discount (%)':mode==='fixed'?'Price (£)':'Discount (£)';
  $('amount').max=mode==='percent'?'99.99':'1000000';
  const grid=$('metrics');grid.replaceChildren();
  try{
   const {price,cost,capacity}=estimate(parts,products,mode,amount());
   for(const [label,value] of [['Available',capacity],['Selling price',money(price)],['Acquisition',money(cost)],['Before fees & postage',money(cost==null?null:price-cost)]]){const cell=el('div','');cell.append(el('span',label),el('b',value));grid.append(cell)}
  }catch{grid.append(el('p','Enter a valid price and whole quantities.'))}
 }
 function paint(){
  $('parts').replaceChildren();
  for(const p of parts){
   const c=products.find(x=>x.id===p.componentId),name=c?.name||p.componentId,box=el('div',''),n=el('div',name);
   box.className='part';n.append(el('small',(c?.sku||'Unavailable')+' · '+(c?.available??'Unknown')+' available'));
   const q=el('input','');q.type='number';q.required=true;q.min=1;q.max=99;q.value=p.quantity;q.setAttribute('aria-label','Units of '+name);q.oninput=()=>{p.quantity=q.valueAsNumber;changed()};
   box.append(n,q,button('Remove',()=>{parts=parts.filter(x=>x!==p);paint();changed()}));$('parts').append(box);
  }metrics();
 }
 function list(){
  $('list').replaceChildren();if(!rules.length)$('list').append(el('p','No saved configurations.'));
  for(const r of rules){const b=button(r.name,()=>{if(canLeave())edit(r)});b.append(el('small',r.state+' · '+r.data.sku));b.setAttribute('aria-pressed',String(r.id===current?.id));$('list').append(b)}
 }
 function edit(r=null,copy=false,upgrade=false){
  current=copy?null:r;parent=upgrade?r.id:copy?null:r?.data.upgradeOf||null;
  $('editor').hidden=false;$('title').textContent=upgrade?'New upgrade option':current?'Edit configuration':'New configuration';
  $('name').value=(r?.name||'')+(copy?(upgrade?' + ':' copy'):'');$('description').value=r?.description||'';$('sku').value=copy?'':r?.data.sku||'';
  $('sku').readOnly=!!current&&current.state!=='draft';$('state').textContent=current?.state||'Draft';
  $('mode').value=r?.data.pricing||'sum';$('amount').value=r?.data.priceMinor?(r.data.priceMinor/100).toFixed(2):'';
  $('website').checked=r?.data.website??true;$('search').value='';$('results').replaceChildren();
  parts=structuredClone(r?.data.parts||(!copy&&products.some(c=>c.id===from)?[{componentId:from,quantity:2}]:[]));
  for(const id of ['variant','copy','archive','activate'])$(id).hidden=!current;
  $('variant').hidden=!current||!!parent;
  $('activate').textContent=current?.state==='active'?'Disable':'Activate';
  $('save').textContent=current?.state==='active'?'Save active configuration':current?'Save changes':'Save draft';
  $('hint').textContent=parent?'Give this upgrade its own SKU, contents and price. The base option stays available.':'Each sale deducts the component quantities above. An upgrade is sold as a separate choice.';
  dirty=false;list();paint();
 }
 async function save(state){
  if(busy||!$('editor').reportValidity())return;
  if(!parts.length||parts.reduce((s,p)=>s+p.quantity,0)<2)return notice('Add at least two physical units.',true);
  if(state==='active'&&!confirm('Publish this configuration with the displayed contents and pricing?'))return;
  if(state==='archived'&&!confirm('Remove this configuration from sale and archive its history?'))return;
  busy=true;$('editor').inert=true;
  try{
   const data={parts,sku:$('sku').value.trim().toUpperCase(),website:$('website').checked,pricing:$('mode').value,priceMinor:amount(),products:[],categories:[],exclude:[],...(parent?{upgradeOf:parent}:{})};
   const saved=await rpc('coronation122b_save_rule',{p_id:current?.id??null,p_expected:current?.revision??0,p_rule:{kind:'bundle',name:$('name').value.trim(),description:$('description').value.trim(),priority:current?.priority??100,state,data}});
   rules=rules.filter(r=>r.id!==saved.id);if(state!=='archived')rules.unshift(saved);edit(state==='archived'?null:saved);notice(state==='archived'?'Configuration archived.':'Saved · '+saved.state);
  }catch(e){notice(e.message,true)}finally{busy=false;$('editor').inert=false}
 }
 $('editor').onsubmit=e=>{e.preventDefault();save(current?.state||'draft')};
 $('editor').oninput=e=>{if(e.target.id!=='search')changed()};
 $('copy').onclick=()=>edit(current,true);$('variant').onclick=()=>edit(current,true,true);
 $('archive').onclick=()=>save('archived');$('activate').onclick=()=>save(current.state==='active'?'paused':'active');
 $('new').onclick=()=>{if(canLeave())edit()};$('new').disabled=true;
 $('search').oninput=()=>{
  const query=$('search').value.trim().toLowerCase();$('results').replaceChildren();if(!query)return;
  const matches=products.filter(c=>(c.name+' '+c.sku).toLowerCase().includes(query)&&!parts.some(x=>x.componentId===c.id)).slice(0,20);
  for(const c of matches)$('results').append(button(c.name+' · '+c.sku,()=>{parts.push({componentId:c.id,quantity:1});$('search').value='';$('results').replaceChildren();paint();changed()}));
  if(!matches.length)$('results').append(el('p','No matching components.'));
 };
 try{
  [products,rules]=await Promise.all([rpc('nexus_bundle_components'),rpc('coronation122b_workspace')]);
  rules=rules.filter(r=>r.kind==='bundle'&&r.data.sku);$('new').disabled=false;
  const product=products.find(p=>p.id===from);
  if(product){
   $('offers').append(el('h3',product.name));
   for(const o of product.offers||[])$('offers').append(el('p',o.sku+' · '+o.listing+' · '+o.units+' per sale · '+(product.available==null?'Unknown':Math.floor(product.available/o.units))+' available'));
  }
  edit(from?null:rules.find(r=>r.id===new URLSearchParams(location.search).get('edit'))||rules[0]);notice('');
 }catch(e){notice(e.message,true)}
}
