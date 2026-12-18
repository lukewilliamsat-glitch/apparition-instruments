const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:1120,height:830}});
 const requests=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='https://fixture.test')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="/specimen-vault/vault.css"><main id="vault-root"></main>'});
  if(u.pathname.endsWith('.glb'))requests.push(u.pathname);
  return route.fulfill({path:'static'+u.pathname});
 });
 await p.goto('https://fixture.test/');
 const records=[];
 for(const [id,name,count,tris] of [['SV-020','Apparition Humbucker',10,66938],['SV-021','Premium Orange Drop Treble Bleed',14,74754]]){
  const public_url='/assets/specimens/'+id.toLowerCase()+'.glb';
  const buf=fs.readFileSync('static'+public_url);
  assert(buf.length<2500000&&buf.readUInt32LE(8)===buf.length);
  const doc=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)));
  assert(doc.extensionsRequired.includes('EXT_meshopt_compression'));
  assert([...doc.images,...doc.buffers].every(a=>!a.uri));
  const nodes=doc.nodes.filter(n=>n.mesh!=null);
  assert.equal(nodes.length,count);
  assert.equal(nodes.flatMap(n=>doc.meshes[n.mesh].primitives).reduce((n,m)=>n+doc.accessors[m.indices].count/3,0),tris);
  records.push({id,name,public_url,state:'approved',representative:true,manufacturer:'Apparition Instruments',category:id==='SV-020'?'pickups':'treble-bleeds'});
 }
 await p.evaluate(async specimens=>{
  const {mountAdminWorkspace}=await import('/specimen-vault/app.mjs');
  await mountAdminWorkspace({auth:{},services:{vault:{read:async()=>({specimens,assets:[],associations:[],products:[]})}}});
 },records);
 await p.waitForFunction(()=>[...document.querySelectorAll('.vault-card img')].filter(x=>x.naturalWidth>0).length===2);
 assert.equal(requests.length,0);
 fs.mkdirSync('review',{recursive:true});
 for(const s of [...records,records[0]]){
  await p.locator('[data-specimen="'+s.id+'"]').click();
  await p.waitForFunction(name=>document.querySelector('#vault-status').textContent.startsWith(name+' loaded.'),s.name,{timeout:12000});
  await p.getByRole('button',{name:'Front',exact:true}).click();
  await p.locator('#vault-canvas').screenshot({path:'review/'+s.id+'.png'});
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,records.map(s=>s.public_url));
 console.log('PASS Vault thumbnails, inspection, triangle counts, self-contained models and cached revisit');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
