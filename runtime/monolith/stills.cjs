// Render the same transparent scene used on the site, without remote requests.
const {chromium}=require('playwright'), fs=require('fs'),path=require('path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-webgl','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',e=>console.error(e.message));page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,340))});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://monolith.test'||route.request().method()!=='GET')return route.abort();
   const name=url.pathname;
   const root=path.resolve(name.startsWith('/monolith/')?'runtime/monolith/site':'static');
   const file=path.resolve(root,'.'+name);
   if(!file.startsWith(root+'/'))return route.abort();
   return route.fulfill({path:file,...(name.endsWith('.mjs')?{contentType:'text/javascript'}:{})});
  });
  await page.goto('https://monolith.test/index.html');
  await page.evaluate(async()=>{
   const {createStage}=await import('/monolith/stage.mjs');
   const canvas=document.createElement('canvas'),stage=await createStage(canvas,new AbortController().signal);
   window.render=(pose,width,quality)=>{
    stage.resize(width,width*2/3,1);stage.draw(pose);
    return [canvas.toDataURL('image/webp',quality).split(',')[1],stage.meshCount];
   };
  });
  const renders={hero:{},pool:{yaw:-.38,roll:-.66,pitch:-.16},flight:{spread:1,advance:.46},final:{advance:1},cap:{part:'cap'},pot:{part:'pot'},detail:{zoom:2.16,y:8,x:5,pitch:.06},study:{part:'pot',pitch:-1.48,yaw:-.37,zoom:1.41},mark:{part:'cap',zoom:1.68,y:-5,pitch:.18},gild:{pitch:.13,yaw:-.41,roll:.05},fall:{pitch:-.27,roll:.21,yaw:.06},silver:{part:'pot',yaw:-.23,pitch:-1.98,roll:.71,zoom:1.43,y:1.9}};
  for(const [name,pose] of Object.entries(renders)){
   const [data,n]=await page.evaluate(p=>window.render(p,2016,.94),pose);
   const file=Buffer.from(data,'base64');
   console.log(name,n,file.length);
   fs.writeFileSync('preview/'+name+'.webp',file);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
