import {lessons,faults,findings,diagram} from './lessons.mjs';
import {btn,actions,$,device,esc,tell} from './ui.mjs';
let store,completed=[],path=[],course=0,step=0;
try{store=device('learning',[],x=>Array.isArray(x)&&x.every(k=>Number.isInteger(k)&&lessons[k]));completed=store.data}catch{tell('Learning progress is available for this visit only.')}
const root=$('#lab');
function tree(){
 const key=path.at(-1);
 if(!key)return `<h3>What are you hearing?</h3><div class="stack">${['silence','noise','dull','balance','volume'].map(k=>btn('choose',faults[k][0],k)).join('')}</div>`;
 const back=`<div class="rule actions">${btn('back','Back')+btn('reset','Start again')}</div>`;
 if(faults[key]){
  const [title,q,y,n]=faults[key];
  return `<h3>${title}</h3><p>${q}</p><div class="actions">${btn('choose','Yes',y,'primary')+btn('choose','No',n)}</div>${back}`
 }
 const [name,desc,i]=findings[key];
 return `<div class="stamp">Suggested check</div><h3>${name}</h3><p>${desc}</p>${i===null?'<a href="/lab/service/">Open pickup height guide</a>':btn('course',lessons[i].name,i)}${back}`
}
function paint(focus=''){
 const c=lessons[course],[title,desc]=c.steps[step],quiz=c.quiz;
 root.innerHTML=`<div class="split"><div class="stack"><section class="box" id="tree" tabindex="-1"><h2>Fault finder</h2><p>Passive guitar checks. Disconnect before opening a cavity. Keep amplifiers closed.</p>${tree()}</section>
 <section class="box"><h2>Lessons</h2><p>${completed.length} of ${lessons.length} complete · ${store?'on this browser':'this visit'}</p><div class="stack">${lessons.map((l,i)=>`<button type="button" aria-pressed="${i===course}" data-do="course" data-key="${i}">${completed.includes(i)?'Done · ':''}${l.name}</button>`).join('')}</div></section></div>
 <section class="box" id="lesson" tabindex="-1"><div class="stamp">Lesson 0${course+1} · ${c.level}</div><h2>${c.name}</h2>
 <p>${c.kit}</p>${course>=2?'<p class="note">Work on a disconnected instrument or scrap. Use eye protection, a stable iron stand and local fume extraction. Keep your face clear of the plume. <a target="_blank" rel="noopener" href="https://www.hse.gov.uk/asthma/solderers.htm">HSE guidance</a></p>':''}
 ${diagram(c.art)}<small>Concept sketch · check the exact terminal layout on your own parts.</small>
 <h3>${step+1} / ${c.steps.length} · ${title}</h3><p>${desc}</p>
 <div class="actions">${step?btn('previous','Previous'):''}${step<c.steps.length-1?btn('next','Next step','','primary'):''}<a href="${c.link}">${c.action}</a></div>
 ${step===c.steps.length-1?`<div class="rule"><h3>${quiz[0]}</h3><div class="actions">${(course%2?[1,2]:[2,1]).map(n=>btn('answer',quiz[n],n)).join('')}</div><p id="answer" role="status"></p></div>`:''}
 <div class="rule actions"><a href="/lab/service/">Log a visit</a><a href="/lab/upgrade/">Check parts</a><a href="/workshop/studio/#guitar-doctor">Guitar Doctor</a></div></section></div>`;
 if(focus)$('#'+focus).focus({preventScroll:true})
}
actions(root,{
 choose(k){path.push(k);paint('tree')},reset(){path=[];paint('tree')},back(){path.pop();paint('tree')},
 course(k){course=+k;step=0;paint('lesson');$('#lesson').scrollIntoView({block:'nearest'})},
 previous(){step--;paint('lesson')},next(){step++;paint('lesson')},
 answer(k){
  if(k!=='1'){$('#answer').textContent='Try again. Revisit the earlier steps for a clue.';return}
  if(!completed.includes(course)){completed.push(course);try{store?.save(completed)}catch{store=null}}
  paint('lesson');$('#answer').textContent='Correct. Lesson completed.';$('#answer').focus()
 }
});
paint()
