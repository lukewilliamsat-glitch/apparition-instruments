import {possibleMatches} from '../parts.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {bleedValues,parseCapacitance} from '../../admin/electrical-specs.mjs?build=sentinel77a-c1';
import {eligibleProduct,productURL,physicalRows} from '../../products/model.mjs?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb';
import {assertPurchaseAllowed,bindPurchaseControl} from '../../operations/purchase-controls.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {inspectComponent} from './analysis.mjs';

export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pf=v=>v?.value*({pF:1,nF:1000,'µF':1e6}[v?.unit]||NaN);
function bleedNetwork(c,part){
 const wires=c.connections.filter(w=>w.network==='auxiliary');
 const edge=(a,b)=>wires.some(w=>w.from===a&&w.to===b||w.from===b&&w.to===a);
 const a=part.id+'.a',b=part.id+'.b',pot=c.components.find(p=>p.role==='volume'&&edge(p.id+'.lug3',a)&&edge(p.id+'.lug2',b));
 if(!pot)return null;
 const parallel=c.components.find(r=>r.type==='resistor'&&edge(a,r.id+'.a')&&edge(b,r.id+'.b'));
 const connected=wires.filter(w=>[a,b].includes(w.from)||[a,b].includes(w.to));
 if(connected.length!==(parallel?4:2))return null;
 return {topology:parallel?'parallel':'capacitor',cap:pf(parseCapacitance(part.value)),res:parallel?Number.parseFloat(parallel.value):null,resistor:parallel?.id};
}
export function groups(c,items){
 const map=new Map();
 for(const part of items){
  const aux=part.type==='capacitor'&&c.connections.some(w=>w.network==='auxiliary'&&[w.from,w.to].some(x=>x.startsWith(part.id+'.')));
  if(!['pot','capacitor'].includes(part.type))continue;
  const bleed=aux?bleedNetwork(c,part):null;
  if(aux&&!bleed)continue;
  const key=JSON.stringify([part.type,part.value,bleed?.topology,bleed?.res]);
  if(!map.has(key))map.set(key,{part,bleed,ids:[],label:bleed?part.value+(bleed.res?' + '+bleed.res+' kΩ parallel':' only')+' bleed':part.value+(part.type==='pot'?' pot':' capacitor')});
  map.get(key).ids.push(part.id);
 }
 return [...map.values()];
}
export function matches(g,products){
 const eligible=products.filter(eligibleProduct);
 if(!g.bleed)return possibleMatches(g.part,eligible);
 return eligible.filter(p=>{
  if(p.category!=='treble-bleeds')return false;
  const v=bleedValues(p);
  return v.topology===g.bleed.topology&&pf(v.capacitor)===g.bleed.cap&&v.resistorKohms===g.bleed.res;
 });
}

// Only previously published web models. Hardware pictures never determine SKU or fit.
export function specimen(c,p){
 const known={
  humbucker:['020','Apparition humbucker','/assets/specimens/','/assets/specimens/sv-020.webp','pickup-inductance'],
  pot:['001','CTS potentiometer','/assets/phantasm-home109/','/visual/mastercraft/pot.webp','guitar-pot-lug-numbering-wiring'],
  toggle:['012','Three-way toggle','/visual/immersion/',null,'guitar-three-way-toggle-switch-wiring'],
  jack:['013','Output jack','/visual/immersion/',null,'output-jack-faults']
 };
 if(p.type==='capacitor'||p.type==='resistor'){
  const cap=c.components.find(x=>x.type==='capacitor'&&bleedNetwork(c,x)?.resistor===p.id)||p;
  const b=bleedNetwork(c,cap);
  if(b?.topology==='parallel'&&b.cap===1000&&b.res===150)return ['021','Parallel treble bleed','/assets/specimens/','/assets/specimens/sv-021.webp','treble-bleeds'];
  if(!b&&p.type==='capacitor'&&!c.connections.some(w=>w.network==='auxiliary'&&[w.from,w.to].some(x=>x.startsWith(p.id+'.'))))return ['002','CDE 715P case','/assets/phantasm-home109/','/visual/mastercraft/cap.webp','how-a-guitar-tone-control-works'];
 }
 return known[p.type];
}
export function inspection(host,c,d,initial,trace){
 const pick=d.items.find(p=>p.id===initial)||d.items.find(p=>specimen(c,p))||d.items[0];
 host.innerHTML='<div class="ar-stage"></div><div class="ar-panel"><label>Inspect component<select data-component-picker>'+d.items.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+'</option>').join('')+'</select></label><div data-part></div></div>';
 const select=host.querySelector('select'),stage=host.querySelector('.ar-stage');
 let viewer=null,abort=null;
 function release(){abort?.abort();viewer?.destroy();viewer=null;}
 select.value=pick.id;
 async function show(){
  release();
  const controller=abort=new AbortController(),signal=controller.signal;
  const item=d.items.find(x=>x.id===select.value),record=specimen(c,item);
  const part=inspectComponent(c,item.id);
  host.querySelector('[data-part]').innerHTML='<h3>'+esc(item.value)+'</h3><dl>'+part.terminals.map(t=>'<dt>'+esc(t.label)+(d.tip.has(t.ref)?' · Output':d.sleeve.has(t.ref)?' · Ground':'')+'</dt><dd>'+esc(t.connections.join(' / ')||'No external wire')+'</dd>').join('')+'</dl><button data-trace-part>Locate in Forge</button>';
  host.querySelector('[data-trace-part]').onclick=()=>trace(item.id);
  if(!record){stage.innerHTML='<h3>Terminal reference</h3><p>No representative 3D model for this component.</p>';return;}
  const [id,name,dir,image,guide]=record;
  stage.innerHTML='<div class="ar-kicker">Component study · SV-'+id+'</div><h3>'+name+'</h3><div class="ar-canvas">'+(image?'<img alt="'+name+'" src="'+image+'">':'')+'<canvas tabindex="0" aria-label="Rotate with drag, zoom with plus or minus, Home resets"></canvas></div><div class="ar-line" data-views hidden><button data-pose="iso">Reset</button><button data-pose="front">Front</button><button data-pose="rear">Rear</button><button data-pose="side">Side</button><button data-explode aria-pressed="false">Explode</button></div><p role="status">Preparing 3D view…</p><p>Representative geometry. Check the selected part’s dimensions and pinout before fitting.</p><a target="_blank" rel="noopener" href="/luthier-hub/'+guide+'/">Read the workshop guide ↗</a>';
  const status=stage.querySelector('[role=status]'),canvas=stage.querySelector('canvas'),views=stage.querySelector('[data-views]');
  function fallback(){
   if(signal.aborted)return;
   stage.querySelector('.ar-canvas').classList.remove('ready');views.hidden=true;
   status.textContent='3D unavailable. The terminal list remains available.';
   if(!image)canvas.parentNode.hidden=true;release();
  }
  canvas.addEventListener('webglcontextlost',fallback,{once:true});
  try{
   if(navigator.connection?.saveData){
    status.innerHTML='<button>Load 3D model</button>';
    await new Promise(resolve=>{status.querySelector('button').onclick=resolve;signal.addEventListener('abort',resolve,{once:true});});
    if(signal.aborted)return;
   }
   const {createInspector}=await import('../../specimen-vault/viewer.bundle.mjs?v=sv6');
   if(signal.aborted)return;
   let pieces=0;
   viewer=createInspector(canvas,parts=>{pieces=parts.filter(x=>x.mesh).length;});
   const res=await fetch(dir+'sv-'+id+'.glb',{signal});
   if(!res.ok)throw Error();
   const bytes=await res.arrayBuffer();if(signal.aborted)return;
   await viewer.load(bytes);if(signal.aborted)return;
   if(!pieces)throw Error();
   viewer.lighting('detail');
   canvas.parentNode.classList.add('ready');views.hidden=false;
   status.textContent='Drag to turn · pinch or use + / − to zoom';
   for(const btn of views.querySelectorAll('[data-pose]'))btn.onclick=()=>{
    if(btn.dataset.pose==='iso'){viewer.restore();explode.setAttribute('aria-pressed','false');}
    else viewer.preset(btn.dataset.pose);
   };
   const explode=views.querySelector('[data-explode]');explode.hidden=pieces<2;
   explode.onclick=()=>{const on=explode.getAttribute('aria-pressed')!=='true';viewer.explode(on?.85:0);explode.setAttribute('aria-pressed',String(on));};
  }catch{fallback();}
 }
 select.onchange=show;show();return release;
}

export function shopping(host,c,d){
 let active=true,subscriptions=new Set();
 const clear=()=>{subscriptions.forEach(x=>x.dispose());subscriptions=new Set();};
 const target=host.querySelector('[data-offers]');
 async function load(){
  clear();target.innerHTML='<p role="status">Checking current prices and availability…</p>';
  try{
   const [{refreshCatalogue,money},{addComponent,readBasket}]=await Promise.all([import('../../components/catalogue.mjs?build=sentinel77a-c1'),import('../../commerce.mjs?build=coronation122')]);
   if(!active)return;
   const records=await refreshCatalogue();if(!active)return;
   target.replaceChildren();
   for(const group of groups(c,d.items)){
    const products=matches(group,records),count=group.ids.length;
    const line=document.createElement('div');line.className='ar-offer';target.append(line);
    line.innerHTML='<h4>'+count+' × '+esc(group.label)+'</h4>';
    if(!products.length){line.innerHTML+='<p>No individual value match available.</p>';continue;}
    const select=document.createElement('select');select.setAttribute('aria-label','Choose '+group.label);
    select.append(new Option('Choose a component',''));
    products.forEach(p=>select.append(new Option(p.name+' · '+money(p.price)+' each'+(p.stock<count?' · '+p.stock+' available':''),p.id)));
    line.append(select);
    const summary=document.createElement('div');line.append(summary);
    let guard;
    select.onchange=()=>{
     guard?.dispose();subscriptions.delete(guard);summary.replaceChildren();
     const p=products.find(x=>x.id===select.value);if(!p)return;
     const dims=physicalRows(p).map(x=>x.label+' '+x.value).join(' · ');
     summary.innerHTML='<p>'+esc(dims||'Confirm dimensions with the manufacturer.')+'</p><div class="ar-line"><a target="_blank" rel="noopener" href="'+esc(productURL(p.id))+'">Check fit & details ↗</a><button data-buy>Add '+count+' · '+money(count*p.price)+'</button></div><p role="status"></p>';
     const button=summary.querySelector('button'),feedback=summary.querySelector('p[role=status]');
     let busy=false,done=false;
     const available=()=>!busy&&!done&&p.stock>=count;
     guard=bindPurchaseControl(button,{available});subscriptions.add(guard);
     if(p.stock<count)feedback.textContent=p.stock?'Only '+p.stock+' available.':'Out of stock.';
     button.onclick=async()=>{
      if(!available())return;busy=true;select.disabled=true;guard.update();feedback.textContent='Checking…';
      try{
       assertPurchaseAllowed(window);
       const fresh=await refreshCatalogue();
       if(!active||!button.isConnected)return;
       const current=matches(group,fresh).find(x=>x.id===p.id);
       if(!current||current.price!==p.price||current.stock<count||current.name!==p.name||JSON.stringify(physicalRows(current))!==JSON.stringify(physicalRows(p))){
        done=true;throw Error('Availability or details changed. Refresh matches and review before adding.');
       }
       assertPurchaseAllowed(window);
       addComponent(p.id,count);done=true;
       const total=readBasket().find(i=>i.product==='component'&&i.sku===p.id)?.quantity;
       feedback.textContent='Added '+count+' · '+total+' in your basket.';button.textContent='Added';
      }catch(e){feedback.textContent=e.message||'Check your basket before retrying.';}
      finally{busy=false;select.disabled=false;if(active&&button.isConnected)guard.update();}
     };
    };
   }
   if(!target.children.length)target.textContent='No catalogue matches for this design.';
  }catch{if(active)target.textContent='Catalogue unavailable. Refresh to try again. Your diagram and parts list remain available.';}
 }
 const check=host.querySelector('[data-check]');
 check.onclick=async()=>{check.disabled=true;await load();check.disabled=false;check.textContent='Refresh matches';};
 return ()=>{active=false;clear();};
}
