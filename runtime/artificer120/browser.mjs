import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {database,call} from './database.mjs';
const site=resolve(process.argv[2]), db=await database();
const provider='https://acdxpxvksvdwfajntzfx.supabase.co', uid='22222222-2222-4222-8222-222222222222';
const errors=[], types={'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=resolve(site,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(site+'/'))throw Error('Invalid fixture path');
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(await readFile(file));
 }catch(error){errors.push(error.message);if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1400,height:900}});
const page=await context.newPage();
page.setDefaultTimeout(9000);
page.on('pageerror',e=>errors.push('Browser: '+e.message));
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('400 (Bad Request)'))errors.push(m.text());});
page.on('requestfailed',r=>{if(!r.failure().errorText.includes('ERR_ABORTED'))errors.push(r.failure().errorText+' '+r.url());});
const expectedErrors=[];
await context.route('**/*',async route=>{
 const req=route.request(),url=new URL(req.url());
 if(url.origin===origin)return route.continue();
 if(url.origin==='https://fonts.googleapis.com')return route.fulfill({status:200,body:'',contentType:'text/css'});
 if(url.origin!==provider){errors.push('Unexpected origin '+url.origin);return route.abort();}
 const path=url.pathname.split('/').pop();
 const respond=(json,status=200)=>route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':'*'}});
 if(path==='token')return respond({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_in:3600});
 if(path==='user')return respond({id:uid});
 if(path==='admin_members')return respond([{user_id:uid}]);
 if(path==='artificer120_admin'){
  const {p_action,p_data}=req.postDataJSON();
  try{return respond(await call(db,p_action,p_data));}
  catch(e){
   if(e.message!=='Enter a positive decimal measurement')errors.push('Unexpected RPC error: '+e.message);
   else expectedErrors.push(e.message);
   return respond({message:e.message},400);
  }
 }
 errors.push('Unexpected fixture endpoint '+path);
 return respond({message:'Endpoint unavailable'},404);
});
const button=label=>page.getByRole('button',{name:label,exact:true}).first();
const click=label=>button(label).click();
const message=text=>page.getByText(text,{exact:false}).first().waitFor();
const nav=label=>page.locator('#artificer nav').getByRole('button',{name:label,exact:true}).click();
try{
 await page.goto(origin+'/admin/artificer/');
 await page.getByLabel('Email',{exact:true}).fill('isolated@example.invalid');
 await page.getByLabel('Password',{exact:true}).fill('isolated-password');
 await click('Sign In');
 await message('Workshop records loaded.');
 await nav('Measurement Bench');
 await page.getByLabel('Component',{exact:true}).selectOption('cap');
 assert.equal(await page.getByLabel('Nominal specification').inputValue(),'0.047');
 await page.getByLabel('Units to measure').fill('5');
 await page.getByLabel('Instrument reference').fill('Isolated fixture meter');
 await click('Start session');
 await page.getByLabel('Measured value').fill('-1');
 await page.getByLabel('Measured value').press('Enter');
 await message('Enter a positive decimal measurement');
 await page.getByLabel('Measured value').fill('47');
 await page.getByLabel('Measured unit').selectOption('nF');
 await message('Within criteria');
 await page.getByLabel('Measured value').press('Enter');
 await message('1 of 5 measurements recorded');
 await page.reload();
 await page.getByRole('button',{name:/Resume 0.047/}).click();
 for(const [number,value,symbol] of [[2,'47200','pF'],[3,'0.0474','µF'],[4,'47.6','nF'],[5,'51','nF']]){
  await page.getByLabel('Measured value').fill(value);
  await page.getByLabel('Measured unit').selectOption(symbol);
  await page.getByLabel('Measured value').press('Enter');
  await message(number+' of 5 measurements recorded');
 }
 await click('Complete measurement session');
 await message('Measurement session completed.');
 await nav('Quality Control');
 await page.getByLabel('Quality filter').selectOption('outside');
 await message('51 nF');
 await page.getByLabel('Retest reason').fill('Retest in isolated fixture');
 await page.getByLabel('Retest value').fill('47.8');
 await click('Save retest');
 await message('Original reading retained');
 await page.getByLabel('Quality filter').selectOption('');
 await message('47.8 nF');
 const card=page.locator('article').filter({hasText:'47.8 nF'}).first();
 await card.getByRole('button',{name:'Show measurement history'}).click();
 await card.getByText('51 nF',{exact:false}).waitFor();
 await card.getByLabel('QC decision').selectOption('quarantined');
 await card.getByLabel('QC reason').fill('Isolated quarantine');
 await card.getByRole('button',{name:'Save QC decision'}).click();
 await message('QC decision saved.');
 await nav('Precision Matching');
 await page.getByLabel('Component filter').selectOption('cap');
 await page.getByRole('checkbox',{name:/Select 0.047/}).first().waitFor();
 await click('Find qualifying sets');
 await message('2 qualifying non-overlapping');
 await page.getByLabel('Set size').selectOption('4');
 await click('Find qualifying sets');
 await message('1 qualifying non-overlapping');
 await click('Select best individual match');
 await click('Prepare selected physical set');
 await message('Prepared set recorded.');
 await nav('Allocation');
 await click('Preview set certificate');
 await message('Apparition Instruments Quality Control');
 await message('Full-set spread');
 await page.emulateMedia({media:'print'});
 await page.locator('.sheet').waitFor({state:'visible'});
 assert.equal(await page.locator('#artificer nav').isVisible(),false);
 if(process.env.ARTIFICER_PRINT_EVIDENCE){await page.pdf({path:process.env.ARTIFICER_PRINT_EVIDENCE,format:'A4',printBackground:false});}
 await page.emulateMedia({media:'screen'});
 await nav('Allocation');
 await click('Release this set');
 await message('Set dissolved.');
 await page.setViewportSize({width:390,height:850});
 await nav('Component Register');
 await page.getByLabel('Batch filter').selectOption('aaaaaaaa-aaaa-4aaa-8aaa-000000000001');
 await message('Component bag');
 await click('Preview component certificate');
 await message('Nominal 0.047 µF');
 await page.reload();
 await nav('Overview');
 await message('Physical stock across supported components');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(expectedErrors.length,1);
 assert.deepEqual(errors,[]);
 console.log('ARTIFICER browser passed: actual Admin gate, keyboard bench, refresh recovery, server validation, QC history, pair/quartet matching, set release, printable certificate and mobile.');
}catch(e){
 console.error('Browser evidence',errors,await page.locator('body').innerText().catch(()=>''));throw e;
}finally{
 await browser.close();await new Promise(done=>server.close(done));await db.close();
}
