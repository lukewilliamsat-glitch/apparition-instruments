import {coverageReport} from './resolution-coverage.mjs';
import {readStableEvidence,stableCoverage} from './trading-stable-evidence.mjs';
import {SaxesParser} from './saxes-local.mjs';
import {readBilling} from './billing-diagnostic.mjs';
import {withAttribution,uniqueLineMap,isAd} from './d4-normalize.mjs';
import {distinctFinanceObservations,providerAdUnchanged} from './d4d-guards.mjs';
import {positiveTransaction,evaluateTransaction,verifiedOrderLines} from './transaction-diagnostic.mjs';
import {reviewCommercial,importProof,exactAdvertisingReference,billingAdvertising} from './commercial.mjs';
import {buyerHashes} from './deletion.mjs';
import {historyWindows} from './history.mjs';
import {reviewFinance,reconcileFinance} from './reconciliation.mjs';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {providerJSON} from './provider-json.mjs';
import {ukFinanceSigner} from './sign.mjs';
import {orderSnapshot,trackSnapshot,syncTransaction,buildSyncChange} from './manual-sync.mjs';
import {provisionFinanceKey, operationalSummary} from './operations.mjs';
import {orderIdentity,projectOrder,publicOrder,importPayload,reviewFingerprint,financeEvidence,pence} from './orders.mjs';

const APP='https://apparitioninstruments.co.uk';
const ROOT='https://acdxpxvksvdwfajntzfx.supabase.co';
const ordersPath='/sell/fulfillment/v1/order',financePath='/sell/finances/v1/transaction',payoutPath='/sell/finances/v1/payout',billingPath='/sell/finances/v1/billing_activity';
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
   return url.host===signed&&method==='GET'&&[identityRoute,financePath,payoutPath,billingPath].includes(url.pathname);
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
  if(!response.ok){
   const fault=await response.json().catch(()=>null);
   const code=/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(fault?.code)?fault.code:null;
   console.warn(JSON.stringify({service:'marketplace116',database:name,action:payload.p_action??null,status:response.status,code}));
   if(response.status===401||response.status===403)throw new Problem('The required Admin permission or provider capability is unavailable.',403);
   if(code==='40001')throw new Problem('The saved record changed during this request. Review the refreshed value and try again.',409);
   throw new Problem(name==='marketplace116b_progress'?'Synchronisation progress could not be read. Use Resume synchronisation.':
    'The operation could not be confirmed. Review the current record before retrying.',response.status>=500?503:409);
  }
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
 async function ensureFinanceKey(c){
  const current=await financeKey('production',c);
  if(current?.expiresAt>clock()+30*86400000)return current;
  if(!await operational('key-reserve'))return current;
  try{
   const next=await provisionFinanceKey({c,acquireToken,fetcher,clock});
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
 const runningSync=new Map();
 async function handle(request,trustedJob=null){
  const origin=request.headers.get('Origin'),response=(value,status=200)=>Response.json(value,{status,headers:headers()});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:headers()});
  try{
   if(request.method!=='POST'||origin&&origin!==APP)return response({error:'Method or origin unavailable'},405);
   let actor,userAuth;
   if(trustedJob)actor=trustedJob.actor;
   else{
    const auth=request.headers.get('Authorization')??'',key=get('SUPABASE_ANON_KEY');
    if(!auth.startsWith('Bearer ')||!key||!get('SUPABASE_SERVICE_ROLE_KEY'))return response({error:'Admin sign-in required'},401);
    const profile=await fetcher(ROOT+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},redirect:'error',signal:AbortSignal.timeout(7000)});
    if(!profile.ok)return response({error:'Admin sign-in required'},401);
    ({id:actor}=await profile.json());
    userAuth=auth;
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
   if(action==='nexusBillingDiagnostic'||action==='nexusTransactionDiagnostic'){
    const owner=get('NEXUS_BILLING_DIAGNOSTIC_OWNER');
    if(trustedJob||!userAuth||env!=='production'||get('NEXUS_BILLING_DIAGNOSTIC_ENABLED')!=='true'||!id.test(owner??'')||actor!==owner)
     throw new Problem('Diagnostic not authorised.',403);
    if(!id.test(body.id??'')||Object.keys(body).some(k=>!['action','env','id'].includes(k)))
     throw new Problem('Exact local order required.',400);
    const account=await db('connection'),c=settings(env);
    c.compliance=(await rpc('marketplace116b_privacy_operator',{p_actor:actor,p_action:'status',p_event:null,p_reference:null})).testVerified===true;
    if(!configReady(c)||!account.subject||![account.subject,account.seller].includes(c.expected)||Date.parse(account.expiresAt)<=clock())
     throw new Problem('Verified seller unavailable.',403);
    const order=await rpc('nexus_ascension_billing_order',{p_actor:actor,p_order:body.id,p_subject:account.subject});
    if(!order||!['AI-010055','AI-010106'].includes(order.reference)||!/^\d{2}-\d{5}-\d{5}$/.test(order.ref))
     throw new Problem('Verified order link required.',403);
    if(action==='nexusTransactionDiagnostic'&&order.reference!=='AI-010106')throw new Problem('Exact positive control required.',403);
    let failureStage='key-read',providerStatus=null;
    try{
     const signing=await financeKey(env,c);
     failureStage='key-unavailable';
     if(!signing||signing.expiresAt<=clock())throw Error();
     failureStage='oauth-token';
     const access=await token(env,c,account,'finance',db);
     if(action==='nexusTransactionDiagnostic'){
      failureStage='signature';
      const url='https://apiz.ebay.com'+financePath;
      const sign=ukFinanceSigner({environment:env,now:clock,vault:{signingKey:()=>({...signing,account:'seller',environment:env})}});
      const signature=await sign({method:'GET',url,account:'seller'});
      const params=new URLSearchParams();params.append('filter','transactionId:{'+positiveTransaction+'}');params.append('filter','transactionType:{NON_SALE_CHARGE}');params.set('limit','20');params.set('offset','0');
      failureStage='transport';
      const result=await readProvider(env,'apiz',financePath,access,params,signature);
      providerStatus=Number.isInteger(result.status)&&result.status>=100&&result.status<=599?result.status:null;
      failureStage='provider-http';
      if(result.status!==200&&result.status!==204)throw Error();
      failureStage='response-validation';
      const page=result.status===204?{total:0,offset:0,transactions:[]}:result.body;
      let data=evaluateTransaction(page,order.ref);
      if(data.attribution==='line-unverified'){
       failureStage='order-token';const orderAccess=await token(env,c,account,'orders',db);
       failureStage='order-identity';
       const providerOrder=await readProvider(env,'api',ordersPath+'/'+encodeURIComponent(order.ref),orderAccess);
       if(providerOrder.status!==200)throw Error();
       data=evaluateTransaction(page,order.ref,verifiedOrderLines(providerOrder.body,order.ref));
      }
      return response({reference:order.reference,...data,failureStage:null,providerStatus});
     }
     failureStage='signature';
     const sign=ukFinanceSigner({environment:env,now:clock,billingApi:true,vault:{signingKey:()=>({...signing,account:'seller',environment:env})}});
     const url='https://api.ebay.com'+billingPath;
     // Exact documented production GET only. No redirect, unsigned fallback, or changed shared transport.
     const request=providerJSON((u,method)=>method==='GET'&&u.origin==='https://api.ebay.com'&&u.pathname===billingPath,fetcher);
     const data=await readBilling(order.ref,async params=>{
      failureStage='signature';providerStatus=null;
      const signature=await sign({method:'GET',url,account:'seller'});
      failureStage='transport';
      const target=new URL(url);target.search=new URLSearchParams(params);
      const result=await request({url:target.href,method:'GET',timeoutMs:7000,maxBytes:900000,
       headers:{Authorization:'Bearer '+access,Accept:'application/json','Accept-Language':'en-GB','X-EBAY-C-MARKETPLACE-ID':'EBAY_GB',...signature}});
      providerStatus=Number.isInteger(result.status)&&result.status>=100&&result.status<=599?result.status:null;
      failureStage='provider-http';
      if(result.status!==200)throw Error();
      failureStage='response-validation';
      return result.body;
     });
     return response({reference:order.reference,...data,failureStage:null,providerStatus});
    }catch{
     return response({reference:order.reference,coverage:'unavailable',entries:null,minor:null,zeroConfirmed:false,failureStage,providerStatus});
    }
   }
   const privacy=(op,event=null,reference=null)=>rpc('marketplace116b_privacy_operator',{
     p_actor:actor,p_action:op,p_event:event,p_reference:reference});
    const account=await db('connection'),c=settings(env);
    const compliance=env==='production'?await privacy('status'):{testVerified:true,pending:0};
    c.compliance=compliance.testVerified===true;
    const configured=!!configReady(c);
    if(env==='production'&&['import','financeApply'].includes(action)&&!c.activation)
     throw new Problem('The commercial write capability still requires separate activation.',403);
    if(action==='privacyIdentityCoverage'||action==='privacyStableIdentityCoverage'||action==='privacyCaptureStableIdentity'){
     if(env!=='production'||trustedJob||!userAuth||!configured||!account.subject||Object.keys(body).some(k=>!['action','env'].includes(k)))throw new Problem('Signed-in production Admin and verified seller required.',403);
     const access=await token(env,c,account,'identity',db);
     const reply=await readProvider(env,'apiz',identityRoute,access);check(reply);
     const seller=reply.body;
     if(seller?.registrationMarketplaceId!=='EBAY_GB'||seller.userId!==account.subject||![seller.username??seller.userName,seller.userId].includes(c.expected))throw new Problem('Configured seller mismatch.',403);
     const orders=await token(env,c,account,'orders',db);
     const evidence=(op,keys=[])=>rpc('nexus_resolution_coverage',{p_actor:actor,p_subject:account.subject,p_action:op,p_keys:keys});
     return response(await coverageReport({inventory:()=>evidence('inventory'),matches:keys=>evidence('matches',keys),
      readBatch:refs=>readProvider(env,'api',ordersPath,orders,{orderIds:refs.join(','),limit:'50'}),salt:get('EBAY116_DELETION_SALT'),
      ...(action!=='privacyIdentityCoverage'?{seller:{username:seller.username??seller.userName,userId:seller.userId},readStable:refs=>readStableEvidence({refs,access:orders,fetcher,Parser:SaxesParser,clock})}:{}),
      ...(action==='privacyCaptureStableIdentity'?{capture:(revision,rows)=>rpc('nexus_capture_stable_links',{p_actor:actor,p_subject:account.subject,p_revision:revision,p_rows:rows})}:{})}));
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
    expiresAt:account.expiresAt,cutover:Number.isFinite(c.cutover)?new Date(c.cutover).toISOString():null,commercialWriteApproved:c.activation,manualImportReady:env==='production'&&configured&&!!account.subject&&Date.parse(account.expiresAt)>clock(),privacyTestVerified:c.compliance,privacyPending:compliance.pending});
   if(action==='settingsStatus'){
    const current=await administration('overview');
    if(!Array.isArray(current?.automation))throw new Problem('Automation settings are temporarily unavailable.',503);
    const automation=current.automation.map(a=>{
     if(['Dispatch','Listing stock'].includes(a.operation)){
      const source=current.automation.find(x=>x.operation==='Order import');
      const ready=env==='production'&&!!userAuth&&!trustedJob&&configured&&compliance.scopeReady===true&&!!account.subject&&Date.parse(account.expiresAt)>clock()&&source?.enabled&&source.failures===0&&Date.parse(source.last_success)>clock()-1200000;
      return {...a,canEnable:a.enabled,canAuthorize:!a.enabled&&ready,authorizationReason:ready?'Requires eBay write consent.':'Recent successful import and seller connection required.'};
     }
     if(!['Order import','Financial reconciliation'].includes(a.operation))return {...a,canAuthorize:false};
     const source=current.automation.find(x=>x.operation===(a.operation==='Order import'?'Order retrieval':'Financial retrieval'));
     const reason=env!=='production'||!userAuth||trustedJob?'Signed-in production Admin required.':!configured?'Connection or privacy configuration requires review.':compliance.scopeReady!==true?'Incomplete privacy identity coverage.':!account.subject||Date.parse(account.expiresAt)<=clock()?'Current seller consent required.':a.operation==='Order import'&&(!Number.isFinite(c.cutover)||c.cutover>=clock())?'Import cutover is not configured.':!source?.enabled||source.failures!==0||!Number.isFinite(Date.parse(source.last_success))||Date.parse(source.last_success)>clock()||clock()-Date.parse(source.last_success)>7200000?'A successful recent retrieval is required.':null;
     return {...a,canAuthorize:!a.enabled&&!a.canEnable&&reason===null,authorizationReason:reason};
    });
    return response({...status(),automation,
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
    const {operation,enabled,minutes,revision}=body.setting??{};
    if(!['Order retrieval','Financial retrieval','Order import','Financial reconciliation','Listing stock','Dispatch'].includes(operation)||
       typeof enabled!=='boolean'||![5,10,15,30,60].includes(minutes)||!Number.isSafeInteger(revision))
     throw new Problem('Choose a supported automation interval.',400);
    if(enabled&&['Order import','Financial reconciliation'].includes(operation)&&compliance.scopeReady!==true)throw new Problem('Incomplete privacy identity coverage.',403);
    if(enabled&&['Dispatch','Listing stock'].includes(operation)){
     if(!userAuth||trustedJob||env!=='production'||!configured||compliance.scopeReady!==true||body.setting?.providerWrite!==true)
      throw new Problem('Confirm the external eBay operation in Marketplace Settings.',403);
     const who=await readProvider(env,'apiz',identityRoute,await token(env,c,account,'identity',db));check(who);
     const e=who.body;
     if(e?.registrationMarketplaceId!=='EBAY_GB'||e.userId!==account.subject||![e.username??e.userName,e.userId].includes(c.expected))throw new Problem('UK seller mismatch.',403);
     try{await token(env,c,account,operation==='Dispatch'?'dispatch':'stock',db);}
     catch{throw new Problem('Use Authorise eBay updates, then retry this switch.',403);}
     return response({setting:await rpc('nexus_authorize',{p_actor:actor,p_operation:operation,p_minutes:minutes,p_revision:revision,p_subject:account.subject})});
    }
    if(body.setting?.authorize===true){
     if(env!=='production'||trustedJob||!userAuth||!enabled||!['Order import','Financial reconciliation'].includes(operation)||!configured||compliance.scopeReady!==true||!account.subject||Date.parse(account.expiresAt)<=clock()||(operation==='Order import'&&(!Number.isFinite(c.cutover)||c.cutover>=clock())))throw new Problem('Verified seller and scoped commercial activation required.',403);
     const access=await token(env,c,account,'identity',db);
     const reply=await readProvider(env,'apiz',identityRoute,access);check(reply);
     const e=reply.body,who=e?.username??e?.userName;
     if(e?.registrationMarketplaceId!=='EBAY_GB'||e.userId!==account.subject||![who,e.userId].includes(c.expected))throw new Problem('The connection does not match the configured UK seller.',403);
     const setting=await rpc('marketplace116a_activate_local',{p_actor:actor,p_subject:e.userId,p_operation:operation,p_revision:revision,p_minutes:minutes});
     return response({setting});
    }
    return response({setting:await administration('settings',{operation,enabled,minutes,revision})});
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
    url.search=new URLSearchParams({client_id:c.id,redirect_uri:c.ru,response_type:'code',scope:[...Object.keys(scopes),...(body.outbound===true&&env==='production'?['dispatch','stock']:[])].map(scope).join(' '),state});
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

   const ownerCall=async(name,payload)=>{
    if(!userAuth)throw new Problem('Signed-in Admin required.',403);
    const r=await fetcher(ROOT+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',signal:AbortSignal.timeout(14000),
      headers:{apikey:get('SUPABASE_ANON_KEY'),Authorization:userAuth,'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!r.ok){
     const fault=await r.json().catch(()=>null);
     const code=/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(fault?.code)?fault.code:null;
     console.warn(JSON.stringify({service:'marketplace116',database:name,status:r.status,code}));
     const explanation=name==='marketplace116b_commit_commercial'&&code==='22023'
      ?'This order was not imported. Review the stock, mapping and privacy requirements before retrying.'
      :r.status>=500?'The outcome could not be confirmed. Refresh the order list before retrying.':
       'The order or financial record could not be committed. Review the order and try again.';
     throw new Problem(explanation,[400,403,409,422].includes(r.status)?r.status:503);
    }
    return r.json();
   };
   const signedTransactions=async(from,through,max=10,billing=false)=>{
    const path=billing?billingPath:financePath;
    const signing=await financeKey(env,c);
    if(!signing||signing.expiresAt<=clock())throw new Problem('UK Finances signing key unavailable.');
    const access=await token(env,c,account,'finance',db);
    const sign=ukFinanceSigner({environment:env,now:clock,vault:{signingKey:()=>({...signing,account:'seller',environment:env})}});
    const signature=await sign({method:'GET',url:'https://'+providerHost('apiz',env)+path,account:'seller'});
    return pages(params=>readProvider(env,'apiz',path,access,{...params,filter:'transactionDate:['+from+'..'+through+']'},signature),billing?'billingActivities':'transactions',{max,limit:100});
   };
   if(['syncList','syncHistory','syncStart','syncStep','syncBackground','syncProgress','syncActive'].includes(action)){
    if(env!=='production'||trustedJob||!userAuth)throw new Problem('Signed-in production Admin required.',403);
    const manual=(op,run=null,lease=null,payload={})=>rpc('marketplace116b_manual_sync',{
     p_actor:actor,p_action:op,p_run:run,p_lease:lease,p_data:payload});
    const allowedStatus=['all','unchecked','updated','current','attention','missing'];
    const filters={q:typeof body.q==='string'?body.q.slice(0,100):'',from:body.from??'',through:body.through??'',status:body.status??'all'};
    if(!allowedStatus.includes(filters.status)||[filters.from,filters.through].some(v=>v!==''&&(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))))
     ||filters.from&&filters.through&&filters.from>filters.through)throw new Problem('Check the date and status filters.');
    if(action==='syncList')return response(await manual('list',null,null,{...filters,offset:Number.isSafeInteger(body.offset)&&body.offset>=0?body.offset:0}));
    if(action==='syncHistory'){
     if(!id.test(body.id??''))throw new Problem('Existing order required.');
     return response({rows:await manual('history',body.id)});
    }
    if(!configured||!account.subject||Date.parse(account.expiresAt)<=clock())throw new Problem('A current UK seller consent is required.');
    if(action==='syncStart'){
     if(body.ids!==undefined&&(!Array.isArray(body.ids)||!body.ids.length||body.ids.length>750||body.ids.some(value=>!id.test(value))))throw new Problem('Use a valid selection of up to 750 orders.');
     // Resolve the live seller before accepting the intentional owner command.
     const access=await token(env,c,account,'identity',db);
     const identity=await readProvider(env,'apiz',identityRoute,access);check(identity);
     const who=identity.body?.username??identity.body?.userName;
     if(identity.body?.userId!==account.subject||identity.body?.registrationMarketplaceId!=='EBAY_GB'||![who,account.subject].includes(c.expected))
      throw new Problem('The eBay identity does not match the bound UK seller.',403);
     return response(await manual('start',crypto.randomUUID(),null,body.ids?{ids:[...new Set(body.ids)]}:filters));
    }
    if(action==='syncActive'){
     const active=await rpc('marketplace116b_progress',{p_actor:actor,p_run:null});
     return response({active});
    }
    const run=body.run;
    if(!id.test(run??''))throw new Problem('An existing sync run is required.');
    if(action==='syncProgress'||action==='syncBackground'){
     const status=await rpc('marketplace116b_progress',{p_actor:actor,p_run:run});
     if(!status)throw new Problem('This synchronisation run was not found.',404);
     if(action==='syncProgress'||status.done||status.expired)return response(status);
     const runtime=globalThis.EdgeRuntime;
     if(typeof runtime?.waitUntil!=='function')return response({background:false});
     if(!runningSync.has(run)){
      const deadline=clock()+80000;
      const pump=async()=>{
       let retries=0;
       for(let attempt=0;attempt<60&&clock()<deadline;attempt++){
        const out=await handle(new Request(APP,{method:'POST',headers:{Authorization:userAuth},body:JSON.stringify({action:'syncStep',run})}));
        if(!out.ok){await out.body?.cancel();break;}
        const state=await out.json();
        if(state.done||state.waiting)break;
        retries=state.retry?retries+1:0;
        if(retries>=3)break;
        if(retries)await new Promise(resolve=>setTimeout(resolve,700));
       }
      };
      const job=pump().catch(()=>{}).finally(()=>runningSync.delete(run));
      runningSync.set(run,job);runtime.waitUntil(job);
     }
     return response({background:true});
    }
    const lease=crypto.randomUUID();
    const step=await manual('take',run,lease);
    const progress=async(extra={})=>response({...await manual('progress',run),...extra});
    if(!step||step.stage==='done')return progress();
    if(step.stage==='busy')return progress({waiting:true});
    const store=(op,data={})=>manual(op,run,lease,data);
    const ownerFinance=ownerCall;
    try{
     if(step.stage==='orders'){
      const access=await token(env,c,account,'orders',db);
      const catalogue=await db('overview');
      const refs=[...new Set(step.rows.map(x=>x.external_ref).filter(orderIdentity))];
      let found=[],batchFailed=false;
      if(refs.length){
       const lookup=await readProvider(env,'api',ordersPath,access,{orderIds:refs.join(','),limit:'50'});
       if(lookup.status===200&&Array.isArray(lookup.body?.orders)&&!lookup.body.next)found=lookup.body.orders;
       else if([400,404].includes(lookup.status)){
        const accepted=await Promise.allSettled(refs.map(ref=>readProvider(env,'api',ordersPath+'/'+encodeURIComponent(ref),access)));
        found=accepted.filter(a=>a.status==='fulfilled'&&a.value.status===200&&a.value.body?.orderId).map(a=>a.value.body);
        batchFailed=accepted.some(a=>a.status!=='fulfilled'||![200,404,400].includes(a.value.status));
       }else if(lookup.status!==204)batchFailed=true;
      }
      await Promise.all(step.rows.map(async row=>{
       const ref=row.external_ref?.toLowerCase();
       const matching=found.filter(v=>[v.orderId,v.legacyOrderId].some(value=>typeof value==='string'&&value.toLowerCase()===ref));
       let provider={issue:!orderIdentity(row.external_ref)?'The saved eBay order reference is missing or malformed. Check the original order.':
        batchFailed?'eBay lookup was incomplete. Retry before changing the saved reference.':matching.length>1?
         'Multiple eBay orders matched this reference. Check the original order.':
         'eBay returned no exact match. Check the reference in Seller Hub.'};
       let keys=[];
       if(matching.length===1)try{
        const raw=matching[0],projected=projectOrder(raw,catalogue.catalogue,catalogue.mappings,null);
        let tracking=[],trackingUnavailable=false;
        if(raw.orderFulfillmentStatus==='FULFILLED')try{
         const delivery=await readProvider(env,'api',ordersPath+'/'+encodeURIComponent(raw.orderId)+'/shipping_fulfillment',access);
         if(delivery.status===200&&Array.isArray(delivery.body?.fulfillments))tracking=trackSnapshot(delivery.body.fulfillments);
         else trackingUnavailable=true;
        }catch{trackingUnavailable=true;}
        provider=orderSnapshot(raw,projected,tracking,trackingUnavailable);
        keys=buyerHashes(get('EBAY116_DELETION_SALT'),raw.buyer??{});
       }catch{provider={issue:'eBay returned an order shape that could not be verified. Review the source order.'};}
       await store('observe',{id:row.order_id,provider,keys});
      }));
     }else if(step.stage==='finance'){
      let failed=false;
      try{
       const keyed=new Set(await store('refs'));
       const signing=await financeKey(env,c);
       if(!signing)throw new Problem('UK Finances signing key unavailable.');
       const access=await token(env,c,account,'finance',db);
       const signer=ukFinanceSigner({environment:env,now:clock,vault:{signingKey:()=>({...signing,account:'seller',environment:env})}});
       const signature=await signer({method:'GET',url:'https://'+providerHost('apiz',env)+financePath,account:'seller'});
       const fetched=await pages(params=>readProvider(env,'apiz',financePath,access,
        {...params,filter:'transactionDate:['+new Date(step.from).toISOString()+'..'+new Date(step.through).toISOString()+']'},signature),
        'transactions',{max:10,limit:100});
       const matches=await rpc('marketplace116b_finance_refs',{p_actor:actor,p_run:run});
       const byLine=uniqueLineMap((matches??[]).flatMap(e=>e.lines.map(l=>[l,e.ref])));
       // Retain privacy-minimised signed advertising observations before filtering to the selected orders.
       // Conflicting and unattributed evidence belongs in the canonical store, not in an order fee document.
       const ads=distinctFinanceObservations(fetched.map(v=>withAttribution(v,financeEvidence(v),byLine)).filter(isAd));
       for(let i=0;i<ads.length;i+=125)await db('financialStage',{rows:ads.slice(i,i+125)});
       const rows=fetched.map(v=>{
        const normalized=financeEvidence(v);
        if(isAd(normalized)){const proof=withAttribution(v,normalized,byLine);return keyed.has(proof.ref)?{...syncTransaction({...v,orderId:proof.ref}),d4Proof:proof.d4Proof}:null;}
        const ref=exactAdvertisingReference(v,keyed,byLine);return keyed.has(ref)?syncTransaction({...v,orderId:ref}):null;
       }).filter(Boolean);
       if(clock()-Date.parse(step.from)<119*86400000)try{
        const billing=await signedTransactions(new Date(step.from).toISOString(),new Date(step.through).toISOString(),6,true);
        rows.push(...billing.map(billingAdvertising).filter(x=>x&&keyed.has(x.ref)));
       }catch{/* Optional billing channel; unattributed advertising stays unavailable. */}
       for(let i=0;i<rows.length;i+=25)await store('finance-evidence',{rows:rows.slice(i,i+25)});
      }catch{failed=true;}
      await store('advance',{failed});
     }else if(step.stage==='apply'){
      const results=await Promise.allSettled(step.rows.map(async row=>{
       const order=row.order_id,facts=await store('material',{id:order});
       if(!facts)return store('finish',{id:order,outcome:{state:'attention',issues:['The local order changed. Check the reference before retrying.'],fields:0}});
       const provider=facts.provider;
       if(!provider?.ref)return store('finish',{id:order,outcome:buildSyncChange(facts).outcome});
       const fulfilled=await ownerCall('marketplace116b_apply_fulfilment',{p_run:run,p_order:order});
       if(fulfilled.status)facts.local.status='dispatched';
       let change=facts.prepared;
       if(!change){
        const [book,recorded]=await Promise.all([ownerFinance('command63_financial_read',{p_order_id:order}),ownerFinance('command63_financial_evidence',{p_order_id:order})]);
        change=buildSyncChange({...facts,book,recorded});
        if(change.document)change=await store('prepare',{id:order,prepared:change});
       }
       let outcome=change.outcome;
       if(change.document){
        const latest=await ownerFinance('command63_financial_read',{p_order_id:order});
        if(!latest||!providerAdUnchanged(latest.document,change.document))
         return store('finish',{id:order,outcome:{state:'attention',issues:['Prepared financial change needs advertising review. Start a fresh sync.'],fields:0}});
        const saved=await ownerFinance('command63_financial_save',{p_order_id:order,p_expected_revision:change.revision,
         p_order_basis_hash:change.basis,p_request_id:facts.requestId,p_document:change.document}).catch(error=>{
         if([400,409,422].includes(error.status))return {outcome:'rejected'};
         throw error;
        });
        if(saved.outcome!=='committed')outcome={state:'attention',issues:['The financial revision or original order changed. Review ECLIPSE and retry.'],fields:0,failure:true};
        else if(saved.unchanged)outcome={...outcome,state:outcome.issues.length?'attention':'current',changes:[],fields:0};
       }
       if(fulfilled.conflict)outcome={...outcome,issues:[...new Set([...outcome.issues,fulfilled.conflict])]};
       if(fulfilled.status||fulfilled.tracking)outcome={...outcome,state:'updated',orderStateUpdated:true};
       return store('finish',{id:order,outcome});
      }));
      if(results.some(r=>r.status==='rejected'))return progress({retry:true});
     }
     return progress();
    }finally{await store('release').catch(()=>{});}
   }

   const importAttempts=(op,extra={})=>rpc('marketplace116c_import_attempts',{
    p_actor:actor,p_subject:account.subject,p_action:op,...extra
   });
   if(action==='importReceipts'){
    if(env!=='production'||trustedJob||!userAuth||!account.subject)throw new Problem('Verified production seller and signed-in Admin required.',403);
    return response({results:await importAttempts('recent')});
   }
   const overview=await db('overview');
   if(action==='importCommercial'){
    if(env!=='production'||trustedJob||!userAuth||!configured)throw new Problem('Verified production seller and signed-in Admin required.',403);
    const selection=body.selection;
    if(!Array.isArray(selection)||!selection.length||selection.length>10||selection.some(x=>!x||!orderIdentity(x.ref)||!id.test(x.requestId)||typeof x.fingerprint!=='string'||!['accounted','deduct','review'].includes(x.stock))||
      new Set(selection.map(x=>x.ref)).size!==selection.length||new Set(selection.map(x=>x.requestId)).size!==selection.length)
     throw new Problem('Select up to ten reviewed orders per batch.');
    const opened=await importAttempts('open',{p_rows:selection.map(({requestId,ref,stock})=>({requestId,ref,stock}))});
    const outcomes=new Map(opened.map(row=>[row.requestId,row]));
    const fail=async(entry,code)=>{
     const result=await importAttempts('fail',{p_id:entry.requestId,p_code:code});
     outcomes.set(entry.requestId,result);
    };
    const results=()=>response({results:selection.map(entry=>outcomes.get(entry.requestId))});
    const pending=selection.filter(entry=>outcomes.get(entry.requestId)?.state==='pending');
    if(!pending.length)return results();
    let access,lookup;
    try{
     access=await token(env,c,account,'orders',db);
     lookup=await readProvider(env,'api',ordersPath,access,{orderIds:pending.map(x=>x.ref).join(','),limit:'50'});
     check(lookup);
     if(!Array.isArray(lookup.body?.orders)||lookup.body.next)throw new Problem('An exact complete order response is required.');
    }catch{
     await Promise.all(pending.map(entry=>fail(entry,'provider-unavailable')));
     return results();
    }
    const byRef=new Map(lookup.body.orders.map(x=>[x.orderId,x]));
    const knownRefs=new Set(byRef.keys());
    const lineRefs=uniqueLineMap([...byRef.values()].flatMap(x=>(x.lineItems??[]).map(l=>[l.lineItemId,x.orderId])));
    const end=new Date(clock()).toISOString();
    let evidence=[],complete=false;
    const earliest=Math.min(...[...byRef.values()].map(v=>Date.parse(v.creationDate)).filter(Number.isFinite));
    if(Number.isFinite(earliest)&&clock()-earliest<=91*86400000)try{
     const from=new Date(earliest-86400000).toISOString();
     evidence=(await signedTransactions(from,end)).map(raw=>{
      const normalized=financeEvidence(raw);
      if(isAd(normalized)){const proof=withAttribution(raw,normalized,lineRefs);return knownRefs.has(proof.ref)?{...syncTransaction({...raw,orderId:proof.ref}),d4Proof:proof.d4Proof}:null;}
      const ref=exactAdvertisingReference(raw,knownRefs,lineRefs);
      return knownRefs.has(ref)?syncTransaction({...raw,orderId:ref}):null;
     }).filter(Boolean);
     complete=true;
     if(clock()-earliest<119*86400000)try{
      const billing=await signedTransactions(from,end,6,true);
      evidence.push(...billing.map(billingAdvertising).filter(x=>x&&knownRefs.has(x.ref)));
     }catch{/* Optional billing channel; unattributed advertising stays unavailable. */}
    }catch{/* Import retains any unavailable provider amount for reconciliation. */}
    // Use the same seller + buyer agreement as scheduled imports. No guessed identifiers.
    const stable=new Map();
    if(env==='production'&&userAuth&&!trustedJob&&account.subject){
     const salt=get('EBAY116_DELETION_SALT');
     const eligible=pending.filter(e=>e.stock!=='review').map(e=>byRef.get(e.ref)).filter(o=>o?.buyer?.username&&buyerHashes(salt,o.buyer).length===1)
       .map(o=>({ref:o.orderId,username:o.buyer.username}));
     if(eligible.length)try{
      const identity=await token(env,c,account,'identity',db);
      const who=await readProvider(env,'apiz',identityRoute,identity);check(who);
      const seller=who.body,username=seller?.username??seller?.userName;
      if(seller?.registrationMarketplaceId==='EBAY_GB'&&seller.userId===account.subject&&[username,seller.userId].includes(c.expected)){
       const result=await stableCoverage({eligible,salt,seller:{username,userId:seller.userId},
        readStable:refs=>readStableEvidence({refs,access,fetcher,Parser:SaxesParser,clock})});
       if(result.report.status==='observed')for(const [ref,key] of result.keys)stable.set(ref,key);
      }
     }catch{/* Existing review holds remain in effect when seller evidence is unavailable. */}
    }
    const prepared=await Promise.all(pending.map(async(entry)=>{
     if(entry.stock==='review'){await fail(entry,'stock-review');return null;}
     const raw=byRef.get(entry.ref);
     if(!raw){await fail(entry,'missing-order');return null;}
     const row=projectOrder(raw,overview.catalogue,overview.mappings,c.cutover);
     const review=reviewCommercial(raw,row);
     if(review.issues.length||review.fingerprint!==entry.fingerprint||review.mode==='new'&&entry.stock!=='deduct'){
      await fail(entry,'review-changed');return null;
     }
     try{
      const tracking=review.mode==='historical'?await readProvider(env,'api',ordersPath+'/'+encodeURIComponent(row.ref)+'/shipping_fulfillment',access)
       .then(r=>r.status===200&&Array.isArray(r.body?.fulfillments)?trackSnapshot(r.body.fulfillments):[]).catch(()=>[]):[];
      const keys=buyerHashes(get('EBAY116_DELETION_SALT'),raw.buyer??{});
      const verified=stable.get(raw.orderId);
      if(verified&&keys.length===1&&!keys.includes(verified))keys.push(verified);
      const proof=importProof({raw,row,review,requestId:entry.requestId,tracking,keys,evidence,complete});
      const ticket=crypto.randomUUID();
      await rpc('marketplace116b_stage_commercial',{p_actor:actor,p_id:ticket,p_subject:account.subject,p_proof:proof});
      return {entry,ticket};
     }catch{
      await fail(entry,'staging-failed');return null;
     }
    }));
    // Preserve selection order for stock contention within a batch. The existing
    // database transaction remains responsible for cross-request locking.
    for(const item of prepared){
     if(!item)continue;
     const {entry,ticket}=item;
     try{
      const saved=await ownerCall('marketplace116c_commit_import',{p_attempt:entry.requestId,p_ticket:ticket});
      outcomes.set(entry.requestId,saved);
     }catch{
      // The failed request may have committed. A locked status update cannot
      // overwrite a committed receipt, and a late worker sees a final failure.
      await fail(entry,'retry-after-check');
     }
    }
    return results();
   }
   async function rememberIssues(issueRows){
    for(let offset=0;offset<issueRows.length;offset+=200)await administration('issueUpsert',{rows:issueRows.slice(offset,offset+200)});
   }
   async function resolveIssue(key){await administration('issueResolve',{key});}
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
     const orderSources=new Map(raw.map(row=>[row.orderId,row]));
     const dedup=[...orderSources.values()].map(item);
     const locals=await db('locals',{refs:dedup.flatMap(row=>[row.ref,...(row.legacy?[row.legacy]:[])])});
     const existing=new Map(locals.map(row=>[row.external_reference.toLowerCase(),row]));
     const variations=dedup.flatMap(row=>row.lines).filter(x=>x.listing&&x.variationId&&x.sku)
      .map(({listing,variationId,sku})=>({listing,variationId,sku}));
     for(let start=0;start<variations.length;start+=200)await administration('variations',{rows:variations.slice(start,start+200)});
     const reviewed=new Map(dedup.map(row=>[row.ref,reviewCommercial(orderSources.get(row.ref),row)]));
     const issuesFor=row=>trustedJob?row.issue:reviewed.get(row.ref).issues;
     await rememberIssues(dedup.filter(row=>issuesFor(row).length&&!existing.has(row.ref.toLowerCase())&&row.fulfilment==='NOT_STARTED').map(row=>{
      const first=row.lines.find(line=>line.mapping.issue);
      return {key:'order:'+row.ref,ref:row.ref,kind:first?'mapping':'order-review',detail:first?
       first.listing+' · '+(first.sku||'No seller SKU')+' · '+first.mapping.issue:issuesFor(row)[0]};
     }));
     const cleared=dedup.filter(row=>!issuesFor(row).length).map(row=>'order:'+row.ref);
     for(let start=0;start<cleared.length;start+=200)await administration('issueResolve',{keys:cleared.slice(start,start+200)});
     let dispatched=0;
     for(const row of (c.activation?dedup:[]).filter(row=>existing.has(row.ref.toLowerCase())&&['NOT_STARTED','IN_PROGRESS','FULFILLED'].includes(row.fulfilment))){
      if(await db('dispatchObserved',{ref:row.ref,fulfilled:row.fulfilment==='FULFILLED'}))dispatched++;
     }
     await db('syncEnd',{ok:true,through,orders:dedup.length,dispatched});
     await resolveIssue('retrieval:orders');
     return response({dispatched,rows:dedup.map(row=>{
      const review=reviewed.get(row.ref);
      return {...publicOrder(row),local:existing.get(row.ref.toLowerCase())??existing.get(row.legacy?.toLowerCase())??null,
       fingerprint:reviewFingerprint(row),commercial:{mode:review.mode,issues:review.issues,fingerprint:review.fingerprint}};
     })});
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
    const signing=trustedJob&&env==='production'?await ensureFinanceKey(c):await financeKey(env,c);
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
    const qualified=distinctFinanceObservations(transactions.map(raw=>withAttribution(raw,financeEvidence(raw))));
    for(let index=0;index<qualified.length;index+=125)await db('financialStage',{rows:qualified.slice(index,index+125)});
    // Transaction retrieval is independent evidence. Preserve it even if the payout read subsequently fails.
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
    if(Object.keys(input).length!==1||!id.test(input.operational))return new Response(null,{status:400});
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
      report.orders=operationalSummary('orders',await read({action:'orders',from,to:through}));
      report.comparison=operationalSummary('comparison',await read({action:'compare'}));
      report.finance=operationalSummary('finance',await read({action:'finances',from,through}));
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
     claim.operation==='Financial retrieval'?{action:'finances',from,through}:null;
   if(!args){await jobRpc(job,'finish','Unsupported capability');return new Response(null,{status:409});}
   const result=await handle(new Request(APP,{method:'POST',body:JSON.stringify(args)}),claim);
   const code=result.ok?'OK':result.status===429?'Provider rate limited':result.status>=500?'Provider temporarily unavailable':'Provider or local prerequisite failed';
   await result.body?.cancel();
   await jobRpc(job,'finish',code);
   return new Response(null,{status:204});
  }catch{return new Response(null,{status:503});}
 };
}
