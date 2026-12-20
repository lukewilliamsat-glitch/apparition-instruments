export const tests={
 spec:'Parts and wiring match the build',
 joints:'Joints, insulation and strain relief',
 ground:'Ground continuity across casings',
 isolation:'No unintended hot-to-ground short',
 neck:'Neck signal and volume sweep',
 bridge:'Bridge signal and volume sweep',
 output:'Output path and channel selection on jig',
 sweep:'Neck and bridge tone response'
};
export const wiring={'50s':'50s','60s':'60s',modern:'Modern'};
export const bleed={none:'None',prs:'PRS · 180 pF',cap:'Capacitor · 1 nF',duncan:'Parallel · 1 nF + 150 kΩ'};
export const caps=['0.010','0.015','0.022','0.033','0.047'];
export const day=iso=>new Date(iso).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Europe/London'});
export const tag=id=>id.slice(0,8).toUpperCase();
export const pct=n=>Number(n).toLocaleString('en-GB',{maximumFractionDigits:6})+'%';
function requireCircuit(c){
 if(!c||!Object.hasOwn(wiring,c.wiring)||!Object.hasOwn(bleed,c.bleed)||!caps.includes(c.neckCap)||
   !caps.includes(c.bridgeCap)||c.wiring==='50s'&&c.bleed!=='none')throw Error('Choose the exact wiring, both tone values and the treble bleed.');
}
export async function diagram(c){
 requireCircuit(c);
 const [{makeCircuit,validateCircuit},{drawCircuit},{workshopGuide},{generatorURL,installationGuideURL}]=await Promise.all([
  import('../../wiring-generator/model.mjs'),import('../../wiring-generator/render.mjs'),
  import('../../wiring-generator/build-guide.mjs'),import('../../wiring-generator/session.mjs')]);
 const circuit=makeCircuit({guitar:'les-paul',wiring:c.wiring,neckCap:c.neckCap,bridgeCap:c.bridgeCap,bleed:c.bleed});
 if(!validateCircuit(circuit)||Object.keys(c).some(k=>circuit.state[k]!==c[k]))throw Error('No exact wiring diagram for this specification.');
 return {svg:drawCircuit(circuit,{exporting:true,mode:'build'}),guide:workshopGuide(circuit),
  generator:generatorURL(circuit.state),guideURL:installationGuideURL(circuit.state)};
}
const mark=(tag,text,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
function sheet(label,title,ref,order){
 const box=mark('div',null,'mw-sheet'),band=mark('div',null,'mw-band');
 band.append(mark('b','APPARITION  /  INSTRUMENTS'),mark('span',label));
 box.append(band,mark('h3',title),mark('div',[order&&'Order '+order,ref].filter(Boolean).join('   ·   '),'mw-ref'));
 return box;
}
function line(box,title,value){
 const row=mark('div',null,'mw-row');row.append(mark('span',title),mark('strong',value));box.append(row);
}
function end(box,text){
 box.append(mark('div',text,'mw-fine'),mark('div','APPARITIONINSTRUMENTS.CO.UK     /     WORKSHOP RECORD','mw-sign'));
 return box;
}
export function qcCard(p,record){
 const rows=p.members,n=rows.length;
 if(![1,2,4].includes(n)||rows.some(x=>!['pass','exception'].includes(x.qc))||
  n>1&&!(p.spread!=null&&p.limit!=null&&Number(p.spread)<=Number(p.limit)))throw Error('This evidence is ineligible for a QC card.');
 const name={1:'Single component',2:'Matched pair',4:'Matched quad'}[n];
 const box=sheet('Quality control',p.name,name+'   ·   '+tag(p.id),record?.order);
 const first=rows[0];
 if(first.nominal&&first.nominalUnit)line(box,'Nominal specification',first.nominal+' '+first.nominalUnit);
 if(n>1)line(box,'Full-set spread',pct(p.spread)+'   /   limit '+pct(p.limit));
 const labels=mark('div',null,'mw-labels');
 rows.forEach((x,i)=>{
  const bag='Bag '+(i+1).toString().padStart(2,'0')+'   /   '+tag(x.unit),value=x.entered+' '+x.symbol;
  line(box,bag,value);
  const decision=x.qc==='pass'?'Pass':'Accepted by exception';
  box.append(mark('div',day(x.measuredAt)+' · '+decision+' · Manufacturer ±'+pct(x.manufacturerTolerance)+' · Selection ±'+pct(x.selectionCriteria),'mw-meta'));
  const sticker=mark('div',null,'mw-sticker');
  sticker.append(mark('b',bag),mark('strong',value),mark('small',x.unit.toUpperCase()));
  labels.append(sticker);
 });
 end(box,(n>1?'Spread uses the difference between the highest and lowest readings divided by the lowest. ':'')+
  'Record '+(record?.id||p.id).toUpperCase());
 box.append(labels);return box;
}
function spec(box,c){
 line(box,'Tone capacitors','Neck '+c.neckCap+' µF  /  Bridge '+c.bridgeCap+' µF');
 line(box,'Treble bleed',bleed[c.bleed]);
}
export function harnessCard(r){
 if(r.pass!==true||Object.keys(tests).some(k=>r.checks[k]!=='pass'))throw Error('A complete passing test is required.');
 requireCircuit(r.circuit);
 const box=sheet('Test certificate','Les Paul  /  '+wiring[r.circuit.wiring]+' wiring',r.serial+'  ·  '+day(r.at),r.order);
 spec(box,r.circuit);line(box,'Instrument',r.instrument);
 box.append(mark('div','FINAL INSPECTION   /   08 OF 08 PASSED','mw-sign'));
 for(const label of Object.values(tests))line(box,label,'Pass');
 return end(box,'Tested at the bench before installation. Record '+r.id.toUpperCase());
}
export function buildSheets(c,graph,serial){
 const title='Les Paul  /  '+wiring[c.wiring]+' wiring';
 const map=sheet('Wiring diagram',title,serial),img=mark('img',null,'mw-map');
 img.alt=title+' · rear view';img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(graph.svg);
 spec(map,c);map.append(img);
 end(map,'View from the wiring side. The switch and jack show the complete circuit and may be existing guitar hardware. Pickup leads are shown by function. Check your pickup maker’s colour code.');
 const pages=[map];
 let guide,used=0;
 for(const group of graph.guide.groups){
  if(!guide||used+group.connections.length>15){
   guide=sheet('Installation guide',title,serial+'  ·  '+pages.length);pages.push(guide);used=0;
   guide.append(mark('div','Unplug the guitar and photograph the original connections. Identify pickup leads by function, insulate any series links and check clearance before fitting.','mw-fine'));
  }
  guide.append(mark('div',group.label,'mw-sign'));
  for(const x of group.connections){
   const row=mark('div',null,'mw-step');
   row.append(mark('b',x.fromLabel+'  →  '+x.toLabel),mark('div',x.method));guide.append(row);used++;
  }
 }
 for(const page of pages.slice(1))end(page,'Before plugging in, check ground continuity and inspect for shorts. Test each selector position, then sweep both volume and tone controls at low amplifier volume.');
 return pages;
}
