
import {$,esc,actions,btn,num,input,select,tell,printPage,download} from '../ui.mjs';
import {connect,table,csv} from '../connect.mjs';
import {diagram,lessons} from '../lessons.mjs';
import {collection,sources,leads,translate,routes,recognise,follow} from './guide.mjs';
import {profiles} from '../../circuit-forge/iv/profiles.mjs';
import {encode,preset,curve} from '../../circuit-forge/iv/model.mjs';
import {db} from '../study.mjs';
const root=$('#lab'),ctx=connect();
const names={parts:'Components',specs:'Maker library',colours:'Lead colours',wiring:'Wiring through time',diagnose:'Diagnostics',learn:'Lessons'};
const link=(url,t)=>`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`;
const tuning=ctx.config?.tuning||'standard';
const all=Object.values(profiles).filter(p=>p.published);
const nav=()=>Object.hasOwn(names,location.hash.slice(1))?location.hash.slice(1):'parts';
const profileTitle=p=>p.brand+' · '+p.name;
let symptom='silence',answers=[],lesson=0,step=0,part=0;
root.innerHTML=`<div class="pills" id="sections" role="navigation" aria-label="Guide sections"></div><div id="content" tabindex="-1"></div>`;
const main=$('#content');
function parts(){
 const types=[...new Set(collection.map(c=>c[1]))];
 main.innerHTML=`<div class="workbench"><div class="box stack">
 ${input('search','Search components','','maxlength="90" type="search" placeholder="Try 223, taper or split"')}
 ${select('kind','Category',{'':'All components',...Object.fromEntries(types.map(t=>[t,t]))},'')}
 <div class="stack" id="options"></div></div><div id="component"></div></div>`;
 $('[name=search]').oninput=()=>list(true);
 $('[name=kind]').onchange=()=>list(true);list()
}
function list(reset=false){
 const q=$('[name=search]').value.trim().toLowerCase(),type=$('[name=kind]').value;
 const hits=collection.map((r,i)=>[i,r]).filter(([,r])=>(!type||type===r[1])&&[r[0],r[1],r[3],r[4]].join(' ').toLowerCase().includes(q));
 if(!hits.length){$('#component').innerHTML='<p class="note">No matching entries. Try a shorter search.</p>';$('#options').replaceChildren();return}
 if(reset||!hits.some(([i])=>i===part))part=hits[0][0];
 $('#options').innerHTML=hits.map(([i,[title]])=>btn('part',title,i,i===part?'primary':'')).join('');
 const [name,kind,art,text,test,article,url,label]=collection[part];
 $('#component').innerHTML=`<section class="box folio"><span class="stamp">${esc(kind)} / ${part+1} of ${collection.length}</span>
 <h2>${esc(name)}</h2>${diagram(art)}<small>Concept sketch · confirm connections with your instrument’s drawing.</small>
 <p>${esc(text)}</p><h3>At the bench</h3><p>${esc(test)}</p>
 <div class="actions"><a class="btn primary" href="${url}">${esc(label)} →</a><a href="/luthier-hub/${article}/">Read the full guide</a><a href="/verified/">Check a certificate →</a></div></section>`
}
function makers(){
 const items=Object.fromEntries(all.map(p=>[p.id,profileTitle(p)]));
 const defaultName=Object.hasOwn(items,ctx.pair?.a.id)?ctx.pair.a.id:'winterN';
 main.innerHTML=`<section class="box"><span class="stamp">Published specifications</span><h2>Compare pickup data</h2>
 <div class="pair">${select('first','Reference A',items,defaultName)}${select('second','Reference B',items,'winterB')}</div>
 <div id="specs"></div>
 <small>Nominal references are design starting points. Unpublished inductance and winding capacitance remain model assumptions. DC resistance alone cannot establish output. Check the linked revision and position.</small>
 </section><h2>Drawings &amp; data sheets</h2><div class="tools-grid">
 ${sources.map(([title,category,body,url])=>`<article class="box"><span class="stamp">${esc(category)}</span><h3>${esc(title)}</h3><p>${esc(body)}</p>${link(url,'Maker reference')}</article>`).join('')}</div>`;
 const draw=()=>{
  const [a,b]=['first','second'].map(n=>profiles[$('[name='+n+']').value]);
  const pair={a:preset(a.id),b:preset(b.id),side:1,tuning};
  const values=[a,b].map(p=>[profileTitle(p),p.active?'Buffered':p.twin?'Humbucker':'Single coil',p.active?'—':p.r+' kΩ',p.publishedL?p.l+' H':'Unlisted',p.active&&p.peak?p.peak+' kHz':'—']);
  $('#specs').innerHTML=table(['Model','Type','Nominal DCR','Inductance','Active resonance'],values,'Maker references')+
   `<div class="actions">${link(a.source,'A · '+a.brand)}${link(b.source,'B · '+b.brand)}<a class="btn" href="/lab/response/${encode(pair)}">Compare in response lab →</a></div>`
 };
 $('[name=first]').onchange=draw;$('[name=second]').onchange=draw;draw()
}
function colours(){
 main.innerHTML=`<div class="wide"><section class="box">
 <span class="stamp">Four-conductor references</span><h2>Follow the function</h2>
 <div class="pair">${select('from','Diagram convention',leads,'duncan')}${select('to','Pickup convention',leads,'dimarzio')}</div>
 <div id="lead-map"></div>
 <p>For a standard series connection, the two link leads join and stay isolated from the shield. Split switching, phase reversal and active or quick-connect models need their exact drawing.</p>
 <div class="actions">${btn('swap','Reverse conventions')}${btn('printLeads','Print chart')}<a href="/wiring-generator/">Open wiring generator →</a></div></section>
 <aside class="box"><h3>Check the model first</h3><p>Colours can change between years, positions and factories. PRS SE entries refer to the specified 2021 blade diagram. They map functions only. Do not infer magnetic polarity from colour.</p>
 <p>Confirm the maker’s drawing and your actual leads before changing any connection.</p><a href="#specs">Open maker library →</a></aside></div>`;
 $('[name=from]').onchange=wireMap;$('[name=to]').onchange=wireMap;wireMap()
}
function wireMap(){
 const [a,b]=['from','to'].map(n=>$('[name='+n+']').value),map=translate(a,b);
 const swatch=([colour,text])=>`<span aria-hidden="true" style="display:inline-block;width:16px;height:16px;border-radius:50%;border:1px solid #ddd;background:${colour}"></span> ${esc(text)}`;
 $('#lead-map').innerHTML=!map?'<p class="note">That maker needs a model-specific diagram. We have no verified translation for this selection.</p>':
  `<div class="scroll" tabindex="0" role="region" aria-label="Conductor functions"><table><caption>Function match</caption><thead><tr><th scope="col">Function</th><th scope="col">${esc(leads[a])}</th><th scope="col">${esc(leads[b])}</th></tr></thead>
  <tbody>${map.map(([name,x,y])=>`<tr><th scope="row">${name}</th><td>${swatch(x)}</td><td>${swatch(y)}</td></tr>`).join('')}</tbody></table></div>`;
 $('[data-do=printLeads]').disabled=!map
}
function wiring(){
 main.innerHTML=`<div class="wide"><section class="box folio"><span class="stamp">Passive tone branches</span><h2>Where does the tone control connect?</h2>
 <p>A modern branch starts at the volume input. In the 50s arrangement it starts at the wiper, after the volume divider. The 60s variant swaps the tone connections and shares the ideal modern response in this model.</p>
 <div class="pair">${['Volume input · modern','Volume wiper · 50s'].map((name,i)=>`<div class="gridpaper"><svg viewBox="0 0 300 160" role="img" aria-label="Tone branch connected at the ${i?'output wiper':'pickup input'}" width="100%">
 <g stroke="#efc785" stroke-width="2.4" fill="none"><path d="M22 39H94l7 -8 13 16 12 -16 12 16 12 -16 12 16 12 -16 13 16 8 -8h65v16m-12 0h24m-20 6h16m-12 6h8"/>
 <path d="M145 49v26h132m-138 -18 6 -8 6 8"/></g>
 <path d="M${i?215:52} ${i?75:39}V100H132m0 -9v18m9 0V91m0 9h18v19m-13 0h26m-21 6h16m-11 6h6" stroke="#9de6d6" stroke-width="2.8" fill="none"/>
 <rect x="${i?200:37}" y="${i?77:58}" width="30" height="18" fill="#1a211c" stroke="#9de6d6"/>
 <g font-size="12" fill="#fff1da"><text x="22" y="24">In</text><text x="120" y="18">Volume</text><text x="246" y="90">Out</text>
 <text fill="#9de6d6" x="${i?234:72}" y="${i?92:75}">Tone</text><text x="150" y="152" text-anchor="middle">${name}</text></g></svg></div>`).join('')}</div>
 <small>Functional sketches. The box is the variable tone resistance. Both networks use the same capacitor and pot values below.</small>
 <form data-do="historic"><div class="pair">${num('volume','Volume',6,0,10,.1)}${num('tone','Tone',8,0,10,.1)}</div><button>Compare settings</button></form><div id="history"></div></section>
 <aside class="box"><h3>Listen as you turn down</h3><p>Begin at full volume and keep the tone fixed. Reduce volume to six and compare again. Listen for a change in treble and how the two controls interact.</p>
 <p>Here the source is the same passive humbucker with 500 kΩ controls, 22 nF cap and 500 pF cable. This isolates the branch position.</p>
 <a href="/luthier-hub/modern-vs-50s-les-paul-wiring/">Apparition guide →</a><p>${link('https://www.premierguitar.com/diy/mod-garage/tone-pot-wiring','Wiring background')}</p></aside></div>`;
 historic({volume:6,tone:8})
}
function historic(d){
 const a={...preset('generic'),volume:+d.volume,tone:+d.tone},b={...a,wire:'50s'},hash=encode({a,b,side:1,tuning});
 const actual=['modern','50s','60s'].map(wire=>{
  const line=curve({...a,wire});
  return [wire,...[320,1600,3200].map(h=>a.volume?db(line,h).toFixed(2):'Muted')]
 });
 $('#history').innerHTML=table(['Branch','≈320 Hz','≈1.6 kHz','≈3.2 kHz'],actual,'Transfer · dB')+`<div class="actions"><a class="btn" href="/lab/response/${hash}">Compare curves</a><a href="/listening-room/${hash}">Listen to A and B →</a></div>`
}
function diagnose(){
 const {path,question,result,id}=recognise(symptom,answers);
 const next=follow[id]||['/lab/learn/','Go to bench lessons'];
 main.innerHTML=`<div class="wide"><section class="box"><span class="stamp">Guided diagnosis · passive instruments</span>
 ${select('symptom','Choose a symptom',routes,symptom)}
 <div id="route">${path.length?table(['Observation','Answer'],path,'Your checks'):''}
 ${question?`<h2>${esc(question[1])}</h2><div class="actions">${btn('answer','Yes','y','primary')}${btn('answer','No','n')}</div>`:
 `<h2>${esc(result[0])}</h2><p>${esc(result[1])}</p><a class="btn primary" href="${next[0]}">${next[1]} →</a>`}</div>
 <div class="actions">${answers.length?btn('back','Back'):''}${btn('reset','Start again')}${result?btn('print','Print checks')+btn('csv','CSV')+(ctx.button||''):''}</div></section>
 <aside class="box"><h3>Keep a record</h3><p>Change one thing at a time. Photograph the original setup. Disconnect the instrument before inspecting its wiring. Stop if a fault involves powered equipment or a shock.</p>
 <small>This guide suggests a check. It cannot establish that a part has failed.</small><p><a href="/lab/service/">Open service book →</a></p></aside></div>`;
 $('[name=symptom]').onchange=e=>{symptom=e.target.value;answers=[];diagnose();$('[name=symptom]').focus()}
}
function learn(){
 const l=lessons[lesson],s=l.steps[step];
 main.innerHTML=`<div class="workbench"><section class="box stack"><h2>Practical lessons</h2>
 ${lessons.map((r,i)=>btn('lesson',r.name,i,i===lesson?'primary':'')).join('')}
 <a href="/lab/learn/">Full course &amp; progress →</a></section>
 <section class="box folio"><span class="stamp">${l.level} · ${step+1} of ${l.steps.length}</span>
 <h2>${esc(s[0])}</h2>${diagram(l.art)}<p>${esc(s[1])}</p>
 <p><b>You’ll need</b> ${esc(l.kit)}</p><div class="actions">${step?btn('previous','Previous'):''}${step<l.steps.length-1?btn('next','Next step','','primary'):`<a class="btn primary" href="${l.link}">${esc(l.action)} →</a>`}</div></section></div>`
}
function render(focus=false){
 const k=nav();
 $('#sections').innerHTML=Object.entries(names).map(([id,t])=>`<a href="#${id}" ${id===k?'aria-current="location"':''}>${t}</a>`).join('');
 ({parts,specs:makers,colours,wiring,diagnose,learn})[k]();
 if(focus)main.focus()
}
function update(){diagnose();main.focus({preventScroll:true})}
actions(root,{
 part(i){part=+i;list();$('[data-do=part].primary').focus({preventScroll:true})},
 historic,swap(){
  const a=$('[name=from]'),b=$('[name=to]');[a.value,b.value]=[b.value,a.value];wireMap()
 },
 printLeads(){printPage('Conductor functions',$('#lead-map').innerHTML+'<p>Confirm exact model, position, year and shield before soldering.</p>')},
 answer(v){answers.push(v==='y');update()},back(){answers.pop();update()},reset(){answers=[];update()},
 print(){printPage(routes[symptom],$('#route').innerHTML)},
 csv(){const r=recognise(symptom,answers);download('apparition-checks.csv',csv([['Symptom',routes[symptom]],...r.path,r.result.slice(0,2)]),'text/csv')},
 checkpoint(){const r=recognise(symptom,answers);ctx.save({},r.result[0],(routes[symptom]+'. '+r.path.map(p=>p.join(' ')).join(' · ')+' · '+r.result[1]).slice(0,470))},
 lesson(i){lesson=+i;step=0;learn();$('[data-do=lesson].primary').focus({preventScroll:true})},previous(){step--;learn()},next(){step++;learn()}
});
window.addEventListener('hashchange',()=>{if(location.hash!=='#main')render(true)});render()
