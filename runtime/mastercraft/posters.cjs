// Local offline poster renderer. The engine, shaders and framing match the live views.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {build}=require('../spectre/node_modules/esbuild');
(async()=>{
 const out=await build({absWorkingDir:__dirname,entryPoints:['showroom.mjs'],format:'esm',loader:{'.woff2':'dataurl'},bundle:true,
  nodePaths:[__dirname+'/../spectre/node_modules'],write:false});
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage();
  p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(-400))});
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='https://fixture.test')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
   if(u.pathname==='/model.mjs')return route.fulfill({contentType:'application/javascript',body:out.outputFiles[0].text});
   if(/^\/visual\/mastercraft\/(sv-017.glb|woods.webp)$/.test(u.pathname))return route.fulfill({path:'runtime/mastercraft/'+path.basename(u.pathname)});
   if(!/^\/assets\/(phantasm-home109|bleed115d)\/sv-00[124]\.glb$/.test(u.pathname))return route.abort();
   return route.fulfill({path:'static'+u.pathname});
  });
  await p.goto('https://fixture.test/');
  await p.evaluate(async()=>{
   window.canvas=document.querySelector('canvas');
   const mod=await import('/model.mjs');const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});window.viewer=mod.mount(canvas,gl);
  });
  for(const [file,w,h] of [['hero',1152,768],['open',1152,768],['lp',1260,840],['rear',1260,840],['pot',900,600],['cap',900,600],['bleed',900,600]]){
   if(process.argv[2]&&!process.argv.slice(2).includes(file))continue;
   const data=await p.evaluate(async({file,w,h})=>{
    const id=({open:'hero',rear:'lp'})[file]||file;
    await viewer.prepare(id);viewer.size(w,h,1);
    viewer.render(id,{t:1.3,amount:+['rear','open'].includes(file),q:.58});
    return canvas.toDataURL('image/webp',file==='hero'||file==='open'?.79:.91).split(',')[1];
   },{file,w,h});
   const raw=Buffer.from(data,'base64');console.log(file,raw.length);
   fs.writeFileSync(path.join(__dirname,file+'.webp'),raw);
  }
 }finally{await browser.close()}
})();
