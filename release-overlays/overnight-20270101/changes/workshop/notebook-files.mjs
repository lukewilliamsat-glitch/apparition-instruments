// Add-only notebook transfers. A portable file omits all guitar references.
import {readBook,limit,key,phases} from './tone-store.mjs?v=253';
import {node,button} from './tone-form.mjs?v=253';

const type='apparition.tone-notebook',maxBytes=900000;
const reject=()=>{throw Error('Choose a valid Apparition tone notebook JSON file. Nothing was imported.')};
const only=x=>({id:x.id,hash:x.hash,date:x.date,name:x.name,note:x.note,choice:x.choice,phase:x.phase,guitar:''});
const validate=raw=>readBook({getItem:()=>raw});
export function serialise(book){
 if(book?.error||!book?.entries?.length)throw Error('Save a comparison first.');
 const raw=JSON.stringify({type,version:1,entries:book.entries.map(only)});
 unpack(raw);
 return raw;
}
export function unpack(raw){
 if(typeof raw!=='string'||raw.length>maxBytes)reject();
 let obj;
 try{obj=JSON.parse(raw)}catch{reject()}
 if(!obj||Object.keys(obj).sort().join(',')!=='entries,type,version'||obj.type!==type||obj.version!==1||
  !Array.isArray(obj.entries)||!obj.entries.length||obj.entries.length>limit)reject();
 let book;
 try{book=validate(JSON.stringify({version:1,entries:obj.entries}))}catch{reject()}
 if(book.error||book.entries.some(x=>x.guitar!==''))reject();
 return book.entries.map(only);
}
const changed='Your notebook changed. Close this window and review the file again.';
export function preview(base,raw){
 if(!base||base.error)throw Error(base?.error||changed);
 const byId=new Map(base.entries.map(x=>[x.id,JSON.stringify(only(x))]));
 const fresh=[],conflict=[];let seen=0;
 for(const x of unpack(raw)){
  if(!byId.has(x.id))fresh.push(x);
  else if(byId.get(x.id)===JSON.stringify(x))seen++;
  else conflict.push(x.name);
 }
 return {fresh,conflict,seen,space:limit-base.entries.length};
}
export function append(base,raw,ids,storage){
 const now=readBook(storage);
 if(now.error||now.raw!==base?.raw||base.error)throw Error(now.error||changed);
 const {fresh,space}=preview(now,raw);
 const chosen=new Set(ids),add=fresh.filter(x=>chosen.has(x.id));
 if(!add.length||add.length!==chosen.size||chosen.size!==ids.length||add.length>space)throw Error('Choose new comparisons that fit the available spaces.');
 const entries=[...now.entries,...add].sort((a,b)=>b.date-a.date);
 const next=JSON.stringify({version:1,entries});
 if(validate(next).error)throw Error('This selection would be too large. Choose fewer comparisons.');
 try{(storage||window.localStorage).setItem(key,next)}
 catch{throw Error('Could not save the import. Check available browser storage.')}
 const result=readBook(storage);
 if(result.error||result.raw!==next)throw Error(result.error||changed);
 return result;
}
function download(book){
 const text=serialise(book);
 const href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
 const a=document.createElement('a');a.href=href;
 a.download='Apparition-Tone-Notebook-'+new Date().toISOString().slice(0,10)+'.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000);
}

export function mountFiles(body,base,active,done){
 const intro=node('p','Move your comparisons between browsers or keep a private copy. Files include the settings, names, dates, preferences and written notes for all comparisons. Guitar records and links to them stay out of the file.');
 const exportAll=button('Download notebook',()=>{
  try{download(base);note.textContent='Download requested. Keep the file private.'}
  catch(e){note.textContent=e.message}
 });
 const note=node('p');note.setAttribute('role','status');
 exportAll.disabled=!base.entries.length;
 const title=node('h3','Import comparisons'),explain=node('p','Review a file here before adding anything. Existing comparisons are kept. Imported ones start unlinked so you can choose a guitar in Edit notes.');
 const label=node('label','Choose a notebook file'),input=node('input');
 input.type='file';input.accept='.json,application/json';input.dataset.bookFile='';label.append(input);
 const box=node('div'),report=node('p');report.setAttribute('role','status');
 let revision=0;
 input.onchange=async()=>{
  const n=++revision,file=input.files[0];box.replaceChildren();report.textContent='';note.textContent='';
  if(!file)return;
  const valid=()=>active()&&revision===n;
  try{
   if(file.size>maxBytes)throw Error('Choose a notebook file smaller than 900 kB.');
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
   if(!valid())return;
   const {fresh,conflict,seen,space}=preview(base,raw);
   report.textContent=fresh.length+' new · '+seen+' already here · '+conflict.length+' skipped after edits · '+space+(space===1?' space':' spaces')+' left.';
   if(conflict.length)box.append(node('p','Kept the local versions of '+conflict.join(' / ')+'.','tn-note'));
   if(!fresh.length||!space)return;
   const group=node('div',null,'tn-picks'),actions=node('div',null,'tn-actions'),permission=node('p');
   permission.setAttribute('role','status');
   const selected=()=>picks.filter(x=>x.checked).map(x=>x.value);
   const confirm=button('Add selected',async()=>{
    const ids=selected();
    const current=()=>valid()&&body.contains(confirm);
    const write=()=>current()?append(base,raw,ids):null;
    input.disabled=confirm.disabled=clear.disabled=all.disabled=true;
    for(const item of picks)item.disabled=true;
    try{
     const result=navigator.locks?.request?await navigator.locks.request(key,write):write();
     if(result&&current())done(result,ids.length);
    }catch(e){if(current()){permission.textContent=e.message;confirm.disabled=false}}
    finally{
     input.disabled=clear.disabled=all.disabled=false;
     for(const item of picks)item.disabled=false;
    }
   });
   confirm.className='tn-gold';confirm.dataset.bookImport='';
   function count(){
    const length=selected().length;confirm.disabled=!length||length>space;
    permission.textContent=length>space?'Choose at most '+space+'. Nothing will be replaced.':length+' selected.';
   }
   function pick(value){for(const el of picks)el.checked=value;count()}
   const clear=button('Select none',()=>pick(false)),all=button('Select all',()=>pick(true));
   const picks=fresh.map(item=>{
    const title=node('label'),el=node('input'),summary=node('span',item.name);el.type='checkbox';el.value=item.id;
    summary.append(node('small',phases[item.phase]+' · '+new Date(item.date).toLocaleDateString('en-GB')+(item.note?' · '+item.note:'')));
    title.append(el,summary);group.append(title);el.onchange=count;return el;
   });
   actions.append(confirm,clear,all);
   box.append(group,permission,actions);pick(fresh.length<=space);
  }catch(e){if(valid())report.textContent=e instanceof TypeError?'The file could not be read. Choose a UTF-8 JSON file.':e.message}
 };
 body.replaceChildren(intro,exportAll,note,title,explain,label,report,box);(exportAll.disabled?input:exportAll).focus({preventScroll:true});
}
