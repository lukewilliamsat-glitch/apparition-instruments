import {reviewFinance,reconcileFinance} from './reconciliation.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {providerJSON} from './provider-json.mjs';
import {ukFinanceSigner} from './sign.mjs';
import {orderIdentity,projectOrder,publicOrder,importPayload,reviewFingerprint,financeEvidence,pence} from './orders.mjs';

const APP='https://apparitioninstruments.co.uk';
const ROOT='https://acdxpxvksvdwfajntzfx.supabase.co';
const ordersPath='/sell/fulfillment/v1/order',financePath='/sell/finances/v1/transaction',payoutPath='/sell/finances/v1/payout';
const scopes={identity:'commerce.identity.readonly',orders:'sell.fulfillment.readonly',finance:'sell.finances'};
const scope=key=>'https://api.ebay.com/oauth/api_scope/'+scopes[key];
const id=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hash=value=>createHash('sha256').update(value).digest('hex');
const providerHost=(kind,env)=>kind+(env==='sandbox'?'.sandbox':'')+'.ebay.com';
const tokenRoute='/identity/v1/oauth2/token',identityRoute='/commerce/identity/v1/user';

class Problem extends Error {
 constructor(message,status=409){super(message);this.status=status;}
}
export function createHandler(get,fetcher=fetch,clock=Date.now){
 const cache=new Map(),inflight=new Map();
 const settings=env=>{
  const prefix=env==='sandbox'?'EBAY116_SANDBOX_':'EBAY116_';
  return {id:get(prefix+'CLIENT_ID'),secret:get(prefix+'CLIENT_SECRET'),ru:get(prefix+'RUNAME'),
   expected:get(prefix+'SELLER'),cutover:Date.parse(get(prefix+'CUTOVER')??''),
   pem:get(prefix+'SIGNING_PEM'),jwe:get(prefix+'SIGNING_JWE'),expiry:Date.parse(get(prefix+'SIGNING_EXPIRES_AT')??'')};
 };
 const configReady=c=>c.id&&c.secret&&c.ru&&c.expected;
 function transport(env){
  const api=providerHost('api',env),signed=providerHost('apiz',env);
  return providerJSON((url,method)=>{
   if(url.host===api&&url.pathname===tokenRoute)return method==='POST'&&!url.search;
   if(url.host===api&&method==='GET')return url.pathname===ordersPath||url.pathname.startsWith(ordersPath+'/');
   return url.host===signed&&method==='GET'&&[identityRoute,financePath,payoutPath].includes(url.pathname);
  },fetcher);
 }
 async function readProvider(env,kind,pathname,access,params={},extraHeaders={}){
  const host=providerHost(kind,env),url=new URL('https://'+host+pathname);
  url.search=new URLSearchParams(params);
  return transport(env)({url:url.href,method:'GET',timeoutMs:7000,maxBytes:900000,
   headers:{Authorization:'Bearer '+access,Accept:'application/json','X-EBAY-C-MARKETPLACE-ID':'EBAY_GB',...extraHeaders}});
 }
 async function acquireToken(env,c,body){
  const response=await transport(env)({url:'https://'+providerHost('api',env)+tokenRoute,method:'POST',timeoutMs:7000,maxBytes:20000,
   headers:{Authorization:'Basic '+Buffer.from(c.id+':'+c.secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams(body).toString()});
  const data=response.body;
  if(response.status!==200||typeof data?.access_token!=='string'||!Number.isSafeInteger(data.expires_in))throw new Problem('eBay authorisation needs review.');
  return data;
 }
 async function token(env,c,account,kind,db){
  if(!configReady(c)||!account.subject)throw new Problem('Seller consent is required in Settings.');
  if(Date.parse(account.expiresAt)<=clock())throw new Problem('Seller consent expired. Reconnect in Settings.');
  const key=[env,account.subject,account.expiresAt,kind].join('|'),saved=cache.get(key);
  if(saved?.until>clock()+60000)return saved.value;
  if(inflight.has(key))return inflight.get(key);
  const work=(async()=>{
   const refresh=await db('token');
   if(!refresh)throw new Problem('Seller consent is unavailable. Reconnect in Settings.');
   const data=await acquireToken(env,c,{grant_type:'refresh_token',refresh_token:refresh,scope:scope(kind)});
   cache.set(key,{value:data.access_token,until:clock()+data.expires_in*1000});
   return data.access_token;
  })();
  inflight.set(key,work);
  try{return await work;}finally{inflight.delete(key);}
 }
 function check(response){
  if(response.status===401||response.status===403){cache.clear();throw new Problem('eBay permission or seller consent requires review.');}
  if(response.status===429)throw new Problem('eBay rate limit reached. Try again later.',429);
  if(response.status>=500)throw new Problem('eBay is temporarily unavailable.',503);
  if(response.status!==200&&response.status!==204)throw new Problem('eBay did not return the requested record.',response.status===404?404:409);
 }
 async function pages(read,field,{max=10,limit=50}={}){
  const rows=[];
  for(let page=0;page<max;page++){
   const response=await read({limit:String(limit),offset:String(page*limit)});
   check(response);
   if(response.status===204)return rows;
   const current=response.body?.[field];
   if(!Array.isArray(current)||current.length>limit)throw new Problem('Unexpected eBay page.');
   rows.push(...current);
   if(!response.body.next)return rows;
  }
  throw new Problem('Result exceeds this read window. Select a shorter date range.');
 }
 async function database(actor,env,action,data={}){
  const key=get('SUPABASE_SERVICE_ROLE_KEY');
  const response=await fetcher(ROOT+'/rest/v1/rpc/marketplace116_server',{method:'POST',redirect:'error',
   headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({p_actor:actor,p_env:env,p_action:action,p_data:data}),signal:AbortSignal.timeout(9000)});
  if(!response.ok){await response.body?.cancel();throw new Problem(response.status===403?'Admin access required.':'The operation could not be verified against current local records.',response.status===403?403:409);}
  return response.json();
 }
 function headers(){return {'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
  'Access-Control-Allow-Origin':APP,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};}
 return async function handle(request){
  const origin=request.headers.get('Origin'),response=(value,status=200)=>Response.json(value,{status,headers:headers()});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:headers()});
  try{
   if(request.method!=='POST'||origin&&origin!==APP)return response({error:'Method or origin unavailable'},405);
   const auth=request.headers.get('Authorization')??'',key=get('SUPABASE_ANON_KEY');
   if(!auth.startsWith('Bearer ')||!key||!get('SUPABASE_SERVICE_ROLE_KEY'))return response({error:'Admin sign-in required'},401);
   const profile=await fetcher(ROOT+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},redirect:'error',signal:AbortSignal.timeout(7000)});
   if(!profile.ok)return response({error:'Admin sign-in required'},401);
   const {id:actor}=await profile.json();
   if(!id.test(actor??''))return response({error:'Admin sign-in required'},401);
   const reader=request.body?.getReader();
   if(!reader)return response({error:'Request body required'},400);
   const decoder=new TextDecoder();let input='',bytes=0;
   for(;;){const {done,value}=await reader.read();if(done)break;
    bytes+=value.length;if(bytes>32000){await reader.cancel();return response({error:'Request too large'},413);}
    input+=decoder.decode(value,{stream:true});}
   const body=JSON.parse(input+decoder.decode()),{action,env='production'}=body;
   if(!['production','sandbox'].includes(env))return response({error:'Invalid environment'},400);
   const db=(op,data)=>database(actor,env,op,data);
   const account=await db('connection'),c=settings(env),configured=!!configReady(c);
   const status=()=>({configured,connected:!!account.subject,signing:!!(c.jwe&&c.pem&&c.expiry>clock()),env,
    expiresAt:account.expiresAt,cutover:Number.isFinite(c.cutover)?new Date(c.cutover).toISOString():null});
   if(action==='overview')return response({...await db('overview'),...status()});
   if(action==='locals')return response({rows:await db('locals')});
   if(action==='defer'){
    if(!Array.isArray(body.ids)||body.ids.length>100||body.ids.some(value=>!id.test(value)))throw new Problem('Invalid queue selection');
    return response({saved:await db('defer',{ids:body.ids})});
   }
   if(action==='mapping')return response({mapping:await db('mapping',body.mapping)});
   if(action==='investigate'){
    if(!Array.isArray(body.refs)||body.refs.length>100||body.refs.some(ref=>!orderIdentity(ref)))throw new Problem('Invalid review selection');
    return response({saved:await db('review',{decision:'investigate',refs:body.refs})});
   }
   if(action==='connect'){
    if(!configured)throw new Problem('Developer keyset configuration is awaiting approval.');
    const state=randomBytes(32).toString('base64url');
    await db('consentStart',{hash:hash(state)});
    const url=new URL('https://'+providerHost('auth',env)+'/oauth2/authorize');
    url.search=new URLSearchParams({client_id:c.id,redirect_uri:c.ru,response_type:'code',scope:Object.keys(scopes).map(scope).join(' '),state});
    return response({url:url.href});
   }
   if(action==='callback'){
    if(!configured||!/^[-\w]{43}$/.test(body.state??'')||typeof body.code!=='string'||body.code.length>4096)throw new Problem('Invalid eBay consent response.');
    if(!await db('consentTake',{hash:hash(body.state)}))throw new Problem('Consent expired or was already used.');
    const t=await acquireToken(env,c,{grant_type:'authorization_code',code:body.code,redirect_uri:c.ru});
    const identity=await readProvider(env,'apiz',identityRoute,t.access_token);check(identity);
    const e=identity.body,who=e?.username??e?.userName;
    if(e?.registrationMarketplaceId!=='EBAY_GB'||!e.userId||![who,e.userId].includes(c.expected))
     throw new Problem('Consent does not match the configured UK seller.');
    const seconds=t.refresh_token_expires_in;
    if(typeof t.refresh_token!=='string'||!Number.isSafeInteger(seconds)||seconds<=0||seconds>700*86400)throw new Problem('Renewable seller consent was not returned.');
    await db('bind',{subject:e.userId,seller:who||e.userId,refresh:t.refresh_token,expiresAt:new Date(clock()+seconds*1000).toISOString()});
    cache.clear();return response({connected:true});
   }
   const overview=await db('overview');
   const item=row=>projectOrder(row,overview.catalogue,overview.mappings,Number.isFinite(c.cutover)?c.cutover:null);
   if(action==='orders'){
    const dates=[Date.parse(body.from),Date.parse(body.to)];
    if(dates.some(v=>!Number.isFinite(v))||dates[0]>=dates[1]||dates[1]-dates[0]>90*86400000)throw new Problem('Choose a date range of up to 90 days.');
    const access=await token(env,c,account,'orders',db);
    if(!await db('syncStart'))throw new Problem('An order read is already running.');
    const through=new Date(dates[1]).toISOString();
    try{
     const initial=Date.parse(overview.sync?.through_at),incremental=body.incremental===true&&Number.isFinite(initial)&&initial-300000<dates[1];
     const from=new Date(incremental?Math.max(dates[0],initial-300000):dates[0]).toISOString();
     const raw=await pages(params=>readProvider(env,'api',ordersPath,access,{...params,
      filter:(incremental?'lastmodifieddate':'creationdate')+':['+from+'..'+through+']'}),'orders');
     const dedup=[...new Map(raw.map(row=>[row.orderId,row])).values()].map(item);
     const locals=await db('locals',{refs:dedup.flatMap(row=>[row.ref,...(row.legacy?[row.legacy]:[])])});
     const existing=new Map(locals.map(row=>[row.external_reference.toLowerCase(),row]));
     let dispatched=0;
     for(const row of dedup.filter(row=>existing.has(row.ref.toLowerCase())&&['NOT_STARTED','IN_PROGRESS','FULFILLED'].includes(row.fulfilment))){
      if(await db('dispatchObserved',{ref:row.ref,fulfilled:row.fulfilment==='FULFILLED'}))dispatched++;
     }
     await db('syncEnd',{ok:true,through,orders:dedup.length,dispatched});
     return response({dispatched,rows:dedup.map(row=>({...publicOrder(row),local:existing.get(row.ref.toLowerCase())??existing.get(row.legacy?.toLowerCase())??null,fingerprint:reviewFingerprint(row)}))});
    }catch(error){await db('syncEnd',{ok:false,through}).catch(()=>{});throw error;}
   }
   if(action==='compare'){
    const access=await token(env,c,account,'orders',db);
    const local=await db('locals');
    const selected=Array.isArray(body.refs)?local.filter(row=>body.refs.includes(row.id)):local.slice(0,20);
    if(selected.length>30)throw new Problem('Select up to 30 local orders per comparison.');
    const ids=selected.map(row=>row.external_reference).filter(orderIdentity),results=[];
    if(ids.length){
     const batch=await readProvider(env,'api',ordersPath,access,{orderIds:ids.join(','),limit:'50'});check(batch);
     if(!Array.isArray(batch.body?.orders))throw new Problem('eBay comparison data is unavailable.');
     results.push(...batch.body.orders.map(item));
    }
    const lookup=new Map(results.flatMap(row=>[row.ref,row.legacy].filter(Boolean).map(ref=>[ref.toLowerCase(),publicOrder(row)])));
    return response({rows:selected.map(row=>({local:row,provider:lookup.get(row.external_reference?.toLowerCase())??null}))});
   }
   if(action==='financeCompare'){
    if(!id.test(body.id??''))throw new Problem('Existing order required.');
    return response(reviewFinance(await db('financeRecord',{id:body.id})));
   }
   if(action==='financeApply'){
    if(!Array.isArray(body.selection)||!body.selection.length||body.selection.length>20)throw new Problem('Select up to 20 orders.');
    const results=[];
    for(const entry of body.selection)try{
     if(!id.test(entry.id??'')||!id.test(entry.requestId??''))throw new Problem('Invalid selection.');
     const record=await db('financeRecord',{id:entry.id}),view=reviewFinance(record);
     if(view.basis!==entry.basis||view.revision!==entry.revision)throw new Problem('Financial record changed. Refresh the comparison.');
     for(const field of entry.fields??[]){
      const candidate=view.fields.find(value=>value.name===field.name);
      if(!candidate||candidate.value!==field.value||JSON.stringify(candidate.ids)!==JSON.stringify(field.ids))throw new Problem('Provider evidence changed. Refresh before applying.');
     }
     const names=entry.fields.map(x=>x.name);
     const document=reconcileFinance(record,names,{revision:entry.revision,includeDifferences:body.includeDifferences===true});
     const receipt=await db('financeSave',{id:entry.id,ref:record.ref,basis:entry.basis,revision:entry.revision,
      requestId:entry.requestId,fields:names,document});
     results.push({id:entry.id,outcome:receipt.outcome,revision:receipt.revision});
    }catch(error){results.push({id:entry.id,error:error instanceof Problem?error.message:'Evidence could not be committed. Check the financial revision before retrying.'});}
    return response({results});
   }
   if(action==='import'){
    if(env!=='production')throw new Problem('Import is available only for verified production buyers.',403);
    if(!Number.isFinite(c.cutover))throw new Problem('Production import cutover must be configured.');
    if(!Array.isArray(body.selection)||body.selection.length>10||new Set(body.selection.map(x=>x.ref)).size!==body.selection.length||
      body.selection.some(x=>!orderIdentity(x.ref)||typeof x.fingerprint!=='string'||!id.test(x.requestId)))throw new Problem('Select up to ten eligible orders.');
    const access=await token(env,c,account,'orders',db);
    const selected=await readProvider(env,'api',ordersPath,access,{orderIds:body.selection.map(x=>x.ref).join(','),limit:'50'});check(selected);
    if(!Array.isArray(selected.body?.orders))throw new Problem('Order revalidation did not return eBay evidence.');
    const byRef=new Map(selected.body.orders.map(row=>[row.orderId,row])),results=[];
    for(const x of body.selection)try{
     const current=byRef.get(x.ref);if(!current)throw new Problem('eBay order unavailable for revalidation.');
     results.push({ref:x.ref,...await db('import',importPayload(item(current),account.subject,x.requestId,x.fingerprint))});
    }catch(error){results.push({ref:x.ref,error:error instanceof Problem?error.message:'Order requires mapping, price or stock review. Check Orders before retrying.'});}
    return response({results});
   }
   if(action==='finances'){
    if(!c.jwe||!c.pem||!(c.expiry>clock()))throw new Problem('UK Finances signing key is unavailable or expired.');
    const access=await token(env,c,account,'finance',db);
    const sign=ukFinanceSigner({environment:env,now:clock,vault:{signingKey:()=>({account:'seller',environment:env,privateKeyPem:c.pem,jwe:c.jwe,expiresAt:c.expiry})}});
    const end=clock(),start=end-14*86400000,range=':['+new Date(start).toISOString()+'..'+new Date(end).toISOString()+']';
    const signed=async(path,filter,field)=>pages(async params=>{
     const url='https://'+providerHost('apiz',env)+path;
     const signature=await sign({method:'GET',url,account:'seller'});
     return readProvider(env,'apiz',path,access,{...params,filter:filter+range},signature);
    },field,{max:8,limit:50});
    const transactions=await signed(financePath,'transactionDate','transactions');
    const payoutRows=await signed(payoutPath,'payoutDate','payouts');
    const qualified=[...new Map(transactions.map(financeEvidence).filter(Boolean).map(x=>[x.id,x])).values()];
    for(let index=0;index<qualified.length;index+=125)await db('financialStage',{rows:qualified.slice(index,index+125)});
    return response({transactions:qualified,
     payouts:payoutRows.map(x=>({id:x.payoutId,at:x.payoutDate,amount:pence(x.amount),status:x.payoutStatus}))});
   }
   return response({error:'Unknown action'},400);
  }catch(error){
   return response({error:error instanceof Problem?error.message:'The operation could not be completed. No provider payload was retained.'},error instanceof Problem?error.status:409);
  }
 };
}
