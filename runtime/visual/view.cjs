const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 let errors=[];
 try{
 for(const size of [1440,1280,390]){
 for(const name of ['wiring-kits','interactive-tools','les-paul-kits','circuit-forge','signal']){
 const p=await b.newPage({viewport:{width:size,height:size===1280?800: size<600?844:960},reducedMotion:'reduce'});
 p.setDefaultTimeout(4000);
 const base=!!process.env.BASE, src=base?'before':'static', out='review/'+(base?'before-':'after-')+name+'-'+size;
 p.on('pageerror',e=>errors.push(out+' '+e.stack)); 
 await p.route('**/*',r=>{
  let u=new URL(r.request().url()),path=u.pathname;
  if(u.hostname!=='fixture.test')return r.fulfill({json:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  let f=src+path+(path.endsWith('/')?'index.html':'');
  if(/^\/admin\/(assembly|component)-repository.mjs$/.test(path))return r.fulfill({body:fs.readFileSync(f,'utf8').replace("typeof window==='undefined'","true"),contentType:'application/javascript'});
  return fs.existsSync(f)?r.fulfill({path:f,contentType:f.endsWith('mjs')?'application/javascript':undefined}):r.fulfill({status:404,body:''})
 });
 try{
 await p.goto('https://fixture.test/'+(name==='signal'?'circuit-forge/?mode=signal':name+'/'));
 const ready={'wiring-kits':'[data-kit-direct]:visible','interactive-tools':'.it-motion','les-paul-kits':'#live-diagram','circuit-forge':'#forge-viewport svg',signal:'[data-analyse=neck]'};
 await p.locator(ready[name]).first().waitFor({timeout:12000});
 await p.evaluate(()=>document.fonts.ready);
 await p.waitForTimeout(250);
 const [width,title]=await p.evaluate(()=>[document.documentElement.scrollWidth,document.body.innerText.slice(0,190)]);
 console.log(out,width,title.replaceAll('\n',' '));
 if(size===1440||size===390) fs.writeFileSync(out+'.html',await p.content());
 await p.screenshot({path:out+'.jpg',quality:84,fullPage:true});
 if(!base) await verify(p,name,size,out,width);
 }catch(e){errors.push(out+' '+e.stack);}
 await p.close();
 }
 }
 }finally{await b.close()}
 fs.writeFileSync('review/'+(process.env.BASE?'baseline':'candidate')+'-errors.txt',errors.join('\n'));
 if(errors.length){console.error(errors);if(!process.env.BASE)process.exitCode=1}
})()
async function verify(p,name,size,out,width){
 const q=s=>p.locator(s).first(),click=s=>q(s).click();
 assert.equal(width,size,'page overflow');
 if(name==='wiring-kits'){
  assert.equal(await q('[data-kit-direct]').getAttribute('href'),'/les-paul-kits/');
  assert.equal(await q('.vc-flagship a').getAttribute('href'),'/les-paul-kits/');
  assert.equal(await q('.vc-art img').evaluate(el=>el.naturalWidth>0),true);
  await click('#fitment summary');await click('#fitment input');
  assert.match(await q('#fitment-progress').innerText(),/1 of 5/);
 }
 if(name==='interactive-tools'){
  assert(await p.locator('.vc-collection a').count()>=11);
  for(const el of await p.locator('.vc-collection a').all()){
   const url=new URL(await el.getAttribute('href'),p.url());
   assert(fs.existsSync('static'+url.pathname+'index.html'),url.pathname);
   if(['/circuit-forge/','/wiring-generator/','/treble-bleed-designer/'].includes(url.pathname))assert(url.searchParams.get('sf'));
  }
  assert.equal(await p.locator('.it-motion.is-in-view').count(),0);
 }
 if(name==='les-paul-kits'){
  assert(await q('#live-preview svg').isVisible());assert(await q('#add-to-basket').isDisabled());
  assert.equal(await q('#kit-price').textContent(),await q('#builder-total').textContent());
  await click('.choice:has([name=wiring][value=modern])');assert.match(await q('#summary-wiring').textContent(),/modern/i);
  await click('.choice:has([name=wiring][value="60s"])');assert.match(await q('#summary-wiring').textContent(),/60s/i);
  await click('#kit-options [type=reset]');
  await click('#kit-review .compact-kit-summary:nth-of-type(2) summary');assert(await q('#price-breakdown').isVisible());
  await click('.save-options summary');assert(await q('#share-kit').isVisible());
  await click('.diagram-tools summary');
  const [download]=await Promise.all([p.waitForEvent('download'),click('#download-diagram')]);
  const svg=fs.readFileSync(await download.path(),'utf8');assert(svg.includes('<svg'));assert(!svg.includes('NaN'));
  await p.evaluate(()=>{window.apparitionStoreState={state:'OPEN'};dispatchEvent(new Event('apparition:store-status'))});
  assert(await q('#add-to-basket').isDisabled(),'out-of-stock selection must stay blocked');
  await click('[data-option=caps] summary');
  await click('.choice:has([name=caps][value="sbe-200"])');
  assert(await q('#add-to-basket').isEnabled(),await q('#copy-status').innerText());
  await p.evaluate(()=>{window.apparitionStoreState={state:'ORDERS_PAUSED'};dispatchEvent(new Event('apparition:store-status'))});
  assert(await q('#add-to-basket').isDisabled());
 }
 if(name==='circuit-forge'){
  const actions=['browser','properties'];
  for(const key of actions){
   const toggle=q('.forge-shell-commands [aria-controls="forge-design-'+key+'-panel"]');
   await toggle.click();
   if(size>1100){
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');
   }else{assert(await q('dialog[open]').isVisible());await p.keyboard.press('Escape')}
  }
  for(const mode of ['build','explain','trace']){
   const key='[data-forge-presentation='+mode+']';
   await click(key);assert.equal(await q(key).getAttribute('aria-pressed'),'true');
  }
  await click('#forge-zoom-in');await click('#forge-fit');
  await q('#forge-viewport [data-terminal]').press('Enter');
  if(await q('dialog[open]').isVisible())await p.keyboard.press('Escape');
  const ex=q('#forge-explore');if(await ex.isVisible()&&!await ex.evaluate(n=>n.open))await click('#forge-explore summary');
  for(const role of ['signal','ground','tone','all']){
   const key='[data-role-view='+role+']';await click(key);assert.equal(await q(key).getAttribute('aria-pressed'),'true')
  }
  assert.match(await q('#forge-view-wiring').getAttribute('href'),/sf=/);
  assert.match(await q('#forge-kit').getAttribute('href'),/config=/);
  await click('.forge-shell-views [aria-controls=forge-design-view-local]');
  await click('.forge-shell-views [aria-controls=forge-mode-physical]');
 }
 if(name==='signal'){
  assert(await q('[data-analyse=neck]').isVisible());
  await click('[data-analyse=neck]');
  await q('#forge-response-graph svg').waitFor();
  await p.screenshot({path:out.replace('signal','graph')+'.jpg',quality:86,fullPage:true});
  fs.writeFileSync(out.replace('signal','graph')+'.html',await p.content());
  for(const m of ['live','frozen','ab']){
   const key='[data-response-mode='+m+']';await click(key);
   assert.equal(await q(key).getAttribute('aria-pressed'),'true');
   assert.match(await q('.response-current').getAttribute('d'),/^M/);
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),size);
 }
}
