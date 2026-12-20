import {topics,notes,routes} from './content.mjs';
import {trials,diagrams} from './experiments.mjs';
export const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fig=(n)=>String(n).padStart(2,'0');
const go=(text,url,cls='')=>`<a class="${cls}" href="${esc(url)}">${esc(text)} <span aria-hidden="true">↗</span></a>`;
const media={harness:['/visual/mastercraft/hero.webp','Two tone capacitors between the four controls of a Les Paul harness'],
 pot:['/visual/mastercraft/pot.webp','A split shaft control pot, viewed from the terminal side'],
 cap:['/visual/mastercraft/cap.webp','An Orange Drop film capacitor marked 223J'],
 bleed:['/visual/mastercraft/bleed.webp','Parallel treble bleed with a film capacitor and resistor'],
 pickup:['/visual/spectre/pickup.webp','A twin coil humbucker pickup']};
const image=(key,first=false)=>`<img src="${media[key][0]}" alt="${media[key][1]}" width="900" height="600" decoding="async" ${first?'fetchpriority="high"':'loading="lazy"'}>`;
export const labs={bleeds:'bleed',tone:'caps','capacitor-values':'caps',values:'pots','cable-capacitance':'cable','modern-50s':'wiring'};
const objects=[['harness','Harness','lp-controls','Four controls. Two signal paths.'],['cap','Capacitor','cap-codes','223J means 22 nF, ±5%.'],['pot','Pot','pot-fit','The shaft turns. The bushing stays put.'],['bleed','Bleed','bleeds','Two components across the volume pot.'],['pickup','Pickup','pickups','Start with the coil leads.']];
const parts={pots:['Potentiometers','/components/potentiometers/'],tone:['Tone capacitors','/components/capacitors/'],bleed:['Treble bleed kits','/components/treble-bleeds/'],wire:['Les Paul wiring kits','/les-paul-kits/']};
export function panel(section,paths){
 if(section==='wiring')return wiringPanel();
 const t=trials[section];
 return `<section class="g2 g-lab" id="compare" data-experiment="${section}" aria-labelledby="g-lab-title">
  <div class="g-lab-head"><div><p class="g-mark">Signal Lab &nbsp; / &nbsp; A–B study</p><h2 id="g-lab-title">${t.title}</h2></div>
  <label class="g-select">Comparison<select id="g-preset">${Object.entries(trials).map(([key,x])=>`<option value="${key}" ${key===section?'selected':''}>${x.labels.join(' vs ')}</option>`).join('')}</select></label></div>
  <div class="g-plot"><div><div id="g-graph"></div><p id="g-assumptions" class="g-small"></p></div>
  <div class="g-tune"><label for="g-knob"><span id="g-role">${t.knob}</span><output id="g-setting" for="g-knob">${t.start}</output></label>
  <input type="range" min="1" max="10" step="1" id="g-knob" value="${t.start}"><div class="g-stops"><span>1</span><span>10</span></div>
  <label class="g-select">Read the graph at<select id="g-probe"><option value="250">250 Hz</option><option value="1000">1 kHz</option><option selected value="4000">4 kHz</option><option value="8000">8 kHz</option></select></label>
  <div role="status" id="g-readout"></div><p id="g-tip">${t.tip}</p></div></div>
  <div class="g-actions"><a id="g-a" href="/circuit-forge/">Open A in Signal Forge ↗</a><a id="g-b" href="/circuit-forge/">Open B in Signal Forge ↗</a>
  <a id="g-study" href="${paths[t.link]}">Read the guide ↗</a><button type="button" id="g-reset-lab">Reset</button></div>
  <div class="g-shelf" id="g-shelf" hidden></div>
  <p class="g-small">Illustrative electrical response for a single neck pickup with modern wiring. The curves show output voltage relative to the source, in dB. Listening preferences are yours to judge.</p>
  </section>`;
}
function wiringPanel(){
 const names=['From volume','Into tone','Tone to case'];
 return `<section class="g2 g-lab g-wire" id="connections"><p class="g-mark">Wiring Generator &nbsp; / &nbsp; Connection study</p><h2>Where does the tone cap go?</h2>
 <p>Read the pots from the back with the lugs pointing down. In these Apparition layouts, lug 3 is on the left, lug 2 is the centre wiper and lug 1 is on the right.</p>
 <div class="g-wires">${diagrams.map(d=>`<div><h3>${d.label}</h3>${names.map((n,i)=>`<p>${n} <b>Lug ${d.lugs[i]}</b></p>`).join('')}${go('Open diagram',d.url)}</div>`).join('')}</div>
 <p>Follow the lead from the volume control. The 50s layout taps the wiper. Modern and 60s both tap the input and differ in which tone terminals connect to the capacitor and casing.</p>
 <p class="g-small">These are the neck connections generated for a stock two-humbucker layout with 22 nF caps and no bypass. Verify the actual lug functions on your guitar. Each diagram opens a new example.</p></section>`;
}
export function home(guides,paths){
 const ref=Object.fromEntries(guides.map(a=>[a.id,a]));
 return `<main id="main" class="g2 g-home" tabindex="-1">
 <section class="g-hero"><div class="g-frame g-front">
  <div class="g-intro"><p class="g-mark"><i></i>Apparition &nbsp;/&nbsp; Grimoire</p>
  <h1>Guitar wiring,<br><em>explained.</em></h1>
  <p>Trace a signal, compare components or find the fault in a silent guitar. Start with the part in front of you.</p>
  <a class="g-cta" href="#library">Explore ${guides.length} guides <span aria-hidden="true">↓</span></a> <a href="#paths" class="g-quiet">Find my starting point</a></div>
  <div class="g-atlas" aria-label="Illustrated component index" role="group">
   <div class="g-portrait"><span class="g-datum" aria-hidden="true"></span>${objects.map(([k,title,id,caption],i)=>`<figure data-plate="${i}" ${i?'hidden':''}>
   <a href="${paths[id]}">${image(k,!i)}<figcaption><span>Fig. ${fig(i+1)}</span> ${caption} <b aria-hidden="true">↗</b></figcaption></a></figure>`).join('')}</div>
   <div class="g-plates">${objects.map(([,n],i)=>`<button type="button" aria-pressed="${i===0}" data-fig="${i}">${n}</button>`).join('')}</div>
  </div></div></section>
 <nav class="g-index" aria-label="Grimoire sections"><div class="g-frame">
  <a href="#paths">01 &nbsp; Learning paths</a><a href="#compare">02 &nbsp; Signal Lab</a><a href="#library">03 &nbsp; Guide library</a>
  <a href="/luthier-hub/">Luthier Hub ↗</a></div></nav>
 <section class="g-paper" id="paths"><div class="g-frame">
  <p class="g-mark">01 &nbsp; / &nbsp; Guided reading</p><h2>What brings you to the bench?</h2>
  <div class="g-columns"><div class="g-questions">${routes.map((r,i)=>`<a href="#path-${r.id}" data-question="${r.id}"><small>${fig(i+1)}</small>${r.title}<span aria-hidden="true">→</span></a>`).join('')}</div>
  <div>${routes.map((r,i)=>`<section id="path-${r.id}" class="g-choice" aria-labelledby="path-title-${i}">
   <h3 id="path-title-${i}">${r.tag}</h3><p>${r.text}</p><ol>${r.steps.map(id=>`<li><a href="${paths[id]}?trail=${r.id}">${esc(ref[id].title)} <small>${ref[id].reading_minutes} min</small></a></li>`).join('')}</ol>
   <div class="g-actions">${r.try?go(r.try==='wiring'?'Compare layouts':'Try the comparison',r.try==='wiring'?paths['modern-50s']+'#connections':'?study='+r.try+'#compare','g-try'):go(...r.tool)}
   ${r.shop?go(...r.shop):''}</div></section>`).join('')}</div></div>
 </div></section>
 <div class="g-frame g-example">${panel('bleed',paths)}</div>
 <section class="g-paper" id="library"><div class="g-frame">
  <p class="g-mark">03 &nbsp; / &nbsp; The complete collection</p><h2>Guide library</h2>
  <form class="g-search" role="search" action="#library">
  <label>Search by question, value or part<input id="guide-search" type="search" name="q" maxlength="100" placeholder="Try 223J, crackle or 50s wiring" autocomplete="off"></label>
  <label>Category<select id="guide-category" name="topic"><option value="">All categories</option>${Object.entries(topics).map(([id,title])=>`<option value="${id}">${esc(title)}</option>`).join('')}</select></label>
  <button type="button" id="g-clear">Clear</button></form>
  <div class="g-count"><p role="status" id="guide-count">${guides.length} guides</p><button id="g-share" type="button">Copy search link</button></div>
  <p id="guide-empty" hidden>No guides found. Try a value such as 22 nF, or clear the category.</p>
  <div class="g-results guide-grid">${guides.map(a=>{
   const [topic,deck,tags]=notes[a.id];
   return `<article data-category="${topic}" data-search="${esc([topics[topic],a.title,deck,tags].join(' '))}"><a href="${paths[a.id]}"><div class="g-mark">${esc(topics[topic])} <small>${a.reading_minutes} min</small></div><h3>${esc(a.title)} <span aria-hidden="true">↗</span></h3><p>${esc(deck)}</p></a></article>`
  }).join('')}</div></div></section>
 <nav class="g-frame g-tools" aria-label="Knowledge tools">${[['Installation guidance','/initiation/'],['Wiring diagram library','/wiring-generator/'],['Signal Forge','/circuit-forge/'],['Inspect components','/specimen-vault/'],['Signal Workshop','/interactive-tools/']].map(a=>go(...a)).join('')}</nav></main>`;
}
export function bench(a,paths){
 const target=labs[a.id]==='wiring'?['connections','Compare layouts']:labs[a.id]?['compare','Try the A/B study']:['match-parts','pot-fit','cap-codes'].includes(a.id)?['worksheet','Open worksheet']:null;
 return `<nav class="g2 g-ribbon" aria-label="Grimoire reading tools" data-reading="${a.id}">
 <a href="/grimoire/#library">← Grimoire</a><span class="g-route" hidden></span>${target?'<a class="g-quick" href="#'+target[0]+'">'+target[1]+' ↓</a>':''}<button type="button" hidden data-print>Print guide</button></nav>`;
}
export function onward(a,paths){
 const id=a.id,topic=notes[id][0],kind=labs[id];
 const choice=({bleeds:'cap-codes',values:'pot-fit','capacitor-values':'match-parts','pot-fit':'values','cap-codes':'capacitor-values','match-parts':'cap-codes',install:'modern-50s','modern-50s':'lp-controls',taper:'pot-fit',pots:'pot-fit'})[id]||a.related.find(i=>paths[i]);
 const part=topic==='wire'&&!['install','modern-50s','lp-controls'].includes(id)?null:parts[topic];
 const action=id==='bleeds'?['Treble Bleed Designer','/treble-bleed-designer/']:['install','lp-controls','modern-50s'].includes(id)?['Kit selection help','/wiring-kits/help-me-choose/']:topic==='pots'||topic==='tone'||id==='pots'?['Compare settings','/grimoire/?study='+(kind|| (topic==='tone'?'caps':'pots'))+'#compare']:topic==='fix'?['Open Wiring Generator','/wiring-generator/']:['Signal Workshop','/interactive-tools/'];
 return `<div class="g2 g-bench">${kind?panel(kind,paths):''}<nav aria-label="Related workshop resources" class="g-more"><div class="g-mark">At the bench</div>
 ${choice?go('Next guide · '+paths.titles[choice],paths[choice]):go('All guides','/grimoire/#library')}${go(...action)}${part?go(...part):''}</nav></div>`;
}
