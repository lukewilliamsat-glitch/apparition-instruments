import {publicBackendConfig} from './static/backend/public-config.mjs';
import {composeServiceEnquiry} from './static/services/message.mjs';
// One labelled internal delivery check. The existing endpoint fixes the recipient.
const body={submissionId:'a4824803-5125-4df0-aee9-10ae2617b709',name:'Apparition release verification',email:'workshop114-release-check@example.invalid',category:'other',orderReference:'',website:'',
 message:composeServiceEnquiry({service:'component-replacement',guitar:'Internal release verification',issues:'Authorisation 114 controlled mail delivery check. For technical release verification only.',additional:'Automatically generated internal enquiry delivery check.',timescale:'Release verification only'})};
const reply=await fetch(publicBackendConfig.url+'/functions/v1/contact-enquiry',{method:'POST',signal:AbortSignal.timeout(30000),headers:{apikey:publicBackendConfig.publishableKey,'content-type':'application/json',Origin:'https://apparitioninstruments.co.uk'},body:JSON.stringify(body)});
const result=await reply.json();
console.log(JSON.stringify({http:reply.status,state:result.state,submissionId:body.submissionId}));
if(!reply.ok||result.state!=='sent')throw Error('Contact delivery gate did not confirm SMTP acceptance. Inspect this submission before retrying.');
