
import {$,num,select,btn,actions,tell,download,esc} from '../ui.mjs';
import {connect,table,csv} from '../connect.mjs';
import {initial,packs,names,bounds,retune} from '../projects/model.mjs';
import {labels} from '../../workshop/tunings.mjs';
import {geometry,optimise,target} from './model.mjs';
import {vector,template} from './template.mjs';
const ctx=connect(),base=ctx.config||initial(),root=$('#lab');
const mm=n=>n.toFixed(2),psi=n=>n.toFixed(1);
let g,s,goals,chosen=false;
const dims=Object.entries(bounds).map(([k,[lo,hi]])=>num(k,names[k],base[k],lo,hi,['neutral','frets'].includes(k)?1:.001));
root.innerHTML=`<div class="workbench">
 <form id="scale" class="box stack" data-do="draw">
 <div><span class="stamp">01 / Geometry</span><h2>Set the neck</h2>
 <div class="pills">${btn('preset','Straight','straight')}${btn('preset','Fan','fan')}${btn('preset','Reset','reset')}</div></div>
 <div class="pair">${dims.slice(0,4).join('')}</div>
 <small>Choose 0 for a perpendicular nut. The two scales follow the outside strings.</small>
 ${dims.slice(4).join('')}
 ${select('spacing','Nut layout',{equal:'Equal centres',clear:'Equal clear gaps'},'equal')}
 ${select('tuning',names.tuning,labels,base.tuning)}${select('set','Starting string set',packs,base.set)}
 <details open><summary>Tension target</summary><div class="stack">
 ${select('goal','Match',{reference:'A favourite setup',flat:'One tension on all six'},'reference')}
 <div id="reference" class="stack">${select('sourceSet','Reference set',packs,base.set)}${select('sourceTune','Reference tuning',labels,base.tuning)}${num('sourceScale','Reference scale · in',base.treble,20,32,.001)}</div>
 <div id="flat" hidden>${num('pounds','Target · lbf',16,5,40,.1)}</div></div></details>
 <div class="actions"><button class="primary">Calculate layout</button>${btn('balance','Suggest gauges')}</div></form>
 <div id="layout" class="stack"></div></div>
 <div id="detail" class="stack"></div>`;
const form=$('#scale'),get=()=>Object.fromEntries(new FormData(form));
function diagram(){
 const path=([x,y],[u,v],stroke,width=1)=>`<path d="M${x} ${y}L${u} ${v}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
 const [a,b]=g.at(0),[c,d]=g.lines.at(-1).ends;
 const neck=`<path fill="#453727" stroke="#957849" d="M${a}L${b}L${d}L${c}Z"/>`;
 const dots=g.lines.filter(l=>[3,5,7,9,12,15,17,19,21,24,27,29].includes(l.n)).map(l=>{
  const x=g.at((l.t+g.lines[l.n-1].t)/2).reduce((v,a)=>v+a[0]/2,0);
  return (l.n%12?[0]:[-9,9]).map(y=>`<circle cx="${x}" cy="${y}" r="2.65" fill="#e3d9b8"/>`).join('')+
   `<text x="${x}" y="51" text-anchor="middle">${l.n}</text>`
 }).join('');
 const board=`<svg width="100%" viewBox="-14 -64 ${g.overall+28} 126" role="img" aria-label="Top view, bass string above treble. Nut on the left, uncompensated scale at the right." font-size="11" fill="#d5c59e">${neck}${dots}
 ${g.lines.map(({ends,n})=>path(...ends,n===s.neutral?'#9df0c6':n?'#b9a88f':'#faf4de',n===s.neutral?2:n ? .92 : 3)).join('')}
 ${path(...g.at(1),'#ddaf60',2)}${g.paths.map(p=>path(p.a,p.b,'#ddd1b9',p.diameter)).join('')}
 <text x="0" y="-46">BASS  /  ${s.bass}"</text><text text-anchor="end" x="${g.overall}" y="-46">SCALE</text></svg>`;
 const nut=`<svg width="100%" viewBox="-1 -2 ${s.nut+2} 5" role="img" aria-label="Nut slot centre positions projected across the neck">
 <rect x="0" y="0" width="${s.nut}" height="2" rx=".25" fill="#d6c39e"/>
 ${g.paths.map(p=>`<circle cx="${p.y}" cy="0" r="${p.diameter/2}" fill="#141811" stroke="#e0c185" stroke-width=".09"/>`).join('')}</svg>`;
 return `<section class="box folio"><div class="stamp">02 / ${s.bass===s.treble?'Straight':'Multiscale'} · ${s.frets} frets</div>
 <h2>${s.bass}″ – ${s.treble}″ <span class="good">·</span> ${esc(labels[s.tuning])}</h2>
 <div class="gridpaper">${board}</div>
 <p><span class="good">Perpendicular at ${s.neutral?'fret '+s.neutral:'the nut'}</span> · Maximum interior fret deviation ${g.error.toFixed(3)} mm.</p>
 <small>Frets are straight between the two outside strings. The deviation measures the difference from the ideal position along each interior string. The bridge uses equal centres.</small>
 <div class="gridpaper">${nut}</div>
 <small>Nut view from the bass side towards treble · centres projected across the neck. Visual guide only.</small>
 <div class="actions">${btn('pdf','A4 · 1∶1 PDF','a4','primary')}${btn('pdf','Letter · 1∶1','letter')}${btn('svg','SVG')}${btn('sheet','CSV')}${ctx.button||''}</div>
 <small>Print the tiled PDF at actual size. Measure both calibration bars on each sheet, then align the matching crosses. Verify with the instrument and hardware before any cutting.</small></section>`
}
const strings=()=>g.paths.map((p,i)=>[p.note,p.gauge,mm(p.scale),psi(p.lb),psi(goals[i]),(p.lb>goals[i]?'+':'')+psi(p.lb-goals[i])]);
const nut=()=>g.paths.map((p,i)=>[p.note,mm(p.y),mm(p.a[0]),mm(p.diameter),mm(p.clear),mm(p.b[0]),mm(p.b[1])]);
const frets=()=>g.lines.slice(1).map(l=>[l.n,...l.dist.map(mm),...l.pitch.map(mm)]);
const heads=[['Note','Gauge','Inches','lbf','Target','Δ lbf'],['Note','Centre','Nut X','Ø','Gap','Scale X','Scale Y'],['Fret','From nut · bass','From nut · treble','Step · bass','Step · treble']];
function render(suggest=false){
 const d=get();
 const setup=Object.fromEntries(Object.keys(bounds).map(k=>[k,+d[k]]));
 Object.assign(setup,{spacing:d.spacing,tuning:d.tuning,set:d.set});
 const aim=target(d),next=suggest?optimise(setup,aim).actual:geometry(setup);
 g=next;s=setup;goals=aim;chosen=suggest;
 document.getElementById("layout").removeAttribute("aria-busy");
 $('#layout').innerHTML=diagram()+`<section class="box"><span class="stamp">03 / ${chosen?'Suggested mix':'Starting set'}</span><h2>${g.paths.map(p=>p.gauge).reverse().join(' · ')}</h2>
 <span class="measure">${psi(g.total)} lbf</span><small> total, estimated</small>
 ${table(heads[0],strings(),'Strings · bass to treble')}
 <p>${chosen?'Closest estimated mix from our available single gauges. The search balances percentage error across the strings and keeps the gauges descending.':'Select Suggest gauges to bring this tuning closer to your tension target.'}</p>
 <small><a href="https://www.daddario.com/blogs/guitar/all-about-string-tension" target="_blank" rel="noopener">D’Addario XL</a> reference estimates · plain up to .020, wound from .022. Check the actual string construction, instrument limits and setup. A close match can still feel different.</small></section>`;
 $('#detail').innerHTML=`<section class="box"><span class="stamp">04 / Witness points</span><h2>Nut &amp; bridge</h2>
 ${table(heads[1],nut(),'Projected coordinates · mm')}
 <p>Centre runs from the bass edge of the nut. Gap runs from the previous string’s edge, or from the bass edge for string six. The remaining treble margin is ${mm(s.nut-g.paths.at(-1).y-g.paths.at(-1).diameter/2)} mm.</p>
 <small>X increases towards the bridge from the earliest nut contact. Y runs from the centre line towards treble. Scale X and Y give the uncompensated contact point, before any intonation adjustment. Slot depths and mounting holes depend on your instrument.</small>
 <form data-do="travel"><h3>Check saddle travel</h3><div class="trio">
 ${num('bass','Bass saddle · minimum X (mm)',+(g.paths[0].b[0]-2).toFixed(2),0,900)}
 ${num('treble','Treble saddle · minimum X (mm)',+(g.paths.at(-1).b[0]-2).toFixed(2),0,900)}
 ${num('travel','Usable travel · X (mm)',8,.1,55)}</div>
 <p>Enter measured front limits and usable travel. Intermediate limits interpolate along a straight line. Enter your expected additional length along each string below. Defaults are illustrative.</p>
 <div class="trio">${g.paths.map((p,i)=>num('add'+i,p.note+' · mm',0,-5,20)).join('')}</div>
 <button>Check range</button></form><div id="travel" aria-live="polite"></div></section>
 <details class="box"><summary>Fret positions · both scales</summary>${table(heads[2],frets(),'12-tone equal temperament · mm along outside strings')}<p>Distance from nut = scale × (1 − 2<sup>−fret / 12</sup>). Fret 12 is halfway along the scale.</p></details>`;
 root.querySelectorAll('#layout button').forEach(b=>b.disabled=false)
}
function calculate(suggest){if(form.reportValidity()){render(suggest);tell(suggest?'Suggested gauges applied to this layout.':'Layout updated.')}}
form.addEventListener('input',()=>{
 $('#layout').querySelectorAll('button').forEach(b=>b.disabled=true);
 $('#detail').innerHTML='';
 $('#layout').setAttribute('aria-busy','true');
 $('#layout').querySelector('.stamp').textContent='Settings changed · recalculate to export';
});
function targetMode(){
 const flat=form.elements.goal.value==='flat';
 for(const [id,hide] of [['reference',flat],['flat',!flat]]){
  const el=$('#'+id);el.hidden=hide;el.querySelectorAll('input,select').forEach(e=>e.disabled=hide)
 }
}
form.elements.goal.onchange=targetMode;
actions(root,{
 draw(){calculate(false)},balance(){calculate(true)},
 preset(key){
  form.reset();targetMode();
  if(key!=='reset')for(const [k,v] of Object.entries(key==='fan'?{bass:27,treble:25.5,neutral:8,frets:24}:{bass:25.5,treble:25.5,neutral:0}))form.elements[k].value=v;
  calculate(false)
 },
 travel(d){
  const rows=g.paths.map((p,i)=>{
   const start=+d.bass+(+d.treble-d.bass)*i/5,end=start+(+d.travel);
   const x=p.b[0]+(+d['add'+i])*(p.b[0]-p.a[0])/(p.scale*25.4);
   const margin=Math.min(x-start,end-x);
   return [p.note,mm(start),mm(x),mm(end),margin>=-1e-8?'In range':'Outside']
  });
  $('#travel').innerHTML=table(['String','Min X','Target X','Max X','Travel'],rows,'Estimated saddle positions · mm')
 },
 pdf(key){download('apparition-layout-'+key+'.pdf',template(g,s,key),'application/pdf')},
 svg(){download('apparition-layout.svg',vector(g),'image/svg+xml')},
 sheet(){download('apparition-layout.csv',csv([['Bass scale in',s.bass,'Treble scale in',s.treble,'Neutral',s.neutral,'Spacing',s.spacing],heads[0],...strings(),[],heads[1],...nut(),[],heads[2],...frets()]),'text/csv')},
 checkpoint(){
  const {spacing,...cfg}=s;
  ctx.save({...retune(ctx.config,s.tuning),...cfg},'Fretboard · '+s.bass+'″ / '+s.treble+'″',
   'Nut spacing · '+(spacing==='clear'?'equal clear gaps':'equal centres')+'. '+(chosen?'Suggested mix saved here as notes. Starting set retained. ':'')+
   g.paths.map(p=>p.gauge).join('–')+' low to high, '+psi(g.total)+' lbf estimated.')
 }
});
targetMode();render();
