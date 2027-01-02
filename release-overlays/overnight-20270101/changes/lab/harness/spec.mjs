// Exchange format for a passive build. Keep prices, customer identity, free text,
// account IDs, service records and pickup recordings out of this description.
import {bleeds,partAllowed,check} from '../../circuit-forge/iv/model.mjs';
import {profiles} from '../../circuit-forge/iv/profiles.mjs';
export const families={lp:'Les Paul / SG',pr:'PRS style',te:'Tele style',st:'Strat style',other:'Custom'};
export const layouts={dual:'Two volumes · two tones',master:'Master volume · master tone',split:'Master volume · two tone caps',shared:'Master volume · two tones, shared cap',volume:'Master volume only'};
export const wiring={modern:'Modern','50s':'50s','60s':'60s'};
export const shafts={any:'Check individually',short:'Short',long:'Long'};
export const tapers={audio:'Audio / log',linear:'Linear',any:'Either'};
export const bodies={any:'Either',standard:'Standard',mini:'Mini'};
export const dimensions={length:'Thread needed',hole:'Mounting hole',depth:'Cavity depth',width:'Body space'};
export const accessories={
 selector:['Selector',{toggle:'3-way toggle',blade3:'3-way blade',blade5:'5-way blade',super:'5-way super switch',other:'Custom switch',keep:'Use existing selector',none:'No selector'}],
 jack:['Output jack',{mono:'¼″ mono jack',pure:'Pure Tone mono jack',stereo:'¼″ stereo jack',keep:'Use existing jack'}],
 wire:['Hook-up wire',{cloth:'Cloth push-back',braid:'Shielded braid',pvc:'Insulated stranded wire',mixed:'Braid and insulated wire',keep:'Use existing wire'}],
 knobs:['Knobs',{fine:'Fine spline',coarse:'Coarse spline',solid:'Solid shaft / set screw',keep:'Use existing knobs'}],
 hardware:['Fittings',{full:'Nuts, washers and switch fittings',included:'Supplied with parts',keep:'Use existing fittings'}],
 shield:['Shielding',{foil:'Copper foil kit',paint:'Conductive paint kit',none:'No extra shielding'}],
 split:['Coil switching',{none:'No additional switch',push:'One push-pull conversion',two:'Two push-pull conversions',mini:'Mini toggle'}]
};
export function fixed(value,keys){
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
}
const one=(map,v)=>typeof v==='string'&&Object.hasOwn(map,v);
const need=(ok,msg='Check the harness selection.')=>{if(!ok)throw Error(msg)};
export function blank(family='lp'){
 need(one(families,family));
 return {layout:family==='lp'?'dual':family==='st'?'shared':'master',
  shaft:'any',body:'any',volumeTaper:'audio',toneTaper:'audio',length:'',hole:'',depth:'',width:'',
  selector:family==='st'?'blade5':family==='te'?'blade3':'toggle',jack:'mono',wire:'cloth',cm:100,knobs:'keep',hardware:'included',shield:'none',split:'none',picks:{}}
}
const settings=Object.keys(blank());
export const channels=layout=>layout==='dual'?['Neck','Bridge']:layout==='split'||layout==='shared'?['Master / tone 1','Tone 2']:['Master'];
export const circuit=({volPot,tonePot,cap,bleed,wire})=>({volPot,tonePot,cap,bleed,wire});
export function passive(pair){
 return [pair.a,pair.b].every(s=>!profiles[s.id].active)
}
export function targets(pair){
 if(!passive(pair))throw Error('This project includes an active pickup. Check the maker’s circuit before ordering. Passive matching is disabled.');
 return [circuit(check(pair.a)),circuit(check(pair.b))]
}
function setup(s){
 need(fixed(s,settings)&&one(layouts,s.layout)&&one(shafts,s.shaft)&&one(bodies,s.body)&&one(tapers,s.volumeTaper)&&one(tapers,s.toneTaper));
 for(const key of Object.keys(dimensions)){
  const v=s[key];need(typeof v==='string'&&(v===''||/^\d{1,3}(\.\d{1,3})?$/.test(v)&&Number(v)>0),'Enter positive measurements in mm with up to three decimals.')
 }
 for(const [k,[,list]] of Object.entries(accessories))need(one(list,s[k]));
 need(s.layout!=='volume'||s.split!=='two','A single volume control can support only one push-pull pot.');
 need(Number.isInteger(s.cm)&&s.cm>0&&s.cm<=1000,'Use 1 to 1,000 cm of wire.');
 need(s.picks&&typeof s.picks==='object'&&!Array.isArray(s.picks)&&Object.keys(s.picks).length<=8);
 return s
}
function rowsFor(s,pair){
 const rows=[],dual=s.layout==='dual',sides=channels(s.layout);
 for(const [i,name] of sides.entries()){
  const x=pair[i],add=(k,label,kind,value)=>rows.push({key:k+i,label:name+' · '+label,kind,value,n:1});
  if(!i||dual)add('v','Volume','pot',x.volPot);
  if(s.layout!=='volume'){
   add('t','Tone','pot',x.tonePot);
   if(x.cap&&(!i||s.layout!=='shared'))add('c','Capacitor','cap',x.cap)
  }
  if((!i||dual)&&x.bleed!=='none')add('b','Treble bleed','bleed',x.bleed)
 }
 return rows
}
export const valueOf=r=>r.kind==='pot'?r.value+' kΩ':r.kind==='cap'?r.value+' nF':r.kind==='bleed'?bleeds[r.value]:r.value;
export function verifySpec(s,pair){
 setup(s);
 need(Array.isArray(pair)&&pair.length===2&&pair.every(v=>fixed(v,['volPot','tonePot','cap','bleed','wire'])&&one(wiring,v.wire)&&one(bleeds,v.bleed)&&['volPot','tonePot','cap'].every(k=>partAllowed(k,v[k]))));
 const rows=rowsFor(s,pair);
 for(const [key,id] of Object.entries(s.picks))need(rows.some(r=>r.key===key)&&typeof id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(id),'Check the selected listings.');
 return rows
}
export function auxiliary(s){
 const n=({dual:4,split:3,shared:3,master:2,volume:1})[s.layout];
 return Object.entries(accessories).map(([key,[label,map]])=>({
  key,label,kind:'hardware',value:map[s[key]]+(key==='wire'&&s.wire!=='keep'?' · '+s.cm+' cm':''),
  n:key==='knobs'?n:key==='split'&&s.split==='two'?2:1,source:!['none','keep','included'].includes(s[key])
 }))
}
export function handoff(family,pair,s){
 need(one(families,family));
 verifySpec(s,pair);
 return {format:'apparition-harness-1',family,settings:s,circuits:pair}
}
export function parse(data){
 if(!fixed(data,['format','family','settings','circuits'])||data.format!=='apparition-harness-1')throw Error('Choose an Apparition harness brief.');
 return handoff(data.family,data.circuits,data.settings)
}
export function sync(s,pair){
 if(!passive(pair))return;
 const current=rowsFor(s,targets(pair));
 return {...s,picks:Object.fromEntries(Object.entries(s.picks).filter(([key])=>current.some(r=>r.key===key)))}
}
export function apply(pair,s,circuits){
 verifySpec(s,circuits);
 need(passive(pair));
 const [a,b]=circuits;
 const out={...pair,a:check({...pair.a,...a}),b:{...pair.b}};
 if(s.layout==='dual')out.b=check({...out.b,...b});
 else{
  const tone=s.layout==='split'||s.layout==='shared'?b.tonePot:a.tonePot;
  const cap=s.layout==='split'?b.cap:a.cap;
  out.b=check({...out.b,...a,tonePot:tone,cap});
  if(s.layout==='volume')out.a.cap=out.b.cap=0
 }
 return out
}
export const description=(s)=>[layouts[s.layout],s.shaft==='any'?'Check shaft':shafts[s.shaft]+' shaft',accessories.selector[1][s.selector],accessories.jack[1][s.jack]].join(' · ');
export function settingsDiff(a,b){
 if(!a||!b)return a===b?[]:[['Harness',a?description(a):'No brief',b?description(b):'No brief']];
 const changes=[];
 for(const [k,[label,values]] of Object.entries({...accessories,layout:['Controls',layouts],shaft:['Shaft',shafts],volumeTaper:['Volume taper',tapers],toneTaper:['Tone taper',tapers],body:['Body',bodies]})){
  if(a[k]!==b[k])changes.push([label,values[a[k]],values[b[k]]])
 }
 for(const [k,label] of Object.entries({...dimensions,cm:'Wire · cm'}))if(a[k]!==b[k])changes.push([label,a[k]||'—',b[k]||'—']);
 for(const k of new Set([...Object.keys(a.picks),...Object.keys(b.picks)]))if(a.picks[k]!==b.picks[k])changes.push(['Listing · '+k,a.picks[k]||'—',b.picks[k]||'—']);
 return changes
}
