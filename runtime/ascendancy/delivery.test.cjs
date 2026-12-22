const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1440,390,320]){
  const page=await browser.newPage({viewport:{width,height:950},isMobile:width<700,hasTouch:width<700});
  page.setDefaultTimeout(8000);
  const errors=[],writes=[],actor='00000000-0000-4000-8000-000000000001';
  const method=(id,name,price)=>({id,name,price,description:name,minOrder:0,minUnits:0,dispatchDays:1,deliveryDays:3});
  const original={methods:[method('standard','Home delivery',399),method('fast','Next day',499)],freeEnabled:true,freeThreshold:5000,promo:null,overrides:[]};
  let state={revision:11,active:structuredClone(original),draft:structuredClone(original),legacy:original,multipleStandard:true},unlocked=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(!unlocked)errors.push('Premature API read');
    const b=req.postDataJSON()||{},rpc=p.split('/').at(-1);
    let data;
    if(p==='/auth/v1/user')data={id:actor};
    else if(rpc==='admin_members')data=[{user_id:actor}];
    else if(rpc==='overseer_delivery_admin_read')data=state;
    else if(rpc==='overseer_delivery_cost_intelligence')data={orders:1,postageMinor:399,shippingMinor:null,contributionMinor:null,shippingOrders:0,packagingOrders:0};
    else if(rpc==='overseer_delivery_admin_preview'){
     const c=b.p_config,ids=c.standardIds||[c.methods[0].id];
     data=c.methods.map(m=>({...m,price:c.freeEnabled&&b.p_subtotal>=c.freeThreshold&&ids.includes(m.id)?0:m.price}));
    }else if(rpc==='overseer_delivery_admin_write'){
     writes.push(b);assert.equal(b.p_revision,state.revision);
     if(b.p_action==='draft')state={...state,draft:b.p_config,revision:state.revision+1};
     else{assert.equal(b.p_action,'activate');state={...state,active:state.draft,revision:state.revision+1};}
     data=state;
    }else{errors.push('Unexpected RPC '+rpc);return route.abort();}
    return route.fulfill({headers,json:data});
   }
   if(url.hostname!=='fixture.test')return route.abort();
   const file=path.resolve('static'+p+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(path.resolve('static')+'/')||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined});
  });
  const btn=(name)=>page.getByRole('button',{name,exact:true});
  const preview=page.locator('#preview-options'),std=page.locator('#delivery-standard-methods'),extra=page.locator('#delivery-methods');
  const prices=async()=>await preview.locator('strong').allTextContents();
  const names=async()=>await preview.locator('span').allTextContents();
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page overflow '+width);
  await page.goto('https://fixture.test/admin/delivery/');
  await page.locator('.admin-access-gate').waitFor();assert.equal(writes.length,0);
  unlocked=true;
  await page.evaluate(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture.'+btoa(JSON.stringify({iss:'https://acdxpxvksvdwfajntzfx.supabase.co/auth/v1'}))+'.fixture',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await page.reload();await preview.getByText('Home delivery',{exact:true}).waitFor();
  assert(await btn('Save settings').isDisabled());assert(await std.getByRole('button',{name:'Remove Home delivery'}).isDisabled());await fit();
  await btn('+ Add standard option').click();
  const newRow=std.locator('.delivery-entry').last();
  await newRow.locator('[name=methodName]').fill('Locker delivery');await newRow.locator('[name=price]').fill('2.99');await newRow.locator('[name=description]').fill('Enter the accepted locker address');
  await std.getByRole('button',{name:'Move up Locker delivery'}).click();
  await btn('+ Add additional service').click();
  const newExtra=extra.locator('.delivery-entry').last();
  await newExtra.locator('[name=methodName]').fill('Express');await newExtra.locator('[name=price]').fill('6.99');await newExtra.locator('[name=description]').fill('Express');
  await extra.getByRole('button',{name:'Move up Express'}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('#preview-options span')].map(v=>v.textContent).join('|')==='Locker delivery|Home delivery|Express|Next day');
  assert.deepEqual(await prices(),['£2.99','£3.99','£6.99','£4.99']);await fit();
  if(width===1440){
   const l=await page.locator('#delivery-controls').boundingBox(),r=await page.locator('.checkout-preview').boundingBox();
   assert(r.x>=l.x+l.width-1,'Desktop preview must remain on the right');
  }
  await page.locator('#preview-subtotal').fill('50.00');
  await page.waitForFunction(()=>document.querySelectorAll('#preview-options strong')[0]?.textContent==='FREE');
  assert.deepEqual(await prices(),['FREE','FREE','£6.99','£4.99']);
  await preview.getByRole('radio').nth(2).check();assert.equal(await page.locator('#preview-total').textContent(),'£56.99');
  assert.equal(writes.length,0);await btn('Save settings').click();await page.getByText('Saved. New checkouts use these rates.',{exact:true}).waitFor();
  assert.equal(writes.length,2);assert.equal(state.active.standardIds[1],'standard');
  assert.equal(state.active.freeThreshold,5000);assert.equal(state.active.methods[1].price,399);assert.equal(state.active.methods[3].price,499);
  await page.reload();await preview.getByText('Locker delivery',{exact:true}).waitFor();assert.deepEqual(await names(),['Locker delivery','Home delivery','Express','Next day']);assert(await btn('Save settings').isDisabled());
  // In the protected publication window, settings must remain read-only.
  state.multipleStandard=false;await page.reload();await preview.getByText('Locker delivery',{exact:true}).waitFor();
  await std.getByRole('button',{name:'Move down Locker delivery'}).click();assert(await btn('Save settings').isDisabled());assert.equal(writes.length,2);
  assert.deepEqual(errors,[]);
  // Use the real order page's styles and the two affected action links.
  await page.route('**/admin/orders-admin-gate.mjs?*',r=>r.fulfill({body:'',contentType:'application/javascript'}));
  await page.route('**/site.mjs?*',r=>r.fulfill({body:'',contentType:'application/javascript'}));
  await page.goto('https://fixture.test/admin/orders/');
  await page.evaluate(async()=>{
   const {mountAdminShell}=await import('/admin/application.mjs?build=marketplace116a');mountAdminShell(document,document.createElement('button'));
   document.body.classList.add('admin-authorized');
   document.querySelector('#order-detail').hidden=false;
   document.querySelector('#detail-content').innerHTML='<a class="button" href="/admin/artificer/?order=fixture">Workshop QC</a><a class="button" href="/admin/quartermaster/?order=fixture">Review workshop packing</a>';
  });
  await page.waitForFunction(()=>document.querySelector('link[data-admin-styles]')?.sheet);
  const contrast=async a=>a.evaluate(el=>{
   const c=getComputedStyle(el),l=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
   const f=l(c.color),b=l(c.backgroundColor);return (Math.max(f,b)+.05)/(Math.min(f,b)+.05);
  });
  for(const name of ['Workshop QC','Review workshop packing']){
   const a=page.getByRole('link',{name,exact:true});assert(await contrast(a)>=4.5,name+' text contrast');
   if(width===1440){await a.hover();assert(await contrast(a)>=4.5,name+' hover contrast');}
  }
  await page.close();
  console.log('Delivery admin journey passed at '+width+'px');
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
