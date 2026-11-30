import assert from 'node:assert/strict';
import {receiveContactEnquiry} from './contact/contact-enquiry/index.ts';
const env={get:key=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-only'})[key]};
const data={submissionId:'20000000-0000-4000-8000-000000000002',name:'Fixture Person',email:'fixture@example.invalid',message:'THE WORKSHOP — SERVICE ENQUIRY\nStandard setup',category:'other',orderReference:'',website:''};
for(const state of ['accepted','sent','rate_limited','unknown']){
 let sent=0;const names=[];const transport=async(url,options)=>{const name=url.split('/').at(-1);names.push(name);return Response.json(name==='reserve_contact_enquiry'?state:true);};
 const result=await receiveContactEnquiry(new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),env,transport,async()=>{sent++;});
 assert.equal(sent,state==='accepted'?1:0);
 assert.equal(names.includes('workshop114b_capture'),state!=='rate_limited');
 assert.equal(result.status,state==='rate_limited'?429:state==='unknown'?202:200);
}
for(const message of ['General enquiry for fixture',data.message]){
 let attempts=0,sent=0;const transport=async(url)=>{const name=url.split('/').at(-1);if(name==='workshop114b_capture'){attempts++;throw Error('Fixture outage');}return Response.json(name==='reserve_contact_enquiry'?'accepted':true);};
 const r=await receiveContactEnquiry(new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,message})}),env,transport,async()=>sent++);
 assert.equal(sent,1);assert.equal(r.status,message===data.message?202:200);assert.equal(attempts,message===data.message?2:0);
}
console.log('PASS contact email preservation, capture idempotent path, rate limit, uncertain capture and general enquiry isolation');
