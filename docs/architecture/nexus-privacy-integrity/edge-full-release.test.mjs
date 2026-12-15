import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const d=JSON.parse(await readFile(new URL('./edge-full-release-candidate.json',import.meta.url),'utf8'));
const dir=await mkdtemp(join(tmpdir(),'nexus-full-edge-'));
const hash=s=>createHash('sha256').update(s).digest('hex');
const manifest={};
const actor='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002';
const clock=()=>Date.parse('2026-12-15T12:00:00Z');
const fakeSecret='a'.repeat(64);
const cfg={SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service'};
const get=k=>cfg[k];
const json=(v,status=200)=>Response.json(v,{status});
const request=(body,headers={})=>new Request('https://fixture.invalid',{method:'POST',headers,body:JSON.stringify(body)});
try{
 for(const [slug,p] of Object.entries(d.packages)){
  assert.equal(Object.keys(p.originals).length,15);
  assert.equal(p.verify_jwt,slug==='marketplace116');
  const candidate={...p.originals,...p.replacements};
  assert.deepEqual(Object.keys(candidate).sort(),Object.keys(p.originals).sort());
  assert.equal(candidate[p.entrypoint],p.originals[p.entrypoint]);
  manifest[slug]={version:p.version,verify_jwt:p.verify_jwt,entrypoint:p.entrypoint,original:{},candidate:{}};
  for(const [kind,files] of [['original',p.originals],['candidate',candidate]]){
   const folder=join(dir,slug,kind);await mkdir(folder,{recursive:true});
   for(const [name,source] of Object.entries(files)){
    assert(/^[a-z0-9-]+\.(mjs|ts)$/.test(name));
    for(const m of source.matchAll(/from\s+['"](\.\/[^'"]+)['"]/g))assert(Object.hasOwn(files,m[1].slice(2)),slug+' missing '+m[1]);
    await writeFile(join(folder,name),source);
    manifest[slug][kind][name]=hash(source);
   }
   for(const name of Object.keys(files).filter(n=>n.endsWith('.mjs')))await import(pathToFileURL(join(folder,name)).href);
  }
  const load=n=>import(pathToFileURL(join(dir,slug,'candidate',n)).href);
  const {createHandler}=await load('handler.mjs');
  let calls=[];
  let pending=1,operation='Listing stock',claimed=true;
  const fakeFetch=async(url,init={})=>{
   const u=new URL(url);
   assert.equal(u.hostname,'acdxpxvksvdwfajntzfx.supabase.co','Unexpected network target; fixture prohibits real requests');
   const body=init.body?JSON.parse(init.body):null;
   calls.push({path:u.pathname,body});
   if(u.pathname==='/auth/v1/user')return json({id:actor});
   const rpc=u.pathname.split('/').at(-1);
   if(rpc==='marketplace116_server'&&body.p_action==='connection')return json({});
   if(rpc==='marketplace116b_privacy_operator'&&body.p_action==='status')return json({pending,testVerified:true});
   if(rpc==='marketplace116a_admin'&&body.p_action==='settings')return json(body.p_data);
   if(rpc==='marketplace116b_operational'&&body.p_action==='scheduler-hash')return json(hash(fakeSecret));
   if(rpc==='marketplace116a_job'&&body.p_action==='begin')return json(claimed?{actor,operation}:null);
   if(rpc==='marketplace116a_job'&&body.p_action==='finish')return json(true);
   throw Error('Unexpected fixture RPC '+rpc+' '+body?.p_action);
  };
  const handler=createHandler(get,fakeFetch,clock);
  assert.equal((await handler(request({action:'settings'}))).status,401);assert.equal(calls.length,0);
  assert.equal((await handler(request({action:'settings'},{Origin:'https://untrusted.invalid'}))).status,405);assert.equal(calls.length,0);
  for(const op of ['Order import','Financial reconciliation']){
   for(const val of [1,null]){
    pending=val;calls=[];
    const res=await handler(request({action:'settings',setting:{operation:op,enabled:true,minutes:5,revision:1}},{Authorization:'Bearer fixture-token'}));
    assert.equal(res.status,403,slug+' pending hold');assert(!calls.some(x=>x.path.endsWith('/marketplace116a_admin')));
   }
   pending=1;calls=[];
   const disabled=await handler(request({action:'settings',setting:{operation:op,enabled:false,minutes:5,revision:1}},{Authorization:'Bearer fixture-token'}));
   assert.equal(disabled.status,200);assert(calls.some(x=>x.path.endsWith('/marketplace116a_admin')));
  }
  const reader=await handler(request({action:'settings',setting:{operation:'Order retrieval',enabled:true,minutes:60,revision:1}},{Authorization:'Bearer fixture-token'}));
  assert.equal(reader.status,200);
  if(slug==='marketplace116a-jobs'){
   const scheduler=createHandler(get,fakeFetch,clock,{scheduled:true});calls=[];
   assert.equal((await scheduler(request({job}))).status,401);assert.equal(calls.length,0);
   assert.equal((await scheduler(request({job},{'x-marketplace-scheduler':'not-a-hash'}))).status,401);assert.equal(calls.length,0);
   assert.equal((await scheduler(request({job},{'x-marketplace-scheduler':'b'.repeat(64)}))).status,401);
   const hdr={'x-marketplace-scheduler':fakeSecret};
   for(operation of ['Listing stock','Dispatch']){
    calls=[];assert.equal((await scheduler(request({job},hdr))).status,409);
    assert(calls.some(x=>x.body?.p_action==='finish'&&x.body.p_code==='Unsupported capability'));
   }
   claimed=false;calls=[];assert.equal((await scheduler(request({job},hdr))).status,204);
   assert(!calls.some(x=>x.body?.p_action==='finish'));
  }
  const orders=await load('orders.mjs');
  const line={lineItemId:'FixtureLine',quantity:1};
  assert.throws(()=>orders.dispatchPayload([line,line],null,null,new Date(clock()).toISOString()),/Duplicate dispatch lines/);
  const map={listing:'123456789012',sku:'fixture-cap',kind:'component',target:'fixture-component',active:true};
  assert.equal(orders.mappingFor({legacyItemId:'123456789012',sku:'FIXTURE-CAP'},[],[map,{...map,target:'other'}]).issue,'Ambiguous seller SKU or variation mapping');
  console.log(slug+' full source graph, HTTP pending holds, disable/reader continuity and mapping/dispatch guards passed');
 }
 console.log('FULL_EDGE_SOURCE_SEAL '+JSON.stringify(manifest));
 console.log('Two complete 15-file packages: original and candidate graphs imported; no real network or provider calls');
}finally{await rm(dir,{recursive:true,force:true});}
