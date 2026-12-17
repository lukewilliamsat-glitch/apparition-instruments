const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 let errors=[];
 try{
 for(const size of [1440,1280,390]){
 for(const name of ['wiring-kits','interactive-tools','les-paul-kits','circuit-forge','signal']){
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
 await p.waitForTimeout(650);await p.evaluate(()=>document.fonts.ready);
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
async function verify(p,name,size,out,width){}
