// Fixed-length identification trials. Reference A and B never move. Each new X
// is sampled independently and cannot be inspected via the rendered UI.
export const lengths=Object.freeze([8,12,16]);
const valid=(ok,message)=>{if(!ok)throw new RangeError(message)};
export function guessTail(rounds,correct){
 valid(lengths.includes(rounds)&&Number.isInteger(correct)&&correct>=0&&correct<=rounds,'Invalid ABX result.');
 let paths=1,total=0;
 for(let k=0;k<=rounds;k++){
  if(k>=correct)total+=paths;
  paths=paths*(rounds-k)/(k+1);
 }
 return total/2**rounds;
}
export function referenceCurves(curves,align=false){
 valid(Array.isArray(curves)&&curves.length===2&&curves.every(row=>row?.length===301&&row.every(n=>Number.isFinite(n)&&n<=36)),'Choose two valid circuits.');
 valid(!curves.some(row=>row.every(v=>v<=-100)),'Raise both volumes before starting.');
 // The engine uses 301 samples at 20 × 10^(i/100) Hz and interpolates dB.
 const at=100*Math.log10(1000/20),i=Math.floor(at);
 const levels=curves.map(c=>c[i]+(c[i+1]-c[i])*(at-i));
 const low=Math.min(...levels);
 if(align)valid(low>-75,'The 1 kHz response is too quiet to align. Choose modelled levels.');
 const offsets=levels.map(v=>align?low-v:0);
 const pair=curves.map((c,i)=>Float32Array.from(c,v=>Math.max(-120,v+offsets[i])));
 valid(pair[0].some((v,k)=>Math.abs(v-pair[1][k])>=.05),'The two responses match at these settings. Change a control to make a comparison.');
 return {curves:pair,offsets};
}
export function identification(random=Math.random){
 let count=0,rows=[],selected=0,hidden,heard=0;
 const draw=()=>{
  const x=random();valid(Number.isFinite(x)&&x>=0&&x<1,'Could not start a round.');
  selected=0;hidden=x<.5?0:1;heard=0;
 };
 function clear(){count=heard=selected=0;hidden=undefined;rows=[]}
 return {
  get active(){return count>0},
  get step(){return count?rows.length+1:0},
  get total(){return count},
  get side(){return selected},
  get channel(){return selected===2?hidden:selected},
  get ready(){return count>0&&heard===7},
  get missing(){return [0,1,2].filter(i=>!(heard&(1<<i)))},
  begin(total){
   valid(!count&&lengths.includes(total),'Choose a fixed number of trials.');
   draw();count=total;
  },
  select(side){valid(count>0&&[0,1,2].includes(side),'Choose A, B or X.');selected=side},
  listened(){if(count)heard|=1<<selected},
  answer(guess){
   valid(this.ready&&[0,1].includes(guess),'Play A, B and X first.');
   rows.push({guess,answer:hidden});
   if(rows.length<count){draw();return null}
   const correct=rows.filter(r=>r.guess===r.answer).length;
   const result={rows,correct,count,probability:guessTail(count,correct)};
   clear();return result;
  },
  cancel:clear
 };
}
export const markup=`
<div class="lr-identify">
 <details data-abx-plan>
  <summary>ABX · Can you tell them apart?</summary>
  <p>Compare two fixed references, then decide which one is X. You can switch as often as you like. See the answers at the end.</p>
  <div class="ax-options">
   <label>Rounds<select data-abx-size><option>8</option><option>12</option><option>16</option></select></label>
   <label>Levels<select data-abx-align><option value="raw">As modelled</option><option value="align">Match at 1 kHz</option></select></label>
  </div>
  <p data-abx-note></p>
  <button type="button" data-abx-start>Start ABX</button>
 </details>
 <div class="ax-quiz" hidden>
  <div class="ax-track" aria-hidden="true"><i></i></div>
  <strong data-abx-progress></strong>
  <p data-abx-prompt role="status"></p>
  <div class="ax-answers">
   <button type="button" data-answer="0">X is A</button>
   <button type="button" data-answer="1">X is B</button>
  </div>
  <p>Use A, B and X on your keyboard to switch while the player has focus. Answers stay hidden until the end.</p>
  <button type="button" data-abx-cancel>End without scoring</button>
 </div>
 <div class="ax-score" tabindex="-1" hidden></div>
</div>`;

export function results(el,result,aligned,labels){
 const {probability,rows,count,correct}=result;
 el.replaceChildren();
 const add=(tag,s,parent=el)=>{
  const element=document.createElement(tag);element.textContent=s;parent.append(element);return element;
 };
 add('strong',correct+' / '+count+' correct');
 add('p','With independent random guesses, the chance of this score or higher is '+(100*probability).toFixed(probability<.001?3:1)+'%.');
 add('p',aligned?'Matched at 1 kHz. Other level differences remain.':'Levels as modelled. Loudness may have helped.');
 const details=add('details','');
 add('summary','Check the answers',details);
 add('p','A · '+labels[0],details);add('p','B · '+labels[1],details);
 const table=add('table','',details),header=table.createTHead().insertRow(),body=table.createTBody();
 for(const title of ['Round','You','X','Result'])add('th',title,header).scope='col';
 rows.forEach(({guess,answer},index)=>{
  const tr=body.insertRow();add('th',String(index+1),tr).scope='row';
  for(const text of ['AB'[guess],'AB'[answer],guess===answer?'Correct':'Miss'])tr.insertCell().textContent=text;
 });
 add('p','This result describes one listening session. It does not tell you which circuit sounds better.',details);
 el.hidden=false;
}
