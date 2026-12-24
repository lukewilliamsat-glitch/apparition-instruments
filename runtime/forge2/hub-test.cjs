// Run from the release root. --unit needs Node alone. The full run uses the
// same isolated Playwright server as Kit, with no production requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const load = relative => import(pathToFileURL(path.resolve('static',relative)).href);
const out = path.resolve('qa-hub');

async function unit() {
  const {experiment,plate} = await load('luthier-hub/bench.mjs');
  const {normaliseGuideQuery:normalise} = await load('luthier-hub/hub.mjs');
  const {readCircuitState} = await load('electronics/state/circuit-state.mjs');
  const {responseAt,magnitudeDB} = await load('electronics/response/engine.mjs');
  const {defaults} = await load('electronics/response/circuits.mjs');
  let count = 0;
  for (const [wiring,terminals] of Object.entries({modern:[3,2,1],'50s':[2,1,2],'60s':[3,1,2]}))
  for (const pot of [250,300,500,1000])
  for (const cap of ['0.010','0.015','0.022','0.033','0.047'])
  for (const bleed of ['none','prs','cap','duncan']) {
    const exp = experiment({wiring,pot,cap,bleed,volume:6,tone:4});
    const {feed,input,ground,bypass,resistor,nf} = exp.diagram;
    assert.deepEqual([feed,input,ground],terminals);
    assert.equal(nf,Number(cap)*1000);
    assert.equal(Boolean(bypass),bleed!=='none');
    assert.equal(Boolean(resistor),bleed==='duncan');
    assert.equal(plate(exp.diagram).includes('BLEED'),!!bypass);
    const u = new URL(exp.href,'https://forge.test/');
    assert.equal(u.pathname,'/circuit-forge/');
    assert.equal(u.searchParams.get('mode'),'guitar');
    const {configuration:c,controlPositions:p,responseAssumptions:a} = readCircuitState(u.search).state;
    assert.deepEqual([c.position,c.wiring,c.neckCap,c.bleed],['neck',wiring,cap,bleed]);
    assert.deepEqual([a.channels.neck.volumePot,a.channels.neck.tonePot,p.neck.volume,p.neck.tone],[pot,500,6,4]);
    if (wiring!=='50s') {
      const state = {...defaults,volume:6,tonePosition:4,volumePot:pot,toneCap:nf,
        type:bleed==='none'?'none':bleed==='duncan'?'duncan':'capacitor',bleedC:bleed==='prs'?.18:1};
      const value = magnitudeDB(responseAt(state,4000));
      assert.ok(exp.measurement.includes(value.toFixed(1)+' dB relative'),exp.measurement);
    } else {
      assert.match(exp.measurement,/dB relative/);
      const modern = experiment({wiring:'modern',pot,cap,bleed,volume:6,tone:4});
      assert.notEqual(modern.measurement,exp.measurement);
    }
    count++;
  }
  assert.match(experiment({volume:0}).measurement,/zero/);
  assert.throws(()=>experiment({cap:'0.100'}));
  assert.throws(()=>experiment({volume:11}));
  for (const query of ['22nF','.022','22000 pF','0.022µF','0.022 μF']) assert.equal(normalise(query),'0.022');
  for (const query of ['500 kΩ','500k','500 kohms']) assert.equal(normalise(query),'500k');
  assert.equal(normalise('50’s wiring'),'50s wiring');
  console.log('Hub ·',count,'configurations, terminals, voltage model, Forge round trips, limits and units passed.');
}

async function check(browser,width) {
  const {origin,setup} = require('./kit-test.cjs');
  const context = await browser.newContext({viewport:{width,height:960},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const errors = await setup(context);
    const p = await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(7500);
    const $ = s => p.locator(s);
    const visit = url => p.goto(new URL(url,origin).href);
    const shot = async (selector,name) => {
      // Keep the whole section onscreen. An offscreen Chromium capture can
      // include the fixed skip link normally positioned above the viewport.
      const viewport = p.viewportSize();
      const height = Math.ceil((await $(selector).boundingBox()).height);
      await p.setViewportSize({width,height:height+320});
      try {
        await $(selector).evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}));
        await $(selector).screenshot({path:path.join(out,name+'-'+width+'.png'),animations:'disabled'});
      } finally {await p.setViewportSize(viewport);}
    };
    const fits = async () => {
      const overflow = await p.evaluate(()=>[...document.querySelectorAll('#tone-bench,#tone-bench .tb-console,#tone-bench .tb-plate,.hub-shortcuts,.hub-search')]
        .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className));
      assert.deepEqual(overflow,[]);
    };
    await visit('/luthier-hub/modern-vs-50s-les-paul-wiring/');
    const guide = $('a[href*="study=50s#tone-bench"]');
    await guide.click();
    await $('#tb-lesson').waitFor();
    assert.match(await $('#tb-trace').innerText(),/Volume 2 → 22 nF → Tone 1/);
    assert.match(await $('#tb-measure').innerText(),/Model at 4 kHz/);
    await fits();
    await shot('#tone-bench','wiring');
    const active = ()=>$('input[name=tb-style]:checked');
    await active().focus();
    await p.keyboard.press('ArrowRight');
    assert.match(await $('#tb-trace').innerText(),/Volume 3 → 22 nF → Tone 1/);
    await p.keyboard.press('ArrowRight');
    assert.equal(await active().inputValue(),'modern');
    await $('#tb-pot').selectOption('250');
    await $('#tb-cap').selectOption('0.047');
    await $('#tb-bleed').selectOption('duncan');
    await $('#tb-volume').press('ArrowLeft');
    await $('#tb-tone').press('ArrowLeft');
    assert.match(await $('#tb-measure').innerText(),/4 kHz.+without bleed/);
    assert.ok((await $('#tb-drawing svg').getAttribute('aria-label')).includes('150kΩ'));
    await shot('#tone-bench','bleed');
    const link = await $('#tb-forge').getAttribute('href');
    const url = new URL(link,origin);
    const state = JSON.parse(url.searchParams.get('sf'));
    assert.equal(url.searchParams.get('mode'),'guitar');
    assert.deepEqual(state.controlPositions.neck,{volume:6.9,tone:9.9});
    assert.deepEqual([state.configuration.wiring,state.configuration.neckCap,state.configuration.bleed,
      state.responseAssumptions.channels.neck.volumePot],['modern','0.047','duncan',250]);
    await $('#tb-reading summary').click();
    await fits();
    assert.match(await $('#tb-find-pot').getAttribute('href'),/kohm=250$/);
    assert.match(await $('#tb-find-cap').getAttribute('href'),/nf=47$/);
    assert.match(await $('#tb-find-bleed').getAttribute('href'),/network=duncan$/);
    await $('#tb-reset').click();
    assert.equal(await active().inputValue(),'50s');
    assert.equal(await $('#tb-find-bleed').isVisible(),false);
    await $('#hub-search').fill('22 nF');
    await $('#hub-topic').selectOption('capacitors');
    const rows = $('#hub-results [data-search]:visible');
    assert.ok(await rows.count()>0);
    assert.ok((await rows.allTextContents()).some(t=>t.includes('0.022')));
    const count = await rows.count();
    const permalink = await $('#hub-permalink').getAttribute('href');
    await visit(permalink);
    assert.equal(await rows.count(),count);
    await $('#hub-search').fill('no matches here');
    assert.ok(await $('#hub-empty').isVisible());
    await $('#hub-reset').click();
    assert.equal(await rows.count(),await $('#hub-results [data-search]').count());
    assert.ok(await rows.count()>=34);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await visit('/luthier-hub/#signal-tone');
    await $('#signal-tone').waitFor();
    assert.ok(await $('#signal-pickup').isHidden());
    await visit(link);
    await $('#forge-import-note').waitFor({state:'attached'});
    assert.match(await $('#forge-import-note').textContent(),/imported/i);
    assert.deepEqual(errors,[]);
    console.log('Hub ·',width,'guide, controls, parts, search, deep links and Forge import passed.');
  } finally {await context.close();}
}

(async()=>{
  await unit();
  if(process.argv.includes('--unit')) return;
  const {chromium} = require('playwright');
  fs.mkdirSync(out,{recursive:true});
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try {
    for(const width of [1440,390,320]) await check(browser,width);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
