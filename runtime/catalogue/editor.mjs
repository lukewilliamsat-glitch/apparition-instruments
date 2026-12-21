import {node,button,link,artwork,stockURL,gbp} from './list.mjs?v=refine1';
import {advice} from './model.mjs?v=refine1';
import {illustration} from '../collection/physical.mjs';
import {imageSource} from './images.mjs?build=sentinel77a-c1';
import {createVaultRepository} from '../specimen-vault/repository.mjs';
import {createAdminAuth} from './admin-auth.mjs?build=sentinel77a-c1';
import {parseGBP} from './data.mjs?v=115d';
const $=s=>document.querySelector(s);
const vaultURL=id=>'/admin/specimen-vault/?specimen='+encodeURIComponent(id);
export function createEditor(form){
 const dialog=form.closest('dialog'),heading=$('#editor-title'),header=heading.parentElement,field=k=>form.elements.namedItem(k);
 const tabs=node('div',null,'cc-tabs'),workspace=node('div',null,'cc-work'),pages=node('div'),aside=node('aside',null,'cc-preview'),indicator=node('span',null,'cc-dirty'),error=$('#editor-error');
 const names=['General','Specifications','Stock & pricing','Storefront','Media','Digital assets'];
 const sets=Array.from(form.querySelectorAll(':scope > fieldset'));
 const [general,stock,pricing,internal,content,media,electrical,physical]=sets;
 const assets=node('fieldset'),stockLink=link('Open IRONCLAD ↗',''),art=node('div',null,'cc-illustration');
 const save=form.querySelector('[type=submit]'),close=header.querySelector('button');
 header.insertBefore(indicator,close);header.append(save);form.querySelector('.dialog-actions').remove();
 indicator.setAttribute('role','status');
 header.after(error,tabs,workspace);workspace.append(pages,aside);
 general.append(form.querySelector('.flags'));stock.append(stockLink);
 internal.querySelector('legend').textContent='Stock unit & price basis';
 // Legacy private cost is preserved by the repository. No manual acquisition estimate.
 field('internalUnitCost').closest('label').hidden=true;
 media.append(art);
 tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Component sections');
 let tab=0,dirty=false,busy=false,component,previewImage,category;
 const panes=[[general],[electrical,physical],[stock,pricing,internal],[content],[media],[assets]].map((groups,i)=>{
  const b=button(names[i],()=>show(i));b.id='cc-tab-'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls','cc-page-'+i);tabs.append(b);
  const pane=node('div');pane.id='cc-page-'+i;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',b.id);pane.append(...groups);pages.append(pane);return pane;
 });
 function show(i){
  tab=i;panes.forEach((p,k)=>{p.hidden=i!==k;const b=tabs.children[k];b.tabIndex=i===k?0:-1;b.setAttribute('aria-selected',String(i===k))});
  workspace.scrollTop=0;
  if(dialog.open)tabs.children[i].scrollIntoView({block:'nearest',inline:'nearest'});
 }
 tabs.onkeydown=e=>{
  const i=({ArrowLeft:(tab+5)%6,ArrowRight:(tab+1)%6,Home:0,End:5})[e.key];
  if(i==null)return;e.preventDefault();show(i);tabs.children[i].focus();
 };
 function mark(){dirty=true;indicator.textContent='Unsaved changes';indicator.dataset.dirty='true'}
 function clean(){dirty=false;indicator.textContent=component?.id?'Saved':'New record';indicator.dataset.dirty='false'}
 function leave(){
  if(!busy&&(!dirty||confirm('Discard your unsaved component changes?'))){clean();dialog.close()}
 }
 close.onclick=leave;
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();leave()}
 },true);
 dialog.addEventListener('cancel',e=>{e.preventDefault();leave()});
 window.addEventListener('beforeunload',e=>{if(dialog.open&&(dirty||busy)){e.preventDefault();e.returnValue=''}});
 form.addEventListener('invalid',e=>{const i=panes.findIndex(p=>p.contains(e.target));if(i>=0&&form.querySelector(':invalid')===e.target)show(i)},true);
 const money=k=>{try{return parseGBP(field(k).value)}catch{return null}};
 function preview(){
  const text=k=>field(k).value.trim(),checked=k=>field(k).checked;
  const p={category:text('category'),name:text('name'),sku:text('sku'),manufacturer:text('manufacturerChoice'),
   individually:checked('individually'),inKits:checked('inKits'),active:checked('active'),
   salePrice:money('salePrice'),kitPrice:money('kitPrice'),shortDescription:text('shortDescription'),fullDescription:text('fullDescription'),description:text('description'),
   specs:Object.fromEntries([...$('#spec-fields').querySelectorAll('[data-spec]')].filter(c=>!c.dataset.spec.endsWith('Unit')).map(c=>[c.dataset.spec,c.value]))};
  if(p.category==='potentiometers'&&p.specs.Type)p.specs.Type=$('[data-spec="Type"]').selectedOptions[0]?.textContent;
  if(p.category==='treble-bleeds')p.specs.Topology=({capacitor:'Capacitor only',series:'Series RC',parallel:'Parallel RC'})[p.specs.Topology]||'';
  heading.textContent=(p.name||'Add component')+(p.sku?' · '+p.sku:'');
  const maker=field('manufacturerChoice').selectedOptions[0]?.textContent||'';
  const list=node('ul'),issues=advice(p);
  const sales=node('div',null,'cc-sales-specs');
  for(const row of form.querySelectorAll('.product-spec-row')){
   const [a,b]=row.querySelectorAll('input');if(a.value&&b.value)sales.append(node('p',a.value+' · '+b.value));
  }
  if(!sales.childElementCount){
   const summary=[];
   for(const key of ['Series','Value','Capacitor','Resistor','Voltage','Resistance','Tolerance','Type','Construction','Switch type','Jack type','Specification']){
    if(!p.specs[key])continue;
    const capUnit=(key==='Value'||key==='Capacitor')?form.querySelector('[data-spec="'+key+'Unit"]')?.value:null;
    const unit=capUnit?' '+capUnit:key==='Voltage'?' V':key==='Resistor'||key==='Resistance'&&p.category==='potentiometers'?' kΩ':'';
    summary.push(p.specs[key]+unit);
   }
   if(summary.length)sales.append(node('p',summary.join(' · ')));
  }
  for(const v of issues)list.append(node('li',v));
  const channel=!p.active?'Inactive':p.individually?'Individual sale'+(p.inKits?' · kits':''):p.inKits?'Wiring kits only':'No sales channel';
  const copy=p.shortDescription||p.fullDescription||p.description;
  const thumb=artwork(p,imageSource(previewImage()));
  aside.replaceChildren(node('small','Storefront preview'),thumb,node('small',p.manufacturer?maker:''),node('h3',text('productTitle')||p.name||'Untitled component'),
   node('p',copy.length>240?copy.slice(0,240)+'…':copy),node('strong',p.individually?gbp(p.salePrice):''),node('p',channel),sales,
   node('strong',issues.length?'Readiness · '+issues.length+' to review':'Ready',issues.length?'cc-warn':'cc-good'),list,node('small','Advisory only. Publication rules still apply.'));
  art.replaceChildren(node('h3','Technical illustration'));
  if(illustration(p.category,p.specs))art.append(artwork(p),node('small','Selected automatically from specifications.'));
  else art.append(node('small','No dedicated illustration for this specification.'));
 }
 const repo=createVaultRepository(createAdminAuth());
 const search=node('input'),choice=node('select'),exact=node('input'),note=node('p'),status=node('p'),vault=link('Manage permissions in Specimen Vault ↗','');
 let rows,base,wanted,sequence=0,ready=false;
 search.type='search';search.placeholder='Name, manufacturer or specimen ID';
 exact.type='checkbox';exact.dataset.modelExact='';note.dataset.assetNote='';
 function label(name,input){const l=node('label',name);l.append(input);return l}
 const verify=node('label',null,'cc-exact');verify.append(exact,' Exact compatibility · verified manufacturer and part reference');
 const retry=button('Retry Vault',()=>load(component));status.setAttribute('role','status');
 assets.append(node('legend','Specimen Vault'),status,label('Search specimens',search),label('Specimen',choice),verify,note,vault,retry);
 function selected(){return rows?.specimens.find(x=>x.id===wanted.id)}
 function describe(){
  const s=selected(),compatible=s&&s.category===category&&s.state!=='archived';
  exact.disabled=!compatible||s.representative||!s.metadata?.verified_mpn;
  exact.checked=wanted.exact;vault.hidden=!s;if(s)vault.href=vaultURL(s.id);
  note.textContent=!wanted.id?'No model association.':!compatible?'This association is unavailable for the selected category. Choose a replacement or explicitly remove it.':
   [s.representative?'Representative geometry':'Model',s.state,(s.permissions||'Unconfirmed').replaceAll('_',' ')].join(' · ');
 }
 function list(){
  if(!ready)return;
  const term=search.value.trim().toLowerCase();
  choice.replaceChildren(new Option('No model association',''));
  for(const s of rows.specimens){
   if(s.id!==wanted.id&&(s.category!==category||s.state==='archived'||![s.id,s.name,s.manufacturer].join(' ').toLowerCase().includes(term)))continue;
   choice.add(new Option(s.id+' · '+s.name+(s.representative?' · representative':''),s.id));
  }
  if(wanted.id&&!selected())choice.add(new Option(wanted.id+' · unavailable',wanted.id));
  choice.value=wanted.id;describe();
 }
 function readAssociation(data,id){
  if(!Array.isArray(data?.associations)||!Array.isArray(data.specimens))throw Error('Invalid Specimen Vault response.');
  const a=id&&data.associations.find(a=>a.component_id===id);
  return {id:a?.specimen_id||'',exact:!!a?.exact,revision:a?.revision||0,note:a?.note||''};
 }
 async function load(item){
  const token=++sequence;
  ready=false;rows=null;wanted=base=null;search.value='';choice.replaceChildren();exact.checked=false;note.textContent='';
  vault.hidden=retry.hidden=true;search.disabled=choice.disabled=exact.disabled=true;
  status.textContent='Checking model association…';
  try{
   const data=await repo.read();if(token!==sequence)return;
   base=readAssociation(data,item.id);wanted={...base};rows=data;ready=true;
   search.disabled=choice.disabled=false;status.textContent='Saved model · '+(base.id||'None')+'. Save component to apply changes.';list();
  }catch(e){if(token===sequence){retry.hidden=false;status.textContent=e.message+' Existing model preserved.'}}
 }
 function changed(){return ready&&(base.id!==wanted.id||base.exact!==wanted.exact)}
 search.oninput=list;search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
 choice.onchange=()=>{wanted.id=choice.value;wanted.exact=wanted.id===base.id&&base.exact;describe();mark()};
 exact.onchange=()=>{wanted.exact=exact.checked;mark()};
 function validate(data){
  if(!ready){
   if(component.id&&(component.category!==data.category||component.manufacturer!==data.manufacturer||component.specs.Reference!==data.specs.Reference))throw Error('Check the Vault before changing category, manufacturer or part reference.');
   return;
  }
  const s=selected();
  if(!wanted.id)return;
  if(!s||s.category!==data.category||s.state==='archived')throw Error('Select a compatible model or explicitly choose No model association.');
  if(wanted.exact&&(s.representative||s.manufacturer!==data.manufacturer||!s.metadata?.verified_mpn||s.metadata.verified_mpn!==data.specs.Reference))throw Error('Exact compatibility requires the same manufacturer and verified part reference.');
 }
 async function persist(id){
  if(!changed())return;
  const data=await repo.read(),now=readAssociation(data,id);
  if(now.id!==base.id||now.revision!==base.revision||now.exact!==base.exact)throw Error('Model changed elsewhere. Reopen this component to review.');
  await repo.write('associate',{items:[{component_id:id,specimen_id:wanted.id||null,exact:wanted.exact,revision:base.revision,note:wanted.id===base.id?base.note:''}]});
  const saved=readAssociation(await repo.read(),id);
  if(saved.id!==wanted.id||saved.exact!==wanted.exact)throw Error('Could not verify the model. Reopen to check it.');
  base=saved;
 }
 function edited(e){
  if(assets.contains(e.target))return;
  mark();if(category!==field('category').value){category=field('category').value;list()}
  preview();
 }
 for(const name of ['input','change'])form.addEventListener(name,edited);
 form.addEventListener('click',e=>{if(e.target.closest('#remove-image,#add-product-specification,button[data-action]'))edited(e)});
 document.addEventListener('admin:conceal',()=>{sequence++;repo.lock();assets.replaceChildren();aside.replaceChildren();form.reset();clean()},{once:true});
 return {show,preview,validate,persist,changed,
  start(item,image,initial){
   component=item;category=item.category;previewImage=image;
   field('stock').readOnly=!!item.id;stockLink.hidden=!item.id;stockLink.href=stockURL(item.id);
   field('stockUnit').disabled=!!item.id||item.category!=='other';
   const packs=form.querySelector('[data-pack-link]');if(packs)pricing.append(packs);
   clean();preview();show(initial);load(item);
  },
  lock(on){busy=on;workspace.inert=on;close.disabled=save.disabled=on;indicator.textContent=on?'Saving…':dirty?'Unsaved changes':'Saved'},
  saved(record){component=record;field('stock').readOnly=true;field('stockUnit').disabled=true;stockLink.hidden=false;stockLink.href=stockURL(record.id)},
  fail(msg){error.textContent=msg;mark()}
 };
}
