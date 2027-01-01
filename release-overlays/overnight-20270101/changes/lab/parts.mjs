import {potValues} from '../admin/pot-specs.mjs';
import {capacitorValues,bleedValues} from '../admin/electrical-specs.mjs';
import {publicItem} from '../components/compare-model.mjs';
export const catalogueModule=()=>import('../components/catalogue.mjs?build=sentinel77a-c1');
const nf=c=>c?.value*({pF:.001,nF:1,'µF':1000}[c?.unit]);
export function part(p){
 const info=publicItem(p);
 if(!info||!p.active||!p.individually)return null;
 const row={...info,price:p.price,stock:p.stock,record:p};
 if(p.category==='potentiometers'){
  const {Resistance,Type,Shaft,Taper}=potValues(p);
  return {...row,kind:'pot',value:Number(Resistance)||null,shaft:String(Shaft),type:Type,taper:Taper};
 }
 if(p.category==='capacitors')return {...row,kind:'cap',value:nf(capacitorValues(p).capacitance)||null};
 const b=bleedValues(p),n=nf(b.capacitor);
 const value=b.topology==='parallel'&&n===1&&b.resistorKohms===150?'duncan':b.topology==='capacitor'?(n===1?'cap':n===.18?'prs':null):null;
 return {...row,kind:'bleed',value};
}
export function listed(records){
 const rows=records.map(part).filter(Boolean);
 return rows.filter(p=>rows.filter(x=>x.id.toLowerCase()===p.id.toLowerCase()).length===1)
}
export function matching(rows,s){
 return rows.filter(p=>p.value!=null&&(p.kind==='pot'?[s.volPot,s.tonePot].includes(p.value)&&/audio|log/i.test(p.taper):p.kind==='cap'?p.value===s.cap:p.value===s.bleed))
}
export const partURL=p=>'/lab/upgrade/?part='+encodeURIComponent(p.id);
