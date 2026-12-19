// Isolated browser tests only. Use the repository's component and assembly seeds.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
exports.launch=()=>chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
exports.page=async (b,width,mode,route,height=850,root='static')=>{
 const p=await b.newPage({viewport:{width,height},isMobile:width<690,hasTouch:width<690,reducedMotion:mode==='motion'?'no-preference':'reduce'});
 const req=[],errors=[];p.setDefaultTimeout(24000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url()),url=u.pathname;req.push(url);
  if(u.origin!=='https://fixture.test'){
   const paused=mode==='paused';
   const state=paused?'ORDERS_PAUSED':'OPEN';
   const store={state,desired_state:state,customer_title:'Ordering paused',customer_message:'Please check back',pause_from:'2020-01-01T00:00:00Z'};
   return r.fulfill({json:url.endsWith('/get_site_operations')?{store,server_time:new Date().toISOString()}:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  }
  const f=path.resolve(root+url+(url.endsWith('/')?'index.html':''));
  if(!f.startsWith(path.resolve(root)+'/')||!fs.existsSync(f))return r.abort();
  if(['/admin/assembly-repository.mjs','/admin/component-repository.mjs','/components/catalogue.mjs'].includes(url)){
   let body=fs.readFileSync(f,'utf8').replace("typeof window==='undefined'","true");
   if(url==="/admin/component-repository.mjs"&&mode!=="depleted")body=body.replace("async list(){return store.list();}","async list(){return store.list().map(x=>({...x,stock:30}));}");
   if(url==='/components/catalogue.mjs'&&mode!=='empty')body=body.replace("if(typeof document!=='undefined'","if(false").replace('records.filter(p=>p.active','records.map(p=>({...p,stock:p.id==="sbe-200"?0:9,individually:p.individually||["bleed-premium","cde-715p-600"].includes(p.id),salePrice:p.salePrice??p.kitPrice})).filter(p=>p.active');
   return r.fulfill({body,contentType:'application/javascript'});
  }
  return r.fulfill({path:f});
 });
 await p.goto('https://fixture.test'+route,{waitUntil:'domcontentloaded'});
 return {p,req,errors};
};
