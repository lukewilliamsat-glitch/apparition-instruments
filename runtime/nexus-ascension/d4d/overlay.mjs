import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(process.argv[3]);mkdirSync(root,{recursive:true});cpSync(resolve(process.argv[2]),root,{recursive:true});
function edit(file,fn){const p=resolve(root,file);let s=readFileSync(p,'utf8');const once=(a,b)=>{if(s.split(a).length!==2)throw Error('D4D anchor mismatch '+file+': '+a.slice(0,80));s=s.replace(a,()=>b)};fn(once,s);writeFileSync(p,s);}
cpSync(new URL('./guards.mjs',import.meta.url),resolve(root,'d4d-guards.mjs'));
edit('handler.mjs',once=>{
 once("import {withAttribution,uniqueLineMap,isAd} from './d4-normalize.mjs';","import {withAttribution,uniqueLineMap,isAd} from './d4-normalize.mjs';\nimport {distinctFinanceObservations,providerAdUnchanged} from './d4d-guards.mjs';");
 once("const qualified=[...new Map(transactions.map(raw=>withAttribution(raw,financeEvidence(raw))).filter(Boolean).map(x=>[x.id,x])).values()];","const qualified=distinctFinanceObservations(transactions.map(raw=>withAttribution(raw,financeEvidence(raw))));");
 once("       if(change.document){\n        const saved=await ownerFinance('command63_financial_save'",`       if(change.document){
        const latest=await ownerFinance('command63_financial_read',{p_order_id:order});
        if(!latest||!providerAdUnchanged(latest.document,change.document))
         return store('finish',{id:order,outcome:{state:'attention',issues:['Prepared financial change needs advertising review. Start a fresh sync.'],fields:0}});
        const saved=await ownerFinance('command63_financial_save'`);
});
edit('manual-sync.mjs',(once,s)=>{
 const start=s.indexOf(" const completeCategories="),end=s.indexOf(" const refunds=",start);
 if(start<0||end<0)throw Error('automatic completeness anchor missing');
 once(s.slice(start,end)," // Advertising coverage is not proven: do not promote feesComplete from provider sync.\n");
 once("  advertising:!ads.length?'No signed advertising charge with an exact order link; absence unverified':\n   ads.some(x=>x.amount===null)?'Incomplete signed advertising evidence':'Signed advertising evidence',","  advertising:ads.reason??'Linked advertising amount; full coverage remains unverified',");
 once("const unavailable=saleValue===null||!ads.length||draft.costs.shipping.state===\'unknown\'||provider.trackingUnavailable===true||\n  draft.costs.packaging.state===\'unknown\'||draft.lines.some(l=>l.costState===\'unknown\');","const unavailable=true; // Complete advertising coverage remains unverified.");
});
edit('reconciliation.mjs',once=>{
 once("  result.push({name,prior,value,reason,ids:sourceIds(matches),state:reason?'blocked':prior===value?'unchanged':prior===null?'missing':'different'});","  if(name==='Ad fee')reason='Advertising completeness and credit coverage require independent review';\n  result.push({name,prior,value,reason,ids:sourceIds(matches),state:reason?'blocked':prior===value?'unchanged':prior===null?'missing':'different'});");
});
