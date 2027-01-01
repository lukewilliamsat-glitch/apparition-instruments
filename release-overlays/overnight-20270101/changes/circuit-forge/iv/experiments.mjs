// Every exercise varies a single control. Use the same strict codec as shared Forge links.
import {preset,compare,frequency,encode,decode,bleeds} from './model.mjs?v=253';
import {profiles,caption,modes} from './profiles.mjs';

export const lessons=[
 {id:'bleed',title:'Treble bleed',question:'Does the top end disappear as you turn down?',focus:'At volume 6, compare the pick attack on A and B.',key:'bleed',from:'none',to:'duncan',start:{volume:6},guide:'treble-bleeds',contrast:'No bleed / 1 nF ∥ 150 kΩ',repeat:'Set both volumes to 10. The bypass stops making a difference at full volume.'},
 {id:'cable',title:'Cable load',question:'Is a long lead softening the attack?',focus:'Listen for a shift in the upper midrange with both controls wide open.',key:'cable',from:250,to:1000,guide:'cable-capacitance',contrast:'250 pF / 1,000 pF',repeat:'Try matching cable capacitance on both sides. The two curves should meet.'},
 {id:'pots',title:'Volume pots',question:'What changes when the volume pot loads the pickup differently?',focus:'Listen to the edge of each note. Look for a change in the height of the response peak.',key:'volPot',from:250,to:500,guide:'250k-vs-500k-pots',contrast:'250 kΩ / 500 kΩ',repeat:'Change the volume pot on B to 250 kΩ. Leave the tone pot alone.'},
 {id:'cap',title:'Tone capacitors',question:'How much does the capacitor matter with the tone rolled back?',focus:'Compare the colour of a sustained note at tone 3.',key:'cap',from:22,to:47,start:{tone:3},guide:'022-vs-047-tone-capacitors',contrast:'22 nF / 47 nF',repeat:'Raise both tone controls to 10 and listen again.'},
 {id:'wiring',title:'Tone wiring',question:'How do the controls interact below full volume?',focus:'Listen at volume 6 and tone 5, then change just the tone controls.',key:'wire',from:'modern',to:'50s',start:{tone:5,volume:6},guide:'modern-vs-50s-les-paul-wiring',contrast:'Modern / 50s',repeat:'Set both volumes to 10. The two feeds now share the same point in this model.'},
 {id:'parallel',title:'Coil wiring',question:'How does parallel wiring compare with series?',focus:'Listen for changes in level as well as brightness. The deck preserves relative levels.',key:'mode',from:'series',to:'parallel',guide:'series-vs-parallel-pickup-wiring',contrast:'Series / parallel',repeat:'In Pickup Lab, try Split A on side B. The model estimates electrical response, not hum cancellation.'},
 {id:'split',title:'Coil split',question:'What changes when one coil is shorted?',focus:'Compare the level and resonant peak with the same pickup and load.',key:'mode',from:'series',to:'splitA',guide:'coil-splitting-explained',contrast:'Series / split A',repeat:'Compare Split B with Split A. This equal-coil model cannot reproduce differences in physical coil position.'}
];
export function experiment(id,tuning='standard'){
 const lesson=lessons.find(x=>x.id===id);
 if(!lesson)throw Error('Unknown exercise.');
 const base={...preset('generic'),...lesson.start};
 const pair={a:{...base,[lesson.key]:lesson.from},b:{...base,[lesson.key]:lesson.to},side:1,tuning};
 return decode(encode(pair));
}
export function fromGuitar(state,id){
 const lesson=lessons.find(x=>x.id===id);
 if(!lesson)throw Error('Select a comparison first.');
 const {volume,tone,bleed,cap,tuning}=state;
 const a={...preset('generic'),volume,tone,bleed,cap};
 const b={...a,[lesson.key]:a[lesson.key]===lesson.to?lesson.from:lesson.to};
 return decode(encode({a,b,side:1,tuning}));
}
const fields={id:'Pickup',mode:'Coils',r:'DC / source',l:'Inductance',c:'Winding',coupling:'Coupling',volume:'Volume',tone:'Tone',volPot:'Volume pot',tonePot:'Tone pot',cap:'Tone cap',bleed:'Bleed',wire:'Wiring',cable:'Cable',amp:'Amp load'};
const units={r:' kΩ',l:' H',c:' pF',cable:' pF',amp:' MΩ',volPot:' kΩ',tonePot:' kΩ',cap:' nF'};
function describe(key,s){
 const x=s[key];
 if(key==='id')return profiles[x].name;
 if(key==='mode')return modes[x];
 if(key==='bleed')return bleeds[x];
 if(key==='cap'&&!x)return 'No tone';
 if((key==='tonePot'||key==='tone')&&!s.cap)return 'Off';
 if(key==='wire')return x==='modern'?'Modern':x;
 return String(x)+(units[key]||'');
}
export function differences(pair){
 return Object.keys(fields).filter(k=>pair.a[k]!==pair.b[k]&&describe(k,pair.a)!==describe(k,pair.b))
  .map(k=>({key:k,label:fields[k],a:describe(k,pair.a),b:describe(k,pair.b)}));
}
export const hz=f=>f>=1000?+(f/1000).toFixed(2)+' kHz':Math.round(f)+' Hz';
export const db=n=>n==null?'Muted':(n>=.05?'+':'')+(Math.abs(n)<.05?'0.0':n.toFixed(1))+' dB';
export function readings(pair,model=compare(pair)){
 const muted=model.muted.some(Boolean);
 const at=k=>({index:k,frequency:frequency(k),delta:muted?null:model.curves[1][k]-model.curves[0][k]});
 const bands=[100,170,230].map(at);
 let peak=null;
 if(!muted&&!model.identical){
  for(let k=40;k<=260;k++){
   const point=at(k);
   if(!peak||Math.abs(point.delta)>Math.abs(peak.delta))peak=point;
  }
 }
 return {bands,peak,muted,changes:differences(pair),labels:[caption(pair.a),caption(pair.b)]};
}
export function matchingProfiles(query,kind='all'){
 const terms=String(query).toLowerCase().trim().split(/\s+/);
 return Object.values(profiles).filter(p=>(kind==='all'||p.kind===kind)&&terms.every(t=>
  [p.brand,p.name,p.active?'active buffered':p.twin?'humbucker double coil':'single coil',p.active?'':p.r+'k'].join(' ').toLowerCase().includes(t)));
}
