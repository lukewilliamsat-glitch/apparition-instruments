// Keep a single index, with addressable experiments and a no-script reading path.
const main=document.querySelector('.hub-edition');
const stations=[...main.querySelectorAll('[data-station]')];
const links=[...main.querySelectorAll('#hub-stations a')];
const alias={ 'choose-intent':'fault-finder','intent-learn':'paths','intent-fix':'fault-finder','intent-response':'compare','intent-wire':'path-harness','intent-kit':'path-harness','paths-title':'paths','hub-tools-title':'follow-signal' };
const bench=document.getElementById('tone-bench');
let loadingBench;
function route(scroll=false){
 const id=location.hash.slice(1);
 const target=document.getElementById(Object.hasOwn(alias,id)?alias[id]:id);
 const area=target?.closest('[data-station]');
 const library=target?.closest('#library');
 const active=area||stations[0];
 for(const box of stations)box.hidden=box!==active;
 if(bench&&active.contains(bench)&&!loadingBench){
  // The lesson mounts on import. Keep the static explanation on load failure.
  bench.setAttribute('aria-busy','true');
  loadingBench=import('./bench.mjs?v=forge2-bench1')
   .catch(()=>{loadingBench=null})
   .finally(()=>bench.removeAttribute('aria-busy'));
 }
 for(const a of links){
  if(library?a.hash==='#library':document.querySelector(a.hash).closest('[data-station]')===active)a.setAttribute('aria-current','location');
  else a.removeAttribute('aria-current');
 }
 if(target&&scroll)requestAnimationFrame(()=>{
  if(!target.isConnected||target.closest('[hidden]'))return;
  const place=area&&target.matches('.g-choice')&&!matchMedia('(max-width:800px)').matches?area:target;
  if(!place.matches('button,input,select,a'))place.tabIndex=-1;
  place.focus({preventScroll:true});place.scrollIntoView({block:'start',behavior:'instant'});
 });
}
addEventListener('hashchange',()=>route(true));
addEventListener('pageshow',e=>{if(e.persisted)route()});
route(!!location.hash);
const studies=[
 ['Pickup','spectre/pickup','Open-coil humbucker','Does higher resistance mean more output?','pickup-dc-resistance-output'],
 ['Pot','mastercraft/pot','Split-shaft potentiometer','Should I choose 250 kΩ or 500 kΩ?','250k-vs-500k-pots'],
 ['Cap','mastercraft/cap','Orange Drop tone capacitor','How does a 22 nF cap compare with 47 nF?','022-vs-047-tone-capacitors'],
 ['Bleed','mastercraft/bleed','Parallel treble bleed','Can I keep the highs as I turn down?','treble-bleeds']
];
const options=main.querySelector('.study-options'),article=document.getElementById('study-article'),image=main.querySelector('.edition-plate img');
const fallback=document.createElement('p');
fallback.className='study-fallback';fallback.hidden=true;
image.after(fallback);
function studyImage(failed){
 fallback.hidden=!failed;
 fallback.textContent=failed?image.alt+' · Image unavailable':'';
 image.style.display=failed?'none':'';
}
image.addEventListener('error',()=>studyImage(true));
image.addEventListener('load',()=>studyImage(false));
if(image.complete&&!image.naturalWidth)studyImage(true);
options.hidden=false;
for(const [name,src,alt,title,slug] of studies){
 const b=document.createElement('button');
 b.type='button';b.textContent=name;b.setAttribute('aria-pressed',String(!options.childElementCount));
 b.onclick=()=>{
  for(const tab of options.children)tab.setAttribute('aria-pressed',String(tab===b));
  studyImage(false);image.alt=alt;image.src='/visual/'+src+'.webp';
  article.textContent=title+' ↗';article.href='/luthier-hub/'+slug+'/';
 };
 options.append(b);
}

const checks=[
 ['No output','Is every switch position silent?',[
  ['Every position','Start outside the guitar','Try a known working cable and guitar on the same input at low volume. If only this guitar is silent, check the output jack and the common switch lead against the diagram.','output-jack-faults','Check the jack','#signal-output','Trace the output'],
  ['Only one position','Follow the silent branch','Set all volume controls to ten and compare each pickup alone. For the silent pickup, trace its hot lead, return and any series link against the maker’s colour code.','pickup-conductors','Identify pickup wires','#signal-selector','Trace the selector'],
  ['Only with both selected','Check the volume wiring','On some two-volume circuits, either knob at zero mutes the whole guitar in the middle position. Try both at ten before you change any wiring.','independent-dependent-volumes','Compare volume wiring','#path-harness','Follow the installation path']
 ]],
 ['Buzz or crackle','When does the noise change?',[
  ['As I move the plug','Rule out the lead','Try a known working lead. If movement at the socket still interrupts the sound, check for a loose jack and inspect its contacts and solder joints.','output-jack-faults','Check jack contacts','#signal-output','Trace the output'],
  ['As I turn a knob','Isolate one control','Turn each control separately, then repeat with each pickup selected. If the noise always follows one knob, inspect that pot’s connections before replacing it.','potentiometers-explained','Understand a pot','/services/#electronics','Discuss a repair'],
  ['While I’m playing','Separate interference from a wiring fault','Move away from chargers and lights. Try a known working lead and compare pickups. Noise that changes with your position can come from interference. Check the guitar’s return path before adding shielding.','guitar-grounding-common-problems','Check the return path','#path-fault','Start the fault guide']
 ]],
 ['Dull or thin sound','When does the tone change?',[
  ['As I turn down','Check the cable load','Compare the same volume setting with a shorter lead. Then compare a treble bleed with the original circuit at the same knob position.','treble-bleeds','Choose a bleed','?study=bleed#compare','Compare A/B'],
  ['With both pickups on','Check pickup phase','Listen to each pickup alone. If each sounds full but together they sound unusually thin, check phase and the manufacturer’s lead identification before reversing any connections.','pickup-phase-switching','Read about phase','#path-split','Identify the leads'],
  ['Even at full volume','Compare like for like','Set both tone and volume fully up and try a known working short lead. If the tone is still dark, confirm pot values and the tone connections against the intended circuit.','250k-vs-500k-pots','Check the pot values','?study=pots#compare','Compare pot loads']
 ]],
 ['Controls feel wrong','What does the control do?',[
  ['Volume won’t mute','Check the ground end','Check the wiring view and identify the grounded outer volume terminal. Compare its return path and the wiper connection with the diagram.','guitar-pot-lug-numbering-wiring','Identify the lugs','#signal-volume','Trace volume'],
  ['Tone has no effect','Follow the tone branch','Select the pickup that control serves. Trace the capacitor from its feed to the tone control and verify the return path. Compare Modern and 50s wiring before moving a lead.','how-a-guitar-tone-control-works','Read the tone guide','#tone-bench','Open tone bench'],
  ['Volume changes too fast','Check the taper','Check the part code against its maker’s specification. Different tapers can have the same end-to-end resistance but very different response at halfway.','audio-vs-linear-taper-pots','Compare tapers','#path-pots','Choose a control']
 ]]
];
const panel=main.querySelector('#diagnostic');
function draw(i,j,focus=true){
 const step=checks[i],answer=step?.[2][j];
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 const button=(label,action)=>{const b=el('button',label);b.type='button';b.onclick=action;return b};
 panel.hidden=false;
 const heading=el('h3',answer?.[1]||step?.[1]||'Choose a symptom');
 heading.tabIndex=-1;
 const top=el('div',answer?'Next check':step?'02  /  Narrow it down':'01  /  Start here');
 top.className='finder-step';
 if(step)top.append(button('← Back',()=>answer?draw(i):draw()),button('Start over',()=>draw()));
 panel.replaceChildren(top,heading);
 if(answer){
  panel.append(el('p',answer[2]));
  const actions=el('div','');actions.className='edition-links';
  for(const [href,label] of [[answer[5],answer[6]],['/luthier-hub/'+answer[3]+'/',answer[4]]]){
   const a=el('a',label+' ↗');a.href=href;actions.append(a);
  }
  panel.append(actions);
 }else{
  const buttons=el('div','');buttons.className='finder-choices';
  (step?step[2]:checks).forEach(([name],k)=>buttons.append(button(name,()=>step?draw(i,k):draw(k))));
  panel.append(buttons);
 }
 const tip=el('p','Unplug the guitar before inspecting wiring or checking continuity. Leave amplifier repairs to a technician.');
 tip.className='finder-note';panel.append(tip);
 if(focus)heading.focus({preventScroll:true});
}
draw(undefined,undefined,false);
