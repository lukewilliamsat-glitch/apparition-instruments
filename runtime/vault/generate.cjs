const {chromium}=require('playwright');
const {build}=require('../spectre/node_modules/esbuild');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const bundle=await build({entryPoints:[__dirname+'/export.mjs'],bundle:true,write:false,format:'esm',loader:{'.woff2':'dataurl'},nodePaths:[path.resolve('runtime/spectre/node_modules')]});
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage();
 page.on('console',m=>console.log(m.text().slice(0,160)));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='https://fixture.test')return r.abort();
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<canvas style="width:480px;height:400px"></canvas>'});
  if(u.pathname==='/export.mjs')return r.fulfill({contentType:'application/javascript',body:bundle.outputFiles[0].text});
  return r.fulfill({path:'static'+u.pathname});
 });
 await page.goto('https://fixture.test/');
 const dir='static/assets/specimens/';
 fs.mkdirSync(dir,{recursive:true});
 for(const id of ['SV-020','SV-021']){
  const {base64,...info}=await page.evaluate(async id=>(await import('/export.mjs')).generate(id),id);
  const dest=dir+id.toLowerCase();
  const raw=path.join(__dirname,id+'.raw.glb');
  fs.writeFileSync(raw,Buffer.from(base64,'base64'));
  try{
   require('node:child_process').execFileSync('gltfpack',['-i',raw,'-o',dest+'.glb','-cc','-kn','-km','-ke','-vpf','-vp','16','-vn','12','-vt','14']);
  }finally{fs.unlinkSync(raw)}
  console.log(id,info,fs.statSync(dest+'.glb').size);
  const thumb=await page.evaluate(async file=>{
   const {createInspector}=await import('/specimen-vault/viewer.bundle.mjs');
   const viewer=createInspector(document.querySelector('canvas'),()=>{});
   await viewer.load(await (await fetch(file)).arrayBuffer());
   viewer.preset('front');
   if(file.includes('020'))viewer.lighting('detail');
   await viewer.thumbnail();
   const data=document.querySelector('canvas').toDataURL('image/webp',.94);
   viewer.destroy();return data.split(',')[1];
  },'/assets/specimens/'+id.toLowerCase()+'.glb');
  fs.writeFileSync(dest+'.webp',Buffer.from(thumb,'base64'));
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
