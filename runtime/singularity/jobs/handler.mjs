import {mirror,dispatch,unimported} from './outbound.mjs';
import {confirmRefunds} from './refund-proof.mjs';
import {buyerHashes} from './deletion.mjs';
import {chooseNew,makeProof} from './autonomy-import-plan.mjs';
import {completeNewSaleIdentity} from './new-sale-identity.mjs';
import {readStableEvidence} from './trading-stable-evidence.mjs';
import {SaxesParser} from './saxes-local.mjs';
import {withAttribution} from './d4-normalize.mjs';
import {distinctFinanceObservations} from './d4d-guards.mjs';
import {historyWindows} from './history.mjs';
import {reviewFinance,reconcileFinance} from './reconciliation.mjs';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {providerJSON} from './provider-json.mjs';
import {ukFinanceSigner} from './sign.mjs';
import {provisionFinanceKey, operationalSummary, reconcileOperationalOrders, validateFinanceKey} from './operations.mjs';
import {projectOrder} from './autonomy-orders.mjs';
import {orderIdentity,publicOrder,importPayload,reviewFingerprint,financeEvidence,pence} from './orders.mjs';

const clearCancellation=row=>row?.cancelStatus?.cancelState==='NONE_REQUESTED' &&
 (row.cancelStatus.cancelRequests==null || (Array.isArray(row.cancelStatus.cancelRequests) && row.cancelStatus.cancelRequests.length===0));
const APP='https://apparitioninstruments.co.uk';
const ROOT='https://acdxpxvksvdwfajntzfx.supabase.co';
const ordersPath='/sell/fulfillment/v1/order',financePath='/sell/finances/v1/transaction',payoutPath='/sell/finances/v1/payout';
const scopes={identity:'commerce.identity.readonly',orders:'sell.fulfillment.readonly',finance:'sell.finances'};
const scope=key=>key==='stock'?'https://api.ebay.com/oauth/api_scope':key==='dispatch'?'https://api.ebay.com/oauth/api_scope/sell.fulfillment':'https://api.ebay.com/oauth/api_scope/'+scopes[key];
const id=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hash=value=>createHash('sha256').update(value).digest('hex');
const providerHost=(kind,env)=>kind+(env==='sandbox'?'.sandbox':'')+'.ebay.com';
const tokenRoute='/identity/v1/oauth2/token',identityRoute='/commerce/identity/v1/user';

class Problem extends Error {
 constructor(message,status=409){super(message);this.status=status;}
}
export function createHandler(get,fetcher=fetch,clock=Date.now,{scheduled=false}={}){
 const cache=new Map(),inflight=new Map();
 let schedulerDigest;
 const settings=env=>{
  const prefix=env==='sandbox'?'EBAY116_SANDBOX_':'EBAY116_';
  return {id:get(prefix+'CLIENT_ID'),secret:get(prefix+'CLIENT_SECRET'),ru:get(prefix+'RUNAME')?.trim(),
   expected:get(prefix+'SELLER')?.trim(),activation:env==='sandbox'||get('EBAY116_ACTIVATION_APPROVED')==='true',
   privacy:env==='sandbox'||(get('EBAY116_DELETION_ENABLED')==='true'&&/^[A-Za-z0-9_-]{32,128}$/.test(get('EBAY116_DELETION_SALT')??'')&&
    /^[A-Za-z0-9_-]{32,80}$/.test(get('EBAY116_DELETION_VERIFICATION_TOKEN')??'')),
   cutover:Date.parse(get(prefix+'CUTOVER')??''),
   pem:get(prefix+'SIGNING_PEM'),jwe:get(prefix+'SIGNING_JWE'),expiry:Date.parse(get(prefix+'SIGNING_EXPIRES_AT')??'')};
 };
 const configReady=c=>c.id?.trim()&&c.secret?.trim()&&c.ru?.trim()&&c.expected?.trim()&&c.compliance&&c.privacy;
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
 async function rpc(name,payload){
  const key=get('SUPABASE_SERVICE_ROLE_KEY');
  const response=await fetcher(ROOT+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',
   headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(9000)});
  if(!response.ok){await response.body?.cancel();throw new Problem(response.status===403?'Admin access or operational prerequisites are required.':'The operation could not be verified against current local records.',response.status===403?403:409);}
  return response.json();
 }
 function database(actor,env,action,data={},refined=false){
  return rpc(refined?'marketplace116a_admin':'marketplace116_server',{p_actor:actor,p_env:env,p_action:action,p_data:data});
 }
 const jobRpc=(job,action,code)=>rpc('marketplace116a_job',{p_job:job,p_action:action,p_code:code??null});
 const operational=(action,run=null,payload={})=>rpc('marketplace116b_operational',{p_action:action,p_run:run,p_payload:payload});
 const envSigning=c=>c.pem&&c.jwe&&c.expiry>clock()?{privateKeyPem:c.pem,jwe:c.jwe,expiresAt:c.expiry}:null;
 async function financeKey(env,c){
  return env==='production'?(await operational('key-read'))??envSigning(c):envSigning(c);
 }
 async function ensureFinanceKey(c,access){
  const current=await financeKey('production',c);
  if(current?.expiresAt>clock()+30*86400000)return current;
  if(!await operational('key-reserve'))return current;
  try{
   const next=await provisionFinanceKey({c,acquireToken,fetcher,clock});
   await validateFinanceKey(next,access,readProvider,clock);
   if(!await operational('key-store',null,next))throw Error('Finance key persistence failed');
   return next;
  }catch(error){
   if(current?.expiresAt>clock())return current;
   throw new Problem('UK Finance key provisioning failed at '+(error.stage??'secure storage')+'.',503);
  }
 }
 async function challenge(request){
  const supplied=request.headers.get('x-marketplace-scheduler');
  if(!supplied||supplied.length<32||supplied.length>160)return false;
  if(!/^[a-f0-9]{64}$/.test(supplied))return false;
  schedulerDigest??=await operational('scheduler-hash');
  return /^[a-f0-9]{64}$/.test(schedulerDigest??'')&&timingSafeEqual(Buffer.from(hash(supplied),'hex'),Buffer.from(schedulerDigest,'hex'));
 }
 function reportProblem(error){return error instanceof Problem?error.message:'The operation could not be completed.';}
 function headers(){return {'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
  'Access-Control-Allow-Origin':APP,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};}
 async function handle(request,trustedJob=null){
  const origin=request.headers.get('Origin'),response=(value,status=200)=>Response.json(value,{status,headers:headers()});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:headers()});
  try{
   if(request.method!=='POST'||origin&&origin!==APP)return response({error:'Method or origin unavailable'},405);
   let actor;
   if(trustedJob)actor=trustedJob.actor;
   else{
    const auth=request.headers.get('Authorization')??'',key=get('SUPABASE_ANON_KEY');
    if(!auth.startsWith('Bearer ')||!key||!get('SUPABASE_SERVICE_ROLE_KEY'))return response({error:'Admin sign-in required'},401);
    const profile=await fetcher(ROOT+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},redirect:'error',signal:AbortSignal.timeout(7000)});
    if(!profile.ok)return response({error:'Admin sign-in required'},401);
    ({id:actor}=await profile.json());
   }
   if(!id.test(actor??''))return response({error:'Admin sign-in required'},401);

   const reader=request.body?.getReader();
   if(!reader)return response({error:'Request body required'},400);
   const decoder=new TextDecoder();let input='',bytes=0;
   for(;;){const {done,value}=await reader.read();if(done)break;
    bytes+=value.length;if(bytes>32000){await reader.cancel();return response({error:'Request too large'},413);}
    input+=decoder.decode(value,{stream:true});}
   const body=JSON.parse(input+decoder.decode()),{action,env='production'}=body;
   if(!['production','sandbox'].includes(env))return response({error:'Invalid environment'},400);
   const db=(op,data)=>database(actor,env,op,data),administration=(op,data)=>database(actor,env,op,data,true);
   const privacy=(op,event=null,reference=null)=>rpc('marketplace116b_privacy_operator',{
     p_actor:actor,p_action:op,p_event:event,p_reference:reference});
    const account=await db('connection'),c=settings(env);
    const compliance=env==='production'?await privacy('status'):{testVerified:true,pending:0};
    c.compliance=compliance.testVerified===true;
    const configured=!!configReady(c);
    if(env==='production'&&['import','financeApply'].includes(action)&&!c.activation)
     throw new Problem('The commercial write capability still requires separate activation.',403);
    if(action==='outbound'){
     const op=trustedJob?.operation;
     if(!scheduled||!['Listing stock','Dispatch'].includes(op)||env!=='production'||!id.test(body.job??'')||!configured||!account.subject||compliance.scopeReady!==true||!Number.isFinite(c.cutover)||c.cutover>=clock())throw new Problem('Verified outbound job required.',403);
     const who=await readProvider(env,'apiz',identityRoute,await token(env,c,account,'identity',db));check(who);
     const e=who.body,seller=e?.username??e?.userName;
     if(e?.registrationMarketplaceId!=='EBAY_GB'||e.userId!==account.subject||![seller,e.userId].includes(c.expected))throw new Problem('UK seller mismatch.',403);
     const out=(p_action,p_data={})=>rpc('nexus_outbound',{p_job:body.job,p_subject:e.userId,p_action,p_data});
     const rows=await out('read');
     if(!Array.isArray(rows))throw new Problem('Missing outbound scope.',409);
     const access=await token(env,c,account,op==='Dispatch'?'dispatch':'stock',db);
     let report;
     if(op==='Dispatch'){
      const read=async path=>{const r=await readProvider(env,'api',path,access);check(r);return r.body;};
      report=await dispatch({rows,rpc:out,access,fetcher,read,clock});
     }else{
      const orders=await token(env,c,account,'orders',db),now=clock(),from=new Date(Math.max(c.cutover,now-604800000)).toISOString();
      const raw=await pages(params=>readProvider(env,'api',ordersPath,orders,{...params,filter:'creationdate:['+from+'..'+new Date(now).toISOString()+']'}),'orders');
      const refs=[...new Set(raw.flatMap(o=>[o.orderId,o.legacyOrderId]).filter(orderIdentity))],locals=[];
      for(let i=0;i<refs.length;i+=100){const list=await db('locals',{refs:refs.slice(i,i+100)});if(!Array.isArray(list))throw new Problem('Order read unavailable.',409);locals.push(...list);}
      report=await mirror({rows,rpc:out,access,seller:{username:seller,userId:e.userId},fetcher,unlinked:unimported(raw,locals,rows)});
     }
     if(await out('report',report)!==true)throw new Problem('Missing outbound report.',409);
     return response(report,outboundReportStatus(op,report));
    }
    if(action==='autonomyFinance'){
     if(env!=='production'||trustedJob?.operation!=='Financial reconciliation'||!id.test(body.job??'')||!configured||compliance.scopeReady!==true||!account.subject||Date.parse(account.expiresAt)<=clock())throw new Problem('Verified reconciliation capability required.',403);
     const result=await rpc('marketplace116a_autonomy_finance',{p_job:body.job});
     if(!result||!Number.isSafeInteger(result.examined)||!Number.isSafeInteger(result.applied)||!Number.isSafeInteger(result.deferred))throw new Problem('Reconciliation receipt unavailable.',503);
     if(result.stopped===true)throw new Problem('Reconciliation stopped for integrity review.',409);
     return response(result);
    }
    if(action==='privacyCases'||action==='privacyCloseTest'){
     if(env!=='production'||trustedJob)throw new Problem('Production Admin access required.',403);
     if(action==='privacyCases'){
      const [rows,triage]=await Promise.all([privacy('list'),operational('privacy-triage',null,{actor})]);
      return response({rows,triage});
     }
     if(body.confirmed!==true||!/^PRIV-[A-Z0-9]{4,60}$/.test(body.reference??'')||!(/^[0-9a-f]{64}$/.test(body.caseId??'')))
      throw new Problem('Confirm the eBay test delivery and enter its internal review reference.');
     return response(await privacy('close-test',body.caseId,body.reference));
    }
   const signingExpiry=(action==='settingsStatus'||action==='overview')&&env==='production'
    ?Date.parse((await operational('key-status'))?.expiresAt??''):NaN;
   const status=()=>({configured,connected:configured&&!!account.subject&&Date.parse(account.expiresAt)>clock(),signing:!!envSigning(c)||signingExpiry>clock(),env,
    expiresAt:account.expiresAt,cutover:Number.isFinite(c.cutover)?new Date(c.cutover).toISOString():null,commercialWriteApproved:c.activation,privacyTestVerified:c.compliance,privacyPending:compliance.pending});
   if(action==='settingsStatus'){
    const current=await administration('overview');
    if(!Array.isArray(current?.automation))throw new Problem('Automation settings are temporarily unavailable.',503);
    return response({...status(),automation:current.automation,
     oauthRuNameConfigured:Boolean(c.ru),oauthSellerConfigured:Boolean(c.expected),
     oauthApplicationConfigured:Boolean(c.id?.trim()&&c.secret?.trim()),privacyRuntimeConfigured:c.privacy});
   }
   if(action==='overview'){
    const [legacy,refined]=await Promise.all([db('overview'),administration('overview')]);
    return response({...legacy,...refined,...status()});
   }
   if(action==='locals')return response(await administration('locals',{q:body.q,from:body.from,through:body.through,offset:body.offset,status:body.status}));
   if(action==='products')return response({rows:await administration('products',{q:body.q,kind:body.kind})});
   if(action==='dismiss')return response({saved:await administration('dismiss',{key:body.key,reason:body.reason})});
   if(action==='settings'){
    if(body.setting?.enabled===true&&['Order import','Financial reconciliation'].includes(body.setting?.operation)&&compliance.scopeReady!==true)throw new Problem('Incomplete privacy identity coverage.',403);
    return response({setting:await administration('settings',body.setting)});
   }
   if(action==='defer'){
    if(!Array.isArray(body.ids)||body.ids.length>100||body.ids.some(value=>!id.test(value)))throw new Problem('Invalid queue selection');
    return response({saved:await db('defer',{ids:body.ids})});
   }
   if(action==='mapping')return response({mapping:await administration('mapping',body.mapping)});
   if(action==='investigate'){
    if(!Array.isArray(body.refs)||body.refs.length>100||body.refs.some(ref=>!orderIdentity(ref)))throw new Problem('Invalid review selection');
    return response({saved:await db('review',{decision:'investigate',refs:body.refs})});
   }
   if(action==='verifyConnection'){
     const access=await token(env,c,account,'identity',db);
     const reply=await readProvider(env,'apiz',identityRoute,access);check(reply);
     const e=reply.body,who=e?.username??e?.userName;
     if(e?.registrationMarketplaceId!=='EBAY_GB'||e.userId!==account.subject||![who,e.userId].includes(c.expected))
      throw new Problem('The connection does not match the configured UK seller.',403);
     return response({verified:true,marketplace:'EBAY_GB',seller:who||e.userId,expiresAt:account.expiresAt});
    }
    if(action==='connect'){
    if(!c.compliance)throw new Problem('The signed eBay test still needs confirmation in Privacy.');
    if(!c.privacy)throw new Problem('The registered eBay deletion callback configuration is unavailable.');
    if(!configured)throw new Problem('The production OAuth application, RuName or expected seller setting is unavailable.');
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
   if(action==='autonomyImport'){
    if(env!=='production'||trustedJob?.operation!=='Order import'||!id.test(body.job??'')||!configured||compliance.scopeReady!==true||!account.subject||!Number.isFinite(c.cutover)||Date.parse(account.expiresAt)<=clock())throw new Problem('Verified import capability required.',403);
    const identity=await token(env,c,account,'identity',db),who=await readProvider(env,'apiz',identityRoute,identity);check(who);
    const seller=who.body;if(seller?.registrationMarketplaceId!=='EBAY_GB'||seller.userId!==account.subject||![seller.username??seller.userName,seller.userId].includes(c.expected))throw new Problem('Configured seller mismatch.',403);
    const access=await token(env,c,account,'orders',db),now=clock(),through=new Date(now).toISOString(),start=Math.max(c.cutover,now-7*86400000);
    if(start>=now)return response({examined:0,imported:0,existing:0,deferred:0});
    const from=new Date(start).toISOString();
    const raw=await pages(params=>readProvider(env,'api',ordersPath,access,{...params,filter:'creationdate:['+from+'..'+through+']'}),'orders');
    const refs=[...new Set(raw.flatMap(o=>[o.orderId,o.legacyOrderId]).filter(orderIdentity))],locals=[];
    for(let i=0;i<refs.length;i+=100){const batch=await db('locals',{refs:refs.slice(i,i+100)});if(!Array.isArray(batch))throw new Problem('Local identity evidence unavailable.');locals.push(...batch);}
    const selected=chooseNew(raw,locals,overview,c.cutover,now).filter(x=>clearCancellation(x.raw));
    const result={examined:selected.length,imported:0,existing:0,deferred:0,privacyHeld:0};
    if(!selected.length)return response(result);
    const exact=await readProvider(env,'api',ordersPath,access,{orderIds:selected.map(x=>x.row.ref).join(','),limit:'50'});check(exact);
    if(!Array.isArray(exact.body?.orders)||exact.body.next)throw new Problem('Exact complete order response required.');
    const salt=get('EBAY116_DELETION_SALT'),candidates=[];
    for(const entry of selected){
     const matches=exact.body.orders.filter(x=>x.orderId===entry.row.ref),observed=clock();
     const proof=matches.length===1&&clearCancellation(matches[0])?makeProof(entry,matches[0],overview,c.cutover,observed,body.job,salt):null;
     if(proof)candidates.push({ref:entry.row.ref,proof,buyer:matches[0].buyer,observed});
    }
    const complete=await completeNewSaleIdentity({candidates,readStable:refs=>readStableEvidence({refs,access,fetcher,Parser:SaxesParser,clock}),salt,seller:{username:seller.username??seller.userName,userId:seller.userId}});
    for(const entry of selected){
     const proof=complete.get(entry.row.ref),observed=candidates.find(x=>x.ref===entry.row.ref)?.observed;
     if(!proof){result.deferred++;continue;}
     try{const receipt=await rpc('marketplace116a_autonomy_import',{p_job:body.job,p_subject:account.subject,p_created_at:entry.row.date,p_observed_at:new Date(observed).toISOString(),p_proof:proof,p_catalogue:overview.catalogue??[],p_mappings:overview.mappings??[]});
      if(receipt?.state==='imported')result.imported++;else if(receipt?.state==='existing')result.existing++;else if(receipt?.state==='privacy-held')result.privacyHeld++;else result.deferred++;
     }catch{result.deferred++;}
    }
    if(result.deferred)throw new Problem('Import requires review or retry.');
    return response(result);
   }
   async function rememberIssues(issueRows){
    for(let offset=0;offset<issueRows.length;offset+=200)await administration('issueUpsert',{rows:issueRows.slice(offset,offset+200)});
   }
   async function resolveIssue(key){await administration('issueResolve',{key});}
   const item=row=>{
    const result=projectOrder(row,overview.catalogue,overview.mappings,Number.isFinite(c.cutover)?c.cutover:null);
    if(!result.issue.length && !clearCancellation(row))result.issue.push('Cancellation requires review');
    return result;
   };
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
     // A prior reader compared the seller cancellation enum to NONE. A
     // last-modified cursor can otherwise leave its false alerts indefinitely.
     // Recheck only affected open references. Never clear an alert on absence.
     const dedup=[...new Map(raw.map(row=>[row.orderId,row])).values()].map(item);
     if(env==='production' && trustedJob?.operation==='Order retrieval' && body.incremental===true){
      try {
       const active=(await administration('overview')).issues;
       const keys=new Set(dedup.map(x=>x.ref));
       const revisit=active.filter(x=>x.kind==='order-review' && x.detail==='Cancellation requires review' &&
        /^\d{2}-\d{5}-\d{5}$/.test(x.ref) && x.issue_key==='order:'+x.ref && !keys.has(x.ref))
        .slice(0,10).map(x=>x.ref);
       if(revisit.length && new Set(revisit).size===revisit.length){
        const fresh=await readProvider(env,'api',ordersPath,access,{orderIds:revisit.join(','),limit:'50'});
        check(fresh);
        const again=fresh.body?.orders;
        if(Array.isArray(again) && !fresh.body.next && again.length===revisit.length &&
           revisit.every(ref=>again.filter(x=>x.orderId===ref).length===1)){
         const clean=again.filter(clearCancellation).map(item).filter(x=>!x.issue.length);
         dedup.push(...clean);
        }
       }
      } catch { /* An unavailable secondary check leaves the existing alert open. */ }
     }
     const locals=await db('locals',{refs:dedup.flatMap(row=>[row.ref,...(row.legacy?[row.legacy]:[])])});
     const existing=new Map(locals.map(row=>[row.external_reference.toLowerCase(),row]));
     const variations=dedup.flatMap(row=>row.lines).filter(x=>x.listing&&x.variationId&&x.sku)
      .map(({listing,variationId,sku})=>({listing,variationId,sku}));
     for(let start=0;start<variations.length;start+=200)await administration('variations',{rows:variations.slice(start,start+200)});
     await rememberIssues(dedup.filter(row=>row.issue.length&&!existing.has(row.ref.toLowerCase())&&row.fulfilment==='NOT_STARTED').map(row=>{
      const first=row.lines.find(line=>line.mapping.issue);
      return {key:'order:'+row.ref,ref:row.ref,kind:first?'mapping':'order-review',detail:first?
       first.listing+' · '+(first.sku||'No seller SKU')+' · '+first.mapping.issue:row.issue[0]};
     }));
     const cleared=dedup.filter(row=>!row.issue.length).map(row=>'order:'+row.ref);
     for(let start=0;start<cleared.length;start+=200)await administration('issueResolve',{keys:cleared.slice(start,start+200)});
     let dispatched=0;
     for(const row of (!trustedJob&&c.activation?dedup:[]).filter(row=>existing.has(row.ref.toLowerCase())&&['NOT_STARTED','IN_PROGRESS','FULFILLED'].includes(row.fulfilment))){
      if(await db('dispatchObserved',{ref:row.ref,fulfilled:row.fulfilment==='FULFILLED'}))dispatched++;
     }
     await db('syncEnd',{ok:true,through,orders:dedup.length,dispatched});
     await resolveIssue('retrieval:orders');
     return response({dispatched,rows:dedup.map(row=>({...publicOrder(row),local:existing.get(row.ref.toLowerCase())??existing.get(row.legacy?.toLowerCase())??null,fingerprint:reviewFingerprint(row)}))});
    }catch(error){
     await db('syncEnd',{ok:false,through}).catch(()=>{});
     await rememberIssues([{key:'retrieval:orders',kind:'provider',detail:reportProblem(error)}]).catch(()=>{});
     throw error;
    }
   }
   if(action==='compare'){
    const access=await token(env,c,account,'orders',db);
    if(body.refs!=null&&(!Array.isArray(body.refs)||body.refs.length>30||body.refs.some(x=>!id.test(x))))throw new Problem('Use a bounded comparison batch.');
    const selection=(await administration('locals',{ids:body.refs})).rows;
    const selected=body.refs?selection:selection.slice(0,20);
    const ids=selected.map(row=>row.external_reference).filter(orderIdentity),results=[];
    if(ids.length){
     const batch=await readProvider(env,'api',ordersPath,access,{orderIds:ids.join(','),limit:'50'});check(batch);
     if(!Array.isArray(batch.body?.orders))throw new Problem('eBay comparison data is unavailable.');
     results.push(...batch.body.orders.map(item));
    }
    const lookup=new Map(results.flatMap(row=>[row.ref,row.legacy].filter(Boolean).map(ref=>[ref.toLowerCase(),publicOrder(row)])));
    const found=selected.map(row=>({local:row,provider:lookup.get(row.external_reference?.toLowerCase())??null}));
    await rememberIssues(found.filter(x=>!x.provider).map(({local})=>({key:'local:'+local.id,ref:local.external_reference??local.reference,
     kind:'local-order',detail:local.external_reference?'eBay returned no record for this order reference.':'Add a verified eBay order reference.'})));
    await administration('issueResolve',{keys:found.filter(x=>x.provider).map(row=>'local:'+row.local.id)});
    return response({rows:found});
   }
   if(action==='financeCompare'){
    if(!id.test(body.id??''))throw new Problem('Existing order required.');
    const review=reviewFinance(await db('financeRecord',{id:body.id}));
    if(review.fields.some(f=>f.state==='different'))await rememberIssues([{key:'financial:'+body.id,ref:review.ref,
     kind:'financial',detail:'Local and signed eBay amounts differ. Review each proposed change.'}]);
    else if(review.fields.some(f=>f.state==='unchanged'))await resolveIssue('financial:'+body.id);
    return response(review);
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
     const payload=importPayload(item(current),account.subject,x.requestId,x.fingerprint);
     payload.buyerKeys=buyerHashes(get('EBAY116_DELETION_SALT'),current.buyer??{});
     results.push({ref:x.ref,...await administration('import',payload)});
    }catch(error){results.push({ref:x.ref,error:error instanceof Problem?error.message:'Order requires mapping, price or stock review. Check Orders before retrying.'});}
    await rememberIssues(results.filter(x=>x.error).map(x=>({key:'order:'+x.ref,ref:x.ref,kind:'import',
     detail:'Order identity, price or inventory changed during review. Recheck Orders and available stock before retrying.'})));
    return response({results});
   }
   if(action==='finances'){
    const access=await token(env,c,account,'finance',db);
    const signing=trustedJob&&env==='production'?await ensureFinanceKey(c,access):await financeKey(env,c);
    if(!signing||signing.expiresAt<=clock())throw new Problem('UK Finances signing key is unavailable or expired.');
    const sign=ukFinanceSigner({environment:env,now:clock,vault:{signingKey:()=>({...signing,account:'seller',environment:env})}});
    let window;
    try{
     const fallback=body.from==null&&body.through==null;
     const start=fallback?new Date(clock()-14*86400000).toISOString():body.from;
     const end=fallback?new Date(clock()).toISOString():body.through;
     const windows=historyWindows(start,end,clock());if(windows.length!==1)throw Error();[window]=windows;
    }catch{throw new Problem('Choose an explicit history window of up to 31 days within eBay retention.');}
    const range=':['+window.from+'..'+window.through+']';
    const signed=async(path,filter,field)=>pages(async params=>{
     const url='https://'+providerHost('apiz',env)+path;
     const signature=await sign({method:'GET',url,account:'seller'});
     return readProvider(env,'apiz',path,access,{...params,filter:filter+range},signature);
    },field,{max:8,limit:50});
    const transactions=await signed(financePath,'transactionDate','transactions');
    // Same canonical signed evidence normalisation as the interactive finance route.
    let qualified=distinctFinanceObservations(transactions.map(raw=>withAttribution(raw,financeEvidence(raw))));
    if(env==='production' && trustedJob?.operation==='Financial retrieval' && compliance.scopeReady===true) {
     // No extra read without a refund. Unavailable or ambiguous proof stays
     // unconfirmed and is left for review by the leased finance command.
     try {
      const refs=[...new Set(transactions.filter(t=>t?.transactionType==='REFUND'&&/^\d{2}-\d{5}-\d{5}$/.test(t.orderId??'')).map(t=>t.orderId))];
      const allowed=refs.length&&refs.length<=10?await rpc('marketplace116a_refund_read_scope',{p_subject:account.subject,p_refs:refs}):[];
      if(!Array.isArray(allowed)||allowed.some(ref=>!refs.includes(ref)))throw Error('Refund scope unavailable');
      qualified=await confirmRefunds(transactions.filter(t=>t?.transactionType!=='REFUND'||allowed.includes(t.orderId)),qualified,async refs=>{
       const ordersAccess=await token(env,c,account,'orders',db);
       const exact=await readProvider(env,'api',ordersPath,ordersAccess,{orderIds:refs.join(','),limit:'50'});
       check(exact);return exact.body;
      },clock());
     } catch { /* Keep the original signed observations, never infer a refund. */ }
    }
    for(let index=0;index<qualified.length;index+=125)await db('financialStage',{rows:qualified.slice(index,index+125)});
    // Preserve transaction evidence even when the independent payout read fails.
    const payoutRows=await signed(payoutPath,'payoutDate','payouts');
    return response({window,transactions:qualified,
     payouts:payoutRows.map(x=>({id:x.payoutId,at:x.payoutDate,amount:pence(x.amount),status:x.payoutStatus}))});
   }
   return response({error:'Unknown action'},400);
  }catch(error){
   return response({error:reportProblem(error)},error instanceof Problem?error.status:503);
  }
 }
 if(!scheduled)return request=>handle(request);
 return async request=>{
  let job;
  try{
   if(request.method!=='POST'||!await challenge(request))return new Response(null,{status:401});
   const text=await request.text();
   if(text.length>120)return new Response(null,{status:413});
   const input=JSON.parse(text);
   if(input.operational!==undefined){
    if(Object.keys(input).some(k=>k!=='operational'&&k!=='mode')||!id.test(input.operational)||
      (input.mode!==undefined&&input.mode!=='reconcile'))return new Response(null,{status:400});
    const run=input.operational,actor=await operational('take',run);
    if(!id.test(actor??''))return new Response(null,{status:204});
    const through=new Date(clock()).toISOString(),from=new Date(clock()-14*86400000).toISOString();
    const read=async data=>{
     const res=await handle(new Request(APP,{method:'POST',body:JSON.stringify(data)}),{actor});
     const body=await res.json();
     return {status:res.status,body};
    };
    const report={from,through};
    try{
     report.identity=operationalSummary('identity',await read({action:'verifyConnection'}));
     if(report.identity.status===200&&report.identity.verified){
      if(input.mode==='reconcile'){
       report.reconciliation=await reconcileOperationalOrders(read);
      }else{
       report.orders=operationalSummary('orders',await read({action:'orders',from,to:through}));
       report.finance=operationalSummary('finance',await read({action:'finances',from,through}));
      }
      report.signing=await operational('key-status');
     }
    }catch{report.failure='Operational read interrupted';}
    await operational('finish',run,report);
    return new Response(null,{status:204});
   }
   ({job}=input);
   if(!id.test(job??''))return new Response(null,{status:400});
   const claim=await jobRpc(job,'begin');
   if(!claim)return new Response(null,{status:204});
   const through=new Date(clock()).toISOString(),from=new Date(clock()-7*86400000).toISOString();
   const args=claim.operation==='Order retrieval'?{action:'orders',incremental:true,from,to:through}:
     claim.operation==='Financial retrieval'?{action:'finances',from:financeStart(through),through}:
     claim.operation==='Financial reconciliation'?{action:'autonomyFinance',job}:
     claim.operation==='Order import'?{action:'autonomyImport',job}:
     ['Dispatch','Listing stock'].includes(claim.operation)?{action:'outbound',job}:null;
   if(!args){await jobRpc(job,'finish','Unsupported capability');return new Response(null,{status:409});}
   const result=await handle(new Request(APP,{method:'POST',body:JSON.stringify(args)}),claim);
   const code=result.ok?'OK':result.status===429?'Provider rate limited':result.status>=500?'Provider temporarily unavailable':'Provider or local prerequisite failed';
   await result.body?.cancel();
   await jobRpc(job,'finish',code);
   return new Response(null,{status:204});
  }catch{return new Response(null,{status:503});}
 };
}


// A successful, provider-confirmed bounded batch is progress, not a provider failure.
// All other holds continue to stop/back off through the existing scheduler.
export function outboundReportStatus(op,report){
 if(report.held===0)return 200;
 return op==='Listing stock'&&report.confirmed>0&&Object.keys(report.reasons||{}).length===1&&report.reasons.batch===report.held?200:409;
}

// Periodic deeper sweep for late attribution. Keep current transactions in
// every window and retain the existing page, signing and staging limits.
export function financeStart(through){
 const end=new Date(through),days=end.getUTCMinutes()<6?28:7;
 return new Date(end.getTime()-days*86400000).toISOString();
}
