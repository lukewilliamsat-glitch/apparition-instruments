const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const manifest=require('./paths.json');
const bundle=Object.keys(manifest).find(key=>key.endsWith('/collection.mjs'));
exports.viewer='/'+path.posix.dirname(bundle)+'/';
exports.launch=()=>chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
exports.page=async(b,width=1366,mode='motion',route='/wiring-kits/',height=900)=>{
 const p=await b.newPage({viewport:{width,height},reducedMotion:mode==='calm'?'reduce':'no-preference',
  javaScriptEnabled:mode!=='no-script',hasTouch:width<690,isMobile:width<690});
 const req=[],errors=[];p.setDefaultTimeout(24000);
 p.on('pageerror',err=>errors.push(err.message));
 p.on('console',m=>{if(/INVALID_OPERATION|not compiled|shader error/i.test(m.text()))errors.push(m.text())});
 await p.addInitScript(mode=>{
  if(mode==='save')Object.defineProperty(navigator,'connection',{value:{saveData:true}});
  const get=HTMLCanvasElement.prototype.getContext;
  window.contexts=new Set();
  HTMLCanvasElement.prototype.getContext=function(id,...args){
   if(id==='webgl2'&&mode==='no-gl')return null;
   const gl=get.call(this,id,...args);if(id==='webgl2'&&gl)window.contexts.add(gl);
   return gl;
  };
  window.framesDrawn=0;
  const proto=window.WebGL2RenderingContext?.prototype;
  if(proto){
   const draw=proto.drawElements;
   proto.drawElements=function(...args){window.framesDrawn++;return draw.apply(this,args)};
  }
 },mode);
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());req.push(u.pathname);
  if(u.origin!=='https://fixture.test')return r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
  const f=path.resolve('static'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
  if(!f.startsWith(path.resolve('static')+'/')||!fs.existsSync(f))return r.abort();
  if(mode==='no-guitar'&&f.endsWith('/sv-017.glb')||mode==='no-wood'&&f.endsWith('/woods.webp'))return r.abort();
  if(mode==='missing'&&f.endsWith('sv-001.glb')||mode==='module'&&f.endsWith('showroom.mjs'))return r.abort();
  if(u.pathname==='/admin/assembly-repository.mjs'||u.pathname==='/admin/component-repository.mjs'){
   let body=fs.readFileSync(f,'utf8').replace("typeof window==='undefined'","true");
   if(f.endsWith('assembly-repository.mjs')){
    if(mode==='unavailable')body=body.replace('list(){return store.list();}',"list(){return store.list().map(x=>({...x,kitDefinition:{...x.kitDefinition,builderEnabled:false}}))}");
    if(mode==='empty')body=body.replace('list(){return store.list();}',"list(){return []}");
   }
   return r.fulfill({body,contentType:'application/javascript'});
  }
  return r.fulfill({path:f});
 });
 await p.goto('https://fixture.test'+route);
 return {p,req,errors};
};
