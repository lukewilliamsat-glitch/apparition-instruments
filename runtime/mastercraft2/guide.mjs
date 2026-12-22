import {guidePath,decode,description,site,requireCircuit} from './reference.mjs';
import {createGraph} from './graph.mjs';
import {drawCircuit} from './wiring-generator/render.mjs';
import {wireViewer} from './stage.mjs';
const by=id=>document.getElementById(id);
const make=(tag,text,attrs={})=>Object.assign(document.createElement(tag),{textContent:text},attrs);
const summary=by('installation-summary');
function share(path){
 const url=site+path;
 by('installation-link').textContent=url;
 const qr=by('installation-qr'),print=by('installation-print');
 qr.disabled=false;print.disabled=false;
 print.onclick=()=>window.print();
 qr.onclick=async()=>{
  const box=by('installation-code');
  if(box.firstChild){box.replaceChildren();qr.textContent='Show installation QR code';return}
  try{
   const {default:QR}=await import('../qr.mjs');
   const canvas=make('canvas','');
   await QR.toCanvas(canvas,url,{width:360,errorCorrectionLevel:'M',margin:4});
   canvas.setAttribute('aria-label','QR code for the public wiring reference');
   box.replaceChildren(canvas);qr.textContent='Hide QR code';
  }catch{box.textContent='Use the printed link for this guide.'}
 };
}
const articles={
 'Pickup leads':['Pickup conductor reference','pickup-conductors'],
 'Ground / shield':['Grounding checks','guitar-grounding-common-problems'],
 'Treble bleed':['Treble bleed circuits','treble-bleeds'],
 'Tone controls':['Tone control operation','how-a-guitar-tone-control-works'],
 'Selector / control outputs':['Three-way selector','guitar-three-way-toggle-switch-wiring'],
 'Output jack':['Jack troubleshooting','output-jack-faults']
};
function install(c,parts){
 const {circuit,guide,generator,article}=createGraph(c);
 by('installation-diagram').href=generator;
 by('installation-article').href=article;
 summary.textContent=description(c);
 const area=by('mc-install'),map=by('mc-drawing'),chapters=by('mc-chapters');
 const image=new DOMParser().parseFromString(drawCircuit(circuit,{exporting:true,mode:'build'}),'image/svg+xml');
 if(image.querySelector('parsererror'))throw Error('Diagram unavailable.');
 const svg=document.importNode(image.documentElement,true);
 svg.setAttribute('role','img');svg.setAttribute('aria-label','Les Paul wiring from the control cavity side');
 map.append(svg);
 const wires=new Map([...svg.querySelectorAll('[data-wire]')].map(el=>[el.dataset.wire,el]));
 if(!guide.connections.every(edge=>wires.has(edge.id)))throw Error('Incomplete diagram.');
 const focus=wireViewer(area,circuit,parts);
 const steps=guide.groups.flatMap(group=>group.connections.map(edge=>({edge,group})));
 const list=by('mc-list'),prev=by('mc-prev'),next=by('mc-next'),count=by('mc-count');
 let position=0;
 function show(index){
  position=index;
  const {edge,group}=steps[index];
  chapters.value=String(guide.groups.indexOf(group));
  count.textContent='Connection '+(index+1)+' of '+steps.length;
  by('mc-progress').value=index+1;
  by('mc-from').textContent=edge.fromLabel;by('mc-to').textContent=edge.toLabel;
  by('mc-method').textContent=edge.method;
  const [label,slug]=articles[group.label]||['Pot lug numbering','guitar-pot-lug-numbering-wiring'];
  by('mc-note').href='/luthier-hub/'+slug+'/';by('mc-note').textContent=label+' ↗';
  prev.disabled=index===0;next.disabled=index===steps.length-1;
  for(const [id,el] of wires)el.classList.toggle('mc-live',id===edge.id);
  for(const b of list.querySelectorAll('button'))b.setAttribute('aria-current',String(Number(b.value)===index));
  focus(edge);
 }
 by('mc-progress').max=steps.length;
 for(const [i,group] of guide.groups.entries()){
  chapters.append(make('option',group.label+' ('+group.connections.length+')',{value:String(i)}));
  const block=make('section','');block.append(make('h3',group.label));
  for(const edge of group.connections){
   const index=steps.findIndex(item=>item.edge===edge);
   const button=make('button',(index+1)+'. '+edge.fromLabel+' → '+edge.toLabel,{type:'button',value:String(index)});
   button.onclick=()=>{show(index);area.scrollIntoView({block:'start'});chapters.focus({preventScroll:true})};
   const row=make('div','');row.append(button,make('p',edge.method));block.append(row);
  }
  list.append(block);
 }
 chapters.onchange=()=>show(steps.findIndex(x=>x.group===guide.groups[Number(chapters.value)]));
 prev.onclick=()=>show(position-1);next.onclick=()=>show(position+1);
 by('mc-zoom').onclick=()=>{
  const zoom=map.classList.toggle('enlarged');
  by('mc-zoom').setAttribute('aria-pressed',String(zoom));
  by('mc-zoom').textContent=zoom?'Fit diagram':'Enlarge diagram';
  if(zoom)wires.get(steps[position].edge.id).scrollIntoView({block:'nearest',inline:'center'});
 };
 show(0);area.hidden=false;
 share(guidePath(c));
}
// Keep legacy kit links. Only a representable four-field circuit may be reduced to V1.
// Model names, project IDs, private notes and price data are not included in new links.
async function legacy(q){
 if(!q.has('g')&&!q.has('config')){
  if(q.size)throw Error();
  summary.textContent='Scan the code on your workshop card or open a configuration from the Les Paul kit builder.';
  by('installation-diagram').href='/wiring-generator/';
  by('installation-article').href='/luthier-hub/les-paul-installation/';
  by('mc-share').hidden=true;return;
 }
 const [{readGeneratorURL,generatorURL,installationGuideURL},config]=await Promise.all([
  import('../../wiring-generator/session.mjs'),import('../../les-paul-kits/config.mjs?build=sentinel77a-c1')]);
 const {state,kit}=readGeneratorURL(q.toString());
 let parts=null;
 if(kit){
  const raw=JSON.parse(q.get('config')),caps=config.toneCaps(kit);
  if(!raw.wiring||!raw.caps||!raw.bleed||raw.caps==='mixed'&&(!raw.neckCap||!raw.bridgeCap)||
     raw.wiring==='50s'&&raw.bleed!=='none'||caps.neck.value!==state.neckCap||caps.bridge.value!==state.bridgeCap)
   throw Error('Unsupported kit.');
  const resolved=config.resolveLesPaulKit({...kit,model:''});
  const component=role=>resolved.components.find(item=>item.role===role)?.component;
  parts={pot:component('potentiometers'),neckCap:component('neckToneCapacitor'),bridgeCap:component('bridgeToneCapacitor'),bleed:kit.bleed};
  const s=resolved.specification;
  by('mc-kit').textContent=[s.pots,s.shaft,s.matching,s.neck,s.bridge,s.bleed,s.jack,s.selector].filter(Boolean).join(' · ');
 }
 if(state.guitar!=='les-paul'||state.switching||state.volumeBleeds||state.pickupProfiles||state.colours!=='generic'||state.shielding!=='yes'){
  const clean=kit?{...kit,model:''}:null;
  by('installation-article').href=installationGuideURL(state,clean);
  by('installation-diagram').href=generatorURL(state,clean);
  summary.textContent='Open the Wiring Generator for this custom configuration. The standard Les Paul installation steps do not cover it.';
  by('installation-article').hidden=state.guitar!=='les-paul';
  share(generatorURL(state,clean));return;
 }
 requireCircuit(state);
 install(state,parts);
}
try{
 const q=new URLSearchParams(location.search);
 if(location.search.length>12000||new Set(q.keys()).size!==q.size)throw Error();
 if(q.has('v'))install(decode(q));else await legacy(q);
}catch{
 by('mc-install').hidden=true;by('mc-share').hidden=true;
 by('installation-article').hidden=by('installation-diagram').hidden=true;
 summary.textContent='This reference could not be verified. Reopen the original configuration or contact the workshop before wiring.';
}
let listOpen=false;
window.addEventListener('beforeprint',()=>{listOpen=by('mc-all').open;by('mc-all').open=true});
window.addEventListener('afterprint',()=>{by('mc-all').open=listOpen});
