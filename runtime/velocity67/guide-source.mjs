// Read only the same structured values as productDetails. A circuit example
// describes a nominal value, never a product, price, stock level or fit.
import {potValues} from '../admin/pot-specs.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {bleedValues,capacitorValues,parseCapacitance} from '../admin/electrical-specs.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {trebleBleeds} from '../electronics/networks/treble-bleed.mjs?build=sentinel77a-c1';
import {componentPresets} from '../electronics/response/assumptions.mjs?build=sentinel77a-c1';
import {circuitStateURL} from '../electronics/state/circuit-state.mjs?build=sentinel77a-c1';
import {allowed} from '../wiring-generator/model.mjs?build=sentinel77a-c1';
import {deploymentPath} from '../deployment.mjs?build=sentinel77a-c1';

import {marking} from '../grimoire/numbers.mjs';

const families={
 capacitors:{param:'nf',name:'Tone capacitor',tip:'Match the capacitance, then check the body size and lead spacing.',article:'reading-guitar-capacitor-codes',guide:'Read capacitor codes'},
 potentiometers:{param:'kohm',name:'Pot resistance',tip:'Match the resistance and taper, then check the bushing length and knob fit.',article:'will-a-replacement-guitar-pot-fit',guide:'Check pot fit'},
 'treble-bleeds':{param:'network',name:'Treble bleed',tip:'Match the capacitor and check whether the resistor is in series, in parallel or absent.',article:'treble-bleeds',guide:'Choose a treble bleed'}
};
const all={tip:'Search by value or capacitor code, such as 22 nF, 500 kΩ or 223J.',article:'matching-guitar-pots-and-capacitors',guide:'Match pots and caps'};
const decimal=value=>Number(value.toPrecision(12));
function nf(cap) {
 if(!cap || !(cap.value>0) || !Number.isFinite(cap.value))return null;
 const scale={'pF':.001,'nF':1,'µF':1000}[cap.unit];
 return scale?decimal(cap.value*scale):null;
}
function describe(category,value){
 if(!Object.hasOwn(families,category))return null;
 const family=families[category],key=family.param;
 let label,tip=family.tip;
 if(key==='network'){
  if(!Object.hasOwn(trebleBleeds,value)||value==='none')return null;
  const {capacitor,resistor}=trebleBleeds[value];
  label=resistor?capacitor+' + '+resistor+' parallel':capacitor+' only';
  tip=resistor?'The capacitor and resistor sit in parallel across the volume control.':'This network uses a single capacitor across the volume control.';
 }else{
  if(!(value>0)||!Number.isFinite(value))return null;
  if(key==='nf'){
   label=value+' nF';
   tip=label+' = '+decimal(value/1000)+' µF. Check body size and lead spacing.';
  }else label=value+' kΩ';
 }
 return {category,key,value,label,tip,id:key+'='+value};
}
export function electricalValue(product){
 const category=product.category;
 if(category==='potentiometers')return describe(category,potValues(product).Resistance);
 if(category==='capacitors')return describe(category,nf(capacitorValues(product).capacitance));
 if(category!=='treble-bleeds')return null;
 const {topology,capacitor,resistorKohms}=bleedValues(product);
 if(topology!=='parallel'&&topology!=='capacitor')return null;
 if(topology==='parallel'&&/,\s*series\s*$/i.test(product.specs?.Resistor))return null;
 // Missing topology and ambiguous legacy descriptions cannot identify a network.
 if(topology==='capacitor'&&(product.specs?.Resistor||product.technicalSpecs?.trebleBleed?.resistorKohms))return null;
 const match=Object.entries(trebleBleeds).find(([,b])=>b.topology===(topology==='parallel'?'parallel-rc':'capacitor')&&
  b.capacitancePf/1000===nf(capacitor)&&(b.resistanceK??null)===resistorKohms);
 return match?describe(category,match[0]):null;
}
export function linkedValue(url){
 const params=url.searchParams,category=params.get('category');
 if(url.hash||params.getAll('category').length!==1||!Object.hasOwn(families,category))return null;
 const {param}=families[category],raw=params.get(param);
 if(!raw||Object.values(families).reduce((count,f)=>count+params.getAll(f.param).length,0)!==1)return null;
 if(param==='network')return describe(category,raw);
 return /^\d{1,7}(?:\.\d{1,6})?$/.test(raw)?describe(category,Number(raw)):null;
}
export function modelURL(item){
 if(!item)return null;
 const {key,value}=item,configuration={position:'neck'};
 const toneCap=key==='nf'&&allowed.neckCap.find(c=>Number(c)*1000===value);
 const state={configuration};
 if(key==='kohm'&&componentPresets.volumePot.includes(value)){
  state.responseAssumptions={channels:{neck:{volumePot:value}}};
 }else if(toneCap){
  configuration.neckCap=toneCap;
  state.controlPositions={neck:{tone:5}};
 }else if(key==='network'&&value!=='none'&&allowed.bleed.includes(value)){
  configuration.bleed=value;
 }else return null;
 return circuitStateURL('/circuit-forge/',state,{mode:'signal'});
}
function readCode(text){
 if(!/^\d{3}[jkm]?$/i.test(text))return null;
 try{return marking(text);}catch{return null;}
}
export function searchPredicate(query){
 const text=query.trim(),q=text.toLowerCase(),unit=text.replace(/^\./,'0.');
 const capacitance=nf(parseCapacitance(unit)),code=readCode(text);
 const resistance=unit.match(/^(\d+(?:\.\d+)?)\s*([kKM]?)\s*([Ωω]|[Oo][Hh][Mm][Ss]?)?$/);
 const kohm=resistance&&(resistance[2]||resistance[3])?decimal(Number(resistance[1])*({k:1,K:1,M:1000,'':.001}[resistance[2]])):null;
 return product=>{
  if(!q)return true;
  const specs=product.specs||{},bleed=product.category==='treble-bleeds';
  if(code&&product.category==='capacitors'){
   const tolerance=String(specs.Tolerance||'').match(/^\s*±?\s*(\d+(?:\.\d+)?)\s*%\s*$/);
   const same=nf(capacitorValues(product).capacitance)===code.pf/1000;
   if(code.tol)return same&&Number(tolerance?.[1])===code.tol;
   if(same)return true;
  }
  if(capacitance!==null){
   const value=bleed?nf(bleedValues(product).capacitor):product.category==='capacitors'?nf(capacitorValues(product).capacitance):null;
   if(value!==null)return value===capacitance;
  }
  if(kohm!==null){
   const value=bleed?bleedValues(product).resistorKohms:product.category==='potentiometers'?potValues(product).Resistance:null;
   if(value!==null)return value===kohm;
  }
  return [product.name,product.manufacturer,product.sku,...Object.values(specs)].join(' ').toLowerCase().includes(q);
 };
}

function node(tag,cls,text=''){
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
}
function guideLink(family,compact=true){
 const a=node('a','vg-guide',family.guide+(compact?' ↗':''));
 a.href=deploymentPath('/luthier-hub/'+family.article+'/');return a;
}
function modelLink(item,compact=false){
 const href=modelURL(item);if(!href)return null;
 const text=item.key==='nf'?item.label+' neck tone':item.key==='kohm'?item.label+' neck volume':item.label;
 const a=node('a','vg-model',compact?'Try in Signal Forge ↗':'Model '+text+' in Signal Forge');
 a.href=href;return a;
}
function shopURL(item){
 return deploymentPath('/components/?category='+item.category+'&'+item.id);
}
export function productGuide(root,product){
 const section=root.querySelector('.product-learning'),item=electricalValue(product);
 if(!section||!item)return;
 const tryValue=modelLink(item),family=families[item.category];
 const compare=node('a','vg-similar','Browse '+item.label+' '+(item.key==='network'?'networks':item.category));
 compare.href=shopURL(item);
 const heading=section.querySelector('h2');
 if(!heading)return;
 const note=node('p','vg-model-note',item.tip+(tryValue?' Signal Forge uses a reference circuit, independent of brand and physical fit.':''));
 // Keep existing learning and designer destinations. Only replace a generic
 // circuit example when the exact listed value has a supported model.
 const generic=[...section.querySelectorAll('a')].find(a=>a.pathname===deploymentPath('/circuit-forge/'));
 if(tryValue&&generic)generic.replaceWith(tryValue);
 else if(tryValue)section.append(tryValue);
 heading.after(note);
 const guide=guideLink(family,false);
 if(![...section.querySelectorAll('a')].some(a=>a.pathname===guide.pathname))section.append(guide);
 section.append(compare);
}

export function mountValueGuide({rows,tools,names,cats,selected,render}){
 const values=new Map(rows.map(({p})=>[p,electricalValue(p)]));
 const choices=[...new Map([...values.values()].filter(Boolean).map(v=>[v.id,v])).values()];
 const box=node('section','value-guide'),label=node('label','vg-picker'),select=node('select','vg-select');
 box.setAttribute('aria-label','Choose a circuit value');
 label.append(node('span','vg-title','Circuit value'),select);
 const info=node('div','vg-info'),tip=node('p','vg-tip'),actions=node('div','vg-actions');
 info.append(tip,actions);box.append(label,info);
 let active=null,last='';
 function family(){
  const checked=selected.get('Category');
  if(checked?.size===1)return cats.find(c=>checked.has(names[c]));
  return cats.length===1?cats[0]:null;
 }
 function reset(){active=null;}
 function restore(){
  const linked=linkedValue(new URL(location.href));
  const specific=location.pathname.split('/').filter(Boolean).at(-1);
  active=linked&&(specific==='components'||specific===linked.category)?linked:null;
 }
 function update(matches=[],query=''){
  const current=family(),text=query.trim();
  const first=text&&matches.length?values.get(matches[0].p):null;
  const typed=first&&matches.every(({p})=>values.get(p)?.id===first.id)?first:null;
  const chosen=active||typed;
  const code=typed?.key==='nf'&&readCode(text);
  const entry=chosen?.category||current;
  const familyInfo=Object.hasOwn(families,entry)?families[entry]:all;
  const marker=[current,active?.id,typed?.id,code?.code].join('|');
  if(marker===last)return;
  last=marker;
  const list=choices.filter(v=>!current||current===v.category);
  if(active&&!list.some(v=>v.id===active.id))list.push(active);
  const options=[new Option('Any value','')];
  for(const [id,f] of Object.entries(families)){
   const group=node('optgroup','');group.label=f.name;
   const items=list.filter(v=>v.category===id).sort((a,b)=>typeof a.value==='number'?a.value-b.value:a.label.localeCompare(b.label));
   for(const item of items)group.append(new Option(item.label,item.id));
   if(items.length)options.push(group);
  }
  select.replaceChildren(...options);select.value=active?.id||'';
  box.hidden=!list.length&&familyInfo===all;label.hidden=!list.length;
  tip.textContent=chosen?.tip||familyInfo.tip;
  if(code&&typed.value===code.pf/1000){
   tip.textContent=code.code+' = '+typed.label+(code.tol?' ±'+code.tol+'%':'')+'. Check body size and lead spacing.';
  }
  actions.replaceChildren(guideLink(familyInfo));
  const tryValue=modelLink(chosen,true);if(tryValue)actions.append(tryValue);
 }
 function sync(){
  // Preserve campaign and referral parameters, and never write typed search.
  try{
   const url=new URL(location.href);
   for(const f of Object.values(families))url.searchParams.delete(f.param);
   const category=active?.category||family();
   if(category)url.searchParams.set('category',category);else url.searchParams.delete('category');
   if(active)url.searchParams.set(active.key,active.value);
   if(cats.includes(url.hash.slice(1))||rows.some(({p})=>p.id===url.hash.slice(1)))url.hash='';
   history.replaceState(history.state,'',url);
  }catch{/* The local controls are still usable without history access. */}
 }
 select.onchange=()=>{
  active=choices.find(item=>item.id===select.value)||null;
  if(active&&cats.length>1)selected.set('Category',new Set([names[active.category]]));
  sync();render();
 };
 function filter(query){
  const includes=searchPredicate(query);
  return p=>(!active||active.id===values.get(p)?.id)&&includes(p);
 }
 restore();update();tools.after(box);
 return {filter,update,restore,reset,sync};
}
