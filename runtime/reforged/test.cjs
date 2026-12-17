const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 let errors=[];
 try{
 for(const size of [1440,390,820,320]){
 for(const name of ['wiring-kits','interactive-tools']){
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
 await p.evaluate(async()=>{
   const images=Array.from(document.querySelectorAll('main img'));
   for(const img of images)img.loading='eager';
   await Promise.all(images.map(i=>i.decode()));
   if(images.some(i=>!i.naturalWidth))throw Error('Image failed');
 });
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
}
