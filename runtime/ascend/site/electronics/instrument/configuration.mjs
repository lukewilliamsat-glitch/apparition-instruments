import {normaliseSwitching} from '../switching/devices.mjs?build=sentinel77a-c1';
import {fiveWayAssignments} from './control-assignments.mjs?build=sentinel77a-c1';
// Instrument descriptions compose existing electrical/catalogue authorities; no equations here.
import {allowed,configuration} from '../../wiring-generator/model.mjs?v=sf3';
import {componentPresets,pickupPresets,pickupType} from '../response/assumptions.mjs?v=sf3';
export const instrumentVersion=1;
export const instrumentFamilies=Object.freeze({'les-paul':'Les Paul-style',sg:'SG-style',tele:'Tele-style',strat:'Strat-style',superstrat:'Superstrat-style',prs:'PRS-style',custom:'Custom instrument'});
export const instrumentFamily=i=>i.family||({'les-paul':'les-paul',tele:'tele','tele-hs':'tele','tele-sh':'tele','tele-hh':'tele',strat:'strat',hss:'superstrat',hsh:'superstrat','prs-hh':'prs'}[i.reference]||'custom');
export const familyPickupLayouts=Object.freeze({'les-paul':['HH'],sg:['HH'],tele:['SS','HS','SH','HH'],strat:['SSS','HSS','HSH','HH'],superstrat:['SSS','HSS','HSH','HH'],prs:['HH'],custom:['S','SS','HS','SH','SSS','H','HH','HSS','HSH']});
export const pickupLayouts=Object.freeze({S:{bridge:'single'},SS:{neck:'single',bridge:'single'},HS:{neck:'single',bridge:'humbucker'},SH:{neck:'humbucker',bridge:'single'},SSS:{neck:'single',middle:'single',bridge:'single'},H:{bridge:'humbucker'},HH:{neck:'humbucker',bridge:'humbucker'},HSS:{neck:'single',middle:'single',bridge:'humbucker'},HSH:{neck:'humbucker',middle:'single',bridge:'humbucker'}});
export const controlLayouts=Object.freeze({'1V':[1,0],'1V1T':[1,1],'1V2T':[1,2],'2V1T':[2,1],'2V2T':[2,2]});
export const switchFamilies=Object.freeze({'3-way-toggle':3,'3-way-blade':3,'5-way-blade':5});
export const references=Object.freeze({
 'les-paul':{label:'Les Paul / SG-style reference',layout:'HH',controls:'2V2T',selector:'3-way-toggle',pot:500,cap:'0.022',generator:'les-paul',assignment:'Independent neck and bridge volume and tone controls.'},
 tele:{label:'Tele-style reference',layout:'SS',controls:'1V1T',selector:'3-way-blade',pot:250,cap:'0.047',generator:'tele',assignment:'Master volume and master tone for neck and bridge.'},
 ...Object.fromEntries(['HS','SH','HH'].map(layout=>{
  const id='tele-'+layout.toLowerCase();
  return [id,{label:'Tele-style '+layout,layout,controls:'1V1T',selector:'3-way-blade',pot:500,cap:'0.022',generator:id,assignment:'Master volume and tone, three-way blade. Humbuckers in full series, no split.'}];
 })),
 strat:{label:'Strat-style reference',layout:'SSS',controls:'1V2T',selector:'5-way-blade',pot:250,cap:'0.047',generator:'strat',assignment:'Master volume; neck tone and middle tone share one capacitor. Bridge has no tone control. This is one conventional assignment, not every Strat.'},
 hss:{label:'Superstrat HSS-style reference',layout:'HSS',controls:'1V2T',selector:'5-way-blade',pot:500,cap:'0.022',generator:'hss',assignment:'Master volume; Tone 1 loads neck, Tone 2 loads middle and bridge through the second selector pole; one shared capacitor. Full-series humbucker in Positions 1 and 2; no split.'},
 hsh:{label:'HSH full-humbucker reference',layout:'HSH',controls:'1V2T',selector:'5-way-blade',pot:500,cap:'0.022',generator:'hsh',assignment:'Two full-series humbuckers and middle single coil; neck tone, middle/bridge tone, conventional five-way. No automatic split.'},
 hh:{label:'Generic HH master-control reference',layout:'HH',controls:'1V1T',selector:'3-way-blade',pot:500,cap:'0.022',generator:'hh',assignment:'Two humbuckers, master volume and tone; functional three-way blade. Not a model-specific PRS configuration.'},
 'prs-hh':{label:'PRS SE Custom 24-style · 3-way reference',layout:'HH',controls:'1V1T',selector:'3-way-blade',pot:500,cap:'0.022',generator:'prs-se',assignment:'SE Custom 24-style conventional three-way blade; master volume/tone. Optional shared tone push/pull splits both pickups; functional pinout, not a universal PRS specification.'}
});
const object=v=>v&&typeof v==='object'&&!Array.isArray(v),positions=['neck','middle','bridge'];
const clone=v=>structuredClone(v);
function finite(v,min,max){return typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;}
function safeExtensions(v,depth=0){if(depth>4)throw Error('Instrument extensions are too deeply nested.');if(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=200)return v;if(Array.isArray(v)&&v.length<=20)return v.map(x=>safeExtensions(x,depth+1));if(object(v)&&Object.keys(v).length<=20){const out={};for(const k of Object.keys(v).sort()){if(!/^[a-zA-Z][\w-]{0,40}$/.test(k)||['constructor','prototype','__proto__'].includes(k))throw Error('Invalid instrument extension.');out[k]=safeExtensions(v[k],depth+1);}return out;}throw Error('Invalid instrument extension.');}
export function selectorSelections(layout,family){const p=Object.keys(pickupLayouts[layout]||{});if(p.length===1)return [p];if(family==='5-way-blade'&&p.length===3)return [['bridge'],['bridge','middle'],['middle'],['middle','neck'],['neck']];if(p.length===2&&switchFamilies[family]===3)return [['bridge'],['bridge','neck'],['neck']];return null;}
export function createReference(id='les-paul'){
 const r=references[id];if(!r)throw Error('Unknown instrument reference.');const names=Object.keys(pickupLayouts[r.layout]);
 const pickups=names.map(position=>({position,type:pickupLayouts[r.layout][position],assumption:pickupLayouts[r.layout][position]==='single'?'single':'generic',modification:'full'}));
 const control=(id,role,assignments)=>({id,role,assignments,pot:r.pot,position:role==='volume'?7:10,...role==='tone'?{capacitor:r.cap,capacitorGroup:r.controls==='1V2T'?'shared-tone':id}:{bleed:'none'}});
 const controls=r.controls==='2V2T'?['neck','bridge'].flatMap(p=>[control(p+'Volume','volume',[p]),control(p+'Tone','tone',[p])]):[control('masterVolume','volume',names),...r.controls==='1V2T'?[control('neckTone','tone',['neck']),control('middleTone','tone',['hss','hsh'].includes(id)?fiveWayAssignments(id==='hsh'?'HSH':'HSS').middleTone:['middle'])]:[control('masterTone','tone',names)]];
 return normaliseInstrument({version:1,reference:id,label:'',layout:r.layout,controlLayout:r.controls,pickups,controls,selector:{family:r.selector,selection:r.selector==='5-way-blade'?5:3},wiring:'modern',load:{cableC:500,loadR:1},source:{kind:'generic-reference'},extensions:{}});
}
export function normaliseInstrument(input){
 if(['HSS','HSH','HH','HS','SH'].includes(input?.layout)&&(input.modifiers!==undefined||input.autoSplit!==undefined||input.selector&&Object.keys(input.selector).some(k=>!['family','selection'].includes(k))))throw Error('Unsupported advanced switching request.');
 if(['HSS','HSH','HH','HS','SH'].includes(input?.layout)){const known=['version','family','reference','label','layout','controlLayout','pickups','controls','selector','wiring','shielding','load','source','extensions','switching'];if(Object.keys(input).some(k=>!known.includes(k)&&/split|coil|switch|parallel|phase|modifier|push|superswitch|s-?1/i.test(k))||input.pickups?.some(p=>Object.keys(p).some(k=>!['position','type','assumption','modification','conductor','coilAccess'].includes(k))))throw Error('Unknown switching or pickup modifier.');}
 if(!object(input)||input.version!==instrumentVersion)throw Error('Unsupported instrument version.');
 if(!Object.hasOwn(pickupLayouts,input.layout)||!Object.hasOwn(controlLayouts,input.controlLayout))throw Error('Unsupported pickup or control layout.');
 if(input.family!==undefined&&!Object.hasOwn(instrumentFamilies,input.family))throw Error('Unknown instrument family.');
 if(input.reference!==undefined&&!Object.hasOwn(references,input.reference))throw Error('Unknown instrument reference.');
 if(input.label!==undefined&&(typeof input.label!=='string'||input.label.length>80))throw Error('Instrument label must be at most 80 characters.');
 if(!Array.isArray(input.pickups)||input.pickups.length!==Object.keys(pickupLayouts[input.layout]).length)throw Error('Missing required pickup positions.');
 const seen=new Set(),pickups=input.pickups.map(p=>{if(!object(p)||seen.has(p.position)||!positions.includes(p.position)||pickupLayouts[input.layout][p.position]!==p.type)throw Error('Invalid or duplicate pickup position/type.');seen.add(p.position);if(!Object.hasOwn(pickupPresets,p.assumption)||(pickupType(p.assumption)!==p.type&&p.assumption!=='single'))throw Error('Pickup assumption does not match its type.');if(!['full','coil-split','partial-split','series','parallel','phase-reversal'].includes(p.modification))throw Error('Unknown pickup modification.');if(p.coilAccess!==undefined&&!['four-conductor','two-conductor'].includes(p.coilAccess))throw Error('Invalid coil access.');if(p.conductor!==undefined&&!allowed.colours.includes(p.conductor))throw Error('Invalid conductor profile.');return {position:p.position,type:p.type,assumption:p.assumption,modification:p.modification,...p.conductor?{conductor:p.conductor}:{},...p.coilAccess?{coilAccess:p.coilAccess}:{}};}).sort((a,b)=>positions.indexOf(a.position)-positions.indexOf(b.position));
 const counts=controlLayouts[input.controlLayout];if(!Array.isArray(input.controls)||input.controls.length!==counts[0]+counts[1])throw Error('Missing required controls.');
 const ids=new Set(),controls=input.controls.map(c=>{if(!object(c)||typeof c.id!=='string'||!/^[a-zA-Z][\w-]{0,40}$/.test(c.id)||ids.has(c.id)||!['volume','tone'].includes(c.role))throw Error('Invalid control identity.');ids.add(c.id);if(!Array.isArray(c.assignments)||!c.assignments.length||new Set(c.assignments).size!==c.assignments.length||c.assignments.some(p=>!seen.has(p)))throw Error('Invalid control assignment.');if(!componentPresets[c.role+'Pot'].includes(c.pot)||!finite(c.position,0,10))throw Error('Invalid control value or position.');if(c.role==='tone'&&(!allowed.neckCap.includes(c.capacitor)||typeof c.capacitorGroup!=='string'||!/^[a-zA-Z][\w-]{0,40}$/.test(c.capacitorGroup)))throw Error('Invalid tone capacitor.');if(c.role==='volume'&&!allowed.bleed.includes(c.bleed))throw Error('Invalid treble bleed.');return {id:c.id,role:c.role,assignments:positions.filter(p=>c.assignments.includes(p)),pot:c.pot,position:c.position,...c.role==='tone'?{capacitor:c.capacitor,capacitorGroup:c.capacitorGroup}:{bleed:c.bleed}};}).sort((a,b)=>a.id.localeCompare(b.id));
 if(controls.filter(c=>c.role==='volume').length!==counts[0]||controls.filter(c=>c.role==='tone').length!==counts[1]||pickups.some(p=>!controls.some(c=>c.role==='volume'&&c.assignments.includes(p.position))))throw Error('Invalid control architecture.');
 for(const group of new Set(controls.filter(c=>c.role==='tone').map(c=>c.capacitorGroup)))if(new Set(controls.filter(c=>c.capacitorGroup===group).map(c=>c.capacitor)).size!==1)throw Error('Shared tone capacitor values must agree.');
 if(!object(input.selector)||!Object.hasOwn(switchFamilies,input.selector.family)||!Number.isInteger(input.selector.selection)||input.selector.selection<1||input.selector.selection>switchFamilies[input.selector.family])throw Error('Unsupported switch identity or selection.');
 if(input.shielding!==undefined&&!allowed.shielding.includes(input.shielding))throw Error('Invalid shielding state.');
 if(!allowed.wiring.includes(input.wiring))throw Error('Unsupported wiring/treble bleed combination.');
 if(!object(input.load)||!componentPresets.cableC.includes(input.load.cableC)||!componentPresets.loadR.includes(input.load.loadR))throw Error('Invalid model load.');
 const switching=normaliseSwitching(input.switching,{layout:input.layout,controlLayout:input.controlLayout,selector:input.selector.family,family:instrumentFamily(input),coilAccess:Object.fromEntries(pickups.map(p=>[p.position,p.coilAccess||'four-conductor']))});if(switching&&(input.layout==='HSS'&&input.wiring!=='modern'||pickups.some(p=>p.modification!=='full')))throw Error('Manual split requires supported generic-conductor wiring.');
 const extensions=safeExtensions(input.extensions||{});if(!object(extensions)||JSON.stringify(extensions).length>2000)throw Error('Instrument extensions are too large.');
 return {version:instrumentVersion,...switching?{switching}:{},...input.family!==undefined?{family:input.family}:{},...input.reference?{reference:input.reference}:{},label:(input.label||'').trim(),layout:input.layout,controlLayout:input.controlLayout,pickups,controls,selector:{family:input.selector.family,selection:input.selector.selection},wiring:input.wiring,shielding:input.shielding||'yes',load:{cableC:input.load.cableC,loadR:input.load.loadR},source:{kind:input.reference?'generic-reference':'custom'},extensions};
}
export function validateInstrument(input){try{return {valid:true,instrument:normaliseInstrument(input),errors:[]};}catch(e){return {valid:false,instrument:null,errors:[e.message]};}}
// Topology compatibility compares actual relationships, not a reference name alone.
export function matchingReference(input){const i=normaliseInstrument(input);if(i.pickups.some(p=>p.modification!=='full'))return null;for(const [id,r] of Object.entries(references)){
 if(i.layout!==r.layout||i.selector.family!==r.selector)continue;
 // The Tele HH and general HH diagrams share controls. Respect a saved
 // instrument family instead of guessing from the switch type alone.
 if(instrumentFamily(i)==='custom'&&(
  id==='tele-hh'&&i.reference!==id||
  id==='hh'&&i.reference==='prs-hh'&&i.controlLayout==='1V1T'
 ))continue;
 let base=createReference(id);if(['hss','hsh','strat'].includes(id)&&i.controlLayout==='1V1T'||id==='hh'&&i.controlLayout==='1V2T')base=configureInstrumentDimensions(base,{controlLayout:i.controlLayout});const family=instrumentFamily(i);if(family!=='custom'&&!({'les-paul':['les-paul','sg'],tele:['tele'],'tele-hs':['tele'],'tele-sh':['tele'],'tele-hh':['tele'],strat:['strat','superstrat'],hss:['strat','superstrat'],hsh:['strat','superstrat'],hh:['strat','superstrat','custom'],'prs-hh':['prs']}[id]||[]).includes(family))continue;if(i.layout!==r.layout||i.controlLayout!==base.controlLayout||i.selector.family!==r.selector||i.controls.length!==base.controls.length)continue;if(i.controls.every(c=>base.controls.some(b=>b.id===c.id&&b.role===c.role&&JSON.stringify(b.assignments)===JSON.stringify(c.assignments)&&b.capacitorGroup===c.capacitorGroup)))return id;}return null;}
export function generatorConfiguration(input){const i=normaliseInstrument(input),id=matchingReference(i),r=references[id];
 if(!r?.generator||i.wiring!=='modern'&&id!=='les-paul')return null;
 const volumes=i.controls.filter(c=>c.role==='volume'),tones=i.controls.filter(c=>c.role==='tone');
 const position=id==='les-paul'?{1:'bridge',2:'both',3:'neck'}[i.selector.selection]:String(i.selector.selection);
 return configuration({guitar:id==='les-paul'&&instrumentFamily(i)==='sg'?'sg':r.generator,...i.switching?{switching:i.switching}:{},...['hss','hsh','strat','hh'].includes(id)?{controlLayout:i.controlLayout}:{},wiring:i.wiring,bleed:volumes[0].bleed,...id==='les-paul'?{volumeBleeds:Object.fromEntries(volumes.map(c=>[c.assignments[0],c.bleed]))}:{},neckCap:tones.find(c=>c.assignments.includes('neck'))?.capacitor||r.cap,bridgeCap:['les-paul','hh'].includes(id)?tones.find(c=>c.assignments.includes('bridge'))?.capacitor||r.cap:tones[0].capacitor,position,colours:'generic',shielding:i.shielding,...['les-paul','hss','hsh','hh','prs-hh','tele-hs','tele-sh','tele-hh'].includes(id)?{pickupProfiles:Object.fromEntries(i.pickups.filter(p=>p.type==='humbucker').map(p=>[p.position,p.conductor||'generic']))}:{}});
}
function supportedCapabilities(input){const i=normaliseInstrument(input),id=matchingReference(i),g=generatorConfiguration(i),selected=selectorSelections(i.layout,i.selector.family)?.[i.selector.selection-1]||[],tone=i.controls.find(c=>c.role==='tone'&&c.assignments.includes(selected[0]));
 const splitResponse=i.switching?.some(m=>m.position==='up'&&(m.pickup==='both'||selected.includes(m.pickup)));
 const supportedSegment=!splitResponse&&!!g&&i.wiring==='modern'&&selected.length===1&&!!tone;
 const reason=splitResponse?'Split pickup response is unavailable: no validated coil-level R/L/C model exists.':!g?'No validated wiring architecture matches these pickup, control-assignment and selector relationships. Choose a supported starting reference.':selected.length>1?'Use the Guitar view for the individual pickup curves and switched output.':!supportedSegment?'This selected pickup/control arrangement is not yet modelled by Signal Lab.':'';
 return {canAnalyseResponse:supportedSegment,canGenerateWiring:!!g,canOpenTrebleBleedDesigner:supportedSegment,canBuildKit:id==='les-paul'&&instrumentFamily(i)!=='sg'&&!!g&&!i.switching&&new Set(i.controls.filter(c=>c.role==='volume').map(c=>c.bleed)).size===1&&i.controls.every(c=>c.pot===500)&&!(i.wiring==='50s'&&i.controls.some(c=>c.bleed&&c.bleed!=='none')),canDescribe:true,canGenerateGraph:!!g,canBuildDiagram:!!g,canTrace:!!g,canExplain:!!g,canAutoSplit:false,canCoilSplit:(['hss','prs-hh'].includes(id)||id==='les-paul'&&['les-paul','sg'].includes(instrumentFamily(i))||id==='hsh'&&i.controlLayout==='1V2T')&&!!g,canAdvancedSwitching:!!i.switching&&!!g,canShare:true,canEditControlAssignment:false,selected,reason};
}
export function instrumentCapabilities(input){
 const checked=validateInstrument(input);if(!checked.valid)return {status:'INVALID',canGenerateWiring:false,canAnalyseResponse:false,canBuildKit:false,reason:checked.errors.join('; '),selected:[]};
 const result=supportedCapabilities(checked.instrument);return {...result,status:result.canGenerateWiring?'SUPPORTED':'INTENTIONALLY_UNSUPPORTED',wiringReason:result.canGenerateWiring?'':'No validated '+checked.instrument.layout+' / '+checked.instrument.controlLayout+' / '+checked.instrument.selector.family+' architecture with these control assignments.'};
}
export function instrumentSummary(input){const i=normaliseInstrument(input),r=references[i.reference];return (i.family?instrumentFamilies[i.family]:r?.label||'Custom instrument')+' · '+i.layout+' · '+i.controlLayout+' · '+i.selector.family.replaceAll('-',' ').toUpperCase();}
export function instrumentExplanation(input){const i=normaliseInstrument(input);return i.controls.map(c=>(c.id.replace(/([A-Z])/g,' $1')+': '+c.assignments.join(' + ')+' · '+c.pot+' kΩ'+(c.role==='tone'?' · '+c.capacitor+' µF':' · treble bleed '+c.bleed))).join('; ');}
export function publicInstrument(input){const i=normaliseInstrument(input);return normaliseInstrument({...i,label:'',extensions:{}});}
export function instrumentFromLegacy(state){const i=createReference('les-paul'),c=state.configuration;if(c.switching)i.switching=c.switching;i.wiring=c.wiring;i.shielding=c.shielding;i.selector.selection={bridge:1,both:2,neck:3}[c.position];for(const p of i.pickups){const a=state.responseAssumptions.channels[p.position];p.assumption=a.pickup;p.conductor=c.pickupProfiles?.[p.position]||'generic';p.type='humbucker';}i.layout=i.pickups.every(p=>p.type==='humbucker')?'HH':i.pickups.every(p=>p.type==='single')?'SS':i.pickups.find(p=>p.position==='bridge').type==='humbucker'?'HS':'SH';for(const part of i.controls){const ch=part.assignments[0],role=part.role;part.pot=state.responseAssumptions.channels[ch][role+'Pot'];part.position=state.controlPositions[ch][role];if(role==='tone')part.capacitor=c[ch+'Cap'];else part.bleed=c.volumeBleeds?.[ch]??c.bleed;}i.load={cableC:state.responseAssumptions.cableC,loadR:state.responseAssumptions.loadR};return normaliseInstrument(i);}

// Descriptive editing only: capabilities still match the complete validated arrangement.
export function configureInstrumentDimensions(input,changes={}){
 const original=normaliseInstrument(input),family=changes.family||instrumentFamily(original);
 if(!instrumentFamilies[family])throw Error('Unknown instrument family.');
 const familyChanged=family!==instrumentFamily(original),base=familyChanged&&family!=='custom'?createReference({sg:'les-paul',superstrat:'hss',prs:'prs-hh'}[family]||family):original;
 const layout=changes.layout||base.layout;
 const layoutChanged=layout!==base.layout;
 const stageFamily=['strat','superstrat'].includes(family);
 const mapped=family==='tele'?(layout==='SS'?'tele':'tele-'+layout.toLowerCase()):stageFamily?({SSS:'strat',HSS:'hss',HSH:'hsh',HH:'hh'})[layout]:base.reference;
 const descriptor=references[mapped];
 const controlLayout=changes.controlLayout||(layoutChanged&&family==='tele'?'1V1T':layoutChanged&&stageFamily&&!['1V1T','1V2T'].includes(base.controlLayout)?descriptor?.controls:base.controlLayout);
 const selector=changes.selector||(layoutChanged&&(stageFamily||family==='tele')?descriptor?.selector:base.selector.family);
 if(!familyPickupLayouts[family].includes(layout))throw Error('Pickup layout is not available for this family.');
 const next={...base,family,...(family!=='custom'&&mapped?{reference:mapped}:{}),label:original.label,load:original.load,extensions:original.extensions,layout,controlLayout,selector:{family:selector,selection:layoutChanged&&stageFamily&&selector!==base.selector.family?(base.selector.selection===1?1:switchFamilies[selector]):Math.min(base.selector.selection,switchFamilies[selector]||1)}};
 if(layout!==base.layout||controlLayout!==base.controlLayout){
  next.pickups=Object.entries(pickupLayouts[layout]).map(([position,type])=>{const old=base.pickups.find(p=>p.position===position&&p.type===type);return old||{position,type,assumption:type==='single'?'single':'generic',modification:'full'};});
  const names=next.pickups.map(p=>p.position),[volumes,tones]=controlLayouts[controlLayout];
  const defaults=layoutChanged&&family!=='custom'&&descriptor;
  const pot=defaults?.pot||base.controls[0].pot,cap=defaults?.cap||base.controls.find(c=>c.role==='tone')?.capacitor||'0.022';
  if(defaults)next.wiring='modern';
  const assignments=n=>volumes===1?names:n===0?(names.filter(p=>p!=='bridge').length?names.filter(p=>p!=='bridge'):names):[names.includes('bridge')?'bridge':names.at(-1)];
  next.controls=[];
  for(let n=0;n<volumes;n++)next.controls.push({id:volumes===1?'masterVolume':n===0?'neckVolume':'bridgeVolume',role:'volume',assignments:assignments(n),pot,position:7,bleed:'none'});
  for(let n=0;n<tones;n++){const name=tones===1?'masterTone':n===0?'neckTone':names.includes('middle')&&volumes===1?'middleTone':'bridgeTone';next.controls.push({id:name,role:'tone',assignments:tones===1?names:[name.startsWith('middle')?'middle':n===0?names[0]:names.includes('bridge')?'bridge':names.at(-1)],pot,position:10,capacitor:cap,capacitorGroup:controlLayout==='1V2T'&&layout!=='HH'?'shared-tone':name});}
 }
 if(layoutChanged)delete next.switching;
 if(next.switching&&!(layout==='HSS'&&['1V1T','1V2T'].includes(controlLayout)&&selector==='5-way-blade'||layout==='HSH'&&controlLayout==='1V2T'&&selector==='5-way-blade'||layout==='HH'&&controlLayout==='2V2T'&&selector==='3-way-toggle'&&['les-paul','sg'].includes(family)||layout==='HH'&&controlLayout==='1V1T'&&selector==='3-way-blade'&&family==='prs'))delete next.switching;
 if(['HSS','HSH'].includes(layout)&&controlLayout==='1V2T'){const tone=next.controls.find(c=>c.id==='middleTone');if(tone)tone.assignments=fiveWayAssignments(layout).middleTone;}
 return normaliseInstrument(next);
}
