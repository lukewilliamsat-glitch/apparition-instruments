const {chromium}=require('playwright'), {setup,origin}=require('./kit-test.cjs');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});try{
for(const width of [1440,390]){
const c=await b.newContext({viewport:{width,height:940},reducedMotion:'reduce'}),errors=await setup(c);const p=await c.newPage();p.on('pageerror',e=>console.log('PAGE',e.message));
await p.goto(origin+'/circuit-forge/');await p.waitForTimeout(950);
await p.screenshot({path:'qa-before/'+width+'.jpg'});console.log(errors.slice(0,20),await p.locator('body').innerText().then(s=>s.slice(0,840)));
await c.close();}
}finally{await b.close()}})()
