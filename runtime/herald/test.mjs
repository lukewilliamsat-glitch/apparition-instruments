import assert from 'node:assert/strict';
import {sales,earlier,days,recent,measure,snapshot,checkPeer,planState,campaignURL,parseCSV,catalogue} from '../../static/admin/herald/model.mjs';
import {angles,references} from '../../static/admin/herald/desk.mjs';
import fs from 'node:fs';
const r=recent(7,'2026-03-31');assert.equal(days(r),7);assert.equal(earlier(r).to,'2026-03-23');
const item={day:r.from,orderId:'1',channel:'EBAY',currency:'GBP',classifiedTest:false,archived:false,refund:35,total:1000,kind:'complete',contribution:401,
 advertisingEvidence:{status:'linked-amount',observedPair:true},linkedAdMinor:90,adMinor:90,items:[{quantity:2,sku:'part',lineTotal:900}]};
const data={version:1,scopeRevision:'a'.repeat(64),records:[item,{...item,orderId:'2',kind:'partial',advertisingEvidence:{observedPair:true,calculationPolicy:'hold'}},
 {...item,orderId:'3',classifiedTest:true},{...item,orderId:'4',archived:true},{...item,orderId:'5',currency:'USD'},{...item,orderId:'6',channel:'WEBSITE'}]};
const value=sales(data,r);assert.equal(value.n,3);assert.equal(value.net,2895);assert.equal(value.other,1);assert.equal(value.excluded,2);
assert.equal(value.channels.WEBSITE.n,1);assert.equal(value.ads.paired.n,1);assert.equal(value.ads.cost,90);assert.equal(value.ads.minor,90);assert.equal(value.ads.paired.contribution,401);
assert.equal(value.products.find(x=>x.channel==='EBAY').completeCount,1);
for(const records of [[item,item],[{...item,day:'2026-04-01'}],[{...item,archived:null}],[{...item,total:0.3}]])assert.throws(()=>sales({...data,records},r));
const csv='date,query,clicks,impressions\n'+r.to+',"tone, guitar",2,71';
const report=parseCSV(csv,'search',r,'Search Console');
assert.equal(measure(report,r).queries[0][0],'tone, guitar');assert.equal(measure(report,earlier(r)),null);
assert.throws(()=>parseCSV(csv+'\n'+r.to+',"tone, guitar",2,71','search',r,'test'));
assert.throws(()=>parseCSV(csv.replace('2,71','3,1'),'search',r,'test'));
assert.throws(()=>snapshot({kind:'traffic',range:r,provider:'Test',rows:[{date:r.to,source:'x',path:'/admin/',views:1,visits:2}]}));
const plan={id:'1',title:'Workshop',date:r.to,stage:'Idea',channel:'youtube',notes:'Test',path:'/components/',code:'audio'};
assert.match(campaignURL(plan),/utm_medium=organic_social/);
for(const path of ['//bad.example/','/admin/','/foo/?x=1','javascript:alert(1)'])assert.throws(()=>campaignURL({...plan,path}));
assert.throws(()=>planState({plans:[plan,plan],peers:[]}));
references.forEach(checkPeer);assert.throws(()=>checkPeer({...references[0],url:'data:text/html,'}));
for(const [,name,path] of angles)assert(fs.existsSync('static'+path+'index.html'),name);
assert.throws(()=>catalogue([{id:'missing'}]));
console.log('PASS financial coverage, exclusions, advertising, CSV validation, periods, product and campaign links');

import {clean,collect} from './traffic.mjs';
const demo=(path,ref='')=>({count:4,sum:{visits:2},dimensions:{date:r.to,requestPath:path,refererHost:ref}});
assert.deepEqual(clean([demo('/account/'),demo('/admin/'),demo('/components/?x=y'),demo('/components/')],r.to),[{date:r.to,path:'/components/',source:'Direct / unknown',views:8,visits:4}]);
assert.throws(()=>clean(Array(1000).fill(demo('/')),r.to));
await assert.rejects(()=>collect(r.to,2,async()=>({data:{viewer:{accounts:[{d0:[]}]}}})));
assert.equal((await collect(r.to,1,async()=>({data:{viewer:{accounts:[{d0:[demo('/')]}]}}}))).rows[0].views,4);
console.log('PASS aggregate reader, privacy exclusions, incomplete and truncated periods');
