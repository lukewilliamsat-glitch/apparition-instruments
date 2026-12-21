// Read-only sort keys. All electrical comparisons use pF, ohms and volts.
import {findOption,matchOption} from './catalogue-options.mjs?build=sentinel77a-c1';
import {capacitorValues,bleedValues} from './electrical-specs.mjs?build=sentinel77a-c1';
import {potValues} from './pot-specs.mjs?build=sentinel77a-c1';
import {physicalRows} from './physical-specs.mjs?build=sentinel77a-c1';
import {categories,fieldLabels} from './data.mjs?v=115d';
const collator=new Intl.Collator('en-GB',{numeric:true,sensitivity:'base'});
export const labels={maker:'Manufacturer',series:'Series',cap:'Capacitance',volts:'Voltage',ohms:'Resistance',taper:'Taper',shaft:'Shaft type',type:'Type',topology:'Topology',name:'Product name',sku:'SKU',stock:'Physical stock',salePrice:'Retail',kitPrice:'Kit add-on',active:'Active'};
const hierarchy={capacitors:['series','cap','volts'],potentiometers:['ohms','taper','shaft'],'treble-bleeds':['cap','ohms']};
export const defaults=category=>({group:false,rules:['maker',...(hierarchy[category]||['name'])].map(key=>[key,1])});
export const fields=category=>[...new Set(['maker',...(hierarchy[category]||[]),...({potentiometers:['type'],'treble-bleeds':['topology'],resistors:['ohms']}[category]||[]),'series','name','sku','stock','salePrice','kitPrice','active'])];
export function preferences(category,raw){
 const seen=new Set(),allowed=fields(category);
 if(!Array.isArray(raw?.rules)||!raw.rules.length||!raw.rules.every(r=>Array.isArray(r)&&allowed.includes(r[0])&&[1,-1].includes(r[1])&&!seen.has(r[0])&&seen.add(r[0])))return defaults(category);
 return {group:raw.group===true,rules:raw.rules.map(([k,d])=>[k,d])};
}
export function resistance(raw){
 const m=/^(\d+(?:\.\d+)?|\.\d+)\s*([kKM]?)\s*(Ω|Ω|ohms?)?(?:,\s*(?:parallel|series))?$/iu.exec(String(raw??'').trim());
 if(!m||(!m[2]&&!m[3])||m[2]==='m')return null;
 const value=Number(m[1])*({K:1000,k:1000,M:1e6,'':1}[m[2]]);
 return Number.isFinite(value)?Number(value.toPrecision(12)):null;
}
const pf=v=>v?Number((v.value*({pF:1,nF:1e3,'µF':1e6}[v.unit])).toPrecision(12)):null;
const blank=v=>v==null||v===''||typeof v==='number'&&!Number.isFinite(v);
const str=v=>String(v??'').trim();
export const fold=s=>str(s).normalize('NFKC').toLowerCase().replace(/μf/g,'uf').replace(/ohms?/g,'ω').replace(/\s+/g,'');
export function advice(p){
 const a=[];
 if(!p.manufacturerKey&&!str(p.manufacturer))a.push('Choose a manufacturer');
 if(!p.individually&&!p.inKits)a.push('No sales channel selected');
 if(p.individually&&!(p.salePrice>0))a.push('Check retail price');
 if(p.inKits&&p.kitPrice==null)a.push('Check kit add-on');
 if(p.individually&&![p.shortDescription,p.fullDescription,p.description].some(str))a.push('Add customer copy');
 if(!Object.values(p.specs||{}).some(str))a.push('Add specifications');
 return a;
}
export function entry(p,options=[]){
 const s=p.specs||{},t=p.technicalSpecs||{},cat=p.category;
 const assoc=(set,key,raw)=>key?findOption(options,set,key):matchOption(options,set,raw);
 const manufacturer=assoc('manufacturer',p.manufacturerKey,p.manufacturer);
 const maker=str(manufacturer?.label||p.manufacturer);
 const makerId=manufacturer?.option_key||p.manufacturerKey|| (maker?'legacy:'+fold(maker):'');
 const pot=potValues(p),cap=capacitorValues(p),bleed=bleedValues(p);
 const keys=t.potentiometer||{},potField=(prop,k)=>assoc('pot_'+prop,keys[prop+'Key'],pot[k])?.label||str(pot[k]);
 const values={maker,name:p.name,sku:p.sku,category:categories[cat]||cat,series:str(s.Series),stock:p.stock,salePrice:p.salePrice,kitPrice:p.kitPrice,active:Number(p.active)};
 let brief=[];
 if(cat==='potentiometers'){
  Object.assign(values,{ohms:pot.Resistance!=null?pot.Resistance*1000:resistance(s.Resistance),taper:potField('taper','Taper'),shaft:potField('shaft','Shaft'),type:potField('type','Type')});
  brief=[s.Resistance|| (pot.Resistance!=null?pot.Resistance+' kΩ':''),values.taper,values.shaft];
 }else if(cat==='capacitors'||cat==='treble-bleeds'){
  const unit=cat==='capacitors'?cap.capacitance:bleed.capacitor;
  values.cap=pf(unit);
  const value=unit?unit.value+' '+unit.unit:s.Value||s.Capacitor;
  if(cat==='capacitors'){
   values.volts=cap.voltageV;brief=[s.Series,value,values.volts?values.volts+' V':s.Voltage];
  }else{
   values.topology=bleed.topology;
   values.ohms=bleed.topology==='capacitor'?null:bleed.resistorKohms!=null?bleed.resistorKohms*1000:resistance(s.Resistor);
   brief=[value,s.Resistor,bleed.topology];
  }
 }else{
  if(cat==='resistors')values.ohms=resistance(s.Resistance);
  brief=[s.Resistance||s['Switch type']||s['Jack type']||s.Specification,s.Series];
 }
 const facts=[...Object.entries(s).filter(([,v])=>str(v)).map(([k,v])=>[fieldLabels[k]||k,v]),...physicalRows(p).map(x=>[x.label,x.value]),...(p.productSpecifications||[]).map(x=>[x.label,x.value])];
 const search=[p.name,p.productTitle,p.sku,p.id,p.manufacturer,maker,manufacturer?.short_label,...manufacturer?.aliases||[],values.category,...brief,...facts.flat(),...facts.map(r=>r.join(' '))].map(fold).join('|');
 return {p,values,makerId,facts,brief:brief.filter(Boolean).join(' · '),search,issues:advice(p)};
}
function cmp(a,b,dir=1){
 if(blank(a)||blank(b))return Number(blank(a))-Number(blank(b));
 return dir*(typeof a==='number'&&typeof b==='number'?a-b:collator.compare(a,b));
}
export function sorted(rows,category,settings){
 return rows.slice().sort((a,b)=>{
  const {rules,group}=settings[a.p.category]||defaults(a.p.category);
  if(!category||group){
   const dir=category?(rules.find(r=>r[0]==='maker')?.[1]||1):1;
   const c=cmp(a.values.maker,b.values.maker,dir)||cmp(a.makerId,b.makerId,dir)||cmp(a.values.category,b.values.category);
   if(c)return c;
  }
  for(const [key,dir] of rules){
   const n=cmp(a.values[key],b.values[key],dir);
   if(n)return n;
  }
  return cmp(a.p.name,b.p.name)||cmp(a.p.sku,b.p.sku)||cmp(a.p.id,b.p.id)||String(a.p.id).localeCompare(String(b.p.id),'en-GB');
 });
}
export function matches({p,search,issues,makerId},f){
 return (!f.category||p.category===f.category)&&(!f.maker||f.maker===(makerId||'~'))&&
  (!f.stock||(f.stock==='in'?p.stock>0:p.stock===0))&&
  (!f.visibility||({active:p.active,inactive:!p.active,retail:p.active&&p.individually,kit:p.active&&p.inKits})[f.visibility])&&
  (!f.readiness||Boolean(issues.length)===(f.readiness==='review'))&&
  (!f.q||search.includes(fold(f.q))||f.q.trim().split(/\s+/).every(q=>search.includes(fold(q))));
}
