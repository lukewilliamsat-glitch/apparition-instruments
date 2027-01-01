import {decode,encode,preset} from '../circuit-forge/iv/model.mjs?v=253';
import {snapshot,rackKey,benchState} from './rack-store.mjs?v=73a&cx=88';

export const key='apparition.tone-notebook.v1',limit=60;
export const phases={idea:'Planned',heard:'Compared',keep:'Preferred',park:'Set aside'};
const token=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const plain=(value,n)=>typeof value==='string'&&value.length<=n&&!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value);
function valid(x){
 return x&&Object.keys(x).sort().join(',')==='choice,date,guitar,hash,id,name,note,phase'&&token(x.id)&&
  plain(x.name,72)&&x.name.trim()&&!/[\r\n]/.test(x.name)&&plain(x.note,500)&&
  typeof x.phase==='string'&&Object.hasOwn(phases,x.phase)&&['','A','B','tie'].includes(x.choice)&&
  (x.phase!=='keep'||['A','B'].includes(x.choice))&&(x.guitar===''||token(x.guitar))&&
  Number.isSafeInteger(x.date)&&x.date>=0&&x.date<=8640000000000000&&!!decode(x.hash);
}
export function readBook(storage){
 let raw;
 try{raw=(storage||window.localStorage).getItem(key)}
 catch{return {error:'Local storage is blocked. You can still use comparison links.',entries:[]}}
 try{
  if(raw===null)return {raw,entries:[]};
  if(typeof raw!=='string'||raw.length>280000)throw Error();
  const data=JSON.parse(raw),entries=data.entries;
  if(data.version!==1||Object.keys(data).length!==2||!Array.isArray(entries)||entries.length>limit||
     !entries.every(valid)||new Set(entries.map(x=>x.id)).size!==entries.length)throw Error();
  return {raw,entries};
 }catch{return {error:'This notebook could not be read. Its contents have been left untouched.',entries:[]}}
}
const changed='Your notebook changed in another tab. Reload it before saving.';
const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export function commitStudy(base,command,storage){
 const now=readBook(storage);
 if(!base||base.error||now.error||base.raw!==now.raw)throw Error(now.error||changed);
 const {kind,record}=command;
 if(!['add','edit','remove'].includes(kind))throw Error('Choose an action.');
 const old=now.entries.find(x=>x.id===record?.id);
 if(kind==='add'?(record?.id!==undefined||now.entries.length>=limit):!old)
  throw Error(kind==='add'?'The notebook holds 60 comparisons. Remove one to make room.':changed);
 const entries=now.entries.filter(x=>x!==old);
 if(kind!=='remove'){
  const entry={...record,id:old?.id||id(),date:Date.now()};
  if(!valid(entry)||old&&entry.hash!==old.hash||entries.some(x=>x.id===entry.id))
   throw Error('Check the name, comparison and preference. A preferred circuit needs an A or B choice.');
  if(entry.guitar){
   const rack=snapshot(storage);
   if(rack.error||!rack.entries.some(g=>g.id===entry.guitar))throw Error('That guitar is no longer available. Save without a guitar or reopen this form.');
  }
  entries.unshift(entry);
 }
 const raw=JSON.stringify({version:1,entries});
 try{(storage||window.localStorage).setItem(key,raw)}
 catch{throw Error('Could not save. Check browser storage and try again.')}
 if(readBook(storage).raw!==raw)throw Error(changed);
 return {entries,raw};
}
export async function saveStudy(base,command){
 const write=()=>commitStudy(base,command);
 const serial=()=>navigator.locks?.request?navigator.locks.request(rackKey,write):write();
 return navigator.locks?.request?navigator.locks.request(key,serial):serial();
}
export function links(record){
 const pair=decode(record?.hash);
 if(!pair)throw Error('Comparison unavailable.');
 const hash=encode(pair);
 return {lab:'/circuit-forge/'+hash,room:'/listening-room/'+hash};
}

// Only a generic, standard series setup can travel back without discarding settings.
export function benchControls(hash,letter,finish){
 const pair=decode(hash);
 if(!pair||!['a','b'].includes(letter))return null;
 const circuit=pair[letter];
 const {volume,tone,cap,bleed}=circuit;
 const allowed={...preset('generic'),volume,tone,cap,bleed};
 if(!Object.keys(allowed).every(k=>circuit[k]===allowed[k]))return null;
 try{return benchState({volume,tone,cap,bleed,tuning:pair.tuning,finish})}catch{return null}
}
