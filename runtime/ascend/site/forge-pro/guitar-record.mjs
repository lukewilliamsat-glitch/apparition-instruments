// The account collection is another view of the existing private project and
// revision records. Physical pickup observations stay outside the circuit model.
import {createForgeRepository} from './repository.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {capabilities,requireCapability,hasCapability} from './capabilities.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {normaliseInstrumentWorkspace,emptyInstrumentWorkspace} from './instrument-workspace.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {canonical,createSnapshot,validateSnapshot} from './domain.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {normaliseProject,projectURL} from '../electronics/state/project.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {createReference,configureInstrumentDimensions,instrumentFromLegacy,instrumentFamilies,instrumentFamily,publicInstrument} from '../electronics/instrument/configuration.mjs?v=sf3';
import {pickupName} from '../electronics/response/assumptions.mjs?v=sf3';

export const starters={
 'les-paul':'Les Paul · HH',sg:'SG · HH',tele:'Tele · SS',
 'tele-hh':'Tele · HH','tele-hs':'Tele · HS','tele-sh':'Tele · SH',strat:'Strat · SSS','strat-hh':'Strat · HH',
 hss:'Superstrat · HSS',hsh:'Custom · HSH','prs-hh':'PRS Custom 24 · HH',hh:'Custom · HH'
};
export function startingProject(key='les-paul'){
 if(!Object.hasOwn(starters,key))throw Error('Choose an instrument.');
 const instrument=key==='strat-hh'?configureInstrumentDimensions(createReference('strat'),{layout:'HH'}):createReference(key==='sg'?'les-paul':key);
 if(key==='sg')instrument.family='sg';
 return normaliseProject({version:1,electronics:{version:2,instrument}});
}
export const electronicModel=local=>local.electronics.instrument||instrumentFromLegacy(local.electronics);
export const description=i=>[instrumentFamilies[instrumentFamily(i)],i.layout,i.controlLayout,i.wiring==='modern'?'Modern':i.wiring].join(' · ');
const names={installed:'Installed wiring',planned:'Planned wiring'};
export const stage=r=>r?.name===names.installed?'Installed':r?.name===names.planned?'Planned':'Project';
export const pickupFor=(workspace,pos)=>{
 const rows=workspace.components.filter(c=>c.kind==='pickup'&&c.status!=='removed');
 const mapped=rows.find(c=>c.circuit_id===pos+'Pickup');
 const candidates=rows.filter(c=>!c.circuit_id&&c.fields.position?.toLowerCase()===pos);
 return mapped||(candidates.length===1?candidates[0]:null);
};
export const pickupLabel=row=>row?[row.fields.manufacturer,row.fields.model].filter(Boolean).join(' '):'';
export const titleCase=s=>s[0].toUpperCase()+s.slice(1);
export const controlName=c=>titleCase(c.id.replace(/([A-Z])/g,' $1').toLowerCase());
export const controlParts=c=>c.pot+' kΩ · '+(c.role==='tone'?c.capacitor+' µF':({none:'No bleed',duncan:'1 nF ∥ 150 kΩ',prs:'180 pF bleed',cap:'1 nF bleed'})[c.bleed]);
export function facts(record){
 const i=electronicModel(record.local),result=new Map([['Layout',description(i)],['Selector',i.selector.family.replaceAll('-',' ')]]);
 for(const p of i.pickups){
  const row=pickupFor(record.workspace,p.position),measured=row?.fields.measured_dcr_ohm;
  result.set(titleCase(p.position),[pickupLabel(row),measured?measured/1000+' kΩ measured':''].filter(Boolean).join(' · ')||'Unrecorded');
  result.set(titleCase(p.position)+' model',pickupName(p.assumption));
 }
 for(const c of i.controls){
  result.set(controlName(c),controlParts(c)+' · Set to '+c.position);
 }
 result.set('Tuning',record.workspace.identity.tuning||'Unrecorded');
 result.set('Cable / load',i.load.cableC+' pF · '+i.load.loadR+' MΩ');
 return result;
}
// Whitelist only electrical values. Names, serials, workshop notes, physical
// component details and private extensions never enter URLs or editor storage.
export function cleanCircuit(local){
 const e=normaliseProject(local).electronics;
 return normaliseProject({version:1,electronics:e.version===2?{version:2,instrument:publicInstrument(e.instrument)}:e});
}
export function openLink(record,guide=false){
 const p=cleanCircuit(record.local);
 if(guide&&!p.electronics.configuration)return null;
 return projectURL(guide?'/wiring-generator/?build=guided':'/circuit-forge/?mode=guitar',p,{share:true});
}
export function composeRecord({values,source,local,ids}){
 const previous=source?.snapshot.metadata,old=previous?.instrument||{};
 const title=values.title.trim();
 if(!title||!Object.hasOwn(names,values.state))throw Error('Enter a name and choose a wiring status.');
 const snapshot=createSnapshot({...previous,title,instrument:{...old,manufacturer:values.maker,model:values.model,year:values.year,serial:values.serial,notes:values.notes}},local);
 const workspace=structuredClone(source?.workspace||emptyInstrumentWorkspace());
 workspace.identity.tuning=values.tuning;
 for(const p of electronicModel(local).pickups){
  const key=p.position,model=values[key].trim(),measured=values[key+'DCR'];
  let c=pickupFor(workspace,key);
  if(!c&&!model&&!measured)continue;
  if(!c){
   const id=key+'Pickup',mapped=workspace.components.some(x=>x.circuit_id===id);
   if(!ids.has(key))ids.set(key,globalThis.crypto.randomUUID());
   c={id:ids.get(key),kind:'pickup',fields:{position:key},circuit_id:!mapped&&snapshot.technical.components.some(x=>x.id===id)?id:null};
   workspace.components.push(c);
  }
  c.status=values.state;
  c.fields.model=model;
  c.fields.measured_dcr_ohm=measured?Number(measured)*1000:null;
 }
 return {snapshot,workspace:normaliseInstrumentWorkspace(workspace,{technical:snapshot.technical}),name:names[values.state]};
}
const unavailable=()=>Error('Sign in to the same confirmed account to continue.');
export const confirmed=user=>Boolean(user?.id&&user.email_confirmed_at&&!user.is_anonymous);
export async function openBook(auth,owner,request){
 if(!owner)throw unavailable();
 let active=true;
 function check(){if(!active)throw unavailable();}
 const bound={async getSession(){
  const result=await auth.getSession();check();
  if(result.error||result.data?.session?.user?.id!==owner)throw unavailable();
  return result;
 }};
 const repo=createForgeRepository({auth:bound,request});
 const grants=await repo.capabilities();
 requireCapability(grants,capabilities.cloud);
 let last;
 return {
  close(){active=false;last=null;},
  compare:hasCapability(grants,capabilities.compare)&&hasCapability(grants,capabilities.history),
  async list(){
   const rows=await repo.list();check();
   return rows.filter(p=>p.owner_id===owner&&p.lifecycle==='ACTIVE');
  },
  async read(project,history=null){
   if(!project||project.owner_id!==owner)throw unavailable();
   const rows=history?.rows||(await repo.revisions(project.id)).filter(r=>r.project_id===project.id);
   const revision=rows.find(r=>r.id===(history?.id||project.current_revision_id));
   if(!revision)throw Error('The revision has changed. Refresh the collection.');
   const snapshot=validateSnapshot(revision.snapshot);
   const data=await repo.instrumentVersion(revision.id);check();
   if(data&&(data.project_id!==project.id||data.revision_id!==revision.id))throw unavailable();
   const workspace=normaliseInstrumentWorkspace(data?.workspace??emptyInstrumentWorkspace(),{technical:snapshot.technical});
   const local=normaliseProject({version:1,electronics:snapshot.electronics});
   return {project,rows,revision,snapshot,workspace,local};
  },
  async save(payload,project){
   if(project&&(project.owner_id!==owner||project.lifecycle!=='ACTIVE'))throw unavailable();
   // Pin the request to the token verified here, even if another tab signs in.
   const {data:{session}}=await bound.getSession();
   const {data,error}=await auth.getUser(session.access_token);check();
   if(error||!confirmed(data?.user)||data.user.id!==owner)throw unavailable();
   const command=createForgeRepository({auth:{getSession:async()=>{check();return {data:{session}};}},request});
   const details=project?{...payload,project_id:project.id,expected_version:project.version}:payload;
   const key=canonical(details);
   if(last?.key!==key)last={key,id:globalThis.crypto.randomUUID()};
   const row=await command.instrumentCommand(project?'save':'create',{...details,request_id:last.id});check();
   if(!row?.id||row.owner_id!==owner)throw unavailable();
   last=null;return row;
  }
 };
}
