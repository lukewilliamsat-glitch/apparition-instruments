import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(process.argv[3]);mkdirSync(root,{recursive:true});cpSync(resolve(process.argv[2]),root,{recursive:true});
function edit(file,fn){const p=resolve(root,file);let s=readFileSync(p,'utf8');const once=(a,b)=>{if(s.split(a).length!==2)throw Error('D4B anchor mismatch '+file+': '+a.slice(0,80));s=s.replace(a,()=>b)};fn(once,s);writeFileSync(p,s);}
cpSync(new URL('./normalize.mjs',import.meta.url),resolve(root,'d4-normalize.mjs'));
edit('handler.mjs',once=>{
 once("import {withAttribution} from './d4-normalize.mjs';","import {withAttribution,uniqueLineMap,isAd} from './d4-normalize.mjs';");
 once("const byLine=new Map((matches??[]).flatMap(e=>e.lines.map(l=>[l,e.ref])));","const byLine=uniqueLineMap((matches??[]).flatMap(e=>e.lines.map(l=>[l,e.ref])));");
 once("const ref=exactAdvertisingReference(v,keyed,byLine);return keyed.has(ref)?syncTransaction({...v,orderId:ref}):null;",`const normalized=financeEvidence(v);
        if(isAd(normalized)){const proof=withAttribution(v,normalized,byLine);return keyed.has(proof.ref)?{...syncTransaction({...v,orderId:proof.ref}),d4Proof:proof.d4Proof}:null;}
        const ref=exactAdvertisingReference(v,keyed,byLine);return keyed.has(ref)?syncTransaction({...v,orderId:ref}):null;`);
 once("const lineRefs=new Map([...byRef.values()].flatMap(x=>(x.lineItems??[]).map(l=>[l.lineItemId,x.orderId])));","const lineRefs=uniqueLineMap([...byRef.values()].flatMap(x=>(x.lineItems??[]).map(l=>[l.lineItemId,x.orderId])));");
 once("const ref=exactAdvertisingReference(raw,knownRefs,lineRefs);\n      return knownRefs.has(ref)?syncTransaction({...raw,orderId:ref}):null;",`const normalized=financeEvidence(raw);
      if(isAd(normalized)){const proof=withAttribution(raw,normalized,lineRefs);return knownRefs.has(proof.ref)?{...syncTransaction({...raw,orderId:proof.ref}),d4Proof:proof.d4Proof}:null;}
      const ref=exactAdvertisingReference(raw,knownRefs,lineRefs);
      return knownRefs.has(ref)?syncTransaction({...raw,orderId:ref}):null;`);
});
edit('manual-sync.mjs',(once,s)=>{
 once("import {financeEvidence,pence,orderIdentity} from './orders.mjs';","import {financeEvidence,pence,orderIdentity} from './orders.mjs';\nimport {reviewAdvertising} from './d4-normalize.mjs';");
 const start=s.indexOf(" const ads=rows.filter(row=>row.type==='Ad fee'||row.type==='Ad fee (billing)');"),end=s.indexOf(" const labels=",start);
 if(start<0||end<0)throw Error('ad block missing');
 once(s.slice(start,end),` const ads=reviewAdvertising(rows,provider.ref);
 // Until the provider completeness and cross-endpoint/credit contracts are proven,
 // do not auto-create or change a saved advertising fee from manual sync/import.
 if(ads.reason)issues.push(ads.reason);
 else {const prior=draft.fees.filter(x=>x.category==='advertising');if(prior.length!==1||prior[0].actualMinor!==ads.value)issues.push('Linked advertising evidence differs or is missing locally; review before applying.');}
`);
});
