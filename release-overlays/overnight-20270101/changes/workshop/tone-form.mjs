import {snapshot} from './rack-store.mjs?v=73a&cx=88';
import {readBook,saveStudy,phases} from './tone-store.mjs?v=253';
import {encode,decode} from '../circuit-forge/iv/model.mjs?v=253';
import {caption} from '../circuit-forge/iv/profiles.mjs';

// Load the instrument UI when mounted, outside the storefront's critical CSS.
export function ensureStudyStyles(){
 if(document.querySelector('link[rel="stylesheet"][href^="/workshop/notebook.css"]'))return;
 const style=node('link');style.rel='stylesheet';style.href='/workshop/notebook.css?v=255';document.head.append(style);
}
export function node(tag,text,cls){
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
export function link(label,href){
 const a=node('a',label);a.href=href;return a;
}
export function button(label,fn){
 const b=node('button',label);b.type='button';b.onclick=fn;return b;
}
export function field(parent,label,type='text'){
 const wrap=node('label',label),input=node(type==='select'||type==='textarea'?type:'input');
 if(input.tagName==='INPUT')input.type=type;
 wrap.append(input);parent.append(wrap);return input;
}
export function options(select,pairs){
 select.replaceChildren(...pairs.map(([value,text])=>new Option(text,value)));
}
export const choiceLabels={'':'Undecided',A:'A',B:'B',tie:'No preference'};
export function summary(pair){
 return caption(pair.a)+' / '+caption(pair.b);
}
export function editStudy(root,{book=readBook(),record,pair,guitar='',choice='',name='',note='',close,done,verify=()=>true}){
 const saved=!!record;
 const hash=saved?record.hash:encode(pair),original=decode(hash);
 root.replaceChildren();
 if(book.error){root.append(node('p',book.error),button('Close',close));return}
 const form=node('form',null,'tn-form'),fields=node('div',null,'tn-fields');
 const heading=node('p',summary(original),'tn-caption');
 const title=field(fields,'Comparison name');title.required=true;title.maxLength=72;title.autocomplete='off';
 title.value=(record?.name||name||summary(original)).slice(0,72);title.dataset.studyName='';
 const instrument=field(fields,'My guitars','select'),rack=snapshot(),target=record?.guitar||guitar;
 options(instrument,[['','No guitar link'],...rack.entries.map(g=>[g.id,g.name+(g.model?' · '+g.model:'')])]);
 if(target&&rack.entries.some(g=>g.id===target))instrument.value=target;
 const preference=field(fields,'Preference','select'),phase=field(fields,'Stage','select');
 options(preference,Object.entries(choiceLabels));preference.value=record?.choice||choice;
 options(phase,Object.entries(phases));phase.value=record?.phase||(choice?'heard':'idea');
 const comment=field(fields,'Listening notes','textarea');comment.rows=3;comment.maxLength=500;comment.value=record?.note||note;
 comment.placeholder='What changed when you rolled the volume back?';
 const notice=node('p');notice.setAttribute('role','status');
 const warning=target&&!instrument.value;
 if(warning)notice.textContent='The linked guitar is unavailable. Saving without a guitar removes the link.';
 else if(rack.error)notice.textContent='My guitars is unavailable. You can save an unlinked comparison.';
 const actions=node('div',null,'tn-actions'),save=node('button',saved?'Update notes':'Save comparison','tn-gold');
 save.type='submit';save.dataset.saveStudy='';
 const cancel=button('Cancel',close);
 actions.append(save,cancel);
 const pending=node('div',null,'tn-actions');pending.hidden=true;
 if(saved){
  const remove=button('Remove',()=>{pending.hidden=false;actions.hidden=true;keep.focus()});
  const keep=button('Keep it',()=>{pending.hidden=true;actions.hidden=false;remove.focus()});
  pending.append(node('p','Remove this comparison and its notes? Your guitar stays in My guitars.'),
   button('Remove permanently',()=>write({kind:'remove',record})),keep);
  actions.append(remove);
 }
 form.append(heading,fields,node('p','Saved only in this browser. Clearing site data removes these entries. Audio and private notes are never added to comparison links.','tn-note'),notice,actions,pending);
 root.append(form);
 let busy=false;
 async function write(cmd){
  if(busy)return;
  if(!verify(hash)){notice.textContent='This comparison changed. Cancel and reopen to save the latest version.';return}
  busy=true;
  const controls=[...form.elements];controls.forEach(n=>n.disabled=true);
  try{
   const result=await saveStudy(book,cmd);
   done(result,cmd.kind);
  }catch(e){notice.textContent=e.message;notice.tabIndex=-1;notice.focus()}
  finally{busy=false;controls.forEach(n=>n.disabled=false)}
 }
 form.onsubmit=e=>{
  e.preventDefault();
  if(!pending.hidden)return;
  if(!title.value.trim()){notice.textContent='Give this comparison a name.';title.focus();return}
  write({kind:saved?'edit':'add',record:{...(saved?{id:record.id}:{}),hash,name:title.value.trim(),guitar:instrument.value,choice:preference.value,phase:phase.value,note:comment.value.trim()}});
 };
 title.focus({preventScroll:true});title.select();
}
export function savePanel(root,read){
 const fold=node('details',null,'tn-save'),heading=node('summary','Save to tone notebook'),form=node('div'),feedback=node('div');
 fold.append(heading,form);feedback.setAttribute('role','status');
 const jump=link('Open Workshop notebook ↗︎','/workshop/#tone-notebook');
 jump.target='_blank';jump.rel='noopener';
 root.append(fold,feedback,jump);
 const close=()=>{fold.open=false;form.replaceChildren();heading.focus({preventScroll:true})};
 fold.ontoggle=()=>{
  if(!fold.open){form.replaceChildren();return}
  feedback.textContent='';
  const source=read();
  editStudy(form,{...source,close,verify:h=>encode({...read().pair,side:decode(h).side})===h,
   done(){close();feedback.textContent='Comparison saved in this browser.'}});
 };
 return {reset(){fold.open=false;form.replaceChildren();feedback.textContent=''}};
}
