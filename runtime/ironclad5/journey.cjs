// Private, deterministic browser fixtures. No production network routes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1366,390,320]){
  const p=await browser.newPage({viewport:{width,height:930},isMobile:width<700,hasTouch:width<700});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),f=path.resolve('static'+u.pathname);
   if(u.hostname!=='fixture.test'||!f.startsWith(path.resolve('static')+'/'))return r.abort();
   if(f.endsWith('admin-gate.mjs'))return r.fulfill({body:'',contentType:'application/javascript'});
   return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
  });
  await p.goto('https://fixture.test/admin/ironclad/index.html?view=purchases');
  await p.evaluate(async()=>{
   document.body.classList.add('admin-authorized');
   const {mountArmoury}=await import('./app.mjs');
   const header={id:'po-uuid',reference:'PO / 25',revision:5,state:'partial',ordered_qty:13,received_qty:3,total_minor:300,charges:{freight:0}};
   const lines=[{id:'a',component_id:'c',name:'CDE 225P Orange Drop',quantity:10,received:2,merchandise_minor:200,allocation_minor:40},
    {id:'b',component_id:'r',name:'Dale',quantity:3,received:1,merchandise_minor:50,allocation_minor:10}];
   const components=[{id:'p',name:'Premium',sku:'AI-TB-PREMIUM-225P-1NF-150K',available:2,category:'treble-bleeds'},
    {id:'s',name:'Classic',sku:'AI-TB-CLASSIC-1NF',available:1,category:'treble-bleeds'},
    {id:'c',name:'225P',sku:'AI-CAP-CDE-225P-102K-S01',available:10,category:'capacitors'},
    {id:'f',name:'Film',sku:'AI-CAP-GEN-FILM-102-S01',available:99,category:'capacitors'},
    {id:'r',name:'CMF55',sku:'AI-RES-DALE-CMF55-150K-F-S01',available:10,category:'resistors'}];
   const recipes=[];
   window.writes=[];window.header=header;
   const rows=['Short','Short shaft'].map((shaft,i)=>({component_id:'pot'+i,name:'CTS A500K Push/Pull '+shaft,category:'pots',sku:'P'+i,physical:1,revision:null}));
   const {createArmouryRepository}=await import('./repository.mjs');
   const remote=createArmouryRepository({auth:{accessToken:async()=>'fake'},request:async()=>new Response(JSON.stringify({code:'23505',message:'duplicate key value violates unique constraint "receipts_po_id_reference_key"'}),{status:409,headers:{'content-type':'application/json'}})});
   mountArmoury(document.querySelector('#armoury'),{
    read:async v=>({inventory:rows,purchases:[structuredClone(header)],suppliers:[],batches:[{id:'old',component_id:'p',origin:'adjustment',cost_minor:null,measured:0,quantity:10,remaining:2}]})[v]||[],
    purchaseRead:async()=>structuredClone({header,lines,history:[]}),purchaseSummary:async()=>({}),
    checks:async()=>({inactive:['pot1'],orderCount:1,orders:[{id:'test',ref:'ABC',issue:'Missing saved cost'}],movementErrors:0,receiptErrors:0,reviews:[],reviewCount:0,market:0}),
    foundry:async()=>({components,recipes,history:[]}),
    history:async d=>({historical:true,stamp:'stamp',quantity:10,remaining:2,used:8,unitMicro:2549000,output:{before:2,after:2},parts:[{name:'C',before:10,after:0,take:10}],batch:d.batch}),
    write:async(id,op,d)=>{
     writes.push({id,op,d});
     if(op==='receive'&&writes.length===1)return remote.write(id,op,d);
     if(op==='foundrySave')recipes.push({...d,version:1});
     return {};
    }
   });
  });
  const click=name=>p.getByRole('button',{name,exact:true}).click(),field=name=>p.getByLabel(name,{exact:true});
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await click('Review purchase');await click('Fill outstanding');
  assert.equal(await field('Receive Dale').inputValue(),'2');assert(await field('Lot · Dale').isHidden());
  assert.equal(await field('Delivery receipt reference').inputValue(),'PO25-IN-R5-po-uuid');
  await fit();await click('Clear quantities');await field('Receive Dale').fill('1');await click('Review delivery');
  await p.getByText('Add 1 unit to stock?').waitFor();await click('Back');
  await click('Review delivery');await p.evaluate(()=>header.revision++);
  await click('Confirm delivery');await p.getByText(/This purchase has changed/).waitFor();
  assert.equal(await p.evaluate(()=>writes.length),0);
  await p.evaluate(()=>header.revision--);
  await click('Review delivery');await click('Confirm delivery');
  await p.getByText(/already on the purchase/).waitFor();
  await click('Review delivery');await click('Confirm delivery');
  await p.waitForFunction(()=>writes.length===2);
  const [a,b]=await p.evaluate(()=>writes);
  assert.equal(a.id,b.id);assert.deepEqual(a.d.lines,[{lineId:'b',quantity:1,lot:''}]);
  await click('Stock health');await p.getByText('Missing saved cost').waitFor();
  await p.getByText(/Similar components/).click();await fit();
  assert.equal(await p.getByRole('link',{name:'ABC'}).getAttribute('href'),'/admin/orders/?id=test');
  await click('Manufacturing');await field('Finished treble bleed').selectOption('s');await click('Use suggested parts');
  assert(await field('Capacitor only').isChecked());assert.equal(await field('Capacitor').inputValue(),'f');
  await field('Finished treble bleed').selectOption('p');await click('Use suggested parts');
  assert.equal(await field('Resistor').inputValue(),'r');assert.equal(await field('Capacitor').inputValue(),'c');
  assert.equal(await p.evaluate(()=>writes.length),2);await click('Save recipe');
  await p.getByText('Reconcile an earlier build').click();await field('Original finished stock entry').selectOption('old');
  await field('Total finished units counted now').fill('2');
  for(const x of await p.getByLabel(/Loose count/).all())await x.fill('0');
  await field('Build evidence and purchase reference').fill('Verified production sheet');
  await click('Preview reconciliation');await p.getByText(/8 used/).waitFor();await fit();
  assert(await p.getByRole('button',{name:'Deduct parts and link costs'}).isDisabled());
  await field('Total finished units counted now').fill('1');assert.equal(await p.getByText(/8 used/).count(),0);
  await field('Total finished units counted now').fill('2');await click('Preview reconciliation');
  await p.getByLabel(/I checked the recipe/).check();await click('Deduct parts and link costs');
  assert.deepEqual(await p.evaluate(()=>writes.map(x=>x.op)),['receive','receive','foundrySave','historicalBuild']);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS receipt, checks, recipes and historical reconciliation',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
