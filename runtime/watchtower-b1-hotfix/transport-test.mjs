import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const {createAuthenticatedRepositoryTransport}=await import(pathToFileURL(resolve(root,'backend/providers.mjs')));
const requests=[];
const transport=createAuthenticatedRepositoryTransport({accessToken:async()=>'fixture-token'},{
 config:{url:'https://fixture.supabase.co',publishableKey:'sb_publishable_fixture'},
 request:async(url,options)=>{requests.push({url,options});return new Response('[]',{headers:{'content-type':'application/json'}});}
});
for(const resource of ['rpc/marketplace116c_order_retention','rpc/watchtower_b_test_orders','rpc/watchtower_b_archive_tests']){
 const response=await transport.send(resource,{method:'POST',body:{p_action:'list'}});
 assert.deepEqual(await response.json(),[]);
 const r=requests.at(-1);
 assert.equal(r.url,'https://fixture.supabase.co/rest/v1/'+resource);
 assert.equal(r.options.headers.Authorization,'Bearer fixture-token');
 assert.equal(r.options.headers.apikey,'sb_publishable_fixture');
 assert.equal(r.options.method,'POST');
}
await assert.rejects(()=>transport.send('rpc/unapproved_fixture'),/Unsupported Admin repository resource/);
assert.equal(requests.length,3);
console.log('Real authenticated transport forwards only allowed order management resources');
