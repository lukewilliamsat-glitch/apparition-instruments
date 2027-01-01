import {$,esc,select,num,btn,actions,printPage,download,money,tell} from './ui.mjs';
import {profiles,caption,modeList,modes} from '../circuit-forge/iv/profiles.mjs';
import {preset,decode,encode,bleeds,check} from '../circuit-forge/iv/model.mjs';
import {study,db,goals,suggest,plot,csv} from './study.mjs';
import {catalogueModule,matching,listed,partURL} from './parts.mjs';
const root=$('#lab'),incoming=decode(location.hash);
const a={...preset('winterB'),tone:6,volume:7};
let state=incoming||{a,b:{...a,bleed:'duncan'},side:1,tuning:'standard'};
if(!incoming&&new URLSearchParams(location.search).get('pair')==='positions'){
 state.a=preset('winterN');state.b=preset('winterB')
}
const pickups=Object.fromEntries(Object.entries(profiles).map(([k,v])=>[k,v.brand+' · '+v.name]));
const passive=Object.fromEntries(Object.entries(pickups).filter(([id])=>!profiles[id].active));
let pot=10,cap=5,extra='',goal='clear',result,recs=[],catalogue,partError=false;
const controls=(s,side)=>`<div class="box">
 <h2 class="${side==='a'?'mint':'gold'}">${side==='a'?'A · Before':'B · After'}</h2>
 ${select(side+'-id','Pickup '+side.toUpperCase(),pickups,s.id)}
 <div class="fields">
 ${select(side+'-mode','Coils',Object.fromEntries(modeList(profiles[s.id]).map(k=>[k,modes[k]])),s.mode)}
 ${select(side+'-wire','Wiring',profiles[s.id].active?{modern:'Modern'}:{modern:'Modern','50s':'50s','60s':'60s'},s.wire)}
 ${num(side+'-volPot','Volume pot · kΩ',s.volPot,10,2000,.001)}
 ${num(side+'-tonePot','Tone pot · kΩ',s.tonePot,10,2000,.001)}
 ${num(side+'-volume','Volume',s.volume,0,10,.1)}
 ${num(side+'-tone','Tone',s.tone,0,10,.1)}
 ${num(side+'-cap','Tone cap · nF',s.cap,0,220,.001)}
 ${select(side+'-bleed','Treble bleed',profiles[s.id].active?{none:'None'}:bleeds,s.bleed)}
 </div><details><summary>Source & cable</summary><div class="fields">
 ${profiles[s.id].active?'':num(side+'-r','DCR · kΩ',s.r,.1,40,.0001)+num(side+'-l','Inductance · H',s.l,.05,20,.0001)+num(side+'-c','Winding · pF',s.c,0,800,.0001)}
 ${num(side+'-cable','Cable · pF',s.cable,0,3000,.0001)}${num(side+'-amp','Input · MΩ',s.amp,.05,10,.0001)}
 </div></details></div>`;
const describe=s=>`<b>${esc(caption(s))}</b> · ${s.wire} · ${s.volPot}/${s.tonePot} kΩ · ${s.cap} nF · ${bleeds[s.bleed]} bleed · V ${s.volume} / T ${s.tone}<br>${s.r} kΩ, ${s.l} H, ${s.c} pF · cable ${s.cable} pF · ${s.amp} MΩ input`;
function layout(){
 root.innerHTML=`<div class="stack">
 <div class="actions">${btn('clone','Copy A to B')}${btn('compare','Neck vs bridge')}${btn('restore','Reset example')}<a href="/circuit-forge/#pickups">Pickup Lab →</a></div>
 <div class="pair"><div class="stack">
 <section class="box"><div class="line"><h2>Response</h2><small>Gain · dB</small></div>
 <div id="plot"></div>
 <div class="fields">${select('extra','Parallel with B',{...{'':'No second pickup'},...passive},extra)}
 ${num('pot','Both pots ± %',pot,0,30,1)}${num('cap','Capacitor ± %',cap,0,30,1)}</div>
 <div id="out"></div></section>
 <section class="box"><h2>Shape the sound</h2>${select('goal','Aim for B',goals,goal)}<div id="tips"></div>
 <h3>Catalogue matches</h3><div id="parts"></div></section></div>
 <div class="stack">${controls(state.a,'a')}${controls(state.b,'b')}</div></div></div>`;
 draw()
}
function prices(){
 if(!result)return;
 const matches=catalogue&&matching(catalogue,state.b);
 $('#parts').innerHTML=partError?'Catalogue unavailable. Your simulation still works.':!matches?'Loading parts…':!matches.length?'No exact electrical matches found.':`<p>Match on nominal electrical values only. Check dimensions and taper before buying.</p>`+matches.map(p=>`<div class="row line"><a href="${partURL(p)}">${esc(p.name)}</a><span>${money(p.price)}</span></div>`).join('');
}
function draw(){
 result=null;
 try{
  if(root.querySelector('input:invalid'))throw Error('Check the highlighted values.');
  result=study(state.a,state.b,pot,cap,extra?preset(extra):null);
  const s=result,hash=encode(state);
  const grid=`<div class="actions"><span class="mint">A – – Before</span><span class="gold">B — After</span>${s.combined?'<span style="color:#e6b3f2">··· Both</span>':''}</div>${plot(s)}
  <table><thead><tr><th>≈ Hz</th><th>A</th><th>B</th><th>B span</th>${s.combined?'<th>Both</th>':''}</tr></thead>
  <tbody>${[100,320,1000,3200,6000,10000].map(h=>`<tr><th>${h}</th><td>${db(s.before,h).toFixed(1)}</td><td>${db(s.after,h).toFixed(1)}</td><td>${db(s.low,h).toFixed(1)} to ${db(s.high,h).toFixed(1)}</td>${s.combined?'<td>'+db(s.combined,h).toFixed(1)+'</td>':''}</tr>`).join('')}</tbody></table>
  <p>${!state.a.volume||!state.b.volume?'Zero volume means silence. ':''}The band samples B and eight tolerance corners. It is not a guaranteed limit. Graph floor −50 dB.</p>
  ${s.combined?'<p>Both adds '+esc(pickups[extra])+' in parallel on B’s shared controls. Equal in-phase excitation, no string-position cancellation. Graph only.</p>':extra?'<p>Parallel overlay requires passive sources.</p>':''}
  <small>Electrical model with nominal or edited inputs. Pickup output, playing position and preamp voicing can differ.</small>`;
  $('#plot').innerHTML=grid;
  $('#out').innerHTML=`<div class="actions"><a class="btn primary" href="/listening-room/${hash}" target="_blank" rel="noopener">Listen to A / B →</a><a href="/lab/projects/${hash}">Save to project →</a><a href="/lab/response/${hash}">Response lab</a><a href="/lab/build/${hash}">Plan controls</a>${btn('print','Print report')+btn('csv','Export CSV')}</div>`;
  recs=suggest(state.b,goal);
  $('#tips').innerHTML=`<p>Relative change in 3.2 kHz vs 320 Hz${goal==='retain'?' with both volumes at 5':''}. Ranked by proximity to a 2 dB change.</p>`+(recs.slice(0,3).map((r,i)=>`<div class="line row"><b>${r.label} · ${r.change>0?'+':''}${r.change.toFixed(2)} dB</b>${btn('apply','Try on B',i)}</div>`).join('')||'<p>No meaningful passive change at these settings. Try another goal, open the volume or adjust the tone.</p>');
  prices();
 }catch(e){result=null;$('#plot').innerHTML=`<p role="alert">${esc(e.message)} Use 0 for no capacitor or at least 1 nF.</p>`;for(const k of ['parts','out','tips'])$('#'+k).replaceChildren()}
}
root.addEventListener('input',e=>{
 const el=e.target,[key,param]=el.name.split('-'),v=el.type==='number'?el.valueAsNumber:el.value;
 if(param==='id'){state[key]=preset(v);layout();$('[name="'+el.name+'"]').focus();return}
 if(param)state[key][param]=v;
 else if(key==='pot')pot=v;else if(key==='cap')cap=v;else if(key==='extra')extra=v;else if(key==='goal')goal=v;
 draw();
});
actions(root,{
 clone(){state.b={...check(state.a)};layout()},
 compare(){state.a=preset('winterN');state.b=preset('winterB');layout()},
 restore(){state={a:{...preset('winterB'),tone:6,volume:7},b:{...preset('winterB'),tone:6,volume:7,bleed:'duncan'},side:1,tuning:'standard'};pot=10;cap=5;extra='';goal='clear';layout()},
 apply(i){state.b={...recs[i].state};layout();tell('B updated. Listen to the pair or compare the curves.')},
 csv(){download('Apparition-circuit.csv',csv(result),'text/csv')},
 print(){printPage('Signal Forge · Circuit analysis',`<p>A · ${describe(state.a)}</p><p>B · ${describe(state.b)}</p><p>B pot tolerance ±${pot}% · tone capacitor ±${cap}%</p>${$('#plot').innerHTML}`)}
});
layout();
catalogueModule().then(m=>{catalogue=listed(m.catalogue);prices()}).catch(()=>{partError=true;prices()});

const calibration=document.createElement('div');
calibration.className='rule';
root.after(calibration);
import('./calibration.mjs').then(({mount,transfer})=>mount(calibration,(summary,i)=>{
 state.b=transfer(summary,i,state.b.id);layout();
})).catch(()=>{calibration.textContent='The local calibration reader could not load.'});
