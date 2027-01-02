import {heightRecord} from '../response/model.mjs';
import {fixed} from '../harness/spec.mjs';
const names={bass:'Bass gap · mm',treble:'Treble gap · mm',level:'Peak RMS · dBFS'};
const sides=['a','b'];
export function readings(pair,notes){
 const rows={};
 for(const side of sides)rows[side]={id:pair[side].id,...heightRecord(notes[side])};
 return rows
}
export function validateReadings(m,pair){
 if(!fixed(m,sides))throw Error('Check the setup measurements.');
 for(const side of sides){
  const r=m[side];
  if(!fixed(r,['id',...Object.keys(names)])||r.id!==pair[side].id)throw Error('Check the pickup used for these measurements.');
  const clean=heightRecord(r);
  if(Object.keys(names).some(k=>clean[k]!==r[k]))throw Error('Check the measurement format.')
 }
}
export function retain(pair,readings){
 const keep=structuredClone(readings);
 for(const side of sides)if(pair[side].id!==keep[side].id)keep[side]={id:pair[side].id,bass:null,treble:null,level:null};
 return sides.some(side=>Object.keys(names).some(k=>keep[side][k]!==null))?keep:undefined
}
export function gapChanges(a,b){
 const out=[];
 for(const side of sides)for(const [k,label] of Object.entries(names)){
  const l=a?.[side][k]??'—',r=b?.[side][k]??'—';
  if(l!==r)out.push([side.toUpperCase()+' · '+label,l,r])
 }
 return out
}
