// Exercise the candidate built from the sealed parent. Intercept every request,
// even during the actual Signal Lab navigation. No live API or customer writes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve('static');
const origin = 'https://monolith.test';
const scene = '/assets/bleed115d/scene.bundle.mjs';
const webGL = {timeout:50000}; // SwiftShader may need several seconds per draw.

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
  return pose;
}

async function harness(page, requested) {
  const opening = await poseAt(page, 0, 'standalone');
  for (const url of [scene+'?v=118','/assets/phantasm-home109/sv-001.glb','/assets/phantasm-home109/sv-002.glb']) {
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

async function response(page, navigate) {
  await page.locator('#signal-forge').evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.locator('[data-plot] svg').waitFor();
  await fits(page);
  const input = page.locator('[data-tone]');
  await input.press('End');
  await page.waitForFunction(() => Number(document.querySelector('[data-level]').textContent) === 10);
  const traces = await page.locator('[data-plot] svg path').evaluateAll(paths => paths.map(el => el.getAttribute('d')));
  assert(traces.length >= 2 && traces[0] && traces[0] === traces[1], 'Tone 10 should match the reference');
  await page.locator('[data-reset-tone]').click();
  await page.waitForFunction(() => Number(document.querySelector('[data-level]').textContent) === 6);
  if (!navigate) return;
  await input.fill('3.5');
  await page.waitForFunction(() => Number(document.querySelector('[data-level]').textContent) === 3.5);
  const lab = page.locator('[data-lab]');
  const url = new URL(await lab.getAttribute('href'), origin);
  assert.equal(url.pathname, '/circuit-forge/');
  assert.equal(url.searchParams.get('mode'), 'signal');
  const state = JSON.parse(url.searchParams.get('sf'));
  assert.equal(state.configuration.position,'neck');
  assert.equal(state.configuration.wiring,'modern');
  assert.equal(state.controlPositions.neck.tone,3.5);
  await lab.click();
  await page.waitForURL(u => u.pathname === '/circuit-forge/');
  await page.waitForFunction(() => document.querySelector('#forge-response-tone')?.valueAsNumber === 3.5
    && document.querySelector('#forge-response-volume')?.valueAsNumber === 10);
}

async function checkLayouts(page) {
  for (const [width,height] of [[320,568],[375,667],[412,915],[667,375],[844,390],[768,1024],[1024,768],[1180,780],[1280,720],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await fits(page);
    const geometry = await page.evaluate(async ()=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const rect = selector=>document.querySelector(selector).getBoundingClientRect();
      const bounds = ['#ph-void h1','.mn-viewbar','#ph-motion','.mn-frame','#ph-void .mn-links a','#ph-void .mn-links a:last-child','.site-header .basket-link'].map(sel=>{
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
    page.setDefaultTimeout(12000);
    page.on('console',m=>{if (m.type()==='warning' && /[Ss]ignal|response/.test(m.text())) console.log('studio',m.text())});
    page.on('pageerror', error => failures.add(error.message));
    await page.goto(origin + '/');
    await fits(page);
    assert.equal(await page.locator('h1').count(),1);
    await page.locator('.site-header a[href="/basket/"]').waitFor({state:'attached'});
    for (const href of ['/wiring-kits/','/components/']) {
      await page.locator('#ph-void a[href="' + href + '"]').waitFor();
    }
    assert.equal(await page.evaluate(()=>innerWidth),width,'Viewport should not shrink');
    if (mode === 'noscript') {
      await staticModel(page);
      const destinations = await page.locator('main a[href]').evaluateAll(links => links.map(el => el.href));
      for (const route of ['/components/','/wiring-kits/','/les-paul-kits/','/interactive-tools/','/grimoire/','/initiation/']) {
        assert(destinations.some(href => new URL(href).pathname === route), 'Missing destination ' + route);
      }
      for (const href of destinations) {
        const url = new URL(href);
        assert(url.origin === origin && localFile(url), 'Unreachable destination ' + url.pathname);
        if (url.hash && url.pathname === '/') assert.equal(await page.locator(url.hash).count(),1, 'Missing section '+url.hash);
      }
    } else {
      await page.mouse.move(Math.round(width * .66),Math.round(height * .45));
      if (mobile) await navigation(page,true);
      await page.locator('.latest-news').waitFor({state:'hidden'});
      const expected = mode === 'reduced' ? 'paused' : mode;
      await page.locator('#ph-home[data-state="' + expected + '"]').waitFor(webGL);
      if (mode === 'ready') {
        await harness(page, requested);
        await models(page);
        await navigation(page,false);
        await response(page,true);
      } else {
        await staticModel(page);
        await response(page,false);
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
    await verify(browser,'ready',1440,900);
    await verify(browser,'reduced',360,780);
    await verify(browser,'fallback',390,844);
    await verify(browser,'noscript',1280,800);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
