import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {harness,pending,shortage,sharesStock} from './harness.mjs';

const web=await harness(resolve(process.argv[2]));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
  const errors=[];
  const page=await browser.newPage({viewport});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('requestfailed',req=>{if(req.failure()?.errorText!=='net::ERR_ABORTED')errors.push(req.failure()?.errorText);});
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+new URL(res.url()).pathname);});
  page.on('console',msg=>{if(msg.type()==='error')console.error('Browser fixture',msg.text());});
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(web.url);
  await page.evaluate(async()=>{
   const {mountAdminWorkspace,createClient}=await import('/admin/marketplace/workspace.mjs');
   if(document.querySelector('[aria-label="Marketplace sections"]'))return;
   const auth={accessToken:async()=> 'isolated-admin-acceptance-token'};
   await mountAdminWorkspace({document,auth,services:{marketplace:createClient(auth,location.origin)}});
  });
  const navigation=page.locator('nav[aria-label="Marketplace sections"]');
  const add=navigation.locator('button').filter({hasText:'Add new orders'});
  await add.click({timeout:10000}).catch(async error=>{
   throw Error(JSON.stringify({errors,dom:await page.locator('body').innerText(),server:web.unexpected}),{cause:error});
  });
  await page.getByRole('checkbox',{name:'Select '+sharesStock.orderId,exact:true}).waitFor();

  if(viewport.width>500){
   for(const row of [pending,shortage,sharesStock])await page.getByRole('checkbox',{name:'Select '+row.orderId,exact:true}).check();
   await button('Import selected orders').click();
   await button('Confirm import').click();
   await page.getByText('3 selected · 2 imported · 0 already recorded · 1 failed · 0 unconfirmed · 0 not attempted',{exact:true}).first().waitFor();
   await page.getByText(/There is insufficient available stock/).waitFor({timeout:12000});
   assert.equal((await web.counts()).stock,6);
   assert.equal((await web.counts()).financial,2);
  }
  await button('Check saved import outcomes').click();
  await page.getByText(/There is insufficient available stock/).waitFor({timeout:12000});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  await page.close();
 }
 const retained=await browser.newPage();
 const commercial=(await web.sql('select id from public.orders where external_reference=$1',shortage.orderId))[0].id;
 const target=new URL('/retention-fixture/',web.url);
 target.searchParams.set('id',commercial);
 await retained.goto(target.href);
 await retained.getByRole('button',{name:'Archive order',exact:true}).click();
 await retained.getByRole('button',{name:'Restore archived order',exact:true}).click();
 await retained.getByRole('button',{name:'Archive order',exact:true}).waitFor();
 await retained.getByRole('button',{name:'Review test order deletion'}).click();
 await retained.getByRole('dialog',{name:/Deletion impact/}).waitFor();
 assert.equal(await retained.getByText('External provider evidence · Present').count(),1);
 assert.equal(await retained.getByRole('button',{name:'Delete fictitious order'}).count(),0);
 await retained.getByRole('button',{name:'Close',exact:true}).click();
 await retained.close();
 assert.deepEqual(web.unexpected,[]);
 console.log('Desktop mixed-result import and mobile saved outcomes passed');
}finally{await browser?.close();await web.close();}
