// Photograph the exact candidate with all external requests blocked. Desktop
// WebGL poses are already recorded during test.cjs, so don't replay them here.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const site = path.resolve('static');
const origin = 'https://monolith.test';
const folder = path.resolve('review');

async function scrollFrame(page, top) {
  await page.evaluate(y => new Promise(done => {
    window.scrollTo({top:y,behavior:'instant'});
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  }), top);
}

async function review(browser, name, width, height) {
  const mobile = name === 'mobile';
  const context = await browser.newContext({
    viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
    reducedMotion:'no-preference',locale:'en-GB',serviceWorkers:'block'
  });
  const dir = path.join(folder,name);
  fs.mkdirSync(dir,{recursive:true});
  const errors = new Set();
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET') return route.abort('blockedbyclient');
    const file = path.resolve(site, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(site + path.sep) || !fs.statSync(file,{throwIfNoEntry:false})?.isFile()) {
      errors.add('Missing local asset ' + url.pathname);
      return route.fulfill({status:404,body:''});
    }
    const type = file.endsWith('.mjs') ? 'text/javascript' : undefined;
    return route.fulfill({path:file,contentType:type});
  });
  const page = await context.newPage();
  page.on('console',m=>{if(m.type()==='warning' && /[Ss]ignal|response|[Ff]orge/.test(m.text())) console.log('studio',m.text())});
  page.on('pageerror', error => errors.add(error.message));
  const snap = async (id, y) => {
    await scrollFrame(page,y);
    // Await visible assets and any art-directed fade before sampling.
    await page.evaluate(async () => {
      const visible = [...document.images].filter(image => {
        const bounds = image.getBoundingClientRect();
        return bounds.bottom > 0 && bounds.top < innerHeight && bounds.width > 0;
      });
      await Promise.all(visible.map(image => image.decode()));
      await document.fonts.ready;
    });
    await page.waitForTimeout(800);
    await page.screenshot({path:path.join(dir,id+'.jpg'),type:'jpeg',quality:92});
    const bounds = await page.evaluate(() => ({
      y:scrollY,width:document.documentElement.scrollWidth,inner:innerWidth,
      lab:document.querySelector('#signal-forge').dataset.view
    }));
    console.log(name,id,bounds);
    assert(bounds.width <= bounds.inner + 1, 'Unexpected horizontal overflow at '+id);
  };
  const box = selector => page.locator(selector).evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const header = document.querySelector('.site-header').getBoundingClientRect().bottom;
    const space = innerHeight-header;
    return {start:scrollY+bounds.top-header-Math.max(0,(space-bounds.height)/2),
      end:scrollY+bounds.bottom-innerHeight};
  });
  const section = async (id,selector) => {
    const {start,end} = await box(selector);
    await snap(id,start);
    // Tall mobile layouts need a separate second capture for the controls.
    if(end-start>75) await snap(id+'-end',end);
  };
  try {
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.locator('#mn-intro img.mn-cutaway').waitFor();
    await snap('01-hero',0);

    // Capture the accessible, non-WebGL presentations on both screen sizes.
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('#ph-home[data-state="paused"]').waitFor();
    const {start,travel} = await page.locator('#ph-home').evaluate(el => ({
      start:scrollY + el.getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom,
      travel:el.offsetHeight - el.querySelector('.mn-grid').offsetHeight
    }));
    assert(start>0 && travel>0,'The cutaway and harness should have separate scroll positions');
    const at = async (name,p,chapter) => {
      const y=start+travel*p;
      await scrollFrame(page,y);
      await page.locator('#ph-home[data-chapter="'+chapter+'"] #mn-poster').waitFor();
      await snap(name,y);
    };
    await at('11-harness',0,0);
    await at('02-inspection',.28,1);
    for (const [part,id] of [['pot','09-pot'],['cap','10-cap'],['full',null]]) {
      const control=page.locator('#ph-home [data-part="'+part+'"]');
      await control.click();
      assert.equal(await control.getAttribute('aria-pressed'),'true');
      if(id) {
        await page.waitForFunction(key=>document.querySelector('#mn-poster').src.endsWith('/'+key+'.webp'),part);
        await snap(id,start+travel*.28);
      }
    }
    await at('03-assembly',.94,2);

    const forge = page.locator('#signal-forge');
    await scrollFrame(page,(await box('#signal-forge')).start);
    await page.locator('#signal-forge[data-response="ready"] [data-diagram] svg').first().waitFor();
    for (const [view,id] of [['trace','06-signal-forge'],['inspect','12-inspect'],['compare','13-compare']]) {
      if (view!=='trace') await forge.locator('[data-forge-view="'+view+'"]').click();
      await page.locator('#signal-forge[data-view="'+view+'"]').waitFor();
      const graphic = view==='compare'?'[data-plot] svg':'[data-diagram] svg';
      await forge.locator(graphic).first().waitFor();
      await section(id,'#signal-forge');
      if(mobile) await section(id+'-detail','#signal-forge '+graphic);
    }
    await section('04-range','#range');
    await section('05-ethos','#ethos');
    await section('07-luthier-hub','#luthier-hub');
    await section('14-violinist','#luthier-hub .mn-engraving');
    await section('08-build','#build');
    assert.deepEqual([...errors],[]);
  } finally {
    await context.close();
  }
}

(async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/chromium',
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try {
    await review(browser,'desktop',1440,900);
    await review(browser,'mobile',390,844);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
