import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const read=p=>readFileSync(resolve(root,p),'utf8');
const write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor: '+a);return s.replace(a,()=>b)};
const nexus='admin/orders/nexus.mjs';
let s=read(nexus);

s=once(s,'return {status:labels', "return {adReview:row.advertisingEvidence?.status==='review',estimatedCost:row.document?.lines?.some(l=>l.costState==='estimated'),status:labels");
s=once(s,'summary:summary(row)',"summary:changed?{status:'Order changed · reload'}:summary(row)");
s=once(s,"s.status+(s.contribution==null?'':' · £'+(s.contribution/100).toFixed(2))","[s.status,...costDetails(s,gbp),s.contribution==null||s.adReview?'':gbp(s.contribution)+' contribution'].filter(Boolean).join(' · ')");
s=once(s,"if(summary?.contribution!=null)", "if(testView||attempts||!summary)return; for(const line of costDetails(summary,money))summaryCell.append(el('small',line)); if(summary.adReview)return; if(summary.contribution!=null)");
s+= "\n"+costDetails.toString()+"\n"+gbp.toString()+"\n";
function gbp(v){return '£'+(v/100).toFixed(2)}
function costDetails(s,money){
 const c=s.calculation;
 if(!c)return [];
 const amount=v=>Number.isSafeInteger(v)?money(v):'unknown';
 return [(s.estimatedCost?'Estimated acquisition ':'Acquisition ')+amount(c.cogsMinor),
 'Packaging '+amount(c.fulfilmentCosts?.packaging)+' · Postage '+amount(c.fulfilmentCosts?.shipping),
 s.adReview?'Advertising under review · contribution withheld':''].filter(Boolean);
}
write(nexus,s);
const profit='admin/orders/profitability.mjs';
let x=read(profit);
x=once(x,"cards.replaceChildren(profitMetrics(d,[", "cards.replaceChildren(profitMetrics(d,[['Acquisition',amount(c?.cogsMinor),draft.lines.some(l=>l.costState==='estimated')?'Estimated · IRONCLAD':'Component cost'],['Packaging',amount(c?.fulfilmentCosts?.packaging),source(draft.costs.packaging)],['Postage',amount(c?.fulfilmentCosts?.shipping),source(draft.costs.shipping)],");
x=once(x,'const state=edited?', "const held=effective?.adReview; const state=held?'Advertising under review':edited?");
x=once(x,'const partial=result.partial;', 'const partial=held?null:result.partial;');
x=once(x,'amount(result.contribution)',"held?'Withheld':amount(result.contribution)");
x=once(x,'result.margin==null', 'held||result.margin==null');
x=once(x,"review.textContent=loading?", "if(held)qualifiers.unshift('Marketplace advertising charges or credits need reconciliation. Costs are shown separately.'); review.textContent=loading?");
write(profit,x);
for(const [path,dep] of [['orders/index.html','app'],['orders/app.mjs','financial-order'],['orders/app.mjs','nexus'],['orders/financial-order.mjs','profitability'],['orders/profitability.mjs','nexus'],['marketplace/index.html','workspace'],['marketplace/workspace.mjs','nexus']]){
 const f='admin/'+path;write(f,once(read(f),dep+'.mjs?build=nexus-b1-integrity',dep+'.mjs?build=nexus-costs-v3'));
}
const m=await import(pathToFileURL(resolve(root,nexus)).href);
const row={orderId:'a',reference:'r',channel:'EBAY',kind:'review',advertisingEvidence:{status:'review'},calculation:{cogsMinor:232,fulfilmentCosts:{packaging:0,shipping:null},contributionMinor:null}};
const render=(r,testView=false,attempts=false)=>{
 const out=[];m.paintCell({summaryCell:{append:v=>out.push(v)},summary:m.summary(r),el:(_,v)=>v,money:gbp,summaryState:s=>s.status,testView,attempts});return out.join('|');
};
assert.equal(render(row),'Requires attention|Acquisition £2.32|Packaging £0.00 · Postage unknown|Advertising under review · contribution withheld');
assert.equal(render(row,true),'Test order · history retained');
assert.equal(render(row,false,true),'Not applicable');
assert.match(render({...row,kind:'complete',advertisingEvidence:null,calculation:{contributionMinor:120}}),/Acquisition unknown.*£1.20 contribution/);
const repo={nexus:async()=>({records:[row]}),dispose(){}};
assert.match((await m.preview([{id:'a',reference:'r'}],repo))[0].nexusPreview,/Acquisition £2.32.*withheld/);
assert.equal((await m.register(repo,[]).batch(['a'])).records[0].summary.calculation,undefined);
assert(read(profit).includes("held?'Withheld'"));
console.log('Rendered Orders and Marketplace cost checks passed');

