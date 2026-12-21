import {allowed} from '../../wiring-generator/model.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {componentPresets,pickupPresets} from '../../electronics/response/assumptions.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {modelFor,editable,diagnostics,makeInstrumentCircuit,study,title} from './analysis.mjs';
import {bindChart,finding,toleranceText,names,describe} from './graph.mjs';
import {inspection,shopping,esc} from './parts.mjs';
import {identity,showBuild,notes,readings,limits} from './paper.mjs';

function select(label,id,entries,value){
 return '<label>'+label+'<select data-key="'+id+'">'+entries.map(([v,l])=>'<option value="'+esc(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
}
function control(label,id,value){
 return '<label><span>'+label+' <output>'+value.toFixed(1)+'</output></span><input type="range" min="0" max="10" step=".5" data-key="'+id+'" value="'+value+'"></label>';
}
const channels=m=>Object.keys(m.channels);
function settings(i,ch){
 if(!i)return '<p>Use Forge to edit this layout. The tolerance sweep below uses its selected channel.</p>';
 const pick=i.pickups.find(x=>x.position===ch);
 const vol=i.controls.find(x=>x.id===ch+'Volume'),tone=i.controls.find(x=>x.id===ch+'Tone');
 return '<div class="ar-pair">'+select('Selector','selector',[[3,'Neck'],[2,'Both'],[1,'Bridge']],i.selector.selection)+
 select('Wiring','wiring',allowed.wiring.map(w=>[w,title(w)]),i.wiring)+'</div>'+
 '<div class="ar-pair">'+control('Volume','volume',vol.position)+control('Tone','tone',tone.position)+'</div>'+
 '<div class="ar-pair">'+select('Tone cap','capacitor',allowed.neckCap.map(x=>[x,Number(x)*1000+' nF']),tone.capacitor)+
 select('Treble bleed','bleed',[['none','None'],['prs','180 pF'],['cap','1 nF'],['duncan','Parallel RC']],vol.bleed)+'</div>'+
 '<div class="ar-pair">'+select('Volume pot','volumePot',componentPresets.volumePot.map(x=>[x,x+' kΩ']),vol.pot)+select('Tone pot','tonePot',componentPresets.tonePot.map(x=>[x,x+' kΩ']),tone.pot)+'</div>'+
 select('Pickup model','pickup',Object.entries(pickupPresets).filter(([key])=>key!=='single'||key===pick.assumption).map(([k,p])=>[k,p.label+' · '+p.pickupL+' H']),pick.assumption)+
 '<div class="ar-pair">'+select('Cable','cableC',componentPresets.cableC.map(x=>[x,x+' pF']),i.load.cableC)+select('Amp input','loadR',componentPresets.loadR.map(x=>[x,x+' MΩ']),i.load.loadR)+'</div>';
}
function changeInstrument(source,channel,key,value){
 const next=structuredClone(source);
 const part=role=>next.controls.find(p=>p.id===channel+title(role));
 switch(key){
  case 'selector': next.selector.selection=Number(value);break;
  case 'wiring':next.wiring=value;break;
  case 'volume':case 'tone':part(key).position=Number(value);break;
  case 'volumePot':case 'tonePot':part(key.slice(0,-3)).pot=Number(value);break;
  case 'bleed':part('volume').bleed=value;break;
  case 'capacitor':part('tone').capacitor=value;break;
  case 'pickup':next.pickups.find(p=>p.position===channel).assumption=value;break;
  case 'cableC':case 'loadR':next.load[key]=Number(value);break;
  default:throw Error('Unknown setting');
 }
 return next;
}
const compareView='<div class="ar-panel ar-scope"><div class="ar-line"><h3>Frequency response</h3><button data-edit-skip>Edit B ↓</button><div class="ar-legend"><span>A · Original</span><span>B · Trial</span></div></div>'+
 '<div class="ar-kicker">Output (dB) &nbsp; / &nbsp; Frequency (Hz)</div><div class="ar-chart"></div><input type="range" aria-label="Inspect frequency" data-frequency min="0" max="300" step="1">'+
 '<div class="ar-meters">'+[['hz','Probe'],['a','Original'],['b','Trial'],['delta','B − A']].map(([k,name])=>'<div><small>'+name+'</small><strong data-read="'+k+'"></strong></div>').join('')+'</div>'+
 '<div class="ar-line ar-result"><p data-finding></p><button data-jump>Inspect change</button></div><hr><div class="ar-tolerance"><h4>Tolerance sweep</h4>'+
 select('Vary','part',Object.entries(names),'toneCap')+select('Tolerance','percent',[0,1,5,10,20].map(p=>[p,p?'±'+p+'%':'Off']),5)+'</div><p data-spread></p>'+
 '<details><summary>Inputs & model limits</summary><h4>A · Original</h4><p data-before></p><h4>B · Trial</h4><p data-after></p><p>'+limits+'</p><p>The 60s diagram swaps the tone-pot connections but uses the same resistive section as Modern. The 50s feed moves to the volume wiper. A bleed has no effect at full volume. The shaded band samples nine values of one part in B, with other inputs fixed. It is illustrative and cannot certify a part.</p><a target="_blank" rel="noopener" href="/luthier-hub/modern-vs-50s-les-paul-wiring/">Wiring guide ↗</a></details><button data-export>Export response CSV</button></div><div class="ar-panel ar-settings"><div class="ar-line"><h3>Trial circuit</h3><button data-chart-skip>Graph ↑</button><button data-reset>Reset B</button></div><div data-edits></div></div>';

export function openStudio({circuit,view,selection,apply,trace}){
 if(document.getElementById('ar-studio'))return;
 const original=structuredClone(circuit),a={circuit:original,model:modelFor(original)};
 const base=a.model.ok?editable(original):null;
 let draft=structuredClone(base),applied=JSON.stringify(base),b=a,ch=selection?.id?.startsWith('bridge')?'bridge':'neck',part='toneCap',percent=5,index=170;
 let result,clean=()=>{},unplot=()=>{};
 const dialog=document.createElement('dialog');
 dialog.id='ar-studio';dialog.setAttribute('aria-labelledby','ar-title');
 dialog.innerHTML='<div class="ar-top"><div><span class="ar-kicker">Signal Forge</span><h2 id="ar-title">Engineering</h2></div><nav aria-label="Engineering tools"><button data-tab="study">Compare</button><button data-tab="inspect">Inspect</button><button data-tab="build">Parts & print</button></nav><button data-close aria-label="Close engineering">Close ×</button></div><div class="ar-body"><div class="ar-summary"><span></span><strong role="status"></strong></div><div class="ar-columns"></div></div><div class="ar-foot"><p></p><button class="ar-primary" data-apply>Apply to Forge</button></div>';
 const $=s=>dialog.querySelector(s),host=$('.ar-columns');
 const changed=()=>JSON.stringify(draft)!==applied;
 function status(){
  $('.ar-summary span').textContent=identity(b.circuit);
  $('.ar-summary strong').textContent=changed()?'Trial · unapplied':'Current design';
  $('.ar-foot p').textContent=changed()?'Closing discards trial edits. Apply to update the diagram, parts and shared link.':'Changes to component tolerance are for analysis only.';
  $('[data-apply]').hidden=!base;
  $('[data-apply]').disabled=!changed();
 }
 function cleanup(){clean();unplot();clean=unplot=()=>{};}
 function close(){
  cleanup();dialog.close();dialog.remove();
 }
 $('[data-close]').onclick=close;dialog.oncancel=e=>{e.preventDefault();close();};
 $('[data-apply]').onclick=()=>{
  try{apply(structuredClone(draft));applied=JSON.stringify(draft);status();$('.ar-summary strong').textContent='Applied to Forge';if(view==='build')display();}
  catch(e){$('.ar-summary strong').textContent=e.message;}
 };
 function calculate(){
  if(!channels(b.model).includes(ch))ch=channels(b.model)[0];
  result=study(a.model,b.model,ch,part,percent);
 }
 function controls(){
  const list=channels(b.model);
  $('[data-edits]').innerHTML=(list.length===2?'<div class="ar-switch" role="group" aria-label="Edit pickup">'+list.map(key=>'<button data-channel="'+key+'" aria-pressed="'+(ch===key)+'">'+title(key)+'</button>').join('')+'</div>':'<h4>'+title(ch)+' pickup</h4>')+settings(draft,ch);
  $('[data-reset]').hidden=!base;
 }
 function paint(){
  unplot();
  unplot=bindChart(host,result,index,i=>{index=i;});
  $('[data-finding]').textContent=finding(result);
  $('[data-spread]').textContent=toleranceText(result);
  $('[data-jump]').hidden=!result.largest||Math.abs(result.largest.delta)<.005||result.points.some(x=>x.delta==null);
  $('[data-before]').textContent=describe(a.model);
  $('[data-after]').textContent=describe(b.model);
  $('[data-reset]').disabled=JSON.stringify(draft)===JSON.stringify(base);
  status();
 }
 function setTrial(value,refresh=false){
  const c=makeInstrumentCircuit(value),model=modelFor(c);
  if(!model.ok)throw Error(model.reason);
  b={circuit:c,model};draft=value;calculate();if(refresh)controls();paint();
 }
 function display(){
  cleanup();host.replaceChildren();host.dataset.view=view;$('.ar-body').scrollTop=0;status();
  for(const button of dialog.querySelectorAll('[data-tab]'))button.setAttribute('aria-pressed',String(button.dataset.tab===view));
  const d=diagnostics(b.circuit);
  if(!d.ok||view==='study'&&!b.model.ok){
   host.innerHTML='<div class="ar-panel"><h3>'+(d.ok?'Response unavailable':'Diagram unavailable')+'</h3><p>'+esc(d.reason||b.model.reason)+'</p><p>Return to Configure to choose a supported circuit.</p></div>';return;
  }
  if(view==='study'){
   host.innerHTML=compareView;calculate();controls();
   $('[data-key=part]').value=part;$('[data-key=percent]').value=String(percent);
   for(const [from,to] of [['edit','chart'],['chart','edit']]){
    $('[data-'+from+'-skip]').onclick=()=>{const target=$('[data-'+to+'-skip]');target.focus({preventScroll:true});target.closest('.ar-panel').scrollIntoView({block:'start'});};
   }
   $('[data-reset]').onclick=()=>setTrial(structuredClone(base),true);
   $('[data-export]').onclick=()=>readings(result);
   paint();
  }else if(view==='inspect'){
   const id=selection?.ref?.split('.')[0]||(selection?.kind==='wire'?b.circuit.connections.find(x=>x.id===selection.id)?.from.split('.')[0]:selection?.id);
   clean=inspection(host,b.circuit,d,id,key=>{
    if(changed()){$('.ar-summary strong').textContent='Apply the trial before locating this part.';return;}
    close();trace(key);
   });
  }else{
   if(b.model.ok)calculate();
   showBuild(host,b.circuit,d,b.model.ok?notes(result,a,b):'',!changed(),()=>{view='inspect';display();});
   if(!changed())clean=shopping(host,b.circuit,d);
  }
 }
 dialog.addEventListener('click',e=>{
  if(e.target.dataset.tab&&e.target.dataset.tab!==view){view=e.target.dataset.tab;display();}
  if(e.target.dataset.channel){ch=e.target.dataset.channel;controls();calculate();paint();$('[data-channel="'+ch+'"]').focus({preventScroll:true});}
 });
 host.oninput=e=>{
  const input=e.target,key=input.dataset.key;
  if(!key)return;
  try{
   if(key==='part'||key==='percent'){
    if(key==='part')part=input.value;else percent=Number(input.value);
    calculate();paint();return;
   }
   setTrial(changeInstrument(draft,ch,key,input.value),key==='selector');
   if(key==='selector')$('[data-key=selector]').focus({preventScroll:true});
   if(input.type==='range')input.previousElementSibling.querySelector('output').textContent=(+input.value).toFixed(1);
  }catch(e){controls();$('.ar-summary strong').textContent=e.message;}
 };
 document.body.append(dialog);dialog.showModal();
 try{display();$('[data-tab="'+view+'"]').focus({preventScroll:true});}catch(error){close();throw error;}
}
