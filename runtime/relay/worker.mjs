import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=process.argv[2]||'fixture';
const hash=data=>createHash('sha256').update(data).digest('hex');
const input=fs.readFileSync(dir+'/handler.mjs','utf8');
assert.equal(hash(input),'682bc4a6bb5b2228ddc9164d919efc53ba5220c1d98527b7692b1fc44801dcf4');
const anchor='    if(!selected.length)return response(result);';
assert.equal(input.split(anchor).length,2);
// Reuse the authenticated account, order read, job lease and configured cutover.
// Keep exceptions isolated from the existing new-sale writer's failure budget.
const output="import {inspect} from './watch.mjs';\n"+input.replace(anchor,`    if(!selected.length){
     const key='fulfilment:coverage';
     try{
      const observations=await inspect({raw,locals,from:start,now,exact:async refs=>{
       const r=await readProvider(env,'api',ordersPath,access,{orderIds:refs.join(','),limit:'50'});
       check(r);return r.body;
      }});
      const receipt=await rpc('marketplace116a_fulfilment_watch',{p_job:body.job,p_subject:account.subject,
       p_observed_at:through,p_rows:observations});
      if(receipt?.checked!==observations.length)throw Error('Missing watch receipt');
     }catch{
      await rememberIssues([{key,kind:'fulfilment',detail:'Fulfilment check incomplete. Compare pending orders with eBay before packing.'}]).catch(()=>{});
     }
     return response(result);
    }`);
const helper=fs.readFileSync(new URL('watch.mjs',import.meta.url));
const manifest={'handler.mjs':hash(output),'watch.mjs':hash(helper)};
const file=new URL('worker.json',import.meta.url);
if(process.argv.includes('--record'))fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n');
else assert.deepEqual(manifest,JSON.parse(fs.readFileSync(file)));
fs.writeFileSync(dir+'/handler.mjs',output);fs.writeFileSync(dir+'/watch.mjs',helper);
console.log('Scheduled worker overlay verified',manifest);
