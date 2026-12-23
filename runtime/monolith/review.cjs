// Capture only the built static site. Nothing reaches a service or a customer.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const site = path.resolve('static');
const origin = 'https://monolith.test';
const folder = path.resolve('review');
const mode = process.env.SHOTS_ONLY === '1';
const shots = ['range','ethos','signal-forge','luthier-hub','build'];

async function scrollFrame(page, top) {
  await page.evaluate(y => new Promise(done => {
    window.scrollTo({top:y, behavior:'instant'});
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  }), top);
}

async function review(browser, name, width, height) {
  const mobile = name === 'mobile';
  const context = await browser.newContext({
    viewport:{width,height}, isMobile:mobile, hasTouch:mobile, deviceScaleFactor:1,
    reducedMotion:'no-preference', locale:'en-GB', serviceWorkers:'block'
  });
  const dir = path.join(folder, name);
  fs.mkdirSync(dir, {recursive:true});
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
  page.on('console',m=>{if (m.type()==='warning' && /[Ss]ignal|response/.test(m.text())) console.log('studio',m.text())});
  page.on('pageerror', error => errors.add(error.message));
  const snap = async (id, y) => {
    await scrollFrame(page, y);
    await page.waitForTimeout(820);
    await page.evaluate(async () => {
      const visible = [...document.images].filter(image => {
        const bounds = image.getBoundingClientRect();
        return bounds.bottom > 0 && bounds.top < innerHeight;
      });
      await Promise.allSettled(visible.map(image => image.decode()));
      await document.fonts.ready;
    });
    await page.screenshot({path:path.join(dir,id+'.jpg'),type:'jpeg',quality:92});
    console.log(name, id, await page.evaluate(() => ({y:scrollY,width:document.documentElement.scrollWidth,inner:innerWidth,lab:document.querySelector('#signal-forge').dataset.response})));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Unexpected horizontal overflow at '+id);
  };
  try {
    await page.goto(origin+'/', {waitUntil:'load'});
    await page.mouse.move(Math.round(width*0.68), Math.round(height*0.48));
    const hero = page.locator('#ph-home');
    await page.waitForFunction(() => ['ready','fallback'].includes(document.querySelector('#ph-home')?.dataset.state),
      null,{timeout:25000});
    assert.equal(await hero.getAttribute('data-state'),'ready',name+' render unavailable');
    const travel = await hero.evaluate(el=>el.offsetHeight - el.querySelector('.mn-grid').offsetHeight);
    assert(travel > 0,'The hero should have a scroll path');
    const at = async (name,p) => {
      await scrollFrame(page,travel*p);
      await page.waitForFunction(p=>Math.abs(Number(document.querySelector('#mn-canvas').dataset.progress)-p)<.012,p,{timeout:50000});
      await snap(name,travel*p);
    };
    await at('01-hero',0);
    await page.mouse.move(1,1);
    if (!mode) {
      // Sample actual browser frames at known scroll distances. Playback is
      // normalised to a six-second study, so this is not an FPS benchmark.
      const frames = fs.mkdtempSync(path.join(os.tmpdir(),'monolith-'));
      try {
        const count = 84;
        for (let n=0;n<count;n++) {
          const u = n/(count-1);
          const y = travel * (1 - Math.cos(Math.PI * u)) * 0.5;
          await scrollFrame(page,y);
          await page.screenshot({path:path.join(frames,String(n).padStart(3,'0')+'.jpg'),type:'jpeg',quality:89});
        }
        execFileSync(process.env.FFMPEG || 'ffmpeg',['-nostdin','-y','-loglevel','error',
          '-framerate','14','-i',path.join(frames,'%03d.jpg'),'-an','-vcodec','libx264',
          '-pix_fmt','yuv420p','-preset','veryfast','-crf','18','-movflags','+faststart',
          path.join(folder,name+'.mp4')],{timeout:60000});
      } finally {
        fs.rmSync(frames,{recursive:true,force:true});
      }
    }
    await at('02-inspection',.28);
    for (const [part,id] of [['pot','09-pot'],['cap','10-cap'],['full',null]]) {
      await page.locator('[data-part="' + part + '"]').click({timeout:50000});
      await page.waitForFunction(key=>{
        const data=document.querySelector('#mn-canvas').dataset;
        return !data.reframing && data.inspection===key && (key==='full' ? Number(data.inspectionWeight)<.05 : Number(data.inspectionWeight)>.9);
      },part==='cap'?'715':part,{timeout:90000});
      if(id) await snap(id,travel*.28);
    }
    await at('11-forming',.5);
    await at('12-wiring',.715);
    await at('03-assembly',.94);
    for (const [i,id] of shots.entries()) {
      const target = await page.locator('#'+id).evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const header = document.querySelector('.site-header')?.getBoundingClientRect().height || 0;
        return scrollY + bounds.top - Math.max(header,(innerHeight - bounds.height + header) / 2);
      });
      if (id==='signal-forge') {
        await scrollFrame(page,target);
        await page.locator('[data-plot] svg').waitFor({timeout:12000});
      }
      await snap(String(i+4).padStart(2,'0')+'-'+id,target);
    }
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
