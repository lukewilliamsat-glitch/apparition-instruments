// The web-cleared SV-017 front and rear are illustrative. The live diagram
// and parts list remain authoritative for connections and component values.
import {pickupLayoutArtwork} from '../../wiring-generator/components.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {deploymentPath} from '../../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
const asset=deploymentPath('/visual/mastercraft/sv-017-1435cdc03c48e65d/');
const pins=[['neck',60.1,42],['bridge',44.9,42],['neckVolume',33.5,59.3],['neckTone',21.6,56.6],['bridgeVolume',32.5,70.8],['bridgeTone',20.4,68.1],['switch',63.7,29]];
export function mountInstrument(root,{pick,focus}){
 const frame=root.querySelector('.sf-frame'),plate=root.querySelector('.sf-plate'),poster=root.querySelector('.sf-poster'),button=root.querySelector('[data-turn]'),tip=root.querySelector('[data-tip]'),spin=root.querySelector('[data-spin]'),flat=root.querySelector('.sf-layout');
 let engine,loading,broken=false,angle=0,frameID=0,active=false,isLP=false,layout='';
 const canvas=document.createElement('canvas');
 canvas.setAttribute('aria-hidden','true');
 poster.src=asset+'lp.webp';
 function fail(){
  broken=true;poster.hidden=false;
  cancelAnimationFrame(frameID);
  canvas.remove();
  try{engine?.dispose();}catch{}
  engine=null;reset(true);
 }
 function reset(back=false){
  active=back;
  frame.dataset.inspect=String(back);
  spin.hidden=true;
  canvas.hidden=true;
  angle=0;
  poster.src=asset+(back?'rear':'lp')+'.webp';
  poster.alt=back?'Rear cavity of the SV-017 reference guitar':'Flame maple Les Paul reference, SV-017';
  button.textContent=back?'Front view':broken?'Rear view':'Inspect in 3D';
  tip.textContent=back?'Reference harness · see Circuit Lab for your wiring.':'Tap a pickup or control to edit it.';
 }
 function draw(){
  if(!active||!engine||frameID)return;
  frameID=requestAnimationFrame(()=>{
   frameID=0;
   if(!active||!engine||!frame.clientWidth||!frame.clientHeight)return;
   try{
    engine.size(frame.clientWidth,frame.clientHeight,Math.min(1.75,devicePixelRatio||1,1440/frame.clientWidth));
    engine.render('lp',{amount:angle,t:1.3});
    canvas.hidden=false;
    poster.hidden=true;
   }catch{fail();}
  });
 }
 canvas.addEventListener('webglcontextlost',()=>{if(active){poster.hidden=false;fail();}else{broken=true;canvas.remove();engine=null;reset();}});
 async function inspect(){
  if(active){poster.hidden=false;reset();return;}
  if(broken){reset(true);return;}
  if(loading)return;
  loading=true;
  button.textContent='Loading…';
  try{
   if(!engine){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(!gl)throw Error();
    const {mount}=await import('../../visual/mastercraft/sv-017-1435cdc03c48e65d/showroom.mjs');
    engine=mount(canvas,gl);
    await engine.prepare('lp');
    frame.append(canvas);
   }
   if(!isLP||root.closest('[hidden]'))return;
   active=true;
   angle=Number(spin.value=100)/100;
   frame.dataset.inspect='true';
   spin.hidden=false;
   button.textContent='Front view';
   tip.textContent='Rotate the reference harness. Your wiring is in Circuit Lab.';
   draw();
  }catch{if(isLP)fail();else broken=true;}
  finally{loading=false;if(!active)reset();}
 }
 spin.oninput=()=>{angle=+spin.value/100;draw();};
 let drag;
 canvas.onpointerdown=e=>{drag=[e.clientX,angle];canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{
  if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
  angle=Math.max(0,Math.min(1,drag[1]+(e.clientX-drag[0])/(canvas.clientWidth*.65)));
  spin.value=Math.round(angle*100);draw();
 };
 canvas.onlostpointercapture=()=>{drag=null;};
 new ResizeObserver(draw).observe(frame);
 button.onclick=inspect;
 reset();
 for(const [id,x,y] of pins){
  const pin=document.createElement('button');
  pin.type='button';pin.dataset.pinpoint=id;
  pin.style.left=x+'%';pin.style.top=y+'%';
  const pickup=id==='neck'||id==='bridge';
  pin.className=pickup?'sf-pick':'sf-control';
  pin.title=id==='switch'?'Cycle pickup selector':pickup?'Select '+id+' pickup':'Adjust '+id.replace(/([A-Z])/,' $1').toLowerCase();
  pin.setAttribute('aria-label',pin.title);
  pin.onclick=()=>{if(pickup||id==='switch')pick(id);else focus(id);};
  frame.append(pin);
 }
 return (i,selected,threeD)=>{
  isLP=threeD;
  plate.hidden=button.hidden=!threeD;
  flat.hidden=threeD;
  if(!threeD){
   if(active){poster.hidden=false;reset();}
   const signature=JSON.stringify(i.pickups);
   if(layout!==signature){
    layout=signature;
    flat.replaceChildren();
    for(const pickup of i.pickups){
     const b=document.createElement('button');
     b.type='button';
     b.innerHTML=pickupLayoutArtwork([pickup]);
     b.querySelector('svg > g > text:last-child')?.remove();
     const name=document.createElement('span');name.textContent=pickup.position;b.append(name);
     b.setAttribute('aria-label','Select '+pickup.position+' pickup');
     b.dataset.target=pickup.position;
     b.onclick=()=>pick(pickup.position);flat.append(b);
    }
   }
   for(const b of flat.children)b.setAttribute('aria-pressed',String(selected.includes(b.dataset.target)));
   tip.textContent='Pickup layout · select a pickup to isolate it.';
  }else{
   if(!active)tip.textContent='Tap a pickup or control to edit it.';
   for(const b of frame.querySelectorAll('.sf-pick'))b.setAttribute('aria-pressed',String(selected.includes(b.dataset.pinpoint)));
  }
 };
}
