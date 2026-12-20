const {launch,page}=require('../unity/fixture.cjs'),assert=require('node:assert/strict');
(async()=>{
 const b=await launch();
 try{
  for(const w of [390,1366]){
   const {p,req,errors}=await page(b,w,'calm','/');
   try{
    await p.keyboard.press('Tab');
    assert(await p.locator('.skip').evaluate(a=>document.activeElement===a&&a.getBoundingClientRect().top>=0));
    await p.keyboard.press('Enter');
    await p.waitForFunction(()=>document.activeElement.id==='range');
    await p.evaluate(()=>Promise.all([...document.querySelectorAll('img[src^="/assets/"]')].filter(i=>i.srcset).map(i=>{i.loading='eager';return i.decode()})));
    for(const file of ['apparition-logo','angel','the-violinist']){
     assert(req.some(x=>x.endsWith('/'+file+'.webp')),file);
     assert(!req.includes('/assets/'+file+'.png'),file);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS keyboard skip and decoded WebP requests',w);
   }finally{await p.close()}
  }
  for(const [stock,price] of [[3,699],[0,711],[null,null],['offline',null]]){
   const p=await b.newPage({viewport:{width:390,height:850},reducedMotion:'reduce'});
   p.setDefaultTimeout(12000);
   try{
    let count=0;
    await p.route('**/*',r=>{
     const u=new URL(r.request().url()),path=u.pathname;
     if(u.origin==="https://fixture.test"&&["/admin/assembly-repository.mjs","/admin/component-repository.mjs"].includes(path))return r.fulfill({body:require("node:fs").readFileSync("static"+path,"utf8").replace("typeof window==='undefined'","true"),contentType:"application/javascript"});
     if(u.origin==='https://fixture.test')return r.fulfill({path:'static'+path+(path.endsWith('/')?'index.html':'')});
     let json=[];
     if(path.endsWith('/catalogue_delivery_v2')){
      count++;
      if(stock==='offline')return r.abort();
      if(stock!==null)json=[{id:'bleed-premium',sku:'TEST-SKU',individually:true,name:'Test circuit',category:'treble-bleeds',stock,sale_price:price,manufacturer:'Test',specs:{},product_content:{shortDescription:'Test <studio> circuit'},image_identity:null}];
     }
     if(path.endsWith('/get_site_operations'))json={store:{state:'OPEN',desired_state:'OPEN'},server_time:new Date().toISOString()};
     return r.fulfill({json,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
    });
    await p.goto('https://fixture.test/products/bleed-premium/',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('main:not([hidden])');
    assert(!await p.locator('body').innerText().then(t=>t.includes('£7.49')));
    if(price){
     const data=JSON.parse(await p.locator('#catalogue-offer').textContent());
     assert.equal(data.offers.price,(price/100).toFixed(2));
     assert.equal(data.sku,'TEST-SKU');assert.equal(data.name,'Test circuit');
     assert.equal(data.offers.availability,'https://schema.org/'+(stock?'InStock':'OutOfStock'));
     assert((await p.locator('.product-price').first().innerText()).includes(data.offers.price));
     assert.equal(count,1);
    }else assert.equal(await p.locator('#catalogue-offer').count(),0);
    console.log('PASS offer visibility',stock);
   }finally{await p.close()}
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
