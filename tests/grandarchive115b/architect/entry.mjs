import {publicBackendConfig} from '../backend/public-config.mjs';
import {specimens} from './specimens.mjs';
import {defaults,normaliseKit,resolvedPotentiometer,toneCaps} from '../les-paul-kits/config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {circuitForKit} from '../les-paul-kits/diagram.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {readGeneratorURL} from '../wiring-generator/session.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {publicProduct,visualSelection,setRuntimeAssociations} from './contract.mjs';
const form=document.querySelector('#kit-options'),card=document.querySelector('#live-preview'),diagram=document.querySelector('#diagram-scroll');
if(form&&card&&diagram){
 const boot=new MutationObserver(()=>{if(form.elements.namedItem('wiring')&&document.querySelector('#live-diagram')){boot.disconnect();mount();}});
 boot.observe(form,{childList:true,subtree:true});
 boot.observe(document.querySelector('#diagram-mount'),{childList:true});
 if(form.elements.namedItem('wiring')&&document.querySelector('#live-diagram')){boot.disconnect();mount();}
}
function mount(){
 let inspecting='harness';
 let viewer=null,pending=null,selection=null,mode='2d',visible=false,failed=false,rendererFailed=false;
 const diagramTools=[...card.querySelectorAll('.kit-view-controls,#kit-view-note,.diagram-tools,.diagram-selection,.diagram-specs,.diagram-note')];
 function showDiagram(value){diagram.hidden=!value;for(const tool of diagramTools)tool.hidden=!value;}

 const tools=document.createElement('div');tools.className='architect-modes';tools.setAttribute('role','group');tools.setAttribute('aria-label','Harness visualisation');
 const buttons=new Map();
 for(const [value,label] of [['2d','2D diagram'],['3d','3D harness'],['both','Both views']]){
   const button=document.createElement('button');button.type='button';button.textContent=label;
   button.dataset.architectMode=value;button.setAttribute('aria-pressed',String(value===mode));
   button.addEventListener('click',()=>setMode(value));tools.append(button);buttons.set(value,button);
 }
 card.querySelector('.circuit-title').after(tools);
 const views=document.createElement('div');views.className='architect-views';views.dataset.mode=mode;
 diagram.before(views);views.append(diagram);
 const panel=document.createElement('section');panel.className='architect-panel';panel.hidden=true;panel.setAttribute('aria-label','Interactive three-dimensional harness');
 const stage=document.createElement('div');stage.className='architect-stage';
 const canvas=document.createElement('canvas');canvas.tabIndex=0;canvas.setAttribute('aria-label','Harness. Drag to rotate, pinch or use plus and minus to zoom. Arrow keys rotate. Home resets the camera.');stage.append(canvas);
 const controls=document.createElement('div');controls.className='architect-controls';
 for(const [action,label] of [['in','Zoom in'],['out','Zoom out'],['reset','Reset view']]){
   const button=document.createElement('button');button.type='button';button.textContent=label;
   button.addEventListener('click',()=>{if(action==='reset')viewer?.reset();else viewer?.zoom(action==='in'?.85:1.18);});
   controls.append(button);
 }
 const status=document.createElement('p');status.className='architect-status';status.setAttribute('role','status');
 const caption=document.createElement('p');caption.className='architect-caption';caption.textContent='Illustrative harness core using SPECIMEN VAULT assets. Product geometry and dimensions may differ. Pickups, selector and jack remain in the 2D installation diagram.';
 const products=document.createElement('dl');products.className='architect-products';
 const inspectLabel=document.createElement('label');inspectLabel.textContent='Inspect specimen ';
 const inspectSelect=document.createElement('select');inspectSelect.setAttribute('aria-label','Inspect specimen');
 for(const [value,label] of [['harness','Selected harness'],...Object.values(specimens).map(s=>[s.id,s.id+' · '+s.title])]){const option=document.createElement('option');option.value=value;option.textContent=label;inspectSelect.append(option);}
 inspectSelect.addEventListener('change',async()=>{inspecting=inspectSelect.value;status.textContent='Loading specimen…';try{await start();await viewer?.inspect(inspecting);refresh();}catch{inspecting='harness';inspectSelect.value='harness';status.textContent='Specimen could not load. The selected harness and 2D diagram remain available.';}});
 inspectLabel.append(inspectSelect);controls.append(inspectLabel);
 panel.append(stage,controls,status,products,caption);views.append(panel);
 function read(){
   const state=normaliseKit(Object.fromEntries(Object.keys(defaults).map(key=>[key,form.elements.namedItem(key)?.value??defaults[key]])));
   const caps=toneCaps(state),pot=resolvedPotentiometer(state)?.component;
   let drawing={};try{drawing=readGeneratorURL(location.search).state;}catch{}
   const circuit=circuitForKit(state,drawing);
   // Verify the diagram currently displayed, including saved-configuration edits.
   const svg=document.querySelector('#live-diagram');
   for(const edge of circuit.connections){
     const rendered=[...svg.querySelectorAll('[data-wire]')].find(node=>node.dataset.wire===edge.id);
     if(rendered?.querySelector('title')?.textContent!==edge.from+' → '+edge.to)throw Error('This saved circuit is available in the 2D diagram.');
   }
   const known=new Set(circuit.components.map(part=>part.id));
   if([...svg.querySelectorAll('[data-component]')].some(node=>!known.has(node.dataset.component)))throw Error('Additional switching hardware is available in the 2D diagram.');
   return visualSelection(circuit,{pot:publicProduct(pot),neckCap:publicProduct(caps.neck?.component),bridgeCap:publicProduct(caps.bridge?.component)});
 }
 function refresh(){
   try{
     if(rendererFailed)throw Error('3D is unavailable on this device. Continue with the 2D diagram.');
     selection=read();failed=false;
     products.replaceChildren();
     for(const [key,label] of [['neckCap','Neck capacitor'],['bridgeCap','Bridge capacitor']]){
       const asset=selection.capacitors[key],row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
       dt.textContent=label;dd.textContent=asset.markings.join(' · ')||'Markings unavailable';
       row.append(dt,dd);products.append(row);
     }
     caption.textContent=selection.pot.note+' Representative capacitor body; selected product specifications remain authoritative. Pickups, selector and jack remain in the 2D diagram.';
     status.textContent=pending&&!viewer?'Loading the 3D harness…':selection.topology.incomplete?'Base harness shown. The selected treble bleed is not modelled. Use the 2D diagram for the complete circuit.':'Rotate and zoom to inspect your selected wiring.';
     viewer?.update(selection);
     if(inspecting!=='harness'){const specimen=specimens[inspecting];caption.textContent=specimen.id+' · '+specimen.title+'. '+specimen.limitations.join(' ');status.textContent='Specimen inspection only. Product selections and the 2D installation circuit are unchanged.';}

     sync();
   }catch(error){
     selection=null;failed=true;products.replaceChildren();status.textContent=error.message;
     viewer?.setVisible(false);
     if(mode!=='2d'){showDiagram(true);panel.hidden=false;stage.hidden=true;}
   }
 }
 let registryReady=null;
 async function loadRegistry(){return registryReady??=fetch(publicBackendConfig.url+'/rest/v1/rpc/specimen115b_public',{method:'POST',headers:{apikey:publicBackendConfig.publishableKey,'Content-Type':'application/json'},body:'{}',credentials:'omit',signal:AbortSignal.timeout(8000)}).then(async r=>{if(r.ok)setRuntimeAssociations(await r.json());}).catch(()=>{});}
 async function start(){
   if(viewer)return;if(pending)return pending;if(!selection)return;
   status.textContent='Loading the 3D harness…';
   pending=import('./viewer.bundle.mjs').then(async({createViewer})=>{
     await loadRegistry();
     viewer=await createViewer(canvas,{onError:()=>{failed=true;rendererFailed=true;status.textContent='3D is unavailable on this device. The 2D diagram remains available.';showDiagram(true);stage.hidden=true;}});
     refresh();
   }).catch(()=>{failed=true;showDiagram(true);stage.hidden=true;status.textContent='3D is unavailable. Continue with the 2D diagram.';}).finally(()=>pending=null);
   return pending;
 }
 function sync(){
   views.dataset.mode=mode;
   for(const [value,button] of buttons)button.setAttribute('aria-pressed',String(value===mode));
   showDiagram(mode!=='3d'||failed);
   panel.hidden=mode==='2d';
   stage.hidden=failed;
   viewer?.setVisible(mode!=='2d'&&visible&&!document.hidden&&!failed);
   if(mode!=='2d'&&visible&&!failed)start();
 }
 function setMode(value){mode=value;refresh();sync();}
 new MutationObserver(refresh).observe(document.querySelector('#diagram-mount'),{childList:true});
 new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting);sync();},{rootMargin:'100px'}).observe(views);
 document.addEventListener('visibilitychange',sync);
 const compact=matchMedia('(max-width:1279px)');
 compact.addEventListener('change',()=>{if(compact.matches&&mode==='both')setMode('3d');});
 refresh();sync();
}
