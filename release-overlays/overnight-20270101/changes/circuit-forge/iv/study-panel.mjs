import {lessons,experiment,readings,matchingProfiles,db,hz} from './experiments.mjs?v=253';
import {profiles,caption} from './profiles.mjs';
import {decode,changeProfile} from './model.mjs?v=253';
import {readBook} from '../../workshop/tone-store.mjs?v=253';
import {ensureStudyStyles,node,button,link,field,options,savePanel} from '../../workshop/tone-form.mjs?v=253';

export function studyPanel(root,{read,replace,change,probe}){
 ensureStudyStyles();
 const q=s=>root.querySelector(s);
 const panel=node('div',null,'tn tn-lab'),library=node('details'),list=node('div',null,'tn-library');
 library.append(node('summary','Browse pickups & saved circuits'),list);
 const filters=node('div',null,'tn-fields');
 const search=field(filters,'Find a pickup','search');search.placeholder='Name, maker or resistance';
 const kind=field(filters,'Pickup type','select');
 options(kind,[['all','All types'],['twin','Humbucker'],['single','Single coil'],['buffer','Active'],['saved','From my notebook']]);
 const result=node('div',null,'tn-pickups'),total=node('p');total.setAttribute('role','status');
 list.append(filters,total,result);
 function find(){
  const term=search.value,group=kind.value,opts=[];
  if(group==='saved'){
   const book=readBook();
   if(book.error){total.textContent=book.error;result.replaceChildren();return}
   for(const entry of book.entries){
    const pair=decode(entry.hash);
    for(const k of ['a','b']){
     const name=entry.name+' · '+k.toUpperCase(),spec=caption(pair[k]);
     if(!(name+' '+spec).toLowerCase().includes(term.trim().toLowerCase()))continue;
     opts.push({name,spec,use:()=>({...pair[k]})});
    }
   }
  }else{
   for(const p of matchingProfiles(term,group)){
    const spec=p.active?'Active · output load only':p.r+' kΩ · '+p.l+' H'+(p.publishedL?'':' estimated');
    opts.push({name:p.brand+' · '+p.name,spec,use:s=>changeProfile(s,p.id)});
   }
  }
  total.textContent=opts.length?opts.length+' choices · load into '+(read().side?'B':'A'):group==='saved'?'No saved circuits match. Save a comparison to reuse either side here.':'No matches. Try a different name or type.';
  result.replaceChildren();
  for(const item of opts){
   const load=button('',()=>{
    const pair=read(),k=pair.side?'b':'a';
    change(item.use(pair[k]),'Loaded into '+k.toUpperCase()+'. The opposite side is unchanged.');
    library.open=false;library.querySelector('summary').focus();
   });
   load.append(node('strong',item.name),node('small',item.spec));result.append(load);
  }
 }
 kind.onchange=search.oninput=find;library.ontoggle=()=>{if(library.open)find()};
 const practice=node('details'),exercises=node('div',null,'tn-exercises');
 practice.append(node('summary','Try a one-change experiment'),node('p','Load both sides with the same generic humbucker. Undo returns to your comparison.'),exercises);
 for(const lesson of lessons){
  const start=button('',()=>{
   replace(experiment(lesson.id,read().tuning),lesson.focus);
   practice.open=false;practice.querySelector('summary').focus();
  });
  start.dataset.exercise=lesson.id;
  start.append(node('strong',lesson.title),node('small',lesson.contrast));exercises.append(start);
 }
 const notebook=node('div',null,'tn-save-row');
 panel.append(library,practice,notebook);q('.iv-state').after(panel);
 const save=savePanel(notebook,()=>({pair:read()}));
 const insights=node('div',null,'tn tn-insights'),bands=node('div',null,'tn-bands'),peak=button('',()=>{}),fold=node('details'),delta=node('div',null,'tn-delta');
 const head=node('summary');
 fold.append(head,delta);insights.append(node('p','B minus A · electrical response','tn-label'),bands,peak,fold);
 q('[data-hint]').before(insights);
 const pick=k=>{probe.value=k;probe.dispatchEvent(new Event('input'));probe.focus({preventScroll:true})};
 const targets=['Low','Mid','High'].map((text,i)=>{
  const b=button('',()=>pick(b.dataset.index));b.dataset.band=i;
  b.append(node('small',text),node('strong'));bands.append(b);return b;
 });
 const guide=link('Learn with guided comparisons ↗︎','/luthier-hub/#tone-lessons');
 guide.target='_blank';guide.rel='noopener';insights.append(guide);
 let lastSide=null;
 return {
  reset(){library.open=practice.open=fold.open=false;save.reset();search.value='';kind.value='all';result.replaceChildren()},
  render(pair,model){
   if(library.open&&pair.side!==lastSide)find();
   lastSide=pair.side;
   const info=readings(pair,model);
   for(const [i,b] of targets.entries()){
    const item=info.bands[i];b.dataset.index=String(item.index);
    b.firstChild.textContent=hz(item.frequency);b.lastChild.textContent=db(item.delta);
   }
   peak.hidden=!info.peak;
   if(info.peak){
    peak.textContent='Largest gap · '+db(info.peak.delta)+' at '+hz(info.peak.frequency);
    peak.title='Largest sampled difference from 50 Hz to 8 kHz';
    peak.onclick=()=>pick(info.peak.index);
   }
   head.textContent=info.changes.length?'What changed · '+info.changes.length+' setting'+(info.changes.length===1?'':'s'):'Same circuit settings';
   delta.replaceChildren();
   for(const {label,a,b} of info.changes){
    const row=node('div');row.append(node('b',label),node('span','A · '+a),node('span','B · '+b));delta.append(row);
   }
  }
 };
}
