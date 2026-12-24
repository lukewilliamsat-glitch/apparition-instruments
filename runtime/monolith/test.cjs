// Exercise the candidate built from the sealed parent. Intercept every request,
// even during the actual Signal Lab navigation. No live API or customer writes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve('static');
const origin = 'https://monolith.test';
const scene = '/assets/bleed115d/scene.bundle.mjs';
const webGL = {timeout:90000}; // SwiftShader may need several seconds per draw.

function localFile(url) {
  const route = decodeURIComponent(url.pathname);
  const file = path.resolve(root, '.' + route + (route.endsWith('/') ? 'index.html' : ''));
  return file.startsWith(root + path.sep) && fs.statSync(file, {throwIfNoEntry:false})?.isFile() ? file : null;
}

async function fits(page) {
  const { content, viewport } = await page.evaluate(async () => {
    await document.fonts.ready;
    return {content:document.documentElement.scrollWidth, viewport:innerWidth};
  });
  assert(content <= viewport + 1, 'Content width ' + content + ' exceeds viewport ' + viewport);
}

const shots = path.resolve('review','desktop');
fs.mkdirSync(shots,{recursive:true});

async function intro(page) {
  const opening = page.locator('#mn-intro');
  assert.equal(await page.locator('h1').count(),1);
  await opening.locator('h1').waitFor();
  await opening.locator('img.mn-cutaway').waitFor();
  await opening.locator('img.mn-cutaway').evaluate(image => image.decode());
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#mn-intro img.mn-cutaway')).opacity)>0);
  assert(await opening.locator('img.mn-cutaway').evaluate(image => {
    const box = image.getBoundingClientRect();
    return image.naturalWidth > 0 && box.height > 0 && box.width > 0
      && box.top < innerHeight && box.bottom > 0 && Number(getComputedStyle(image).opacity) > 0;
  }),'Cutaway missing from the opening viewport');
  for (const href of ['/wiring-kits/','/components/','#ph-home','#signal-forge']) {
    await opening.locator('a[href="'+href+'"]').first().waitFor();
  }
  assert(await opening.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('#ph-home')) & Node.DOCUMENT_POSITION_FOLLOWING)));
}

async function violinist(page) {
  const artwork=page.locator('#luthier-hub .mn-engraving');
  await artwork.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  await artwork.waitFor();
  const actual=await artwork.evaluate(async img => {
    await img.decode();
    const style = getComputedStyle(img);
    return {source:new URL(img.currentSrc).pathname,filter:style.filter,blend:style.mixBlendMode,opacity:style.opacity};
  });
  assert(['/visual/ascension/635481eafa5da29d/the-violinist.webp','/assets/the-violinist.png'].includes(actual.source),'Unexpected violinist artwork');
  assert.equal(actual.filter,'none');
  assert.equal(actual.blend,'normal');
  assert.equal(Number(actual.opacity),1);
}

async function navigation(page, mobile) {
  if (mobile) {
    const menu = page.locator('.menu-button');
    await menu.click();
    await page.locator('#mobile-nav a[href="/wiring-kits/"]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#mobile-nav').waitFor({state:'hidden'});
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  } else {
    const menu = page.locator('.site-header .nav-components');
    await menu.locator('summary').press('ArrowDown');
    await menu.locator('a[href="/components/"]').waitFor();
    await page.keyboard.press('Escape');
    assert(!await menu.evaluate(el => el.open), 'Components disclosure should close');
  }
}

// Use the actual scroll path. The renderer eases towards the requested pose,
// so sample the frame it drew rather than the scroll event or a fixed delay.
async function poseAt(page, progress, phase) {
  await page.evaluate(p => {
    const home = document.querySelector('#ph-home');
    const header = document.querySelector('.site-header').getBoundingClientRect().height;
    const start = scrollY + home.getBoundingClientRect().top - header;
    const distance = home.offsetHeight - home.querySelector('.mn-grid').offsetHeight;
    if (distance <= 0) throw Error('Missing harness scroll path');
    scrollTo({top:start + p * distance, behavior:'instant'});
  }, progress);
  await page.waitForFunction(p => {
    const data = document.querySelector('#mn-canvas').dataset;
    return Number(data.frame) > 0 && Math.abs(Number(data.progress) - p) < .02;
  }, progress, webGL);
  const data = await page.locator('#mn-canvas').evaluate(el => ({...el.dataset}));
  assert.equal(data.capacitorPhase, phase);
  assert.equal(data.renderer, 'three-webgl');
  assert(Number(data.meshes) > 0, 'No triangles drawn at ' + progress);
  assert.equal(data.parts, '6');
  assert.equal(data.ctsStamps, '4');
  assert.equal(data.leadPairs, 'true');
  assert.equal(data.capacitorsComplete, 'true');
  const pose = JSON.parse(data.pose);
  assert.equal(pose.length, 6);
  assert(pose.every(point => point.length === 3 && point.every(Number.isFinite)));
  console.log('PHANTASM', data.progress, phase, data.frame);
  // Save actual WebGL frames from this pass only. No second GPU replay.
  const key = {0:'opening',0.5:'forming',1:'installed'}[progress];
  if (key && !fs.existsSync(path.join(shots,'gl-'+key+'.jpg')))
    await page.screenshot({path:path.join(shots,'gl-'+key+'.jpg'),type:'jpeg',quality:92,timeout:webGL.timeout});
  return pose;
}

async function harness(page, requested) {
  assert(await page.locator('#ph-home').evaluate(el=>{
    const viewport=el.querySelector('.mn-grid');
    return Math.abs(el.offsetHeight-innerHeight*3.35)<2 && getComputedStyle(viewport).position==='sticky';
  }),'PHANTASM travel or pinning changed');
  const opening = await poseAt(page, 0, 'standalone');
  for (const url of [scene+'?v=119','/assets/phantasm-home109/sv-001.glb','/assets/phantasm-home109/sv-002.glb']) {
    assert(requested.has(url), 'Missing PHANTASM asset ' + url);
  }
  await poseAt(page, .28, 'standalone');
  const parts = page.locator('#ph-home[data-chapter="1"] .mn-parts');
  for (const [part, target] of [['pot','pot'],['cap','715'],['full','full']]) {
    const button = parts.locator('[data-part="' + part + '"]');
    await button.click(webGL);
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(target => {
      const data = document.querySelector('#mn-canvas').dataset;
      return !data.reframing && data.inspection === target && (target === 'full' ? Number(data.inspectionWeight) < .1 : Number(data.inspectionWeight) > .5);
    }, target, {timeout:90000});
  }
  const forming = await poseAt(page, .5, 'forming');
  const installed = await poseAt(page, 1, 'installed');
  assert.notDeepEqual(opening, forming, 'Parts did not move into assembly');
  assert.notDeepEqual(forming, installed, 'Capacitors did not move into place');
  assert.deepEqual(await poseAt(page, 0, 'standalone'), opening, 'Scrolling back should restore all six parts');
}

async function staticModel(page) {
  await page.locator('#mn-poster').waitFor();
  assert(await page.locator('#mn-poster').evaluate(async el => {
    await el.decode();
    return el.naturalWidth > 0 && Number(getComputedStyle(el).opacity) > 0;
  }), 'The static model should be visible');
}

async function models(page) {
  const hero = page.locator('#ph-home');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#mn-canvas');
    return canvas.width && canvas.height && Number(getComputedStyle(canvas).opacity) > 0;
  });
  const current = hero.locator('[data-name]');
  const title = await current.innerText();
  await hero.locator('[data-next]').click();
  await page.waitForFunction(initial => document.querySelector('#ph-home [data-name]').innerText !== initial, title);
  await hero.locator('[data-prev]').click();
  await page.waitForFunction(initial => document.querySelector('#ph-home [data-name]').innerText === initial, title);
  await page.locator('#mn-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await hero.locator('[data-reset]').waitFor();
  await hero.locator('[data-reset]').click();
  await hero.locator('[data-reset]').waitFor({state:'hidden'});
  await page.locator('#ph-motion').click();
  await page.locator('#ph-home[data-state="paused"]').waitFor();
  await staticModel(page);
  await page.locator('#ph-motion').click();
  await page.locator('#ph-home[data-state="ready"]').waitFor(webGL);
}

async function response(page, navigate, reduced) {
  const studio = page.locator('#signal-forge');
  const part = key => studio.locator('[data-'+key+']');
  await studio.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.locator('#signal-forge[data-response=ready][data-view=trace]').waitFor();
  const svg = part('diagram').locator('svg').first();
  await svg.waitFor();
  assert.equal(await svg.getAttribute('data-circuit-state'),'les-paul:modern:neck');
  for (const wire of ['neckHot','neckOutput','toggleJoin','jackSignal']) {
    await svg.locator('[data-wire="'+wire+'"].hot .wire-line').waitFor();
  }
  assert.equal(await svg.locator('[data-terminal="neckVolume.lug2"]').count(),1);
  const motion = part('motion');
  const travel = svg.locator('.sf-travel').first();
  if (reduced) {
    assert(!await motion.isVisible(),'Trace should respect reduced motion');
    assert(!await travel.isVisible(),'Reduced motion must disable flow');
  } else {
    await travel.waitFor();
    assert(await travel.evaluate(el=>getComputedStyle(el).animationName!=='none'),'Signal trace is not animated');
    await motion.click();
    assert.equal(await motion.getAttribute('aria-pressed'),'true');
    await travel.waitFor({state:'hidden'});
    await motion.click();
    assert.equal(await motion.getAttribute('aria-pressed'),'false');
    await travel.waitFor();
  }
  await fits(page);

  async function view(key) {
    const control = part('forge-view="'+key+'"');
    await control.click();
    await page.locator('#signal-forge[data-view="'+key+'"]').waitFor();
    assert.equal(await control.getAttribute('aria-pressed'),'true');
    await fits(page);
  }
  async function waitForSettings(volume,tone,bleed) {
    await page.waitForFunction(([v,t,b])=>{
      const link=document.querySelector('#signal-forge [data-lab]');
      const state=JSON.parse(new URL(link.href).searchParams.get('sf'));
      return state?.configuration?.bleed===b && state?.controlPositions?.neck?.volume===v
        && state?.controlPositions?.neck?.tone===t;
    },[volume,tone,bleed]);
  }
  async function curves(equal) {
    await page.waitForFunction(expectEqual=>{
      const graph=document.querySelector('#signal-forge [data-plot] svg');
      const path=name=>graph?.querySelector('path.response-'+name)?.getAttribute('d');
      const a=path('current'),b=path('reference');
      return a && b && !/NaN|Infinity|undefined/.test(a+b) && (a===b)===expectEqual;
    },equal);
  }
  const volume=part('volume'),tone=part('tone'),bleed=part('bleed');
  await waitForSettings(7,10,'duncan');
  await view('inspect');
  for (const key of ['neckPickup','selector','jack','neckTone','neckVolume']) {
    const control=part('part-id="'+key+'"');
    await control.click();
    assert.equal(await control.getAttribute('aria-pressed'),'true');
  }
  // The first inspection shows the entire tone branch, including both
  // ends of the capacitor and the two pots it connects.
  await page.waitForFunction(()=>{
    const svg=document.querySelector('#signal-forge [data-diagram] svg');
    const b=svg.viewBox.baseVal;
    if(b.width>800) return false;
    return ['neckVolume','neckCap','neckTone'].every(id=>{
      const item=svg.querySelector('[data-component="'+id+'"]');
      const r=item.getBoundingClientRect(), frame=svg.getBoundingClientRect();
      return r.width>0 && r.left>=frame.left && r.right<=frame.right && r.top>=frame.top && r.bottom<=frame.bottom;
    });
  });
  await view('compare');
  await part('plot').locator('svg').waitFor();
  await curves(false);
  await volume.press('End');
  await waitForSettings(10,10,'duncan');
  await curves(true);
  await volume.press('Home');
  await waitForSettings(0,10,'duncan');
  await page.waitForFunction(()=>/muted/i.test(document.querySelector('#signal-forge [data-delta]').textContent));
  await volume.fill('6.5');
  await tone.fill('3.5');
  for (const [option,network] of [['prs','prs'],['cap','cap'],['premium','duncan'],['none','none']]) {
    await bleed.selectOption(option);
    await waitForSettings(6.5,3.5,network);
    await curves(false);
  }
  // Without a bleed the reference is tone ten at the same volume.
  await tone.press('End');
  await waitForSettings(6.5,10,'none');
  await curves(true);
  await part('reset-tone').click();
  await waitForSettings(7,10,'duncan');
  await curves(false);
  await view('trace');
  assert.equal(await volume.inputValue(),'7');
  assert.equal(await tone.inputValue(),'10');
  if (!navigate) return;

  await tone.fill('3.5');
  await volume.fill('6.5');
  await view('compare');
  await waitForSettings(6.5,3.5,'duncan');
  const lab = part('lab');
  const url = new URL(await lab.getAttribute('href'), origin);
  assert.equal(url.origin,origin);
  assert.equal(url.pathname, '/circuit-forge/');
  assert.equal(url.searchParams.get('mode'), 'signal');
  const state = JSON.parse(url.searchParams.get('sf'));
  assert.equal(state.configuration.guitar,'les-paul');
  assert.equal(state.configuration.position,'neck');
  assert.equal(state.configuration.wiring,'modern');
  await lab.click();
  await page.waitForURL(u => u.pathname === '/circuit-forge/');
  await page.waitForFunction(() => document.querySelector('#forge-response-tone')?.valueAsNumber === 3.5
    && document.querySelector('#forge-response-volume')?.valueAsNumber === 6.5);
}

async function checkLayouts(page) {
  if (process.env.SHOTS_ONLY) fs.mkdirSync('review/sizes',{recursive:true});
  for (const [width,height] of [[320,568],[375,667],[412,915],[667,375],[844,390],[768,1024],[1024,768],[1180,780],[1280,720],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await fits(page);
    const geometry = await page.evaluate(async ()=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const rect = selector=>document.querySelector(selector).getBoundingClientRect();
      const bounds = ['#mn-intro h1','#mn-intro a[href="/wiring-kits/"]','#mn-intro a[href="/components/"]','#ph-void h2','.mn-viewbar','#ph-motion','.mn-frame','#ph-void .mn-links a','#ph-void .mn-links a:last-child','.site-header .basket-link'].map(sel=>{
        const b=rect(sel);return [sel,b.left,b.right];
      });
      const frame=rect('.mn-frame'),controls=rect('.mn-viewbar');
      return {outside:bounds.filter(([,l,r])=>l < -2 || r > innerWidth+2),width:innerWidth,
        overlap:Math.round(frame.bottom-controls.top),height:frame.height,view:rect('.mn-view').height};
    });
    console.log('Viewport',width,height,JSON.stringify(geometry));
    assert.equal(geometry.width,width);
    assert.deepEqual(geometry.outside,[]);
    assert(geometry.height>100 && geometry.height<=geometry.view, 'Frame height '+width);
    if(process.env.SHOTS_ONLY) await page.screenshot({path:'review/sizes/'+width+'.jpg',type:'jpeg',quality:85});
  }
}

async function verify(browser, mode, width, height) {
  const mobile = width < 700;
  const context = await browser.newContext({
    viewport:{width,height}, isMobile:mobile, hasTouch:mobile, deviceScaleFactor:1, locale:'en-GB',
    reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference',
    javaScriptEnabled:mode !== 'noscript', serviceWorkers:'block'
  });
  const failures = new Set(), requested = new Set();
  try {
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin || req.method() !== 'GET') return route.abort('blockedbyclient');
      requested.add(url.pathname + url.search);
      const file = localFile(url);
      if (!file) {
        failures.add('Missing local file ' + url.pathname);
        return route.fulfill({status:404,body:''});
      }
      // The destination app imports commerce at startup. For that page only,
      // inject the site's built-in local catalogue adapters in this test context.
      // The homepage must work with every external request blocked.
      if (new URL(req.frame().url()).pathname === '/circuit-forge/') {
        const adapter = {
          '/admin/component-repository.mjs':'setComponentRepository(createLocalComponentRepository(sessionStorage));',
          '/admin/assembly-repository.mjs':'setAssemblyRepository(createLocalAssemblyRepository(sessionStorage));'
        }[url.pathname];
        if (adapter) return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')+'\n'+adapter});
      }
      return route.fulfill({path:file,contentType:file.endsWith('.mjs') ? 'text/javascript' : undefined});
    });
    if (mode === 'fallback') await context.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args);
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(mode === 'ready' ? webGL.timeout : 15000);
    page.on('console',m=>{if (m.type()==='warning' && /[Ss]ignal|response/.test(m.text())) console.log('studio',m.text())});
    page.on('pageerror', error => failures.add(error.message));
    await page.goto(origin + '/');
    await fits(page);
    await intro(page);
    await page.locator('.site-header a[href="/basket/"]').waitFor({state:'attached'});
    for (const href of ['/wiring-kits/','/components/']) {
      await page.locator('#ph-void a[href="' + href + '"]').waitFor();
    }
    assert.equal(await page.evaluate(()=>innerWidth),width,'Viewport should not shrink');
    if (mode === 'noscript') {
      await page.locator('#ph-home').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
      await staticModel(page);
      await violinist(page);
      const destinations = await page.locator('main a[href]').evaluateAll(links => links.map(el => el.href));
      for (const route of ['/components/','/wiring-kits/','/les-paul-kits/','/interactive-tools/','/circuit-forge/','/wiring-generator/','/treble-bleed-designer/','/luthier-hub/','/initiation/']) {
        assert(destinations.some(href => new URL(href).pathname === route), 'Missing destination ' + route);
      }
      assert(destinations.includes(origin+'/luthier-hub/#fault-finder'), 'Missing direct fault finder link');
      assert(!destinations.some(href=>new URL(href).pathname==='/grimoire/'), 'Homepage must link directly to Luthier Hub');
      const legacy=localFile(new URL('/grimoire/',origin));
      assert(legacy && fs.readFileSync(legacy,'utf8').includes('href="/luthier-hub/"'), 'Legacy bookmarks need a no-script destination');
      for (const href of destinations) {
        const url = new URL(href);
        assert(url.origin === origin && localFile(url), 'Unreachable destination ' + url.pathname);
        if (url.hash && url.pathname === '/') assert.equal(await page.locator(url.hash).count(),1, 'Missing section '+url.hash);
      }
    } else {
      await page.mouse.move(Math.round(width * .66),Math.round(height * .45));
      if (mobile) await navigation(page,true);
      await page.locator('.latest-news').waitFor({state:'hidden'});
      // The cutaway comes first. Enter the harness before waiting for its lazy scene.
      if (mode === 'reduced') {
        await page.locator('#mn-intro a[href="#ph-home"]').first().press('Enter');
        await page.waitForFunction(()=>Math.abs(document.querySelector('#ph-home').getBoundingClientRect().top)
          <= document.querySelector('.site-header').getBoundingClientRect().height+2);
      } else {
        await page.locator('#ph-home').evaluate(el => scrollTo({top:scrollY+el.getBoundingClientRect().top
          - document.querySelector('.site-header').getBoundingClientRect().bottom,behavior:'instant'}));
      }
      const expected = mode === 'reduced' ? 'paused' : mode;
      await page.locator('#ph-home[data-state="' + expected + '"]').waitFor(webGL);
      if (mode === 'ready') {
        assert(await page.evaluate(()=>{
          const z=part=>Number(getComputedStyle(document.querySelector('#ph-home '+part)).zIndex);
          const canvas=document.getElementById('mn-canvas'),gl=canvas.getContext('webgl2');
          const shade=document.querySelector('#ph-home .ph-shade');
          return z('.ph-stage')>z('.ph-shade') && gl?.getContextAttributes().alpha &&
            gl.getParameter(gl.COLOR_CLEAR_VALUE)[3]===0 &&
            getComputedStyle(shade,'::before').backgroundImage!=='none';
        }), 'Drafting grid must sit behind the live harness');
        await harness(page, requested);
        await models(page);
        await navigation(page,false);
        await violinist(page);
        await response(page,true,false);
      } else {
        await staticModel(page);
        await violinist(page);
        await response(page,false,mode==='reduced');
        if (mode === 'reduced') await checkLayouts(page);
      }
    }
    const paths = [...requested].map(url => url.split('?')[0]);
    assert(!paths.includes('/monolith/stage.mjs'), 'The replacement stage should never load');
    if (mode === 'reduced' || mode === 'noscript') {
      assert(!paths.some(p => p === scene || p.endsWith('.glb')), 'Unexpected 3D download in ' + mode);
    }
    assert.deepEqual([...failures],[]);
    console.log('PASS MONOLITH', mode, width, height);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath:process.env.CHROME || '/usr/bin/chromium',
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']
  });
  try {
    // Fail quickly on shared interaction or layout issues before starting WebGL.
    await verify(browser,'reduced',360,780);
    await verify(browser,'fallback',390,844);
    await verify(browser,'noscript',1280,800);
    await verify(browser,'ready',1440,900);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
