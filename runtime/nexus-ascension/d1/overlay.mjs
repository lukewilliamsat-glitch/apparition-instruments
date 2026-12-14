// D1 operates on the exact sealed v22 host bundle, not on a rebuilt application.
import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const source=resolve(process.argv[2]),root=resolve(process.argv[3]);
mkdirSync(root,{recursive:true});cpSync(source,root,{recursive:true});
function patch(name,fn){const path=resolve(root,name);let text=readFileSync(path,'utf8');const once=(old,replacement)=>{if(text.split(old).length!==2)throw Error('D1 source anchor mismatch: '+name);text=text.replace(old,()=>replacement);};fn(once,text);writeFileSync(path,text);}
patch('sign.mjs',once=>{
 once("vault,now=()=>Date.now()}","vault,now=()=>Date.now(),billingApi=false}");
 once("if(u.origin!=='https://'+host('apiz',environment)||","if((u.origin!=='https://'+host('apiz',environment)&&!(billingApi===true&&environment==='production'&&u.origin==='https://api.ebay.com'&&u.pathname==='/sell/finances/v1/billing_activity'))||");
});
patch('handler.mjs',(once,text)=>{
 const start=text.indexOf("    try{\n     const signing=await financeKey(env,c);",text.indexOf("if(action==='nexusBillingDiagnostic')"));
 const end=text.indexOf("\n   }",start);
 if(start<0||end<0)throw Error('D1 diagnostic boundary mismatch');
 const old=text.slice(start,end);
 if(!old.includes("const data=await readBilling")||!old.endsWith("zeroConfirmed:false});}"))throw Error('D1 old diagnostic mismatch');
 once(old,`    let failureStage='key-read',providerStatus=null;
    try{
     const signing=await financeKey(env,c);
     failureStage='key-unavailable';
     if(!signing||signing.expiresAt<=clock())throw Error();
     failureStage='oauth-token';
     const access=await token(env,c,account,'finance',db);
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
    }`);
});
patch('billing-diagnostic.mjs',once=>{
 once("Boolean(page.next)!==(offset+100<page.total))","(page.count!==undefined&&page.count!==page.billingActivities.length)||\n   (page.limit!==undefined&&page.limit!==100)||Boolean(page.next)!==(offset+100<page.total))");
});
console.log('D1 exact v22 overlay generated: signed documented host, bounded redacted stages, count/limit checks');
