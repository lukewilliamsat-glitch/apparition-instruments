import {resolveBleeds} from './bleed-network.mjs';
let runtime=null;
export function setRuntimeAssociations(value){if(value?.schema===1&&Array.isArray(value.assignments)&&Array.isArray(value.managedProducts))runtime=value;}
import {specimens} from './specimens.mjs';
// Public presentation metadata only. No prices, quantities or operational data.
export const specimenAssets=Object.freeze({
 'SV-001':Object.freeze({url:'/assets/phantasm-home109/sv-001.glb',part:'450GT36K504B2S'}),
 'SV-002':Object.freeze({url:'/assets/phantasm-home109/sv-002.glb',part:'715P22356KA3'}),
 ...Object.fromEntries(Object.values(specimens).map(s=>[s.id,{url:s.url,part:null}]))
});
// Stable manufacturer association: replace only the Alpha asset mapping when its genuine specimen is available.
export const potentiometerAssociations=Object.freeze({CTS:{assetId:'SV-001',representative:false},Alpha:{assetId:'SV-007',representative:true}});
const text=value=>typeof value==='string'?value.trim().slice(0,100):'';
export function publicProduct(component){
 if(!component?.id)return null;
 return {id:String(component.id),category:component.category,manufacturer:text(component.manufacturer),
   specs:Object.fromEntries(['Value','Voltage','Series','Tolerance','Reference','Shaft','Resistance','Taper','Type'].map(key=>[key,text((component.specs||component.specification||{})[key])]).filter(([,value])=>value))};
}
export function capacitanceCode(value){
 const match=/^(\d+(?:\.\d+)?|\.\d+)\s*(µf|μf|uf|nf|pf)$/i.exec(text(value));
 if(!match)return '';
 const multiplier={µf:1000000,μf:1000000,uf:1000000,nf:1000,pf:1}[match[2].toLowerCase()];
 const pf=Number(match[1])*multiplier;
 if(!Number.isFinite(pf)||pf<=0)return '';
 for(let exponent=0;exponent<=9;exponent++){
   const digits=pf/10**exponent;
   if(digits>=10&&digits<100&&Math.abs(digits-Math.round(digits))<1e-6)return String(Math.round(digits))+exponent;
 }
 return text(value);
}
export function assetForProduct(component){
 const product=publicProduct(component);
 if(!product)return null;
 const specs=product.specs,reference=text(specs.Reference);
 const binding=runtime?.assignments.find(a=>a.productId===product.id);
 if(runtime?.managedProducts.includes(product.id)&&!binding)return null;
 if(product.category==='potentiometers'){
   const alpha=/^Alpha(?:\s|$)/i.test(product.manufacturer),cts=/^CTS(?:\s|$)/i.test(product.manufacturer);
   if(!alpha&&!cts)return null;
   if(/push|mini/i.test(specs.Type))return null;
   if(alpha&&!specimens['SV-007'].inventoryIds.includes(product.id))return null;
   const association=binding?{assetId:binding.geometryId}:potentiometerAssociations[alpha?'Alpha':'CTS'];
   return {productId:product.id,assetId:association.assetId,url:specimenAssets[association.assetId].url,
     illustrative:true,representativeFor:alpha?'Alpha':'CTS',associationKey:alpha?'potentiometers:alpha':'potentiometers:cts',
     note:binding?((binding.note||'Representative specimen.')+' Selected product specifications remain authoritative.'):alpha?'Alpha standard CAD geometry. Representative shaft/taper variant; selected product specifications and price remain authoritative.':'CTS short-shaft specimen. Selected shaft length and dimensions may differ.'};
 }
 if(product.category!=='capacitors')return null;
 const code=capacitanceCode(specs.Value),verifiedCode=/^\d{3}$/.test(code)&&reference.match(new RegExp('(?:^|[^0-9])('+code+'[FGJKM])(?:$|[^A-Z0-9])','i'))?.[1];
 return {productId:product.id,assetId:'SV-002',url:specimenAssets['SV-002'].url,
   illustrative:!reference.includes(specimenAssets['SV-002'].part),
   markings:[ [product.manufacturer,text(specs.Series),text(specs.Voltage)].filter(Boolean).join('').replaceAll(' ',''),
     verifiedCode||(code+({'1':'F','2':'G','5':'J','10':'K','20':'M'}[(text(specs.Tolerance).match(/(\d+(?:\.\d+)?)\s*%/)||[])[1]]||''))].filter(Boolean),
   note:'Representative Orange Drop body. Selected series, dimensions and voltage rating may differ.'};
}
const pots=new Set(['neckVolume','neckTone','bridgeVolume','bridgeTone']);
const capIds=['neckCap','bridgeCap'];
export function harnessContract(circuit,productId){
 if(circuit?.state?.guitar!=='les-paul'||circuit.state.switching)throw Error('This configuration is available in the 2D diagram.');
 const capLeads=capIds.map(id=>{
   const ends=['a','b'].map(lead=>{
     const reference=id+'.'+lead;
     const edges=circuit.connections.filter(edge=>edge.from===reference||edge.to===reference);
     if(edges.length!==1)throw Error('The selected tone network needs the 2D diagram.');
     const edge=edges[0],other=edge.from===reference?edge.to:edge.from;
     if(!pots.has(other.split('.')[0])||!/^lug[123]$/.test(other.split('.')[1]))throw Error('Unsupported capacitor terminal.');
     return {lead,terminal:other,edgeId:edge.id};
   });
   return {id,ends};
 });
 const groundEdges=circuit.connections.filter(edge=>
   edge.category==='ground'&&pots.has(edge.from.split('.')[0])&&pots.has(edge.to.split('.')[0]))
   .map(({id,from,to})=>({id,from,to}));
 const optional=circuit.components.filter(part=>/Bleed|Resistor/.test(part.id));
 const optionalIds=new Set(optional.map(part=>part.id));
 const futureAttachments=circuit.connections.filter(edge=>optionalIds.has(edge.from.split('.')[0])||optionalIds.has(edge.to.split('.')[0]))
   .map(({id,from,to})=>({id,from,to}));
 const bleeds=resolveBleeds(circuit,productId);
 const depicted=new Set(bleeds.flatMap(group=>[group.cap,group.resistor]));
 const omittedComponents=optional.filter(part=>!depicted.has(part.id)).map(part=>part.id);
 return {wiring:circuit.state.wiring,capLeads,groundEdges,futureAttachments,bleeds,
   incomplete:omittedComponents.length>0,omittedComponents};
}
export function visualSelection(circuit,selection){
 const topology=harnessContract(circuit,selection.bleed);
 const pot=assetForProduct(selection.pot);
 const capacitors=Object.fromEntries(capIds.map(id=>[id,assetForProduct(selection[id])]));
 if(!pot||Object.values(capacitors).some(asset=>!asset))throw Error('A 3D specimen is unavailable for one of these selections. Continue with the 2D diagram.');
 return {topology,pot,capacitors};
}
