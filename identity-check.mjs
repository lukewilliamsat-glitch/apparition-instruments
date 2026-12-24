import {createClient} from './static/account/supabase-client.mjs';
import {publicBackendConfig as config} from './static/backend/public-config.mjs';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as pause} from 'node:timers/promises';
const site='https://apparitioninstruments.co.uk',origin='https://acdxpxvksvdwfajntzfx.supabase.co';
const check=(ok,stage)=>{if(!ok)throw new Error(stage)};
let stage='address and configuration';
async function checkAccount(){
  check(config.url===origin && process.env.GITHUB_RUN_ATTEMPT==='1','scope');
  // The published shop contact is the only allowed recipient. No customer data.
  const contact=readFileSync('static/privacy/index.html','utf8').match(/mailto:([a-z]+)@apparitioninstruments\.co\.uk"/)?.[1];
  check(contact==='luke','owner');
  const email=contact+'+welcome68-'+randomBytes(6).toString('hex')+'@apparitioninstruments.co.uk';
  const password=randomBytes(32).toString('base64url')+'Ab2!';
  const client=createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,flowType:'pkce',detectSessionInUrl:false}});
  // No customer credentials, retained tokens, or provider access. One sign-up
  // and a single login with the generated test secret after email confirmation.
  const auth=client.auth;
  const fail=e=>{if(e){console.log('Auth response',Number(e.status),/^[a-z_]+$/.test(e.code)?e.code:'unclassified');throw Error('auth')}};
  stage='registration';
  const reg=await auth.signUp({email,password,options:{emailRedirectTo:site+'/account/'}});
  fail(reg.error);
  try{
    check(!reg.data.session && reg.data.user?.email===email && !reg.data.user?.email_confirmed_at,'await confirmation');
    console.log('PASS one registration, email confirmation required. No session issued.');
    stage='confirmed account';
    await pause(285000);
    const login=await auth.signInWithPassword({email,password});fail(login.error);
    const who=await auth.getUser();fail(who.error);
    check(who.data.user.id===reg.data.user.id && who.data.user.email===email && who.data.user.email_confirmed_at,'confirmed');
    console.log('PASS confirmed QA identity matches original registration.');
    stage='read-only quotes';
    for (const code of ['APPARITION10',null]) {
      const resp=await fetch(origin+'/functions/v1/create-checkout',{method:'POST',headers:{
       apikey:config.publishableKey,Authorization:'Bearer '+login.data.session.access_token,'Content-Type':'application/json',Origin:site},
       redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify({action:'quote',code,
       items:[{product:'component',sku:'AI-CAP-CDE-225P-223J-200V-S01',quantity:1}]})});
      const q=await resp.json();
      if (code) check(resp.status===409&&q.message==='That code is unavailable for this basket.','inactive');
      else check(resp.status===200&&q.originalMinor===399&&q.subtotalMinor===399&&q.discountMinor===0&&q.delivery?.length,'ordinary');
      console.log('PASS',code?'verified new account passed eligibility, inactive rule refused':'normal quote GBP 3.99, delivery available');
    }
  } finally {
    if ((await auth.getSession()).data.session) {
      const out=await auth.signOut({scope:'local'});fail(out.error);
      console.log('Signed out only the disposable test session.');
    }
  }
}
checkAccount().catch(()=>{console.error('Stopped at',stage);process.exitCode=1});
