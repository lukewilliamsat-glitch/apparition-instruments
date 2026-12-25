import {renderAssemblies} from './assembly-ui.mjs?build=integrity-1';
import {moveSpecification} from './product-content.mjs?build=sentinel77a-c1';
import {categories,specificationFields,fieldLabels,parseGBP,priceInput} from './data.mjs?v=115d';
import {componentRepository} from './component-repository.mjs?build=sentinel77a-c1';
import {prepareComponentExport} from './component-export.mjs?build=sentinel77a-c1';
import {prepareAssemblyExport} from './assembly-export.mjs?build=sentinel77a-c1';
import {readImage,imageSource} from './images.mjs?build=sentinel77a-c1';
import {kitBindings} from './kit-bindings.mjs?build=sentinel77a-c1';
import {applyPotValues,potChoices,potValues} from './pot-specs.mjs?build=sentinel77a-c1';
import {findOption,matchOption,selectOptions} from './catalogue-options.mjs?build=sentinel77a-c1';
import {applyCapacitorValues,applyBleedValues,capacitanceUnits,bleedTopologies,capacitorValues,bleedValues} from './electrical-specs.mjs?build=sentinel77a-c1';
import {potentiometerDimensions,dimension} from './physical-specs.mjs?build=sentinel77a-c1';
const $=s=>document.querySelector(s),el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
let repository,records=[],optionRows=[],view=new URLSearchParams(location.search).get('view')==='assemblies'?'assemblies':'components',editing=null,stockId=null,draftSpecs={},draftTech={},draftPhysical={},renderedSpecCategory=null,draftProductSpecs=[],draftImage=null,imageVersion=0;
const form=$('#component-form'),field=n=>form.elements.namedItem(n),stockForm=$('#stock-form');
for(const [id,label] of Object.entries(categories))for(const target of [$('#category-filter'),field('category')]){const o=el('option',label);o.value=id;target.append(o);}
function message(text){$('#status').textContent=text;}
async function run(action){try{return await action();}catch(e){message(e.message);return null;}}
const previews=new Set(["4ee87f8664f2e4a67b7e34e35ce0770791478077579dc34d3f9b02f118c65cbd","71a778dd96977f41f6e19c591dd2e09a68446a22e6d6cc0f50ecbcdf536f524c","75b36a9b9a4dd542904860d12b24c795bd208c436f22faaa0e0468c7a50f72c4","ab7676219bfbdcee99c9b1259ffaecaa64daa0930b7ec769c64015fb9fff3b87","b4775d59c3ea1c840b4cbeb7b5101c4dc20c4b93c127eaf34e7d426838d4b824","da399e180be545c91de2c55d5a5e7cb27c7d274d893dc24831869cc0e40fc9db","f42a56e196ab28f3b022cd72f2a629502b2bbf5658620d4dfb9d5d1418f04673"]);
const previewFor=id=>previews.has(id)?'/visual/velocity/'+id+'.webp':null;
import {createList,stockURL,link,button} from './list.mjs?v=delete1';
import {createEditor} from './editor.mjs?v=delete1';
import {reviewDeletion} from './review.mjs?v=delete1';
import {currentAdminOptionRepository} from '../backend/catalogue-options.mjs?build=completion-1';
import {normaliseComponentInput} from './data.mjs?v=115d';
import {createAdminAuth} from './admin-auth.mjs?build=sentinel77a-c1';
import {createAuthenticatedRepositoryTransport} from '../backend/providers.mjs?build=fidelity-1';
import {publicBackendConfig} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {readPublicRows} from '../backend/public-read.mjs?build=sentinel77a-c1';
import {resistance} from './model.mjs?v=refine1';

const query=new URLSearchParams(location.search),catalogue=view!=='assemblies'&&query.get('view')!=='maintenance';
const transport=createAuthenticatedRepositoryTransport(createAdminAuth());
const editor=catalogue?createEditor(form):null;
let baseline=null,saving=false,stockBaseline,loadSeq=0,closed=false,initialised=false,photos=new Map(),photoIds,thumbs=new Map();
const same=(a,b)=>{
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
};
const metadata=p=>Object.fromEntries(Object.entries(p).filter(([key])=>!['image','stock','internalUnitCost','stockUnit'].includes(key)));
async function getPhoto(id){
 if(thumbs.has(id))return thumbs.get(id);
 if(photoIds&&!photoIds.has(id))return null;
 if(!photos.has(id))photos.set(id,repository.imageFor(id).then(imageSource).catch(e=>{photos.delete(id);throw e}));
 return photos.get(id);
}
async function imageIndex(seq){
 // Prefer the existing small, immutable storefront derivatives. Original photos stay on demand.
 const [ids,available]=await Promise.all([
  transport.send('components',{query:'?select=id&image=not.is.null'}).then(r=>r.ok?r.json():null).catch(()=>null),
  readPublicRows({config:publicBackendConfig},'catalogue_delivery_v2','?select=id,image_identity','Catalogue previews').catch(()=>[])
 ]);
 if(seq!==loadSeq||closed)return;
 photoIds=Array.isArray(ids)?new Set(ids.map(p=>p.id)):null;
 thumbs=new Map(available.filter(p=>previewFor(p.image_identity)).map(p=>[p.id,previewFor(p.image_identity)]));
 photos.clear();
}
const renderList=catalogue?createList({
 edit:(id,tab)=>run(()=>openEditor(id,tab)),stock:id=>run(()=>openStock(id)),photo:getPhoto,
 toggle:p=>run(async()=>{
  if(!confirm((p.active?'Deactivate ':'Activate ')+p.name+' in the catalogue?'))return;
  await repository.save({...metadata(p),active:!p.active},p.id,p);
  await loadComponents();render();
  if(records.find(r=>r.id===p.id)?.active!==!p.active)throw Error('Could not verify visibility. Refresh to check.');
  message('Visibility saved.');
 }),
 review:p=>reviewDeletion(p,(id,tab)=>run(()=>openEditor(id,tab)),id=>run(async()=>{
  await loadComponents();render();
  if(records.some(r=>r.id===id))throw Error('Component still listed. Reload to check.');
  message('Component deleted.');
 }))
}):null;
const retry=button('Retry loading',()=>start());
retry.hidden=true;$('#status').after(retry);
let refreshWarning='';
async function loadComponents(seq=++loadSeq){
 const [items,choices]=await Promise.all([repository.list(),catalogue?currentAdminOptionRepository().list():[]]);
 if(seq!==loadSeq||closed)return;
 records=items;optionRows=choices;
}
async function refresh(){
 if(!initialised||closed||document.visibilityState==='hidden'||saving||retry.disabled)return;
 const seq=++loadSeq;
 try{
  await loadComponents(seq);
  if(closed||seq!==loadSeq)return;
  await render();
  if(closed||seq!==loadSeq)return;
  retry.hidden=true;
  if(refreshWarning&&$('#status').textContent===refreshWarning)message('');
  refreshWarning='';
 }catch(e){
  if(closed||seq!==loadSeq)return;
  retry.hidden=false;
  refreshWarning='Refresh failed. Displayed records may be out of date. '+e.message;
  message(refreshWarning);
 }
}
function render(){
 if(!catalogue){
  if(view==='assemblies')return renderAssemblies($('#search').value.toLowerCase().trim(),records);
  return;
 }
 renderList(records,optionRows);
}
async function start(){
 if(closed||retry.disabled)return;
 retry.hidden=true;
 const title=catalogue?'Component Catalogue':view==='assemblies'?'Products / Assemblies':'Settings & maintenance';
 $('.admin-title h1').textContent=title;document.title=title+' | Apparition Admin';
 $('#add-component').hidden=!catalogue;
 if(!catalogue)$('#category-filter').closest('label').hidden=true;
 $('#add-assembly').hidden=true;
 if(!catalogue&&view!=='assemblies')return;
 repository=componentRepository();message('Loading components…');
 retry.disabled=true;
 const seq=++loadSeq;
 $('#main').setAttribute('aria-busy','true');
 try{
  await loadComponents(seq);
  if(closed||seq!==loadSeq)return;
  if(catalogue)await imageIndex(seq);
  else $('#search').value=query.get('q')||'';
  if(closed||seq!==loadSeq)return;
  await render();
  if(closed||seq!==loadSeq)return;
  refreshWarning='';message('');$('#add-component').disabled=false;
  if(!initialised&&catalogue){
   if(query.get('edit')==='component'&&query.get('component'))await run(()=>openEditor(query.get('component')));
   else if(query.get('new')==='component')await run(()=>openEditor());
  }
  initialised=true;
 }catch(e){
  if(closed||seq!==loadSeq)return;
  message('Could not load the shared catalogue. '+e.message);retry.hidden=false;
 }finally{retry.disabled=false;$('#main').removeAttribute('aria-busy')}
}
if(view==='assemblies')$('#search').addEventListener('input',()=>run(render));
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',refresh);
document.addEventListener('admin:conceal',()=>{closed=true;imageVersion++;loadSeq++;photos.clear();thumbs.clear();records=[];$('#table-body').replaceChildren()},{once:true});
function bindStock(){
 const a=link('Open IRONCLAD ↗',stockURL(stockId));a.id='cc-stock-link';
 $('#stock-item').after(a);
}
const changedSpecs=new Set();
form.addEventListener('input',e=>{if(e.target.dataset.spec)changedSpecs.add(e.target.dataset.spec)});
function readFields(){
 const data={specs:draftSpecs,technicalSpecs:draftTech,physicalSpecs:draftPhysical,productSpecifications:draftProductSpecs,
  salePrice:parseGBP(field('salePrice').value),kitPrice:parseGBP(field('kitPrice').value),kitPriceQuantity:Number(field('kitPriceQuantity').value)};
 if(!editing){data.stock=field('stock').value;data.stockUnit=field('category').value==='other'?field('stockUnit').value:'item'}
 if(!editing||!same(draftImage,originalImage))data.image=draftImage;
 for(const k of ['sku','name','category','description','productTitle','shortDescription','fullDescription','fitmentGuidance','installationGuidance','included','technicalNotes','qcStatement'])data[k]=field(k).value;
 for(const k of ['active','individually','inKits'])data[k]=field(k).checked;
 const key=field('manufacturerChoice').value,chosen=findOption(optionRows,'manufacturer',key);
 if(key&&!chosen&&key!=='__legacy__')throw Error('Choose an available manufacturer.');
 data.manufacturerKey=chosen?.option_key||(key==='__legacy__'?baseline?.manufacturerKey:'')||'';
 data.manufacturer=chosen?.label||(key==='__legacy__'?baseline?.manufacturer:'')||'';
 if(baseline&&key===originalMaker){data.manufacturerKey=baseline.manufacturerKey;data.manufacturer=baseline.manufacturer}
 if(baseline&&baseline.kitPriceQuantity==null&&data.kitPriceQuantity===1)data.kitPriceQuantity=null;
 return data;
}
let originalMaker;
function captureSpecs(){
 if(changedSpecs.size||!editing){
  for(const key of changedSpecs){
   const c=$('#spec-fields').querySelector('[data-spec="'+key+'"]');
   if(c&&c.value==='')delete draftSpecs[key];
  }
  collectSpecs();changedSpecs.clear();
 }
 collectPhysical();
}
field('category').addEventListener('change',()=>{
 try{
  captureSpecs();
  field('stockUnit').disabled=!!editing||field('category').value!=='other';
  renderSpecs();editor.preview();
 }catch(e){field('category').value=renderedSpecCategory;editor.fail(e.message);editor.show(1)}
});
form.addEventListener('submit',async e=>{
 e.preventDefault();
 if(saving||closed||form.querySelector('[type=submit]').disabled)return;
 saving=true;editor.lock(true);$('#editor-error').textContent='';
 let applied=false,verified=false;
 try{
  captureSpecs();
  if(field('category').value!=='potentiometers')draftPhysical={};
  if($('#image-error').textContent&&$('#image-file').files.length){editor.show(4);throw Error('Replace the rejected image or clear the file selection.')}
  const data=readFields();
  editor.validate(data);
  const expected=normaliseComponentInput(data,records,editing);
  if(!baseline||!same(metadata(expected),metadata(baseline))||Object.hasOwn(data,'image')){
   if(editing&&Object.hasOwn(data,'image')&&!same(originalImage,await repository.imageFor(editing)))throw Error('Photo changed elsewhere. Reopen before replacing it.');
   const saved=await repository.save(data,editing,baseline);
   applied=true;editing=saved.id;editor.saved(saved);
   await loadComponents();
   const actual=records.find(p=>p.id===editing);
   if(!actual||!same(metadata(actual),metadata(expected)))throw Error('Component readback differs. Reopen to review before retrying.');
   baseline=actual;originalMaker=field('manufacturerChoice').value;
   if(Object.hasOwn(data,'image')){
    if(!same(await repository.imageFor(editing),draftImage))throw Error('Photo readback differs. Reopen and check Media.');
    originalImage=draftImage;thumbs.delete(editing);photos.set(editing,Promise.resolve(imageSource(draftImage)));
    if(draftImage)photoIds?.add(editing);else photoIds?.delete(editing);
   }
   render();
  }
  verified=true;
  if(editor.changed()){
   if(!applied){
    await loadComponents();
    const live=records.find(p=>p.id===editing);
    if(!live||!same(metadata(live),metadata(baseline)))throw Error('Component changed elsewhere. Reopen before editing its model.');
   }
   editor.show(5);await editor.persist(editing);
  }
  if(closed)return;
  $('#component-dialog').close();message('Component saved and checked.');
 }catch(err){
  editor.fail((verified&&applied?'Component saved. Model change unconfirmed. ':applied?'Component write accepted. Check the remaining changes. ':'')+err.message);
 }finally{saving=false;editor.lock(false)}
});
start();

function collectSpecs(){
 const category=renderedSpecCategory,values={};
 for(const input of $('#spec-fields').querySelectorAll('[data-spec]')){
  const key=input.dataset.spec;
  if(category==='potentiometers'&&['Resistance','Type','Shaft','Taper'].includes(key))values[key]=input.value;
  else if(category==='capacitors'&&['Value','ValueUnit','Voltage'].includes(key))values[key]=input.value;
  else if(category==='treble-bleeds'&&['Topology','Capacitor','CapacitorUnit','Resistor'].includes(key))values[key]=input.value;
  else draftSpecs[key]=input.value;
 }
 let resolved;
 if(category==='potentiometers'){
  const keys={};for(const [field,set,property] of [['Type','pot_type','typeKey'],['Shaft','pot_shaft','shaftKey'],['Taper','pot_taper','taperKey']]){
   const choice=findOption(optionRows,set,values[field]);if(choice){keys[property]=choice.option_key;values[field]=set==='pot_taper'?({audio:'A / Audio',linear:'B / Linear',reverse_audio:'C / Reverse Audio'}[choice.option_key]||choice.label):set==='pot_shaft'?({short:'Short',long:'Long'}[choice.option_key]||choice.label):choice.option_key==='push_pull'?'Push/Pull':choice.label;}
   else if(values[field]==='__legacy__')values[field]=draftSpecs[field]||'';
  }
  resolved=applyPotValues(draftSpecs,values);
  resolved.technicalSpecs.potentiometer={...resolved.technicalSpecs.potentiometer,...keys};
 }
 if(category==='capacitors')resolved=applyCapacitorValues(draftSpecs,{value:values.Value,unit:values.ValueUnit,voltage:values.Voltage});
 if(category==='treble-bleeds')resolved=applyBleedValues(draftSpecs,{topology:values.Topology,value:values.Capacitor,unit:values.CapacitorUnit,resistor:values.Resistor});
 if(resolved){draftSpecs=resolved.specs;draftTech={...draftTech,...resolved.technicalSpecs};}
}
function collectPhysical(){
 if(renderedSpecCategory!=='potentiometers')return;
 const pot={};for(const control of document.querySelectorAll('#physical-fields [data-dimension]'))if(control.value.trim())pot[control.dataset.dimension]=dimension(Number(control.value),control.dataset.label);
 draftPhysical=Object.keys(pot).length?{potentiometer:pot}:{};
}
function renderPhysical(){
 const pot=field('category').value==='potentiometers',root=$('#physical-fields');$('#physical-fieldset').hidden=!pot;root.replaceChildren();if(!pot)return;
 for(const [key,title] of potentiometerDimensions){const label=el('label',title),pair=el('span');pair.className='physical-value';const input=el('input');input.type='number';input.min='0.001';input.max='1000';input.step='0.001';input.dataset.dimension=key;input.dataset.label=title;input.value=draftPhysical.potentiometer?.[key]??'';const unit=el('span','mm');unit.className='mm-unit';pair.append(input,unit);label.append(pair);root.append(label);}
}
function renderSpecs(){
 const root=$('#spec-fields'),category=field('category').value,item={specs:draftSpecs,technicalSpecs:draftTech},pot=category==='potentiometers',cap=category==='capacitors',bleed=category==='treble-bleeds';
 const values=pot?potValues(item):cap?capacitorValues(item):bleed?bleedValues(item):{};
 renderedSpecCategory=category;root.replaceChildren();
 const input=(label,key,value,kind='text')=>{const control=el(kind);control.dataset.spec=key;if(kind==='input'){control.type='number';control.min='0.000001';control.step='any';control.max='1000000';}control.value=value??'';label.append(control);return control;};
 const select=(label,key,chosen,choices)=>{const control=el('select');control.dataset.spec=key;for(const [value,title] of choices){const option=el('option',title);option.value=value;control.append(option);}control.value=chosen??'';label.append(control);return control;};
 const units=(label,key,chosen)=>select(label,key,chosen,capacitanceUnits.map(unit=>[unit,unit]));
 for(const key of specificationFields[category]||[]){const label=el('label',fieldLabels[key]||key);
  if(pot&&key==='Resistance'){input(label,key,values.Resistance??(resistance(draftSpecs.Resistance)/1000||''),'input');label.append(el('small','kΩ · numeric value only'));}
  else if(pot&&potChoices[key]){
   const setName={Type:'pot_type',Shaft:'pot_shaft',Taper:'pot_taper'}[key],property={Type:'typeKey',Shaft:'shaftKey',Taper:'taperKey'}[key];
   const current=draftTech.potentiometer?.[property]||matchOption(optionRows,setName,values[key])?.option_key;
   const choices=optionRows.length?selectOptions(optionRows,setName,current,values[key]).map(option=>[option.option_key,option.label]):potChoices[key].map(option=>[option,option]);
   if(values[key]&&!current&&!choices.some(([value])=>value===values[key]))choices.push(['__legacy__','Legacy: '+values[key]]);
   select(label,key,current||values[key]?'__legacy__'===choices.at(-1)?.[0]&&!current?'__legacy__':current||values[key]:'',[['','Not specified'],...choices]);
  }
  else if(cap&&key==='Value'){const pair=el('span');pair.className='electrical-value';input(pair,key,values.capacitance?.value,'input');units(pair,'ValueUnit',values.capacitance?.unit||'µF');label.append(pair);if(draftSpecs.Value&&!values.capacitance)label.append(el('small','Unrecognised legacy value retained until a numeric value and unit are entered.'));}
  else if(cap&&key==='Voltage'){input(label,key,values.voltageV,'input');label.append(el('small','V · numeric value only'));if(draftSpecs.Voltage&&!values.voltageV)label.append(el('small','Unrecognised legacy voltage retained.'));}
  else if(bleed&&key==='Topology'){select(label,key,values.topology,[['','Not specified'],...(optionRows.length?selectOptions(optionRows,'bleed_topology',values.topology).map(option=>[option.option_key,option.label]):Object.entries(bleedTopologies))]);if(draftSpecs.Topology&&!values.topology)label.append(el('small','Unrecognised legacy configuration retained.'));}
  else if(bleed&&key==='Capacitor'){const pair=el('span');pair.className='electrical-value';input(pair,key,values.capacitor?.value,'input');units(pair,'CapacitorUnit',values.capacitor?.unit||'nF');label.append(pair);if(draftSpecs.Capacitor&&!values.capacitor)label.append(el('small','Unrecognised legacy capacitor value retained.'));}
  else if(bleed&&key==='Resistor'){input(label,key,values.resistorKohms??(resistance(draftSpecs.Resistor)/1000||''),'input');label.append(el('small','kΩ · leave blank for capacitor-only networks'));}
  else{const control=el('input');control.dataset.spec=key;control.value=draftSpecs[key]||'';control.maxLength=300;label.append(control);}
  root.append(label);
 }
 if(bleed){const topology=root.querySelector('[data-spec="Topology"]'),resistor=root.querySelector('[data-spec="Resistor"]');
  const visibility=()=>{const only=topology.value==='capacitor';resistor.closest('label').hidden=only;if(only)resistor.value='';};topology.addEventListener('change',visibility);visibility();}
 renderPhysical();
}
function manufacturerOptions(value='',savedKey=''){
 const select=field('manufacturerChoice');select.replaceChildren();const selected=savedKey||matchOption(optionRows,'manufacturer',value)?.option_key||'';
 const choices=optionRows.length?selectOptions(optionRows,'manufacturer',selected,value).map(option=>[option.option_key,option.label]):[...new Set(records.map(item=>item.manufacturer).filter(Boolean))].sort().map(name=>[name,name]);
 for(const [key,title] of [['','Not specified'],...choices]){const option=el('option',title);option.value=key;select.append(option);}
 if(selected&&!choices.some(([key])=>key===selected)){const o=el('option','Saved: '+(value||selected));o.value='__legacy__';select.append(o);}
 else if(value&&!selected&&!choices.some(([key])=>key===value)){const legacy=el('option','Legacy: '+value);legacy.value='__legacy__';select.append(legacy);}
 select.value=selected||value?selected|| (choices.some(([key])=>key===value)?value:'__legacy__'):'';
 if(selected&&select.selectedIndex<0)select.value='__legacy__';
 field('manufacturer').value=value;$('#manufacturer-other').hidden=true;
}
let originalImage=null;
async function openEditor(id=null,tab=0){
 const request=++imageVersion;
 let savedImage=null;
 if(id && repository.imageFor){
  try{savedImage=await repository.imageFor(id);}
  catch(error){if(imageVersion===request)message(error.message);return;}
  if(imageVersion!==request)return;
 }
 form.querySelector('[data-pack-link]')?.remove();
 if(id){const a=document.createElement('a');a.dataset.packLink='';a.href='/admin/bundles/?component='+encodeURIComponent(id);a.textContent='Selling configurations · singles, pairs & bundles ↗';a.rel='noopener';a.target='_blank';form.prepend(a)}
 if(closed)return;changedSpecs.clear();editing=id;const item=id?records.find(x=>x.id===id):{sku:'',name:'',manufacturer:'',category:'potentiometers',description:'',stock:0,active:true,individually:false,inKits:false,specs:{}};if(!item)throw new Error('Component not found.');form.reset();form.querySelector('[type=submit]').disabled=false;for(const key of ['sku','name','category','description','stock','productTitle','shortDescription','fullDescription','fitmentGuidance','installationGuidance','included','technicalNotes','qcStatement'])field(key).value=item[key]??'';baseline=id?item:null;manufacturerOptions(item.manufacturer,item.manufacturerKey);originalMaker=field('manufacturerChoice').value;for(const key of ['active','individually','inKits'])field(key).checked=!!item[key];draftSpecs={...item.specs};draftTech=structuredClone(item.technicalSpecs??{});draftPhysical=structuredClone(item.physicalSpecs??{});draftProductSpecs=structuredClone(item.productSpecifications??[]);renderProductSpecs();$('#product-spec-status').textContent='';draftImage=repository.imageFor?savedImage:item.image??null;originalImage=draftImage;imageVersion++;$('#image-file').value='';$('#image-error').textContent='';field('internalUnitCost').value=priceInput(item.internalUnitCost);field('stockUnit').value=item.stockUnit||'item';field('kitPriceQuantity').value=item.kitPriceQuantity||1;$('#master-price-quantity').hidden=!!kitBindings[id];field('stockUnit').disabled=item.category!=='other';field('salePrice').value=priceInput(item.salePrice);field('kitPrice').value=priceInput(item.kitPrice);priceVisibility();imagePreview();renderSpecs();$('#editor-title').textContent=id?'Edit component':'Add component';$('#editor-error').textContent='';editor.start(item,()=>draftImage,tab);$('#component-dialog').showModal();}
function stockMode(){const adjust=stockForm.elements.mode.value==='adjust';stockForm.elements.quantity.min=adjust?'':0;$('#stock-help').textContent=adjust?'Enter a positive quantity to add stock, or a negative quantity to remove it.':'Enter the total quantity on hand.';}
function openStock(id){const item=records.find(x=>x.id===id);if(!item)throw new Error('Component not found.');stockId=id;stockBaseline=item.stock;if(!$('#cc-stock-link'))bindStock();$('#cc-stock-link').href=stockURL(id);stockForm.reset();stockForm.elements.mode.value='set';stockForm.elements.quantity.value=item.stock;$('#stock-item').textContent=item.name+' · Current stock: '+item.stock;$('#stock-error').textContent='';stockMode();$('#stock-dialog').showModal();}
stockForm.elements.mode.addEventListener('change',()=>{stockMode();stockForm.elements.quantity.value=stockForm.elements.mode.value==='adjust'?0:records.find(x=>x.id===stockId).stock;});
stockForm.addEventListener('submit',async e=>{e.preventDefault();const submit=stockForm.querySelector('[type=submit]');submit.disabled=true;try{const wanted=Number(stockForm.elements.quantity.value)+(stockForm.elements.mode.value==='adjust'?stockBaseline:0);
 await repository.changeStock(stockId,stockForm.elements.quantity.value,stockForm.elements.mode.value,stockBaseline);await loadComponents();render();
 if(records.find(r=>r.id===stockId)?.stock!==wanted)throw Error('Stock could not be verified. Reopen Stock before retrying.');$('#stock-dialog').close();message('Stock saved to shared inventory.');}catch(error){$('#stock-error').textContent=error.message;}finally{submit.disabled=false;}});
for(const b of document.querySelectorAll('[data-close]:not([data-close=component-dialog])'))b.addEventListener('click',()=>$('#'+b.dataset.close).close());
$('#add-component').addEventListener('click',()=>run(()=>openEditor()));
let pendingExport=null;
$('#preview-component-export').addEventListener('click',()=>{
 pendingExport=null;$('#download-component-export').hidden=true;
 try{
  const snapshot=prepareComponentExport(window.localStorage);
  pendingExport=snapshot;
  const {componentCount,inventoryCount,embeddedImages,objectImages}=snapshot.summary;
  $('#component-export-summary').textContent=`Ready: ${componentCount} Components, ${inventoryCount} stock quantities; ${embeddedImages.length} embedded images and ${objectImages.length} object references. Review this browser's data before downloading.`;
  $('#download-component-export').hidden=false;
 }catch(error){$('#component-export-summary').textContent=error.message;}
});
$('#download-component-export').addEventListener('click',()=>{
 try{
  if(!pendingExport)throw new Error('Preview the export first.');
  const latest=prepareComponentExport(window.localStorage);
  if(latest.payload.raw!==pendingExport.payload.raw){pendingExport=null;$('#download-component-export').hidden=true;throw new Error('Component data changed since preview. Preview again to export the latest values.');}
  const blob=new Blob([JSON.stringify(pendingExport.payload)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='apparition-components-inventory-'+pendingExport.payload.exportedAt.slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  $('#component-export-summary').textContent='Private export downloaded. Keep the JSON file intact for migration review.';
 }catch(error){$('#component-export-summary').textContent=error.message;}
});
let pendingAssemblyExport=null;
$('#preview-assembly-export').addEventListener('click',()=>{
 pendingAssemblyExport=null;$('#download-assembly-export').hidden=true;
 try{
  const snapshot=prepareAssemblyExport(window.localStorage);
  pendingAssemblyExport=snapshot;
  const {assemblyCount,kitDefinitionCount,bomRows,storedVersion,kitDefinitions,lesPaulFound}=snapshot.summary;
  $('#assembly-export-summary').textContent=`Saved v${storedVersion}: ${assemblyCount} Assemblies, ${kitDefinitionCount} Kit Definitions, ${bomRows} BOM rows. Les Paul: ${lesPaulFound?'present':'not found'}. ${kitDefinitions.map(kit=>kit.name+' ('+kit.family+')').join('; ')||'No wiring kits'}. No data changed.`;
  $('#download-assembly-export').hidden=false;
 }catch(error){$('#assembly-export-summary').textContent=error.message;}
});
$('#download-assembly-export').addEventListener('click',()=>{
 try{
  if(!pendingAssemblyExport)throw new Error('Preview the Assembly export first.');
  const latest=prepareAssemblyExport(window.localStorage);
  if(latest.payload.raw!==pendingAssemblyExport.payload.raw){pendingAssemblyExport=null;$('#download-assembly-export').hidden=true;throw new Error('Assembly data changed since preview. Preview again to export current values.');}
  const blob=new Blob([JSON.stringify(pendingAssemblyExport.payload)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='apparition-assemblies-kit-definitions-'+pendingAssemblyExport.payload.exportedAt.slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  $('#assembly-export-summary').textContent='Private Assembly export downloaded. Keep the JSON intact for migration validation.';
 }catch(error){$('#assembly-export-summary').textContent=error.message;}
});
function priceVisibility(){
 $('#sale-price-field').hidden=!field('individually').checked;$('#kit-price-field').hidden=!field('inKits').checked;
 const binding=kitBindings[editing];$('#kit-price-basis').textContent=binding?'Charge covers '+binding.basis+'. Independent of retail price.':'Not linked to an existing kit option. Price is saved for later compatibility assignment.';
}
function imagePreview(){const image=$('#image-preview'),source=imageSource(draftImage);image.hidden=!source;if(source)image.src=source;else image.removeAttribute('src');$('#no-image').hidden=!!source;$('#remove-image').hidden=!draftImage;$('#image-upload-label').textContent=draftImage?'Replace image':'Upload image';}
for(const key of ['individually','inKits'])field(key).addEventListener('change',priceVisibility);
$('#image-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;const request=++imageVersion;form.querySelector('[type=submit]').disabled=true;$('#image-error').textContent='';try{const image=await readImage(file);if(request!==imageVersion)return;draftImage=image;imagePreview();editor.preview();}catch(error){if(request===imageVersion)$('#image-error').textContent=error.message;}finally{if(request===imageVersion)form.querySelector('[type=submit]').disabled=false;}});
$('#remove-image').addEventListener('click',()=>{imageVersion++;draftImage=null;$('#image-file').value='';$('#image-error').textContent='';form.querySelector('[type=submit]').disabled=false;imagePreview();});

function renderProductSpecs(focusIndex=null,action=null){
 const root=$('#product-specifications');root.replaceChildren();
 draftProductSpecs.forEach((row,index)=>{
  const group=el('div');group.className='product-spec-row';group.setAttribute('role','group');group.setAttribute('aria-label','Specification '+(index+1));
  for(const key of ['label','value']){const label=el('label',key==='label'?'Label':'Value'),input=el('input');input.value=row[key];input.maxLength=key==='label'?300:1000;input.setAttribute('aria-label','Specification '+(index+1)+' '+key);input.addEventListener('input',()=>{row[key]=input.value;});label.append(input);group.append(label);}
  const actions=el('div');actions.className='product-spec-actions';
  for(const [name,direction] of [['Move up',-1],['Move down',1],['Remove',0]]){const button=el('button',name);button.type='button';button.dataset.action=name;button.setAttribute('aria-label',name+' specification '+(index+1));button.disabled=direction===-1&&index===0||direction===1&&index===draftProductSpecs.length-1;button.addEventListener('click',()=>{
   if(direction)draftProductSpecs=moveSpecification(draftProductSpecs,index,direction);else draftProductSpecs.splice(index,1);
   renderProductSpecs(Math.min(Math.max(0,index+direction),draftProductSpecs.length-1),name);$('#product-spec-status').textContent=direction?'Specification moved. Save component to keep this order.':'Specification removed. Save component to keep this change.';
  });actions.append(button);}group.append(actions);root.append(group);
 });
 $('#add-product-specification').disabled=draftProductSpecs.length>=100;
 if(focusIndex!==null){const group=root.children[focusIndex],target=group?.querySelector(`[data-action="${action}"]:not(:disabled)`);(target||group?.querySelector('input')||$('#add-product-specification')).focus();}
}
$('#add-product-specification').addEventListener('click',()=>{if(draftProductSpecs.length>=100)return;draftProductSpecs.push({label:'',value:''});renderProductSpecs(draftProductSpecs.length-1);});

document.addEventListener('assemblies-changed',()=>{if(view==='assemblies')run(render);});
