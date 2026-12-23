import assert from 'node:assert/strict';
import {startCheckout} from './checkout/create-checkout/index.ts';
const env={get:k=>({STRIPE_SECRET_KEY:'sk_live_fixture',SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'public',SUPABASE_SERVICE_ROLE_KEY:'fixture'})[k]};
const owner='10000000-0000-4000-8000-000000000001';
for(const mode of ['guest','new','returning','other','bad-auth','unavailable']){
 let checks=0,quotes=0;
 const request=async(url,options)=>{let p=new URL(url).pathname;
  if(p==='/auth/v1/user')return new Response(JSON.stringify({id:owner,aud:'authenticated',role:'authenticated',email:'buyer@example.test',email_confirmed_at:'2026-12-23'}),{status:mode==='bad-auth'?401:200});
  if(p.endsWith('/welcome_first_order_eligible')){checks++;assert.equal(JSON.parse(options.body).p_owner,owner);return new Response(JSON.stringify(mode!=='returning'),{status:mode==='unavailable'?503:200});}
  if(p.endsWith('/coronation122b_quote')){quotes++;return new Response(JSON.stringify({subtotalMinor:359}));}
  throw Error('Unexpected request '+p);
 };
 const result=await startCheckout(new Request('https://fixture.invalid',{method:'POST',headers:mode==='guest'||mode==='other'?{}:{Authorization:'Bearer '+('a'.repeat(30))},body:JSON.stringify({action:'quote',items:[{product:'component'}],code:mode==='other'?'OTHER':'APPARITION10'})}),env,request);
 assert.equal(result.status,{guest:401,new:200,returning:409,other:200,'bad-auth':401,unavailable:503}[mode],mode);
 assert.equal(checks,['new','returning','unavailable'].includes(mode)?1:0,mode);
 assert.equal(quotes,['new','other'].includes(mode)?1:0,mode);
}
console.log('Six isolated welcome quote/identity cases passed; no external requests.');
