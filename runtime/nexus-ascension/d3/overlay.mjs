import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const source=resolve(process.argv[2]),root=resolve(process.argv[3]);
mkdirSync(root,{recursive:true});cpSync(source,root,{recursive:true});
const p=resolve(root,'handler.mjs');let s=readFileSync(p,'utf8');
function once(old,replacement){if(s.split(old).length!==2)throw Error('D3 source anchor mismatch');s=s.replace(old,()=>replacement);}
once("import {readBilling} from './billing-diagnostic.mjs';","import {readBilling} from './billing-diagnostic.mjs';\nimport {positiveTransaction,evaluateTransaction,verifiedOrderLines} from './transaction-diagnostic.mjs';");
once("if(action==='nexusBillingDiagnostic'){","if(action==='nexusBillingDiagnostic'||action==='nexusTransactionDiagnostic'){");
once("    let failureStage='key-read',providerStatus=null;","    if(action==='nexusTransactionDiagnostic'&&order.reference!=='AI-010106')throw new Problem('Exact positive control required.',403);\n    let failureStage='key-read',providerStatus=null;");
once("     failureStage='signature';\n     const sign=ukFinanceSigner({environment:env,now:clock,billingApi:true",`     if(action==='nexusTransactionDiagnostic'){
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
     const sign=ukFinanceSigner({environment:env,now:clock,billingApi:true`);
writeFileSync(p,s);
cpSync(new URL('./transaction-diagnostic.mjs',import.meta.url),resolve(root,'transaction-diagnostic.mjs'));
console.log('D3 exact v26 overlay generated; fixed transaction ID and type, bounded typed attribution, no writes');
