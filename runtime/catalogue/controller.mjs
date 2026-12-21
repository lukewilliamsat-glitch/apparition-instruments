import {createList,stockURL,link,button} from './list.mjs?v=refine1';
import {createEditor} from './editor.mjs?v=refine2';
import {reviewDeletion} from './review.mjs?v=refine1';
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
  message('Unused component deleted.');
 }))
}):null;
const retry=button('Retry loading',()=>start());
retry.hidden=true;$('#status').after(retry);
async function loadComponents(){
 const seq=++loadSeq;
 const [items,choices]=await Promise.all([repository.list(),catalogue?currentAdminOptionRepository().list():[]]);
 if(seq!==loadSeq||closed)return;
 records=items;optionRows=choices;
}
async function refresh(){
 if(!initialised||closed||document.visibilityState==='hidden'||saving)return;
 try{await loadComponents();await render();retry.hidden=true}
 catch(e){retry.hidden=false;message('Refresh failed. Displayed records may be out of date. '+e.message)}
}
function render(){
 if(!catalogue){
  if(view==='assemblies')return renderAssemblies($('#search').value.toLowerCase().trim(),records);
  return;
 }
 renderList(records,optionRows);
}
async function start(){
 retry.hidden=true;
 const title=catalogue?'Component Catalogue':view==='assemblies'?'Products / Assemblies':'Settings & maintenance';
 $('.admin-title h1').textContent=title;document.title=title+' | Apparition Admin';
 $('#add-component').hidden=!catalogue;
 if(!catalogue)$('#category-filter').closest('label').hidden=true;
 $('#add-assembly').hidden=true;
 if(!catalogue&&view!=='assemblies')return;
 repository=componentRepository();message('Loading components…');
 $('#main').setAttribute('aria-busy','true');
 try{
  await loadComponents();
  if(closed)return;
  if(catalogue)await imageIndex(loadSeq);
  else $('#search').value=query.get('q')||'';
  if(closed)return;
  await render();message('');$('#add-component').disabled=false;
  if(!initialised&&catalogue){
   if(query.get('edit')==='component'&&query.get('component'))await run(()=>openEditor(query.get('component')));
   else if(query.get('new')==='component')await run(()=>openEditor());
  }
  initialised=true;
 }catch(e){message('Could not load the shared catalogue. '+e.message);retry.hidden=false}
 finally{$('#main').removeAttribute('aria-busy')}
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
