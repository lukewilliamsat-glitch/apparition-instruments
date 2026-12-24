import {trebleBleed} from '../electronics/networks/treble-bleed.mjs?build=sentinel77a-c1';
import {fiveWayAssignments,fiveWayThrow} from '../electronics/instrument/control-assignments.mjs?build=sentinel77a-c1';
export const layoutInfo={
 'prs-se':{label:'PRS SE CUSTOM 24-STYLE · 3-WAY',positions:{'1':'1 · Bridge','2':'2 · Both','3':'3 · Neck'},description:'SE Custom 24-style · HH · master volume and tone · 3-way blade · optional shared tone push/pull full coil split; functional terminals, verify hardware pinout'},
 hsh:{label:'HSH · FULL HUMBUCKERS',positions:{'1':'1 · Bridge humbucker','2':'2 · Bridge + middle','3':'3 · Middle','4':'4 · Middle + neck','5':'5 · Neck humbucker'},description:'HSH · full-series neck and bridge · conventional 5-way blade · 1V2T or master tone · no automatic split'},
 hh:{label:'HH · MASTER CONTROLS',positions:{'1':'1 · Bridge','2':'2 · Both','3':'3 · Neck'},description:'Generic HH · master volume and tone · conventional 3-way blade · 1V1T or independent neck/bridge tones · full humbuckers'},
 hss:{label:'HSS SUPERSTRAT',positions:{'1':'1 · Full bridge humbucker','2':'2 · Full bridge humbucker + middle','3':'3 · Middle','4':'4 · Middle + neck','5':'5 · Neck'},description:'HSS · four-conductor bridge humbucker · 5-way blade · master volume · 1V2T or master tone · optional manual split'},
 'les-paul':{label:'Les Paul',positions:{neck:'Neck',both:'Both',bridge:'Bridge'},description:'HH · 2 volume + 2 tone · 500kΩ audio · 3-way toggle'},
 sg:{label:'SG',positions:{neck:'Neck',both:'Both',bridge:'Bridge'},description:'HH · 2 volume + 2 tone · 500kΩ audio · 3-way toggle'},
 strat:{label:'STRATOCASTER',positions:{'1':'1 · Bridge','2':'2 · Bridge + middle','3':'3 · Middle','4':'4 · Middle + neck','5':'5 · Neck'},description:'Classic SSS · 250kΩ audio · master volume · neck and middle tones · bridge without tone · shared 0.047µF cap'},
 ...Object.fromEntries(['HS','SH','HH'].map(layout=>['tele-'+layout.toLowerCase(),{
  label:'TELECASTER · '+layout,positions:{1:'1 · Bridge',2:'2 · Both',3:'3 · Neck'},
  description:layout+' · '+(layout[0]==='H'?'bridge humbucker':'bridge single coil')+' / '+(layout[1]==='H'?'neck humbucker':'neck single coil')+' · master volume and tone · 3-way blade'
 }])),
 tele:{label:'TELECASTER',positions:{'1':'1 · Bridge','2':'2 · Both','3':'3 · Neck'},description:'Standard SS · 250kΩ audio · master volume and tone · 3-way blade · 0.047µF tone cap'},
 prs:{label:'PRS CUSTOM 24 STYLE',positions:{'1':'1 · Bridge humbucker','2':'2 · Bridge humbucker + neck single coil','3':'3 · Both humbuckers','4':'4 · Both single coils','5':'5 · Neck humbucker'},description:'HH · 500kΩ audio · master volume and tone · 4-pole superswitch conversion. Not a PRS factory switch pinout.'}
};
export function extraCircuit(state,types){
 const teleVariant=['tele-hs','tele-sh','tele-hh'].includes(state.guitar);
 const teleHB=ch=>teleVariant&&state.guitar.at(ch==='neck'?-1:-2)==='h';
 const hhTwoTone=state.guitar==='hh'&&state.controlLayout==='1V2T';
 const components=[],connections=[],contacts=[],isStrat=['strat','hss','hsh'].includes(state.guitar),isHSS=state.guitar==='hss',twoTone=isStrat&&state.controlLayout!=='1V1T'||hhTwoTone,isPRS=state.guitar==='prs';
 const add=(id,type,label,x,y,extra={})=>components.push({id,type,label,x,y,terminals:types[type],...extra});
 const wire=(id,from,to,category='signal',route=[],extra={})=>connections.push({id,from,to,category,route,...extra});
 const names=isStrat?['neck','middle','bridge']:['neck','bridge'];
 for(const [i,ch] of names.entries()){
  const y=160+i*(isStrat?265:430);const humbucker=isPRS||teleHB(ch)||['prs-se','hh'].includes(state.guitar)||state.guitar==='hsh'&&ch!=='middle'||isHSS&&ch==='bridge';add(ch+'Pickup',humbucker?'humbucker':'singlecoil',ch.toUpperCase()+(isHSS||teleVariant?(humbucker?' HUMBUCKER':' SINGLE COIL'):' PICKUP'),55,y,{value:humbucker?(isHSS?'4-conductor · full-series humbucker':'4-conductor humbucker'):'Passive single coil',channel:ch,...isHSS&&humbucker?{coilMode:'full-series'}:{}});
 }
 add('selector',isPRS?'superswitch':'blade',isPRS?'4-POLE SUPERSWITCH':isStrat?'5-WAY BLADE':'3-WAY BLADE',580,200,{value:'Functional pole labels · verify terminal identity',position:state.position,...isHSS?{displaySelectorPosition:true}:{}});
 add('masterVolume','pot','MASTER VOLUME',940,480,{value:(isPRS||teleVariant||['prs-se','hh','hsh'].includes(state.guitar)||isHSS?'500':'250')+'kΩ Audio',role:'volume'});
 add('neckTone','pot',twoTone?'NECK TONE':'MASTER TONE',670,850,{value:(isPRS||teleVariant||['prs-se','hh','hsh'].includes(state.guitar)||isHSS?'500':'250')+'kΩ Audio',role:'tone'});
 if(twoTone)add(hhTwoTone?'bridgeTone':'middleTone','pot',hhTwoTone?'BRIDGE TONE':isHSS||state.guitar==='hsh'?'MIDDLE / BRIDGE TONE':'MIDDLE TONE',940,850,{value:(isHSS||state.guitar==='hsh'||hhTwoTone?'500':'250')+'kΩ Audio',role:'tone'});
 add('toneCap','capacitor',hhTwoTone?'NECK TONE CAP':'TONE CAP',420,hhTwoTone?910:1020,{value:state.neckCap+'µF'});
 if(hhTwoTone)add('bridgeCap','capacitor','BRIDGE TONE CAP',420,1030,{value:state.bridgeCap+'µF',channel:'bridge'});
 add('jack','jack','MONO OUTPUT JACK',1135,1030,{value:'Tip / sleeve'});
 add('bridgeGround','ground','BRIDGE / STRINGS',200,1150,{value:'Bridge / string ground'});
 if(state.shielding==='yes')add('shielding','ground','CAVITY SHIELD',500,1150,{value:'Shielding, if fitted'});
 const controlAssignments=isStrat?fiveWayAssignments(state.guitar==='hsh'?'HSH':isHSS?'HSS':'SSS',twoTone?'1V2T':'1V1T'):null;
 if(controlAssignments)for(const part of components){const targets=controlAssignments[part.id==='neckTone'&&!twoTone?'masterTone':part.id];if(targets)part.assignments=[...targets];}
 const pos=Number(state.position);
 if(isPRS){
  // Four independent SP5T poles. Joining the coils stays external; C/D selectively shunt a coil.
  for(const pole of ['A','B','C','D'])contacts.push(['selector.'+pole+'C','selector.'+pole+pos]);
  wire('neckSelect','neckPickup.hot','selector.AC','signal',[[290,190],[290,200]]);
  wire('bridgeSelect','bridgePickup.hot','selector.BC','signal',[[310,620],[310,340]]);
  for(const [ch,pole,ys] of [['neck','C',212],['bridge','D',642]]){
   wire(ch+'Series',ch+'Pickup.linkA',ch+'Pickup.linkB','switching',[[248,ys],[248,ys+22]]);
   wire(ch+'Split',ch+'Pickup.linkA','selector.'+pole+'C','switching',[[330,ys],[330,pole==='C'?480:620]]);
  }
  for(const [pole,positions] of [['A',[2,3,4,5]],['B',[1,2,3,4]]])for(const n of positions)wire(pole+'Output'+n,'selector.'+pole+n,'masterVolume.lug3','signal',[[820,200+(pole==='B'?140:0)],[820,700],[898,700]]);
  for(const n of [2,4])wire('neckSplit'+n,'selector.C'+n,'masterVolume.case','switching',[[840,480],[840,562]]);
  wire('bridgeSplit4','selector.D4','bridgePickup.hot','switching',[[800,620],[800,750],[310,750],[310,620]]);
 }else if(isStrat){
  const throws={1:[1],2:[1,2],3:[2],4:[2,3],5:[3]}[pos];for(const pole of ['A','B'])for(const n of throws)contacts.push(['selector.'+pole+'C','selector.'+pole+n]);
  for(const [i,ch] of names.entries())wire(ch+'Select',ch+'Pickup.hot','selector.A'+(3-i),'signal',[[300+i*20,160+i*265+30],[300+i*20,300],[580+(3-i)*42,300]]);
  wire('selectorOut','selector.AC','masterVolume.lug3','signal',[[500,200],[500,700],[898,700]]);
  if(twoTone){
  wire('toneCommon','selector.AC','selector.BC','tone',[[500,200],[500,400]]);
  for(const id of ['neckTone','middleTone'])for(const target of controlAssignments[id]){const n=fiveWayThrow[target],lane=target==='neck'?760:target==='middle'?780:800,toneX=id==='neckTone'?712:982,bottom=id==='neckTone'?1035:1070;wire(target+'ToneSelect','selector.B'+n,id+'.lug1','tone',[[lane,400],[lane,bottom],[toneX,bottom]]);}
  }
 }else{
  for(const pole of ['A','B'])contacts.push(['selector.'+pole+'C','selector.'+pole+pos]);
  wire('neckSelect','neckPickup.hot','selector.AC','signal',[[300,190],[300,200]]);
  wire('bridgeSelect','bridgePickup.hot','selector.BC','signal',[[320,620],[320,400]]);
  for(const [pole,positions] of [['A',[2,3]],['B',[1,2]]])for(const n of positions)wire(pole+'Out'+n,'selector.'+pole+n,'masterVolume.lug3','signal',[[800,200+(pole==='B'?200:0)],[800,700],[898,700]]);
 }
 for(const [i,ch] of names.entries()){
  const y=160+i*(isStrat?265:430);
  wire(ch+'Ground',ch+'Pickup.ground','masterVolume.case','ground',[[270,y+96],[270,800],[1010,800],[1010,562]]);
  if(teleHB(ch)||(isHSS&&ch==='bridge')||['prs-se','hh'].includes(state.guitar)||state.guitar==='hsh'&&ch!=='middle')wire(ch+'Series',ch+'Pickup.linkA',ch+'Pickup.linkB','switching',[[277,y+162],[277,y+184]],{insulate:true});
  if(teleHB(ch)||isPRS||['prs-se','hh'].includes(state.guitar)||state.guitar==='hsh'&&ch!=='middle'||isHSS&&ch==='bridge')wire(ch+'Shield',ch+'Pickup.shield','masterVolume.case','ground',[[258,y+118],[258,815],[1025,815],[1025,562]]);
 }
 wire('volumeGround','masterVolume.lug1','masterVolume.case','ground',[[1035,622],[1035,562]]);
 wire('potCases','masterVolume.case','neckTone.case','ground',[[1060,562],[1060,1120],[740,1120],[740,932]]);
 if(hhTwoTone){
  wire('toneCases','neckTone.case','bridgeTone.case','ground',[[740,932],[740,1100],[1030,1100],[1030,932]]);
  for(const [ch,cap,tone] of [['neck','toneCap','neckTone'],['bridge','bridgeCap','bridgeTone']]){
   wire(ch+'ToneFeed',ch+'Pickup.hot',cap+'.a','tone');
   wire(ch+'ToneCap',cap+'.b',tone+'.lug2','tone');
   wire(ch+'ToneGround',tone+'.lug1',tone+'.case','ground');
  }
 }else if(twoTone){
  wire('toneCases','neckTone.case','middleTone.case','ground',[[740,932],[740,1100],[1030,1100],[1030,932]]);
  wire('neckToneCap','neckTone.lug2','toneCap.a','tone',[[670,1060],[330,1060],[330,1020]]);
  wire('middleToneCap','middleTone.lug2','toneCap.a','tone',[[940,1040],[350,1040],[350,1020]]);
  wire('capGround','toneCap.b','neckTone.case','ground',[[520,1020],[520,932]]);
 }else{
  wire('toneFeed','masterVolume.lug3','toneCap.a','tone',[[865,622],[865,780],[350,780],[350,1020]]);
  wire('toneCapOut','toneCap.b','neckTone.lug2','tone',[[600,1020],[600,1050],[670,1050]]);
  wire('toneGround','neckTone.lug1','neckTone.case','ground',[[750,992],[750,932]]);
 }
 wire('jackSignal','masterVolume.lug2','jack.tip','signal',[[940,725],[1240,725],[1240,1050]]);
 wire('jackGround','masterVolume.case','jack.sleeve','ground',[[1080,562],[1080,1085]]);
 wire('switchGround','selector.ground','masterVolume.case','ground',[[1120,140],[1120,562]]);
 wire('bridgeEarth','bridgeGround.ground','neckTone.case','ground',[[200,1120],[540,1120],[540,932]]);
 if(state.shielding==='yes')wire('shieldEarth','shielding.ground','neckTone.case','ground',[[560,1150],[560,932]]);
 if(state.bleed!=='none'){
  add('masterBleedCap','capacitor','TREBLE BLEED',940,360,{value:trebleBleed(state.bleed).capacitor});
  wire('bleedIn','masterVolume.lug3','masterBleedCap.a','tone',[[865,622],[865,360]],{network:'auxiliary'});
  wire('bleedOut','masterBleedCap.b','masterVolume.lug2','tone',[[1040,360],[1040,660],[940,660]],{network:'auxiliary'});
  if(state.bleed==='duncan'){
   add('masterBleedResistor','resistor','BLEED RESISTOR',940,285,{value:trebleBleed(state.bleed).resistor});
   wire('bleedRIn','masterBleedCap.a','masterBleedResistor.a','tone',[[875,360],[875,285]],{network:'auxiliary'});
   wire('bleedROut','masterBleedCap.b','masterBleedResistor.b','tone',[[1010,360],[1010,285]],{network:'auxiliary'});
  }
 }
 // Preserve conductor roles on the blade layouts for guided terminations
 // and manufacturer colour lookup. A series splice is a separate local join.
 for(const pickup of components.filter(p=>p.type==='humbucker')){
  for(const lead of ['hot','ground','shield']){
   const w=connections.find(w=>w.from===pickup.id+'.'+lead);
   if(w)w.conductor=lead;
  }
 }
 return {state,components,connections,contacts,...isHSS?{controlAssignments}:{}};
}
// Versioned circuit identities keep a guitar family distinct from an actual supported wiring arrangement.
export const circuitFamilies={
 'les-paul':{variants:{'dependent-2v2t':{supported:true}},future:['coil-split','partial-split','phase','series-parallel']},
 sg:{variants:{'dependent-2v2t':{supported:true}},future:['coil-split','partial-split']},
 prs:{variants:{'custom24-fiveway-superswitch-conversion':{supported:true,reference:'2021–2025 pickup combination table, functional 4-pole conversion'},'custom24-threeway-pushpull':{supported:true,architecture:'prs-se',reference:'PRS SE V PP BLADE 2021 WEB, three-way blade and shared tone push/pull'},'custom24-partial-split':{supported:false}}},
 strat:{variants:{'classic-sss-neck-middle-tone':{supported:true},'hh-threeway':{supported:true},'hss-fiveway':{supported:true},'hsh-fiveway':{supported:true}},future:['master-tone','neck-bridge-tone','blender','series']},
 tele:{variants:{'standard-ss-threeway':{supported:true},'hs-threeway':{supported:true},'sh-threeway':{supported:true},'hh-threeway':{supported:true}},future:['fourway-series','nashville','pushpull']}
};
