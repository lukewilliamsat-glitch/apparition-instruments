const allowed=/^[a-z0-9][a-z0-9_-]{0,95}$/i;
export const families=Object.freeze({
 capacitors:{label:'Capacitors',keys:['Value','Tolerance','Voltage','Series','Reference','Type'],note:'Check the capacitance, body size and lead spacing. The voltage rating alone does not predict the sound.',guide:'/luthier-hub/022-vs-047-tone-capacitors/',guideName:'Compare tone cap values'},
 potentiometers:{label:'Potentiometers',keys:['Resistance','Taper','Tolerance','Type','Shaft','Bushing','Spline','Series','Reference'],note:'Compare resistance and taper first. Check the shaft, knob and bushing dimensions against your guitar.',guide:'/luthier-hub/audio-vs-linear-taper-pots/',guideName:'Understand taper'},
 'treble-bleeds':{label:'Treble bleeds',keys:['Topology','Capacitor','Resistor','Tolerance','Series','Reference','Type'],note:'Compare the network and component values at the same volume setting. A parallel resistor can change the volume taper.',guide:'/treble-bleed-designer/',guideName:'Open Treble Bleed Designer'}
});
const clean=(x,n=140)=>['number','string'].includes(typeof x)?String(x).replace(/\s+/g,' ').trim().slice(0,n):'';
export function publicItem(item){
 const category=item?.category;
 if(typeof category!=='string'||!Object.hasOwn(families,category)||typeof item.id!=='string'||!allowed.test(item.id))return null;
 const name=clean(item.name,210);if(!name)return null;
 const specs={};
 for(const key of families[category].keys){
  const value=clean(item.specs?.[key]);
  if(value)specs[key]=value;
 }
 return {id:item.id,category,name,sku:clean(item.sku),manufacturer:clean(item.manufacturer),specs};
}
export function selectionURL(items){
 if(!Array.isArray(items)||items.length<2||items.length>4||new Set(items.map(r=>r.id)).size!==items.length||
   !items.every(r=>allowed.test(r.id)&&r.category===items[0].category&&Object.hasOwn(families,r.category)))return null;
 return '/components/?compare='+items.map(r=>r.id).join(',');
}
export function restore(search,available){
 const entries=new URLSearchParams(search).getAll('compare');
 if(!entries.length)return null;
 if(entries.length!==1||entries[0].length>390)return [];
 const ids=entries[0].split(','),items=ids.map(id=>available.get(id));
 if(!items.every(Boolean)||!selectionURL(items))return [];
 return items;
}
export function differences(items){
 const distinct=values=>new Set(values.map(v=>v.trim().toLowerCase().replace(/\s+/g,''))).size>1;
 const rows=[];
 const group=families[items[0].category];
 const add=(label,extract,always=false)=>{
  const values=items.map(extract);if(!values.some(Boolean))return;
  rows.push({label,values,different:distinct(values),always});
 };
 add('Price',i=>i.price);add('Availability',i=>i.availability);
 add('Manufacturer',i=>i.manufacturer);
 for(const key of group.keys)add(key,i=>i.specs[key]||'');
 add('Product code',i=>i.sku,true);
 return rows;
}
