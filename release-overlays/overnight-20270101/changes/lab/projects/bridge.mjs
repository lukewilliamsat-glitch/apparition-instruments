import {familyOf,stateURL} from '../../workshop/studio/state.mjs';
import {readBookmark} from '../../workshop/studio/bookmark.mjs';
import {branch,encode} from '../../circuit-forge/iv/model.mjs';
import {initial} from './model.mjs';
import {sets} from '../../workshop/studio/tension.mjs';
const family={lp:'les-paul',pr:'prs',te:'tele',st:'strat'};
export function studioRig(snap,base){
 const i=snap.instrument;
 const a=branch(i,'neck'),b=branch(i,'bridge');
 const strings=snap.strings;
 const result={...base,family:Object.keys(family).find(k=>family[k]===familyOf(i))||'other',
  rig:encode({a,b,side:1,tuning:snap.tuning}),tuning:snap.tuning,studio:stateURL(snap).split('/').at(-1)};
 if(strings){
  result.bass=result.treble=strings.scale;
  const set=sets.find(s=>String(s.gauges)===String(strings.gauges));
  if(set)result.set=set.id;
 }
 return result
}
export function studioLink(cfg){
 const snap=readBookmark(cfg.studio);
 if(!snap)throw Error('The attached setup could not be read. Choose another Studio project.');
 const strings=cfg.bass===cfg.treble?{scale:cfg.bass,gauges:sets.find(v=>v.id===cfg.set).gauges}:null;
 return stateURL({...snap,tuning:cfg.tuning,strings})
}
export async function vault(){
 const {customer}=await import('../shelf.mjs');
 const {openBook,electronicModel,cleanCircuit}=await import('../../forge-pro/guitar-record.mjs');
 const {tuningKey}=await import('../../workshop/tunings.mjs');
 const u=await customer(),shelf=await openBook(u.auth,u.subject);
 try{
  const rows=await shelf.list();
  if(!rows.length)throw Error('No account guitars found.');
  if((await customer()).subject!==u.subject)throw Error('Account changed. Reopen this page.');
  const value=prompt('Choose a guitar number to copy its title, layout, tuning and supported electrical settings to this browser.\n'+rows.map((p,i)=>(i+1)+' · '+p.title).join('\n'));
  if(!value)return;
  const row=rows[Number(value)-1];
  if(!row)throw Error('Choose a listed number.');
  const record=await shelf.read(row);
  const instrument=electronicModel(cleanCircuit(record.local));
  const tuning=tuningKey(record.workspace.identity.tuning);
  let config;
  try{config=studioRig({instrument,tuning:tuning||'standard',stain:'honey'},initial())}catch{throw Error('This layout cannot be represented faithfully as two passive pickup branches. Open it in Guitar Vault.')}
  if((await customer()).subject!==u.subject)throw Error('Account changed. Start again.');
  return {name:row.title.trim().slice(0,90),config,notes:'Copied account layout and electrical model. '+(tuning?'':'Tuning unknown. Using standard. ')+'Check scale, strings and fret dimensions.'}
 }finally{shelf.close()}
}
