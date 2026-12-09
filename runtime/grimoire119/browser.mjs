import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.argv[2]),errors=[];
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  const file=resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(root+'/'))throw Error('Invalid path');
  res.setHeader('Content-Type',({'.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/grimoire/');
 await page.getByLabel('Search guides').fill('taper');
 assert.equal(await page.locator('[data-category]:visible').count(),1);
 await page.getByLabel('Category',{exact:true}).selectOption('Capacitors');
 await page.getByText('No guides match.',{exact:false}).waitFor();
 await page.getByLabel('Search guides').fill('');
 assert.equal(await page.locator('[data-category]:visible').count(),2);
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.goto(origin+'/initiation/?g='+encodeURIComponent(JSON.stringify({guitar:'les-paul',wiring:'50s',neckCap:'0.022',bridgeCap:'0.047',bleed:'none'}))+'&order=private');
 await page.getByRole('button',{name:'Show installation QR code'}).click();
 await page.locator('#installation-code canvas').waitFor({timeout:10000}).catch(async error=>{throw Error(JSON.stringify({text:await page.locator('main').innerText(),errors}),{cause:error});});
 const target=await page.locator('#installation-article').getAttribute('href');
 assert(!target.includes('private'));
 assert(target.includes('50s'));
 assert((await page.locator('#installation-link').textContent()).includes('50s'));
 assert.deepEqual(errors,[]);
 console.log('Desktop and mobile library filtering, empty state, configuration reference and private-parameter-free QR passed');
}finally{await browser.close();await new Promise(r=>server.close(r));}
