import pg from 'pg';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
assert.equal(process.env.PGHOST,'127.0.0.1');
assert.equal(process.env.PGDATABASE,'nexus_fixture');
const root='runtime/nexus-b1/', dir='runtime/nexus-ascension/assurance/';
const read=p=>readFileSync(p,'utf8');
const pinned=[
 [root+'eligibility.sql','bbd2d074717f69a7c62aab549a2855ba05985b46'],
 [root+'candidate.sql','196664bd489779d7fa4b5876b36aaf0c00c39505'],
 ['runtime/nexus-ascension/conflicts.sql','707e63476cb0bb350771656748b26fca08ad884e']
];
for(const [p,h] of pinned)assert.equal(execFileSync('git',['hash-object',p],{encoding:'utf8'}).trim(),h,p);
const body=p=>{
 const s=read(p).trim(), lines=s.split('\n');
 const begin=lines.findIndex(l=>/^begin;$/i.test(l.trim()));
 assert.ok(begin>=0 && lines.slice(0,begin).every(l=>!l.trim()||l.trim().startsWith('--')) && /^commit;$/i.test(lines.at(-1).trim()),p);
 return lines.slice(begin+1,-1).join('\n');
};
const signatures=[
 'public.command63_financial_save(uuid,bigint,text,uuid,jsonb)',
 'eclipse_finance.check_recorded_costs(uuid,jsonb)',
 'public.watchtower_b_test_orders(text,uuid,text)'
];
const hashes=['5e3572f44263c1438c9982ac0f4b50c3','4afe5589361e9544950fb809007d7c16','c41951d23256c668d1146407e801c91d'];
const introduced=[
 'public.command63_financial_nexus(uuid[],date,date,text,date,uuid)',
 'eclipse_finance.nexus_b1_row(public.orders)',
 'eclipse_finance.nexus_b1_calc(jsonb,jsonb,text)'
];
const prior=read(dir+'b1-originals.sql');
const restore=prior+'\n'+introduced.map(s=>'drop function '+s+';').join('\n')+'\n';
const holdPath=dir+'b1-provider-hold.sql';
assert.equal(execFileSync('git',['hash-object',holdPath],{encoding:'utf8'}).trim(),'a8d857e20380a781a23f5f7b4f69ac0c39163b46');
const forward=pinned.map(([p])=>'-- '+p+'\n'+body(p)).join('\n\n')+'\n\n'+read(holdPath);
const db=new pg.Client();await db.connect();const q=(s,p=[])=>db.query(s,p);
const state=async(sigs)=> (await q("select s.signature,md5(pg_get_functiondef(p.oid)) hash,p.proacl::text acl,pg_get_userbyid(p.proowner) owner from unnest($1::text[]) with ordinality s(signature,ord) left join pg_proc p on p.oid=to_regprocedure(s.signature) order by s.ord",[sigs])).rows;
const rows=async()=> (await q("select (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders,(select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance,(select count(*)::int from public.orders) n,(select count(*)::int from public.order_financial_records) f")).rows[0];
const acl=async()=> (await q("select has_function_privilege('anon',$1,'execute') anon,has_function_privilege('authenticated',$1,'execute') admin,has_function_privilege('service_role',$1,'execute') service",[introduced[0]])).rows[0];
try{
 await q(read(root+'fixture.sql'));
 for(const f of readdirSync(root+'fixture').sort())await q(read(root+'fixture/'+f).trim()+';');
 await q(prior);
 await q("revoke all on function public.watchtower_b_test_orders(text,uuid,text),public.command63_financial_save(uuid,bigint,text,uuid,jsonb),eclipse_finance.check_recorded_costs(uuid,jsonb) from public,anon,authenticated,service_role; grant execute on function public.watchtower_b_test_orders(text,uuid,text),public.command63_financial_save(uuid,bigint,text,uuid,jsonb) to authenticated;");
 const example=JSON.parse(read(root+'example.json'));
 example.fees.find(f=>f.category==='advertising').source='Admin recorded advertising fee';
 await q(read(root+'seed.sql').replace('EXAMPLE',JSON.stringify(example)));
 const before=await state(signatures);assert.deepEqual(before.map(x=>x.hash),hashes);
 assert.deepEqual(before.map(x=>x.acl),['{postgres=X/postgres,authenticated=X/postgres}','{postgres=X/postgres}','{postgres=X/postgres,authenticated=X/postgres}']);
 const baseline=await rows();assert.equal(baseline.n,260);assert.equal(baseline.f,260);
 const absent=async()=>assert.ok((await state(introduced)).every(x=>x.hash===null));
 await absent();
 // Both installation and recovery run inside explicit transactions in the disposable database.
 await q('begin;set local lock_timeout=\'2s\';set local statement_timeout=\'25s\';');
 await q(forward);
 assert.deepEqual(await acl(),{anon:false,admin:true,service:false});
 const result=(await q("select public.command63_financial_nexus(array[(select id from orders order by id limit 1)]) v")).rows[0].v;
 assert.equal(result.records.length,1);
 assert.equal(result.records[0].calculation.contributionMinor,145);
 await q('savepoint signed_fixture');
 await q("update public.order_financial_records set document=jsonb_set(document,'{fees,1,source}',to_jsonb('Signed eBay Finances evidence'::text)) where order_id=(select id from orders order by id limit 1)");
 const signedBefore=await rows();
 const signed=(await q("select public.command63_financial_nexus(array[(select id from orders order by id limit 1)]) v")).rows[0].v.records[0];
 assert.equal(signed.kind,'review');
 assert.equal(signed.calculation.contributionMinor,null);
 assert.equal(signed.calculation.partialMinor,null);
 assert.ok(signed.calculation.conflicts.includes('Signed advertising attribution requires reconciliation'));
 assert.deepEqual(await rows(),signedBefore);
 await q('rollback to savepoint signed_fixture');
 assert.deepEqual(await rows(),baseline);
 console.log('First-wave signed advertising hold: manual contribution retained; signed source requires review; saved financial document unchanged');
 const installed=await state([...signatures,...introduced]);
 assert.ok(installed.every(x=>x.hash!==null));
 assert.notEqual(installed[0].hash,before[0].hash);
 assert.notEqual(installed[1].hash,before[1].hash);
 assert.notEqual(installed[2].hash,before[2].hash);
 assert.deepEqual(await rows(),baseline);
 await q('rollback;');
 assert.deepEqual(await state(signatures),before);await absent();assert.deepEqual(await rows(),baseline);
 console.log('Atomic installation and transactional rollback: exact original definitions/ACL and 260 order/finance hashes retained');
 await q('begin;');await q(forward);await q('commit;');
 assert.deepEqual(await state([...signatures,...introduced]),installed);
 // Explicit reverse after a committed fixture installation, not a business-data reversal.
 await q('begin;');await q(restore);await q('commit;');
 assert.deepEqual(await state(signatures),before);await absent();assert.deepEqual(await rows(),baseline);
 console.log('Committed fixture installation and exact reverse definition recovery passed; existing rows unchanged');
 mkdirSync('assurance-seal',{recursive:true});
 writeFileSync('assurance-seal/forward-review.sql','-- REVIEW ONLY: transaction BODY, not a hosted installer. Requires target/ACL/recovery gates.\n'+forward+'\n');
 writeFileSync('assurance-seal/reverse-review.sql','-- REVIEW ONLY: definition recovery BODY; does not reverse business writes. Switch consumers first.\n'+restore);
 writeFileSync('assurance-seal/definition-fingerprints.json',JSON.stringify({before,installed,fixtureRows:baseline,status:'ISOLATED_B1_FIRST_WAVE_WITH_SIGNED_AD_HOLD'},null,2));
}finally{await db.end();}
