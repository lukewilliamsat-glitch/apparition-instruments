const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const local=file=>import(pathToFileURL(path.resolve('static',file)).href);
async function units(){
 const {createReference,configureInstrumentDimensions:edit,normaliseInstrument,matchingReference,instrumentCapabilities,selectorSelections}=await local('electronics/instrument/configuration.mjs');
 const {makeInstrumentCircuit}=await local('electronics/instrument/circuit.mjs');
 const {captureCircuitState,wiringHandoff,kitHandoff,readCircuitState}=await local('electronics/state/circuit-state.mjs');
 const {requirePublicPlatform}=await local('wiring-generator/public-platform.mjs');
 const {readGeneratorURL}=await local('wiring-generator/session.mjs');
 const {net,validateCircuit}=await local('wiring-generator/model.mjs');
 const {humbuckerCoilState}=await local('electronics/switching/coils.mjs');
 const {toneSplitModifier}=await local('electronics/switching/devices.mjs');
 const {compareChannels,positionResponse}=await local('circuit-forge/ii/channels.mjs');
 const {modelFor,sweep}=await local('circuit-forge/architect-830ca0e6a1bc7aa7/analysis.mjs');
 const {frequencyResponse,dbFloor}=await local('electronics/response/engine.mjs');
 const {forgeResponse}=await local('circuit-forge/response.mjs');
 const {selectorReport,inspectSelection}=await local('circuit-forge/workbench.mjs');
 const {forgeDiagram}=await local('circuit-forge/presentation.mjs');
 const {workshopGuide}=await local('wiring-generator/build-guide.mjs');
 const lp=createReference();lp.selector.selection=2;
 lp.pickups[1].assumption='high';
 const curves=compareChannels(lp);
 assert.equal(curves.samples.length,301);
 const sum=makeInstrumentCircuit(lp);
 assert.deepEqual(curves.samples,sweep(modelFor(sum)));
 for(const [ch,index] of [['neck',3],['bridge',1]]){
  const solo=structuredClone(lp);solo.selector.selection=index;
  assert.deepEqual(curves.channels[ch].samples,sweep(modelFor(makeInstrumentCircuit(solo))));
 }
 const muted=structuredClone(lp);muted.controls.find(p=>p.id==='neckVolume').position=0;
 const changed=compareChannels(muted);
 assert.ok(changed.samples.every(n=>n===dbFloor));
 assert.ok(changed.channels.neck.samples.every(n=>n===dbFloor));
 assert.deepEqual(changed.channels.bridge.samples,curves.channels.bridge.samples);
 assert.notDeepEqual(curves.channels.neck.samples,curves.channels.bridge.samples);
 for(const wiring of ['50s','60s','modern']){
  const down={...lp,wiring,switching:[toneSplitModifier('bridge')]};
  assert.deepEqual(compareChannels(down).samples,compareChannels({...lp,wiring}).samples);
  const up={...down,switching:[toneSplitModifier('bridge','up')]};
  const limited=compareChannels(up);
  assert.equal(limited.samples,undefined);assert.equal(limited.channels.bridge.samples,undefined);
  assert.ok(limited.channels.neck.samples);
 }
 const {instrumentFromLegacy}=await local('electronics/instrument/configuration.mjs');
 const {normaliseCircuitState}=await local('electronics/state/circuit-state.mjs');
 const old=normaliseCircuitState({responseAssumptions:{channels:{neck:{pickup:'single'}}}});
 const override=instrumentFromLegacy(old);
 assert.equal(override.pickups.find(p=>p.position==='neck').assumption,'single');
 assert.equal(compareChannels(override).samples.length,301);
 const invalid=edit(lp,{selector:'5-way-blade'});
 assert.equal(compareChannels(invalid).samples,undefined);
 let count=0;
 for(const [family,layouts] of [['tele',['SS','HS','SH','HH']],['strat',['SSS','HH','HSS','HSH']],['superstrat',['HH']]]){
  let i=edit(lp,{family});
  for(const layout of layouts){
   i=edit(i,{layout});
   const expected=family==='tele'?(layout==='SS'?'tele':'tele-'+layout.toLowerCase()):layout==='SSS'?'strat':layout.toLowerCase();
   assert.equal(i.reference,expected);assert.equal(matchingReference(i),expected);assert.equal(i.family,family);
   assert.equal(i.selector.family,layout.length===2?'3-way-blade':'5-way-blade');
   if(family==='tele')assert.equal(i.controlLayout,'1V1T');
   if(family==='strat'&&layout==='HH')assert.equal(i.controlLayout,'1V2T');
   i.pickups.forEach(p=>{p.assumption=p.type==='humbucker'?'high':'singleHigh';});
   for(const [n,selection] of selectorSelections(layout,i.selector.family).entries()){
    i.selector.selection=n+1;
    const c=makeInstrumentCircuit(i);
    assert.ok(instrumentCapabilities(i).canGenerateWiring);assert.ok(validateCircuit(c));
    assert.equal(c.state.guitar,expected);
    assert.deepEqual(selectorReport(c).channels.filter(p=>p.active).map(p=>p.label.toLowerCase()).sort(),[...selection].sort());
    assert.ok(forgeDiagram(c,{mode:'build'}).includes('<svg'));
    assert.ok(workshopGuide(c).parts.length>0);
    assert.equal(kitHandoff(c).url,null);
    const contact=net(c,'masterVolume.lug3'),sleeve=net(c,'jack.sleeve');
    for(const [index,p] of i.pickups.entries()){
     const id=p.position+'Pickup',isHB=layout.at(-1-index)==='H';
     assert.equal(contact.has(id+'.hot'),selection.includes(p.position));
     assert.equal(c.components.find(x=>x.id===id).type,isHB?'humbucker':'singlecoil');
     assert.ok(sleeve.has(id+'.ground'));assert.ok(!sleeve.has(id+'.hot'));
     if(isHB){
      assert.ok(sleeve.has(id+'.shield'));
      const physical=inspectSelection(c,{kind:'component',id}).physicalWiring;
      assert.deepEqual(physical.map(x=>x.role).sort(),['Coil ground','Hot','Series link','Shield']);
      assert.equal(humbuckerCoilState(c,id).mode,'full-series');
      assert.ok(net(c,id+'.linkA').has(id+'.linkB'));
     }
    }
    const link=new URL(wiringHandoff(c),'https://forge.test');
    const saved=readCircuitState(link.search).state,diagram=readGeneratorURL(link.search).state;
    assert.equal(requirePublicPlatform(diagram).guitar,expected);
    assert.deepEqual(saved.instrument,normaliseInstrument(i));
    assert.deepEqual(captureCircuitState(c).instrument,saved.instrument);
    const result=compareChannels(i);
    assert.ok(result.samples?.every(Number.isFinite),expected+' at '+(n+1)+' '+result.reason);
    assert.ok(Object.values(result.channels).every(x=>x.samples?.length===301));
    count++;
   }
  }
 }
 // Independent identity check for the blade solver. Two identical sources
 // in parallel have half the series R and L and twice the shunt C. Compare
 // every sample against the established single-source solver.
 let comparisons=0;
 for(const ref of ['tele','tele-hh','hh','prs-hh']){
  for(const bleed of ['none','cap','prs','duncan'])for(const position of [0,5.3,10]){
   const i=createReference(ref);i.selector.selection=2;
   const v=i.controls.find(p=>p.role==='volume');v.position=position;v.bleed=bleed;
   const result=positionResponse(i);
   i.selector.selection=1;
   const {state:s}=forgeResponse(makeInstrumentCircuit(i));
   const expected=frequencyResponse({...s,pickupR:s.pickupR/2,pickupL:s.pickupL/2,pickupC:2*s.pickupC});
   assert.ok(expected.every((p,j)=>Math.abs(p.current-result.samples[j])<1e-8));
   comparisons+=expected.length;
  }
 }
 const tele=edit(lp,{family:'tele'});tele.pickups[0].assumption='high';
 assert.throws(()=>normaliseInstrument(tele),/assumption/);
 console.log('PASS',count,'selector graphs across Strat & Tele, shield and series continuity, generated diagrams, independent curves, shared mute, split guards and',comparisons,'parallel response comparisons');
}

async function browser(){
 const {chromium}=require('playwright'),{setup,origin}=require('../forge2/kit-test.cjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 for(const width of [1560,390,320]){
  const c=await browser.newContext({viewport:{width,height:width>900?1120:855},reducedMotion:'reduce'});
  const errors=await setup(c),p=await c.newPage(),$=s=>p.locator(s);
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.stack));
  p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,220))});
  const view=label=>$('.forge-shell-views').getByRole('button',{name:label,exact:true}).click();
  const state=()=>JSON.parse(new URL(p.url()).searchParams.get('sf'));
  const curve=ch=>$('[data-channel="'+ch+'"] .sf-now').getAttribute('d');
  const input=key=>$('#sf-instrument [data-field="'+key+'"]');
  const capture=async(name,selector)=>{
   await p.evaluate(()=>document.fonts.ready);
   const options={path:'qa-signal/'+width+'-'+name+'.png',timeout:35000};
   if(selector)await $(selector).screenshot(options);else await p.screenshot(options);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'unexpected page overflow at '+name+' '+width);
  };
  try{
   await p.goto(origin+'/circuit-forge/');await $('#sf-instrument').waitFor();
   assert.equal(await $('#forge-reference').count(),0);
   await $('[data-position="2"]').click();
   const neck=await curve('neck'),bridge=await curve('bridge');
   assert.ok(neck?.length>2000&&bridge?.length>2000);
   assert.ok(await input('bridgePickup').evaluate(el=>el.innerText.includes('High output')&&el.innerText.includes('12 kΩ')));
   assert.ok(await input('neckPickup').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('[data-field=neckToneCap]').getBoundingClientRect().top));
   await input('bridgePickup').selectOption('high');
   await input('neckPickup').selectOption('low');
   assert.equal(state().instrument.pickups[1].assumption,'high');
   assert.notEqual(await curve('bridge'),bridge);assert.notEqual(await curve('neck'),neck);
   assert.ok(await $('.sf-channel[data-channel=bridge] .sf-mix').getAttribute('d'));
   assert.ok(await $('.sf-panels').evaluate(el=>el.children[0].getBoundingClientRect().right<=el.children[1].getBoundingClientRect().left));
   await $('.sf-probe input').fill('241');
   assert.match(await $('.sf-graph [data-balance]').innerText(),/Bridge [+-][0-9.]+ dB vs neck/);
   await capture('guitar','#sf-instrument');
   await capture('response','.sf-graph');
   await view('Signal Lab');
   await $('#forge-response-graph svg').waitFor();
   assert.ok(await $('#forge-response-controls').evaluate(el=>el.previousElementSibling.id==='forge-response-graph'&&el.getBoundingClientRect().top-el.previousElementSibling.getBoundingClientRect().bottom<4));
   assert.equal(await $('#forge-response-controls [data-mix-knob]:visible').count(),4);
   await $('[data-mix-knob=bridgeTone]').fill('4.3');
   await p.waitForFunction(()=>JSON.parse(new URL(location.href).searchParams.get('sf')).controlPositions.bridge.tone===4.3);
   await capture('lab-both','#forge-response-lab');
   await $('[data-lab-pickup=neck]').click();
   assert.equal(await $('#forge-response-volume').isVisible(),true);
   await $('#forge-response-volume').fill('6.1');
   await $('#forge-lab-bleed').selectOption('duncan');
   await $('#forge-lab-cap').selectOption('0.033');
   assert.equal(state().configuration.neckCap,'0.033');
   assert.equal(state().configuration.bridgeCap,'0.022');
   assert.equal(state().controlPositions.neck.volume,6.1);
   await $('#forge-response-graph').scrollIntoViewIfNeeded();
   await capture('lab');
   await capture('readout','#forge-response-lab');
   await view('Build / Parts');
   const rewire=$('#sf-rewire-link');
   assert.equal(new URL(await rewire.getAttribute('href'),origin).search,'');
   await $('#sf-include-design').check();
   const enquiry=new URL(await rewire.getAttribute('href'),origin);
   assert.equal(enquiry.pathname,'/services/');assert.equal(enquiry.hash,'#electronics');
   assert.equal(enquiry.searchParams.has('wp'),false);
   assert.equal(JSON.parse(enquiry.searchParams.get('ap')).electronics.instrument.pickups[0].assumption,'low');
   assert.equal(await rewire.getAttribute('target'),'_blank');
   if(width<900){await view('Guitar');await $('.sf-title').click();await $('.sf-switch select').selectOption('tele-hs');await $('[data-start]').click();await capture('tele','#sf-instrument');}
   if(width>900){
    await view('Circuit Lab');
    await $('#forge-family').selectOption('tele');assert.equal(state().instrument.reference,'tele');
    assert.equal(await $('#forge-reference').count(),0);
    for(const layout of ['HH','SH','HS']){
     await $('#forge-pickup-layout').selectOption(layout);
     assert.equal(state().configuration.guitar,'tele-'+layout.toLowerCase());
     assert.ok(await $('#forge-guided-build').getAttribute('href'));
     await $('#forge-diagram svg').first().waitFor();
     if(layout==='SH')await capture('tele-sh');
    }
    const link=new URL(await $('#forge-guided-build').getAttribute('href'),origin);
    await $('#forge-family').selectOption('strat');assert.equal(state().instrument.reference,'strat');
    await $('#forge-pickup-layout').selectOption('HH');
    assert.equal(state().instrument.reference,'hh');assert.equal(state().instrument.selector.family,'3-way-blade');
    await capture('strat-hh');
    await $('#forge-family').selectOption('custom');
    assert.ok(await $('#forge-reference').evaluate(el=>el.closest('label').previousElementSibling.querySelector('select').id==='forge-family'));
    await $('#forge-reference').selectOption('tele-sh');
    assert.equal(state().instrument.family,'custom');assert.equal(state().instrument.layout,'SH');
    await $('#forge-family').selectOption('sg');assert.equal(state().configuration.guitar,'sg');assert.equal(await $('#forge-reference').count(),0);
    await p.goto(link.href);
    await $('#generator-mount svg').first().waitFor();
    assert.equal(state().instrument.layout,'HS');assert.equal(state().instrument.family,'tele');
    await p.reload();await $('#generator-mount svg').first().waitFor();assert.equal(state().instrument.layout,'HS');
   }
   assert.deepEqual(errors,[]);
   console.log('PASS Signal Forge III desktop/mobile',width);
  }catch(error){
   process.exitCode=1;await p.screenshot({path:'qa-signal/'+width+'-failure.png'}).catch(()=>{});
   console.error(error,errors,await p.locator('#forge-status,#generator-status').allTextContents());
  }finally{await c.close();}
 }
 await browser.close();
}
(async()=>{await units();if(!process.argv.includes('--unit'))await browser();})().catch(err=>{console.error(err);process.exitCode=1;});
