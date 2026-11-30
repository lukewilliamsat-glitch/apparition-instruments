import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1280,390]){
 const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!=='http://127.0.0.1:8796')return route.abort();if(u.pathname.endsWith('/admin-gate.mjs'))return route.fulfill({body:'',contentType:'text/javascript'});return route.continue();});
 await page.goto('http://127.0.0.1:8796/admin/workshop/');
 await page.evaluate(async()=>{
 const {mountAdminWorkspace}=await import('/admin/workshop/operations/operations.mjs');
 document.body.classList.add('admin-authorized');
 const customer={id:'10000000-0000-4000-8000-000000000001',kind:'customer',reference:'WS-CUSTOMER',status:'active',revision:1,data:{name:'Fixture Customer',email:'fixture@example.invalid'}};
 const instrument={id:'10000000-0000-4000-8000-000000000002',kind:'instrument',reference:'WS-INSTRUMENT',customer_id:customer.id,status:'active',revision:1,data:{manufacturer:'Epiphone',model:'Les Paul',serial:'FIXTURE'}};
 const quote={id:'10000000-0000-4000-8000-000000000003',kind:'quotation',reference:'WS-QUOTE',customer_id:customer.id,instrument_id:instrument.id,status:'draft',revision:1,created_at:'2026-11-30T12:00:00Z',data:{lines:[{id:'line',description:'Approved setup snapshot',kind:'labour',quantity:1,unit_pence:4500,discount_pence:500,minutes:60,service_id:'setup',category:'setup',component_id:'',cost_pence:321}],notes:'SECRET INTERNAL NOTE',pricing_note:'PRIVATE MATES RATE',customer_notes:'Bring the case',valid_until:'2026-12-10',acceptance:''}};
 const job={id:'10000000-0000-4000-8000-000000000004',kind:'job',reference:'WS-JOB',customer_id:customer.id,instrument_id:instrument.id,status:'in_progress',revision:1,created_at:'2026-11-30T12:00:00Z',data:{scope:'Approved setup',notes:'',parts:[],tasks:[{id:'task',label:'Initial inspection',done:false,waived:false,reason:''}],time:[],intake:{received_date:'2026-11-30'},estimated_minutes:60,labour_pence:4000,qc:'',collection:'',additional_work:'',approval_note:'',timer_started:'',links:{}}};
 let records=[customer,instrument,quote,job];window.saved=[];window.reads=[];
 const repo={read:async(kind,id,offset,search)=>{window.reads.push({kind,id});if(kind==='overview')return {counts:[],recent:[]};return {records:records.filter(r=>(kind==='history'?r.instrument_id===id:r.kind===kind)&&(!id||kind==='history'||r.id===id)),audit:[]};},catalogue:async()=>({services:[{id:'setup',name:'Standard setup',description:'Catalogue current description',price_pence:4500,category:'setup',status:'published'}]}),write:async body=>{window.saved.push(body);const r={...records.find(x=>x.id===body.p_id),...body.p_record,id:body.p_id,revision:body.p_revision+1,reference:'WS-SAVED',created_at:'2026-11-30T12:00:00Z'};records=records.filter(x=>x.id!==r.id).concat(r);return r;}};
 window.workspace=await mountAdminWorkspace({document,auth:{subscribe:fn=>{window.endSession=fn;return ()=>{};}},services:{operations:repo}});
 });
 await page.getByRole('button',{name:'Quotations',exact:true}).click();
 await page.getByRole('button',{name:/WS-QUOTE/}).click();
 await page.getByLabel('Line discount (£ total)',{exact:true}).fill('7.50');
 await page.getByRole('button',{name:'Save record',exact:true}).click();
 await page.waitForFunction(()=>window.saved.length===1);
 assert.equal(await page.evaluate(()=>window.saved[0].p_record.data.lines[0].discount_pence),750);
 await page.getByRole('button',{name:'Customer quotation / print / copy',exact:true}).click();
 const exported=await page.locator('#customer-quotation pre').textContent();assert(exported.includes('£37.50'));assert(exported.includes('Fixture Customer'));assert(!exported.includes('SECRET'));assert(!exported.includes('PRIVATE MATES'));assert(!exported.includes('321'));
 await page.getByRole('button',{name:'Close quotation',exact:true}).click();
 await page.getByRole('button',{name:'Job cards',exact:true}).click();await page.getByRole('button',{name:/WS-JOB/}).click();
 await page.getByLabel('Completed',{exact:true}).check();
 await page.getByRole('button',{name:'Add manual time',exact:true}).click();await page.getByLabel('Actual minutes',{exact:true}).fill('30');await page.getByLabel('Work / correction explanation',{exact:true}).fill('Fixture bench work');
 await page.getByLabel('Final quality-control report',{exact:true}).fill('All controls checked');await page.getByLabel('Customer handover / collection: date and details',{exact:true}).fill('Collected today');
 await page.getByLabel('Status',{exact:true}).selectOption('completed');await page.getByRole('button',{name:'Save record',exact:true}).click();await page.waitForFunction(()=>window.saved.length===2);
 const saved=await page.evaluate(()=>window.saved[1]);assert.equal(saved.p_record.data.tasks[0].done,true);assert.equal(saved.p_record.data.time[0].minutes,30);assert.equal(saved.p_record.status,'completed');assert(saved.p_record.data.intake.received_date);
 assert((await page.locator('#record-editor').textContent()).includes('not net profit'));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');
 await page.evaluate(()=>window.endSession());assert.equal(await page.locator('#workshop-content').textContent(),'');assert.equal(await page.locator('#customer-quotation').textContent(),'');
 assert.equal(errors.length,0,errors.join('\n'));await page.close();
 }
 console.log('PASS desktop/mobile: quote line edits, privacy-safe customer export, checklist/time/intake/QC collection, no overflow and session concealment');
}finally{await browser.close();}
