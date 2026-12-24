// Serve the extracted bytes in memory. Never forward a request, even in an error branch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const base = path.resolve('static');
const {knownFailures,rebuild,pin} = require('./media.cjs');
const local = 'https://anchor.invalid';
const backend = 'https://acdxpxvksvdwfajntzfx.supabase.co';
const basket = JSON.stringify({version:1,items:[{id:'recovery',product:'component',sku:'fixture',quantity:1}]});
const basketKey = 'apparition.basket.v1';
const fonts = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap';
const readOnly = new Set(['get_site_operations','public_news','public_commercial_destinations']);
const projections = new Set(['catalogue_components','catalogue_options','catalogue_delivery_v2',
  'catalogue_wiring_kits','kit_permitted_components']);

async function check(browser,width) {
  const phone = width < 700, files = new Set(), errors = [];
  let unavailable = 0, decoded = 0;
  const context = await browser.newContext({viewport:{width,height:900},isMobile:phone,hasTouch:phone,
    locale:'en-GB',serviceWorkers:'block',reducedMotion:'reduce'});
  context.setDefaultTimeout(14000);
  try {
    await context.route('**/*',async route => {
      const r = route.request(), u = new URL(r.url()), method = r.method();
      if (u.origin === local && method === 'GET') {
        const filename = path.resolve(base,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
        if (filename.startsWith(base+path.sep) && fs.statSync(filename,{throwIfNoEntry:false})?.isFile()) {
          files.add(filename);
          return route.fulfill({path:filename,contentType:filename.endsWith('.mjs')?'text/javascript':undefined});
        }
      }
      if (u.href === fonts && method === 'GET' && r.resourceType() === 'stylesheet')
        return route.fulfill({contentType:'text/css',body:'/* offline local fonts */'});
      if (u.origin === backend) {
        const headers = {'Access-Control-Allow-Origin':local,'Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info',
          'Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
        if (method === 'OPTIONS') return route.fulfill({headers,status:204});
        if ((method === 'GET' && u.pathname.startsWith('/rest/v1/') && projections.has(u.pathname.slice(9))) ||
            (method === 'POST' && u.pathname.startsWith('/rest/v1/rpc/') && readOnly.has(u.pathname.slice(13)))) {
          if (method === 'GET') unavailable++;
          return route.fulfill({headers,status:503,json:{message:'Isolated database unavailable'}});
        }
      }
      errors.push('Unexpected request ' + method + ' ' + u.pathname);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    // Prove core navigation, referral retention and the actual UI while the data plane is down.
    await page.goto(local+'/?ref=welcome');
    await page.locator('#mn-title').waitFor();
    await page.locator('#mn-intro .mn-title-block > p').filter({hasText:'welcome code'}).waitFor();
    assert.equal(page.url(),local+'/');
    assert(await page.evaluate(()=>!!sessionStorage.getItem('apparition.welcome.ref.v1')));
    assert(await page.locator('.mn-cutaway').evaluate(async image=>{
      await image.decode();
      return image.naturalWidth>300;
    }));
    if (phone) {
      const menu = page.locator('.menu-button').first();
      await menu.click();
      await page.locator('#mobile-nav').waitFor();
      await menu.click();
    }
    await page.goto(local+'/interactive-tools/');
    const slider = page.locator('#im-volume');
    await slider.waitFor();
    await slider.evaluate(input=>{
      input.value = '4.5';
      input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await page.locator('#im-gain').filter({hasText:'4.5'}).waitFor({state:'attached'});
    const guitar = page.locator('.im-instrument img');
    await guitar.scrollIntoViewIfNeeded();
    assert.deepEqual(await guitar.evaluate(async image=>{
      await image.decode();
      return [image.naturalWidth,image.naturalHeight];
    }),[2160,760]);
    await page.locator('.im-notes a[href="/luthier-hub/"]').click({trial:true});
    if (!phone) {
      const media = fs.readdirSync(base,{recursive:true}).filter(f=>/\.(webp|png|svg)$/i.test(f));
      assert.equal(media.length,87);
      const failures = await page.evaluate(async list=>{
        const problems=[];
        for (const src of list) {
          const img = new Image();
          img.src = '/'+src;
          try { await img.decode(); if(!img.naturalWidth || !img.naturalHeight) problems.push(src); }
          catch { problems.push(src); }
        }
        return problems.sort();
      },media);
      assert.deepEqual(failures,knownFailures,'Unexpected difference in release 50 media failures');
      decoded=media.length-failures.length;
      console.log('::warning::Source release has three invalid Kit Builder fallback images. Decoded '+
        decoded+' of '+media.length+'. Unreadable: '+failures.join(', '));
    }
    await page.evaluate(([k,b])=>localStorage.setItem(k,b),[basketKey,basket]);
    await page.goto(local+'/checkout/');
    await page.getByText('Checkout is temporarily unavailable.',{exact:true}).waitFor();
    assert(unavailable>0,'Expected read-only projection failure');
    assert.equal(await page.locator('#checkout-submit').count(),0);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),basketKey),basket);
    assert.deepEqual(errors,[]);
    console.log('PASS restored pages, interactive volume, SV-017, checkout outage, retained basket',width);
    return {width,local_files:files.size,simulated_missing_catalogue:true,
      checkout_blocked:true,basket_preserved:true,decoded_images:decoded};
  } finally { await context.close(); }
}

(async()=>{
  pin();
  const start = performance.now();
  const browser = await chromium.launch({executablePath:process.env.CHROME||process.env.CHROME_BIN,
    args:['--disable-background-networking','--disable-webgl','--host-resolver-rules=MAP * ~NOTFOUND']});
  const viewports=[];
  try {
    for (const width of [390,1440]) viewports.push(await check(browser,width));
  } finally { await browser.close(); }
  const browser_ms=Math.round(performance.now()-start);
  const results=await rebuild();
  fs.writeFileSync(process.argv[2],JSON.stringify({viewports,browser_ms,failed_images:knownFailures,...results}));
})().catch(e=>{console.error(e);process.exitCode=1});
