import {esc} from './templates.mjs';
const entry=(key,title,value='',unit='')=>`<label>${title}${unit?' ('+unit+')':''}<input name="${key}" type="text" inputmode="decimal" value="${value}" maxlength="16" autocomplete="off"></label>`;
export function sheet(kind){
 const body={
 decode:`<p class="g-mark">Marking decoder</p><h2>Read a value code</h2><div class="g-fields">
 <label>Capacitor code<input name="code" value="223J" maxlength="16" autocapitalize="characters" spellcheck="false"></label>
 <div class="g-actions">${['181','102K','223J','473J'].map(x=>`<button type="button" data-code="${x}">${x}</button>`).join('')}</div></div>
 <div role="status" class="g-reading">223J · 22,000 pF · 22 nF · 0.022 µF · ±5%</div><a hidden class="g-part"></a>
 <p>Use three digits with a multiplier from 0 to 7. Add J, K or M if marked. Confirm the series and dimensions separately.</p>`,
 match:`<p class="g-mark">Matching calculator</p><h2>Check a pair or quad</h2>
 <div class="g-fields"><label>Unit for every value<select name="unit"><option>nF</option><option>µF</option><option>pF</option><option>kΩ</option><option>Ω</option></select></label>
 <label>Set size<select name="count"><option value="2">Pair</option><option value="4">Quad</option></select></label>
 ${entry('ideal','Nominal','22')}${entry('spec','Tolerance ±','5','%')}${entry('limit','Match limit','2','%')}</div>
 <div class="g-fields">${['21.4','21.7','',''].map((x,i)=>entry('v'+i,'Bag 0'+(i+1),x)).join('')}</div>
 <div role="status" class="g-reading">Example · 21.4 and 21.7 nF have a spread of 1.402%.</div>
 <p>Use a single unit for all readings. Changing the unit clears the values. Results use the full precision entered. The displayed spread is rounded.</p>
 <div class="g-actions"><button type="button" data-blank>Clear readings</button><button type="button" data-reset>Restore example</button></div>`,
 fit:`<p class="g-mark">Fit worksheet</p><h2>Record the original control</h2>
 <div class="g-fields">${['Hole diameter','Mounting thickness','Bushing diameter','Usable thread length','Shaft diameter','Exposed shaft height','Clear width','Clear depth'].map((x,i)=>entry('d'+i,x,'','mm')).join('')}
 <label>Shaft type<select name="shaft"><option value="">Check shaft</option><option>Split</option><option>Solid</option></select></label>
 <label>Knob fixing<select name="knob"><option value="">Check knob</option><option>Push-on</option><option>Grub screw</option></select></label>
 <label>Spline or bore details<input type="text" name="details" maxlength="50"></label>
 <label>Value and taper<input type="text" name="taper" maxlength="50"></label></div>
 <div role="status" class="g-reading">Check the measurements against the exact component drawing.</div><button type="button" data-reset>Clear worksheet</button>`
 }[kind];
 return `<div id="worksheet" class="g-worksheet" data-sheet="${kind}" autocomplete="off">${body}
 <p class="g-small">Entries stay on this page. Print a copy before leaving if you need a record.</p><button type="button" data-print hidden>Print worksheet and guide</button></div>`;
}
export function fieldGuide(a){
 return `<main id="main" class="g2 g-field" tabindex="-1"><article data-hub-article="${a.id}">
 <header><div><p class="g-mark">Workshop reference &nbsp; / &nbsp; ${esc(a.label)}</p><h1>${esc(a.title)}</h1><p>${esc(a.lead)}</p></div>
 <img width="900" height="600" alt="${a.image==='pot'?'Split shaft guitar potentiometer':'223J Orange Drop film capacitor'}" src="/visual/mastercraft/${a.image}.webp"></header>
 <div class="g-paper"><div class="g-inner">${sheet(a.widget)}
 ${a.sections.map(([title,...copy],n)=>`<section><p class="g-mark">0${n+1} &nbsp; / &nbsp; ${esc(a.label)}</p><h2>${esc(title)}</h2>${copy.map(p=>'<p>'+esc(p)+'</p>').join('')}</section>`).join('')}
 <section><h2>Technical references</h2>${a.refs.map(([name,href])=>`<p><a href="${href}">${esc(name)} ↗</a></p>`).join('')}<p class="g-small">Apparition Instruments · Published <time datetime="2026-12-20">20 December 2026</time></p></section>
 </div></div></article></main>`;
}
