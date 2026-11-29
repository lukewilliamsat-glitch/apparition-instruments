import {publicBackendConfig} from '../backend/public-config.mjs?build=workshop114a';
export const categories=Object.freeze({setup:'Setup & maintenance',fretwork:'Fretwork',electronics:'Electronics & upgrades',packages:'Combined services'});
export function priceLabel(service){
 if(service.pricing==='quote')return 'By quotation';
 const amount=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:service.price_pence%100?2:0,maximumFractionDigits:2}).format(service.price_pence/100);
 return (service.pricing==='from'?'From ':'')+amount;
}
export function parsePounds(value){
 const text=String(value).trim();if(!/^\d{1,6}(\.\d{1,2})?$/.test(text))throw Error('Enter a GBP amount with up to two decimal places.');
 const [pounds,pence='']=text.split('.'),amount=Number(pounds)*100+Number(pence.padEnd(2,'0'));
 if(amount>10000000)throw Error('The maximum service price is £100,000.');return amount;
}
export function validateCatalogue(value,{admin=false}={}){
 if(value?.schema!==1||!Array.isArray(value.services)||value.services.length>200)throw Error('The services catalogue could not be read.');
 const seen=new Set();for(const s of value.services){
  if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(s.id)||seen.has(s.id)||typeof s.name!=='string'||s.name.trim().length<2||s.name.length>160||typeof s.description!=='string'||s.description.length>1200||!Object.hasOwn(categories,s.category)||!['fixed','from','quote'].includes(s.pricing)||!Number.isInteger(s.display_order)||s.display_order<0||s.display_order>9999||
   (s.pricing==='quote'?s.price_pence!==null:!Number.isInteger(s.price_pence)||s.price_pence<0||s.price_pence>10000000)||
   (admin&&(!Number.isInteger(s.revision)||s.revision<1||!['published','hidden','archived'].includes(s.status))))throw Error('The services catalogue could not be read.');seen.add(s.id);
 }
 return value.services.sort((a,b)=>a.display_order-b.display_order||a.id.localeCompare(b.id));
}
export async function readJSON(response){
 if(Number(response.headers.get('content-length'))>450000)throw Error('The catalogue response is too large.');
 const text=await response.text();if(text.length>450000)throw Error('The catalogue response is too large.');let body;try{body=JSON.parse(text);}catch{throw Error('The catalogue is temporarily unavailable.');}
 if(!response.ok){const error=Error(response.status===401||response.status===403?'Admin sign-in is required.':body.code==='40001'?'This service changed elsewhere. Reload the catalogue before saving again.':body.code==='22023'?'Please check the service details.':'The save could not be confirmed. Reload the catalogue before making another change.');error.code=body.code;error.status=response.status;throw error;}return body;
}
export async function loadCatalogue({request=fetch,signal}={}){
 const response=await request(publicBackendConfig.url+'/rest/v1/rpc/workshop114a_catalogue',{headers:{apikey:publicBackendConfig.publishableKey,Accept:'application/json'},cache:'no-store',credentials:'omit',signal:signal||AbortSignal.timeout(12000)});
 return validateCatalogue(await readJSON(response));
}
export function composeServiceEnquiry(values,services){
 const service=services.find(s=>s.id===values.service);if(!service)throw Error('This service is no longer available. Please reload and choose another service.');
 const clean=v=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').trim();
 const guitar=clean(values.guitar);if(guitar.length<2||guitar.length>140)throw Error('Please enter your guitar make and model.');
 const message=['THE WORKSHOP — SERVICE ENQUIRY','Service: '+service.name,'Published labour price: '+priceLabel(service),'Guitar make and model: '+guitar,...[['Existing issues','issues'],['Requested electronics or pickup configuration','electronics'],['Additional services or requirements','additional']].map(([label,key])=>label+'\n'+(clean(values[key])||'None specified')),'Preferred timescale: '+(clean(values.timescale)||'To be agreed'),'Parts and strings are additional unless agreed as included. Final scope, price, arrangements and turnaround are to be confirmed before work begins.'].join('\n\n');
 if(message.length>5000)throw Error('Please shorten the details slightly before sending.');return message;
}
