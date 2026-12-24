const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME})
 try{
 fs.mkdirSync('qa-letters',{recursive:true})
 for(const width of [390,1440]){
 const p=await browser.newPage({viewport:{width,height:900}}), base='https://apparitioninstruments.co.uk',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',calls=[],errors=[]
 let issues=[]
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await p.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:2e9})))
 await p.route('**/*',r=>{
 const u=new URL(r.request().url()),path=u.pathname
 if(u.origin===base){
 const file='static'+path+(path.endsWith('/')?'index.html':'')
 return fs.existsSync(file)?r.fulfill({path:file}):r.abort()
 }
 let json=[]
 if(path.endsWith('/user'))json={id}
 if(path.includes('admin_members'))json=[{user_id:id}]
 if(path.endsWith('apparition-newsletter')){
 const x=r.request().postDataJSON();calls.push(x.action)
 if(x.action==='save')issues=[{...x,id,edited:new Date()}]
 json=x.action==='desk'?{active:1,pending:0,removed:0,members:[{email:'fixture@example.invalid',state:'active',confirmed:new Date()}],issues}:{ok:true,done:true}
 }
 return r.fulfill({json,headers:{'Access-Control-Allow-Origin':base}})
 })
 await p.goto(base+'/newsletter/')
 await p.fill('input[type=email]','test@example.invalid')
 await p.click('#join-letter button');assert(!calls.includes('join'))
 await p.check('[name=consent]');await p.click('#join-letter button');await p.waitForSelector('#join-letter',{state:'hidden'})
 await p.goto(base+'/news/');await p.goto(base+'/newsletter/#stop='+id)
 assert(!calls.includes('stop'));await p.click('#verify');await p.getByText(/unsubscribed\./i).waitFor()
 await p.goto(base+'/admin/newsletters/')
 await p.getByText('fixture@example.invalid').waitFor()
 await p.fill('#subject','New components');await p.fill('#body','Bench update');await p.click('#editor button.gold')
 await p.getByText('Review & send').click()
 assert(await p.isDisabled('#approve'));assert(!calls.includes('launch'))
 await p.fill('#phrase','SEND 1');await p.click('#approve')
 await p.getByText(/Queue processed/).waitFor()
 assert.equal(calls.filter(x=>x==='launch').length,1)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await p.screenshot({path:'qa-letters/admin-'+width+'.jpg',fullPage:true})
 assert.deepEqual(errors,[])
 await p.close()
 }
 }finally{await browser.close()}
})()
