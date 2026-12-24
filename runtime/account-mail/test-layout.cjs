const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'templates'),subjects=require('./subjects.json'),meta=require('./messages.json');
const assets=path.resolve('assets'),out=path.resolve('captures');
const domain='https://apparitioninstruments.co.uk';
const links=['confirmation','recovery','magic_link','invite','email_change'];
const instructions={ConfirmationURL:'https://example.test/verify?token=sample&amp;type=signup&amp;redirect_to=example',Token:'483102',NewEmail:'an-exceptionally-long-customer-address-for-testing-text-wrapping-on-small-displays@example.test',Provider:'Google',FactorType:'TOTP'};
const expected=key=>[...(links.includes(key)?['ConfirmationURL']:[]),...(key==='email_change'?['NewEmail']:[]),...(key==='reauthentication'?['Token']:[]),...(key.startsWith('identity_')?['Provider']:[]),...(key.startsWith('mfa_factor_')?['FactorType']:[])].sort();
async function run(){
 assert.equal(Object.keys(subjects).length,13);
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 fs.mkdirSync(out,{recursive:true});
 try{
  const errors=[];
  // A fresh document in a separate context prevents in-memory image reuse
  // during the images-off test, even if the URLs are identical.
  async function inbox(images){
   const ctx=await browser.newContext({serviceWorkers:'block'});
   await ctx.route('**/*',route=>{
   const url=route.request().url();
   const name=['apparition-logo-email.png','the-violinist-email.png'].find(n=>url===domain+'/assets/'+n);
   if(!name){errors.push('Unexpected asset');return route.abort()}
   return images?route.fulfill({path:path.join(assets,name)}):route.abort()
   });
   return ctx.newPage();
  }
  const normal=await inbox(true),blocked=await inbox(false);
  for(const [key,subject] of Object.entries(subjects)){
   const raw=fs.readFileSync(path.join(src,key+'.html'),'utf8');
   assert(raw.includes('Apparition Instruments Limited<br>Registered in England &amp; Wales · Company No. 17454761</p>'));
   assert(!/\b[A-Z]{1,2}[0-9][0-9A-Z]?\s?[0-9][A-Z]{2}\b/i.test(raw),'Unexpected postal address in '+key);
   assert(Buffer.byteLength(raw)<9000 && subject.length<=70 && !/[\r\n{}]/.test(subject));
   assert(!/<(?:script|form|iframe|input|object|embed|svg)\b|\bon\w+\s*=|javascript:|data:|url\(|@import/i.test(raw));
   assert.deepEqual([...raw.matchAll(/{{ \.(\w+) }}/g)].map(m=>m[1]).sort(),expected(key));
   const html=raw.replace(/{{ \.(\w+) }}/g,(_,k)=>instructions[k]);
   assert(!html.includes('{{'));
   for(const width of [320,390,720,360]){
    const images=width!==360,page=images?normal:blocked;
    await page.setViewportSize({width,height:640});
    await page.setContent(images?html:html.replace(/<style>[\s\S]*?<\/style>/,''));
    const q=await page.evaluate(()=>({
      width:document.documentElement.scrollWidth,h1:document.querySelector('h1').textContent,body:document.body.innerText,
      links:[...document.links].map(a=>[a.href,a.innerText,a.getBoundingClientRect().height]),
      images:[...document.images].map(i=>[i.naturalWidth,i.alt]),count:document.querySelectorAll('h1').length
    }));
    assert(q.width<=width+1,key+' overflow '+width+' → '+q.width);
    assert.equal(q.count,1);assert.equal(q.h1,meta[key].headline);
    assert.equal(q.images.length,2);assert.equal(q.images[0][1],'Apparition Instruments');
    assert.deepEqual(q.images.map(t=>t[0]),images?[760,420]:[0,0]);
    assert.equal(q.links.length,links.includes(key)?2:1);
    assert.equal(q.links.at(-1)[0],domain+'/contact/');
    if(links.includes(key)){
     assert.equal(q.links[0][0],instructions.ConfirmationURL.replaceAll('&amp;','&'));
     assert(q.links[0][2]>=44 && q.links[0][1]===meta[key].action);
    }
    if(key==='reauthentication')assert(q.body.includes(instructions.Token));
    assert(q.body.includes('17454761'));
    if(width!==320&&(width!==360||links.includes(key)))await page.screenshot({path:path.join(out,key+'-'+width+'.png'),fullPage:true});
   }
   console.log('PASS',key,'320, 390, 720px and 360px without images or head styles');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
