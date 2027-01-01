export const $=(s,root=document)=>root.querySelector(s);
export const esc=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
export const money=n=>Number.isSafeInteger(n)?new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100):'Unpriced';
export const uid=()=>crypto.randomUUID();
export const today=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const fmt=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export const options=(values,v)=>Object.entries(values).map(([k,t])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(t)}</option>`).join('');
export const select=(n,t,values,v)=>`<label>${esc(t)}<select name="${n}">${options(values,v)}</select></label>`;
export const input=(n,t,v='',attr='maxlength="90" required')=>`<label>${esc(t)}<input name="${n}" value="${esc(v)}" ${attr}></label>`;
export const num=(n,t,v,min=0,max=100000,step=.01)=>input(n,t,v,`type="number" min="${min}" max="${max}" step="${step}" required`);
export const btn=(a,t,v='',cls='')=>`<button type="button" class="${cls}" data-do="${a}" data-key="${esc(v)}">${esc(t)}</button>`;
let timer;
export function tell(message){
 const el=$('#notice');if(!el)return;el.textContent=message;clearTimeout(timer);
 el.onclick=()=>el.textContent='';timer=setTimeout(()=>el.textContent='',10000);
}
export function actions(root,handlers,fail=e=>tell(e.message)){
 const run=async(e,form)=>{
  const el=form?e.target:e.target.closest('button[data-do]');if(!el)return;
  const key=el.dataset.do;if(form)e.preventDefault();
  if(!Object.hasOwn(handlers,key)||el.dataset.busy)return;
  el.dataset.busy='1';
  try{await handlers[key](form?Object.fromEntries(new FormData(el)):el.dataset.key,el,e)}
  catch(error){fail(error)}finally{delete el.dataset.busy}
 };
 root.addEventListener('submit',e=>run(e,true));root.addEventListener('click',e=>run(e,false));
}
export function printPage(title,html){
 let paper=$('.paper');if(!paper){paper=document.createElement('article');paper.className='paper';$('main').append(paper)}
 paper.innerHTML=`<div class="stamp">Apparition Instruments · ${fmt(today())}</div><h1>${esc(title)}</h1>${html}`;
 window.print();
}
export function download(name,content,type='application/json'){
 const href=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.download=name;a.href=href;a.click();setTimeout(()=>URL.revokeObjectURL(href),10000)
}
// An edit in a second tab must not silently overwrite a stale snapshot.
export function device(key,empty,validate){
 key='apparition.lab.'+key+'.1';
 let raw,state;
 try{raw=localStorage.getItem(key);state=raw===null?structuredClone(empty):JSON.parse(raw);if(!validate(state))throw Error()}
 catch{throw Error('Saved data is unavailable or unreadable. Allow storage or recover your copy before editing.')}
 return {get data(){return structuredClone(state)},save(next){
  if(!validate(next))throw Error('Check the record and try again.');
  if(localStorage.getItem(key)!==raw)throw Error('Another tab changed this record. Reload to see the latest copy.');
  const value=JSON.stringify(next);try{localStorage.setItem(key,value)}catch{throw Error('Could not save. Check storage permissions and space.')}
  raw=value;state=JSON.parse(raw);
 }};
}
export const fail=e=>$('#lab').innerHTML=`<p role="alert" class="note">${esc(e.message)}</p>`;
