import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const source=new URL('../../watchtower-b2/recovery/',import.meta.url);
mkdirSync(root,{recursive:true});
cpSync(source,root,{recursive:true});
const p=resolve(root,'handler.mjs');let text=readFileSync(p,'utf8');
const once=(old,replacement)=>{if(text.split(old).length!==2)throw Error('Unexpected v21 source anchor');text=text.replace(old,()=>replacement);};
once("import {reviewCommercial,","import {readBilling} from './billing-diagnostic.mjs';\nimport {reviewCommercial,");
const anchor="   const db=(op,data)=>database(actor,env,op,data),administration=(op,data)=>database(actor,env,op,data,true);";
once(anchor,anchor+`
   if(action==='nexusBillingDiagnostic'){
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
    if(!order||!['AI-010055','AI-010106'].includes(order.reference)||!/^\\d{2}-\\d{5}-\\d{5}$/.test(order.ref))
     throw new Problem('Verified order link required.',403);
    try{
     const signing=await financeKey(env,c);
     if(!signing||signing.expiresAt<=clock())throw Error();
     const access=await token(env,c,account,'finance',db);
     const sign=ukFinanceSigner({environment:env,now:clock,vault:{signingKey:()=>({...signing,account:'seller',environment:env})}});
     const url='https://'+providerHost('apiz',env)+billingPath;
     const data=await readBilling(order.ref,async params=>{
      const signature=await sign({method:'GET',url,account:'seller'});
      const result=await readProvider(env,'apiz',billingPath,access,params,signature);
      check(result);return result.body;
     });
     return response({reference:order.reference,...data});
    }catch{return response({reference:order.reference,coverage:'unavailable',entries:null,minor:null,zeroConfirmed:false});}
   }`);
writeFileSync(p,text);
cpSync(new URL('./billing-diagnostic.mjs',import.meta.url),resolve(root,'billing-diagnostic.mjs'));
console.log('Diagnostic overlay generated from exact v21 recovery source; no deployment');
