// A constraint chooses a position in B, never a stored instrument or account.
import {gauges} from './tension.mjs?v=83a&cx=88';

const free=()=>Array(6).fill(false);
const label=g=>g+(g>20?'w':'p');
const large=gauges.filter(g=>g>=40);
export function stateOf(b,{keep=free(),max=null}={}){
 if(!Array.isArray(keep)||keep.length!==6||!Array.from(keep).every(flag=>typeof flag==='boolean')||
   max!==null&&!large.includes(max))throw new RangeError('Choose strings to keep and a listed sixth-string limit.');
 const fixed=keep.map((set,i)=>set?b.gauges[i]:null);
 const permitted=(g,i)=>(i!==0||max===null||g<=max)&&(fixed[i]===null||fixed[i]===g);
 const labels=fixed.flatMap((v,i)=>v===null?[]:[(6-i)+' · '+label(v)]);
 const messages=[];
 if(labels.length)messages.push('Keep '+labels.join(', '));
 if(max!==null)messages.push('6th up to '+label(max));
 return {fixed,permitted,summary:messages.join('  /  ')};
}
export function mountLocks(host,onChange){
 const css=document.createElement('link');css.rel='stylesheet';
 css.href=new URL('./gauge-locks.css?v=248',import.meta.url);
 if(!document.querySelector('link[href="'+css.href+'"]'))document.head.append(css);
 host.innerHTML=`<details class="gl-frame">
  <summary><strong>Keep selected gauges</strong><span class="gl-summary">All gauges open</span></summary>
  <div class="gl-inner">
   <p>Choose the strings you want to keep from B. Both matchers below will work around them. If you edit B, the selected positions follow its new gauges.</p>
   <div class="gl-strings" role="group" aria-label="Keep gauges from B"></div>
   <div class="gl-tools"><div class="gl-select">
    <button type="button" data-choice="top">Keep strings 1–3</button>
    <button type="button" data-choice="six">Change only string 6</button>
    <button type="button" data-choice="clear">Clear limits</button>
   </div><label>Largest gauge for string 6<select aria-label="Largest gauge for string 6"></select></label></div>
   <p class="gl-note" role="status"></p>
  </div>
 </details>`;
 const selector=host.querySelector('select'),holder=host.querySelector('.gl-strings'),hint=host.querySelector('.gl-note');
 selector.append(new Option('No limit',''),...large.map(g=>new Option(label(g),String(g))));
 let keep=free(),b,scope;
 const options=()=>({keep:[...keep],max:selector.value?Number(selector.value):null});
 const slots=keep.map((_,i)=>{
  const button=document.createElement('button');
  button.type='button';button.dataset.keep=6-i;
  const note=document.createElement('span'),size=document.createElement('strong'),state=document.createElement('span');
  button.append(note,size,state);holder.append(button);
  button.onclick=()=>{keep[i]=!keep[i];changed()};
  return {button,note,size,state};
 });
 function draw(){
  const active=b&&stateOf(b,options()).summary;
  host.querySelector('.gl-summary').textContent=b?active||'All gauges open':'Check setup B';
  for(const [i,{button,note,size,state}] of slots.entries()){
   const g=b?label(b.gauges[i]):'—';
   button.disabled=!b;button.setAttribute('aria-pressed',String(keep[i]));
   button.setAttribute('aria-label','Keep string '+(6-i)+' at '+g);
   note.textContent='String '+(6-i)+(b?' · '+b.rows[i].note:'');
   size.textContent=g;state.textContent=keep[i]?'✓ Keep':'Open';
  }
  for(const btn of host.querySelectorAll('[data-choice]'))btn.disabled=!b&&btn.dataset.choice!=='clear';
  selector.disabled=!b;
  hint.textContent=!b?'Enter a valid set in B first.':keep[0]&&selector.value&&b.gauges[0]>Number(selector.value)?
   'The sixth string you kept is heavier than your limit. Release it or raise the limit.':
   'Limits apply to suggestions only. The settings above stay unchanged until you try a set.';
 }
 function changed(){draw();onChange(options())}
 selector.onchange=changed;
 for(const btn of host.querySelectorAll('[data-choice]'))btn.onclick=()=>{
  const choice=btn.dataset.choice;
  keep=keep.map((_,i)=>choice==='six'?i>0:choice==='top'&&i>=3);
  if(choice==='clear')selector.value='';
  changed();
 };
 return {sync(second,key){
  if(scope!==key){scope=key;keep=free();selector.value=''}
  b=second;draw();return options();
 }};
}
