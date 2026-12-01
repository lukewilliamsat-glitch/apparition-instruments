import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=resolve(process.argv[2]),source=resolve(process.argv[3]),output=resolve(process.argv[4]);
await mkdir(output,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 for(const width of [1360,390]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://eclipse.fixture.test')return route.abort();
   const path=url.pathname==='/'?source+'/browser-page.html':resolve(root,'.'+url.pathname);
   assert(path===source+'/browser-page.html'||path.startsWith(root+sep));
   try{await route.fulfill({contentType:{'.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'}[extname(path)]??'application/octet-stream',body:await readFile(path)});}
   catch{await route.fulfill({status:404,body:''});}
  });
  await page.goto('https://eclipse.fixture.test/');
  await page.waitForFunction(()=>document.querySelector('#result').textContent.length>0,null,{timeout:15000});
  assert.equal(await page.locator('#result').textContent(),'PASS 115E');assert.deepEqual(errors,[]);
  assert(await page.getByRole('heading',{name:'Order profitability',exact:true}).isVisible(),'Profitability workspace must be visible');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Responsive layout overflows');
  await page.screenshot({path:output+'/eclipse-'+width+'.png',fullPage:true});await page.close();
  console.log('PASS automatic acquisition/packaging/postage, one save, manual postage, discount, advertising and legacy combined protection at '+width+'px');
 }
}finally{await browser.close();}
