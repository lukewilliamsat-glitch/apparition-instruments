// Read-only release 70 check. Exact file checks plus explicit validation of
// the email protection transform. No tokens, customers, or form submissions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {chromium}=require('playwright')
const host='https://apparitioninstruments.co.uk', expectedContact='mailto:luke@apparitioninstruments.co.uk'
const sha=s=>createHash('sha256').update(s).digest('hex')
const build='b48d74f658ce279b99cf478088b59645d51e43ff'
const failures=[]
async function checked(label,run){
 try {await run()} catch(e){failures.push(label);console.error('FAIL '+label,String(e.message).slice(0,205))}
}
async function get(uri) {
 const r=await fetch(host+uri,{redirect:'error',signal:AbortSignal.timeout(15000)})
 assert.equal(r.status,200)
 return Buffer.from(await r.arrayBuffer())
}
function compareHTML(actual,expected) {
 let scripts=0,links=0
 const rewrite=actual.replace(/<script (?:data-cfasync="false" )?(?:defer )?src="\/cdn-cgi\/scripts\/[a-f0-9]+\/cloudflare-static\/email-decode\.min\.js"(?: data-cfasync="false")?(?: defer)?><\/script>/g,()=>{scripts++;return ''})
  .replace(/href="\/cdn-cgi\/l\/email-protection#[0-9a-fA-F]+"/g,()=>{links++;return 'href="'+expectedContact+'"'})
 const same=rewrite===expected
 console.log('HTML bytes',Buffer.byteLength(actual),'Cloudflare contact links',links,'Cloudflare scripts',scripts,'all other bytes exact',same)
 if(!same){
  let i=0;while(i<Math.min(expected.length,rewrite.length)&&rewrite[i]===expected[i])i++
  const sample=s=>s.slice(Math.max(i-20,0),i+120).replace(/[a-f0-9]{20,}/gi,'[id]')
  console.log('First differing byte context:',sample(expected),sample(rewrite))
 }
 assert(same&&scripts===1&&links>=1&&links<=2,'Unexpected HTML changes')
}
async function main(){
 const pins={
  'newsletter/index.html':'578bd5b25090644cee8eda97166889b1e3fb66d6d1b3ec706f7c562660c5f158',
  'newsletter/style.css':'403ed49cb3bebcdeb72064b21eb93af37a3424ac826fe6f37d03681b5fa72878',
  'newsletter/app.mjs':'7d5d3cee5b64582684ce50bf858135ced39f0c6192ff2dbaf190c4a8a2e37b25',
  'admin/newsletters/index.html':'d58d95b5b116aec102fbe73d233ac65d2579dd44ea830b37651afc259dc1ff5e',
  'admin/newsletters/app.mjs':'47d0e0f273e3995a08911862de5df9bbf766095bf083f6bd4d953a8761ddf6df'
 }
 for(const [name,pin] of Object.entries(pins)){
  const file=fs.readFileSync(path.join(__dirname,'site',name));assert.equal(sha(file),pin)
  let route='/'+name.replace('index.html','')
  const routes=name.endsWith('.html')?[route,route+'?build=herald3-'+build]:[route,route+'?v=herald3',route+'?build=herald3-'+build]
  for(const uri of routes)await checked(uri,async()=>{
   const body=await get(uri)
   if(sha(body)===pin){console.log('Exact bytes',uri);return}
   if(name==='newsletter/index.html')return compareHTML(body.toString('utf8'),file.toString('utf8'))
   throw Error('Unexpected response '+sha(body))
  })
 }
 await checked('home',async()=>{assert.equal(sha(await get('/')),'f100670e3c4ea9c5185ee8499ca71b70266b885e6f69cb8fe9897cfb40afebe2');console.log('Exact home page')})
 const b=await chromium.launch({executablePath:process.env.CHROME})
 try{
  for(const js of [true,false])await checked(js?'browser':'no-script',async()=>{
   const ctx=await b.newContext({javaScriptEnabled:js,serviceWorkers:'block',viewport:{width:390,height:844}})
   const blocked=[],errs=[]
   await ctx.route('**/*',r=>{
    const req=r.request()
    if(req.method()!=='GET'){blocked.push(req.method());return r.abort()}
    if(new URL(req.url()).origin!==host)return r.abort()
    return r.continue()
   })
   const p=await ctx.newPage()
   p.setDefaultTimeout(6500);p.on('pageerror',e=>errs.push(e.name))
   const page=host+'/newsletter/'
   await p.goto(page,{waitUntil:'domcontentloaded'})
   if(!js){
    const fallback=await p.locator('noscript a').getAttribute('href')
    console.log('No-script contact points straight to the workshop',fallback===expectedContact)
    assert.equal(fallback,expectedContact)
   }else{
    const form=p.locator('#join-letter')
    await form.waitFor({state:'visible'})
    assert.equal(await form.locator('input[type=email]').inputValue(),'')
    assert.equal(await form.locator('[name=consent]').isChecked(),false)
    assert.equal(await form.locator('[name=consent]').getAttribute('required'),'')
    assert.equal(await p.locator('.letter-links a').last().getAttribute('href'),expectedContact)
    assert.equal(await p.locator('#offer').isVisible(),false)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
    for(const action of ['confirm','stop']){
     await p.goto('about:blank')
     await p.goto(page+'#'+action+'=00000000-0000-4000-8000-000000000000',{waitUntil:'domcontentloaded'})
     await p.locator('#verify').waitFor({state:'visible'})
     assert.equal(p.url(),page);assert.equal(await form.isVisible(),false)
     assert.equal(await p.locator('#offer').isVisible(),false)
     assert.match(await p.locator('#verify').innerText(),action==='stop'?/unsubscribe/i:/confirm/i)
    }
    assert.deepEqual(errs,[])
    console.log('Contact, opt-in, mobile layout, fragment removal, explicit confirmation and unsubscribe passed')
   }
   assert.deepEqual(blocked,[]);await ctx.close()
  })
 }finally{await b.close()}
 assert.deepEqual(failures,[])
 console.log('PASS release 70. Read-only verification complete.')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
