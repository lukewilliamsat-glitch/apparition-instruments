import {matchStrings} from './matcher-model.mjs?v=248';
import {tunings} from './tension.mjs?v=83a&cx=88';

const controls=`<details class="sm-panel">
 <summary id="sm-toggle"><span><strong>String matcher</strong><small>Find gauges for B that keep tension close to A.</small></span></summary>
 <div class="sm-inner">
  <p id="sm-context"></p>
  <button type="button" class="gl-jump" id="sm-edit-limits" hidden></button>
  <div id="sm-priority" role="group" aria-label="String priority">
   <button type="button" data-priority="even">Balanced</button>
   <button type="button" data-priority="bass">Bass first</button>
   <button type="button" data-priority="treble">Treble first</button>
  </div>
  <p id="sm-status" role="status"></p>
  <p id="sm-key">Lower scores are closer. Read the gauges from string 6 to 1, wound (w) then plain (p). Each percentage below a gauge shows its change in tension from A.</p>
  <div id="sm-options"></div>
  <details class="sm-method">
   <summary>How the match works</summary>
   <p>We compare each string with the same string in A, then rank 11 D’Addario XL sets by the root mean square of the six percentage changes. A smaller difference is closer. Large shifts count more. Bass first doubles the weight of strings 6–4. Treble first does the same for strings 3–1.</p>
   <p>Custom uses the same score. The gauge limits above filter packs and keep selected strings from B. A kept gauge can fall outside the normal ranges. From string 6 to 1 it tests descending combinations within 40–60w, 30–50w, 22–38w, 14–20p, 11–18p and 9–14p. The matches can differ from your choice of plain or wound string.</p>
   <p>Similar tension can feel different. Check string and instrument limits, nut slots and bridge fit before making a change.</p>
  </details>
 </div>
</details>`;
const same=(a,b)=>a.every((g,i)=>g===b[i]);
const label=g=>g+(g>20?'w':'p');
const tuning=s=>tunings.find(t=>t.id===s.tuning).label+' · '+Number(s.scale.toFixed(3))+'″';
const score=s=>s.score.toFixed(1)+'%';
const signed=v=>Math.abs(v)<.05?'0.0':(v<0?'−':'+')+Math.abs(v).toFixed(Math.abs(v)>=100?0:1);
function item(tag,cls,txt){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(txt!=null)el.textContent=txt;
 return el;
}
function card(row,index,b,apply){
 const custom=row.id==='custom',applied=same(row.gauges,b.gauges);
 const box=item('section','sm-card'+(custom?' sm-custom':''));
 const header=item('div','sm-head'),name=item('h3','',custom?'Custom gauges':row.id);
 const rank=item('span','sm-rank',custom?'✦':'0'+(index+1));
 rank.setAttribute('aria-hidden','true');
 header.append(rank,name,item('strong','sm-score','Score '+score(row)));
 const strip=item('div','sm-strip');
 for(const [i,g] of row.gauges.entries()){
  const delta=signed(row.diffs[i]);
  const cell=item('div','sm-cell');
  cell.setAttribute('role','group');
  cell.setAttribute('aria-label','String '+(6-i));
  cell.append(item('span','',label(g)),item('span','sm-change',delta+'%'));
  if(i===row.biggest&&Math.abs(row.diffs[i])>=.05)cell.classList.add('sm-peak');
  strip.append(cell);
 }
 const footer=item('div','sm-foot');
 const button=item('button','',applied?'In setup B':'Try in B ↑');
 button.setAttribute('aria-label',(applied?'In setup B · ':'Try in B · ')+name.textContent);
 button.type='button';button.dataset.apply=row.id;button.disabled=applied;
 button.onclick=()=>apply(custom?[...row.gauges]:row.id);
 footer.append(item('span','','Total '+signed(row.total)+'%'),button);
 box.append(header,strip,footer);return box;
}
export function mountMatcher(host,apply,editLimits){
 host.innerHTML=controls;
 const q=id=>host.querySelector('#sm-'+id);
 const panel=host.querySelector('.sm-panel'),tabs=[...q('priority').children];
 let a,b,priority='even',last='',limits={};
 q('edit-limits').onclick=editLimits;
 function render(){
  if(!panel.open)return;
  const key=JSON.stringify([priority,limits,a?.scale,a?.tuning,a?.gauges,b?.scale,b?.tuning,b?.gauges]);
  if(last===key)return;
  for(const button of tabs)button.setAttribute('aria-pressed',String(button.dataset.priority===priority));
  const valid=!!(a&&b);
  for(const id of ['priority','key','context','options'])q(id).hidden=!valid;
  q('edit-limits').hidden=true;
  if(!valid){
   q('options').replaceChildren();
   q('status').textContent='Check both setups above to see matches.';
   last=key;return;
  }
  const {packs,custom,current,limits:description}=matchStrings(a,b,priority,limits);
  const top=packs[0],duplicate=custom&&packs.slice(0,3).find(p=>same(p.gauges,custom.gauges));
  q('edit-limits').hidden=!description;
  q('edit-limits').textContent=description+' · Edit limits ↑';
  const intro='A · '+tuning(a)+'  →  B · '+tuning(b);
  q('context').textContent=intro;
  const notice=a.scale===b.scale&&a.tuning===b.tuning?' Change B’s tuning or scale above to explore a different guitar or tuning.':'';
  const first=top||custom;
  const changes=first?first.gauges.flatMap((g,i)=>(a.gauges[i]>20)!==(g>20)?[(6-i)+(g>20?' to wound':' to plain')]:[]):[];
  const swap=changes.length?' Construction changes from A on '+changes.join(', ')+'.':'';
  const shift=top?.biggest;
  const count=packs.length===11?'11 sets':packs.length+' eligible '+(packs.length===1?'set':'sets');
  const detail=top?'The closest of '+count+' is '+top.id+
   (Math.abs(top.diffs[shift])<.05?' with matching tension.':'. Biggest change on string '+(6-shift)+' ('+signed(top.diffs[shift])+'%).'):
   custom?'No standard XL set meets those limits. Try the custom gauges below.':
   'No descending set meets these limits. Release a string or raise the sixth-string limit.';
  q('status').textContent='Your current B scores '+score(current)+'. '+detail+swap+notice;
  q('key').hidden=!first;
  const rows=packs.slice(0,3).map((r,i)=>card(r,i,b,apply));
  if(custom&&!duplicate)rows.push(card(custom,3,b,apply));
  else if(duplicate){
   const note=item('section','sm-card sm-custom sm-note');
   note.append(item('h3','','Custom gauges'),item('p','','The closest custom combination uses the same six gauges as '+duplicate.id+'.'));
   rows.push(note);
  }
  q('options').replaceChildren(...rows);
  last=key;
 }
 for(const button of tabs)button.onclick=()=>{priority=button.dataset.priority;render()};
 panel.addEventListener('toggle',render);
 return {sync(first,second,settings={}){a=first;b=second;limits=settings;render()}};
}
