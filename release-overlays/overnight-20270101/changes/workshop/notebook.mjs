import {jump} from './bench-model.mjs?v=73a&cx=88';
import {snapshot,rackKey} from './rack-store.mjs?v=73a&cx=88';
import {readBook,key,links,phases,benchControls} from './tone-store.mjs?v=253';
import {ensureStudyStyles,node,button,link,field,options,choiceLabels,editStudy} from './tone-form.mjs?v=253';
import {decode,encode} from '../circuit-forge/iv/model.mjs?v=253';
import {lessons,fromGuitar,differences} from '../circuit-forge/iv/experiments.mjs?v=253';
import {caption} from '../circuit-forge/iv/profiles.mjs';
import {labels} from './tunings.mjs?cx=88';

export function mountBook(root,{read,tryControls}){
 ensureStudyStyles();
 const head=node('div',null,'tn-head'),heading=node('h2','Tone '),open=button('Plan a change',()=>plan(guitar.value));
 heading.append(node('em','notebook.'));heading.id='tn-title';root.setAttribute('aria-labelledby',heading.id);
 const intro=node('div');intro.append(node('span','Signal Forge  /  Listening Room','tn-label'),heading);
 const files=button('Backup & import',manage);files.dataset.bookFiles='';
 const tools=node('div',null,'tn-actions');open.className='tn-gold';open.dataset.planChange='';tools.append(files,open);head.append(intro,tools);
 const filters=node('div',null,'tn-fields'),guitar=field(filters,'My guitars','select'),phase=field(filters,'Stage','select'),search=field(filters,'Find a comparison','search');
 options(phase,[['','All stages'],...Object.entries(phases)]);search.placeholder='Pickup, name or note';
 const overview=node('div',null,'tn-overview');overview.hidden=true;
 const status=node('p');status.setAttribute('role','status');status.dataset.bookStatus='';
 const list=node('div',null,'tn-list'),dialog=node('dialog',null,'tn tn-dialog'),dialogTitle=node('h3'),body=node('div');
 dialogTitle.id='tn-dialog-title';dialog.setAttribute('aria-labelledby',dialogTitle.id);
 const close=()=>dialog.close();
 const dismiss=button('Close',close),top=node('div',null,'tn-head');top.append(dialogTitle,dismiss);dialog.append(top,body);
 const more=node('div',null,'tn-actions');more.append(link('Explore Pickup Lab ↗︎','/circuit-forge/#pickups'),link('Guided experiments ↗︎','/luthier-hub/#tone-lessons'));
 root.replaceChildren(head,node('p','Compare one change at a time and keep notes for each guitar. Comparisons and notes stay in this browser.'),filters,overview,status,list,more,dialog);
 let book,rack,pending=false;
 function show(title){
  dialogTitle.textContent=title;body.replaceChildren();
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
 }
 dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  body.replaceChildren();
  if(pending)refresh();
 });
 let tries=0;
 async function manage(){
  if(dialog.open)return;
  refresh();show('Notebook files');
  const activePanel=node('div','Opening file tools…');
  body.append(activePanel);
  const active=()=>dialog.open&&body.contains(activePanel);
  if(book.error){activePanel.textContent=book.error;return}
  const base=book;
  try{
   const {mountFiles}=await import('./notebook-files.mjs?v=255'+(tries?'&try='+tries:''));
   if(!active())return;
   mountFiles(activePanel,base,active,(next,count)=>{
    if(!active())return;
    finish(next,'import');
    status.textContent='Added '+count+(count===1?' comparison.':' comparisons.')+' Use Edit notes to link a guitar.';
   });
  }catch{
   tries++;if(active())activePanel.textContent='Could not open the file tools. Close and try again.';
  }
 }
 function finish(next,kind){
  book=next;dialog.close();guitar.value='';phase.value='';search.value='';
  refresh();status.textContent=kind==='remove'?'Comparison removed. Your saved guitar is unchanged.':kind==='edit'?'Listening notes updated.':'Saved to your tone notebook.';
  status.tabIndex=-1;status.focus();
 }
 function review(record){
  show('Review comparison');
  editStudy(body,{book,record,close,done:finish});
 }
 function actions(record){
  const urls=links(record),row=node('div',null,'tn-actions');
  row.append(link('Pickup Lab ↗︎',urls.lab),link('Listen A / B ↗︎',urls.room));return row;
 }
 function plan(id){
  if(dialog.open)return;
  refresh();
  const linked=rack.entries.find(g=>g.id===id);
  if(id&&!linked&&id!=='none'){status.textContent='The guitar list changed. Choose a guitar again.';return}
  show('Plan a change');
  const panel=node('div',null,'tn-fields'),source=field(panel,'Starting setup','select'),change=field(panel,'Compare','select');
  options(source,[['','Current bench'],...rack.entries.map(g=>[g.id,g.name])]);source.value=linked?.id||'';
  options(change,lessons.map(x=>[x.id,x.title]));
  const output=node('div',null,'tn-planned');
  body.append(node('p','A uses the chosen setup’s volume, tone, capacitor, bleed and tuning. Both sides use the same generic humbucker. A starts with 500 kΩ pots. The saved guitar stays unchanged.'),panel,output);
  function preview(){
   const item=rack.entries.find(g=>g.id===source.value),start=item?.state||read();
   const lesson=lessons.find(x=>x.id===change.value),pair=fromGuitar(start,lesson.id),diff=differences(pair)[0];
   const summary=node('p',labels[pair.tuning]+' · Volume '+start.volume+' · Tone '+start.tone);
   const line=node('div',null,'tn-pair');
   line.append(node('span','A · '+diff.a),node('span','B · '+diff.b));
   const row=actions({hash:encode(pair)}),save=button('Add to notebook',()=>{
    show('Save a plan');editStudy(body,{book,pair,guitar:item?.id||'',name:lesson.title+' · '+diff.a+' / '+diff.b,close,done:finish});
   });
   save.disabled=!!book.error;row.append(save);
   const hint=!start.volume?'Volume is zero. Raise it in Pickup Lab to hear a difference.':
    lesson.id==='bleed'&&start.volume===10?'At full volume a treble bleed has no effect. Turn both sides down in Pickup Lab.':
    lesson.id==='wiring'&&start.volume===10?'At full volume these feeds coincide. Turn both sides down to compare.':
    lesson.id==='cap'&&start.tone===10?'Try lowering both tone controls in Pickup Lab to hear more of the change.':
    'Only '+diff.label.toLowerCase()+' changes. Keep the source and tuning the same when you listen.';
   output.replaceChildren(summary,line,node('p',hint),row);
  }
  change.onchange=source.onchange=preview;preview();source.focus();
 }
 function render(){
  const words=search.value.toLowerCase().trim().split(/\s+/);
  list.replaceChildren();overview.replaceChildren();
  const selected=rack.entries.find(g=>g.id===guitar.value);
  overview.hidden=!selected;
  if(selected){
   const studies=book.entries.filter(x=>x.guitar===selected.id);
   const ear=studies.filter(x=>x.phase==='heard'||x.phase==='keep').length;
   const {state,name,model}=selected;
   const head=node('h3',name),meta=node('p',[model,labels[state.tuning],state.cap+' nF','Vol '+state.volume,'Tone '+state.tone].filter(Boolean).join(' · '));
   const count=node('p',studies.length+' linked · '+ear+' compared or preferred · '+studies.filter(x=>x.phase==='idea').length+' planned');
   const row=node('div',null,'tn-actions'),paths=jump(state);
   for(const [label,url] of [['Guitar Studio','/workshop/studio/'+paths.bench.slice(paths.bench.indexOf('#'))],['Signal Forge',paths.forge],['Listening Room',paths.room]]){
    const a=link(label+' ↗︎',url);a.target='_blank';a.rel='noopener';row.append(a);
   }
   overview.append(head,meta,count,node('p','Open the saved setup. Only the controls supported by each tool travel with it. Your name and notes stay here.','tn-note'),row);
  }
  const matches=book.entries.flatMap(record=>{
   const owner=rack.entries.find(g=>g.id===record.guitar);
   if(phase.value&&record.phase!==phase.value||guitar.value&&guitar.value!==(owner?.id||'none'))return [];
   const pair=decode(record.hash);
   const text=[record.name,record.note,owner?.name,owner?.model,caption(pair.a),caption(pair.b)].join(' ').toLowerCase();
   return words.every(w=>text.includes(w))?[{record,pair,owner}]:[];
  });
  status.textContent=book.error||(book.entries.length?(matches.length+' of '+book.entries.length+' comparisons · Most recently updated first'):'Start with a guitar on the bench or save a comparison in Pickup Lab.');
  if(!matches.length&&book.entries.length)list.append(button('Clear filters',()=>{guitar.value=phase.value=search.value='';render();search.focus()}));
  for(const {record,pair,owner} of matches){
   const card=node('article'),eyebrow=node('div',null,'tn-head'),date=new Date(record.date);
   eyebrow.append(node('strong',phases[record.phase]),node('small',date.toLocaleDateString('en-GB',{year:'numeric',month:'short',day:'numeric'})));
   const h=node('h3',record.name),by=node('p',(owner?.name||(record.guitar?'Guitar unavailable':'Unlinked'))+' · '+labels[pair.tuning]);
   const sides=node('div',null,'tn-pair');
   for(const letter of ['A','B']){
    const circuit=pair[letter.toLowerCase()],item=node('div');
    item.append(node('b',letter+' · '+caption(circuit)),node('small',circuit.volPot+' kΩ · Vol '+circuit.volume+(circuit.cap?' · '+circuit.cap+' nF · Tone '+circuit.tone:' · No tone')));
    if(record.choice===letter)item.dataset.picked='';
    sides.append(item);
   }
   const what=differences(pair),details=node('details');
   details.append(node('summary',what.length?'Changes · '+what.length:'Same settings'));
   for(const part of what)details.append(node('p',part.label+' · '+part.a+' → '+part.b));
   if(tryControls){
    const bench=node('div',null,'tn-actions');
    for(const k of ['a','b']){
     const state=benchControls(record.hash,k,owner?.state.finish||read().finish);
     if(!state)continue;
     const upper=k.toUpperCase(),tryIt=button('Try '+upper+' on bench',()=>tryControls(state,upper));
     tryIt.dataset.tryTone=k;bench.append(tryIt);
    }
    details.append(node('p',bench.children.length?'Try compatible settings on the bench’s B controls without replacing your guitar.':'Use Pickup Lab for settings outside the bench controls.','tn-note'),bench);
   }
   const row=actions(record);row.append(button('Edit notes',()=>review(record)));
   card.append(eyebrow,h,by,sides,details);
   if(record.choice)card.append(node('strong','Preference · '+choiceLabels[record.choice]));
   if(record.note)card.append(node('p',record.note,'tn-comment'));
   card.append(row);list.append(card);
  }
 }
 function refresh(){
  if(dialog.open){pending=true;return}
  pending=false;book=readBook();rack=snapshot();
  const last=guitar.value;
  options(guitar,[['','All guitars'],['none','Unlinked or unavailable'],...rack.entries.map(g=>[g.id,g.name])]);
  if([...guitar.options].some(o=>o.value===last))guitar.value=last;
  render();
 }
 guitar.onchange=phase.onchange=search.oninput=render;
 window.addEventListener('storage',e=>{if([null,key,rackKey].includes(e.key))refresh()});
 window.addEventListener('pageshow',refresh);
 root.addEventListener('rack-change',refresh);
 root.addEventListener('tone-history',e=>{
  refresh();guitar.value=e.detail;
  if(!guitar.value){status.textContent='This guitar is no longer available.';return}
  phase.value=search.value='';render();guitar.focus({preventScroll:true});root.scrollIntoView({block:'start'});
 });
 root.addEventListener('tone-plan',e=>plan(e.detail));
 refresh();
 if(location.hash==='#tone-notebook')root.scrollIntoView({block:'start'});
}
