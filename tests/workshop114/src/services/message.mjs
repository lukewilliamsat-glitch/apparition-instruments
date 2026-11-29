import {services,quotedServices} from './options.mjs';
const options=new Map([...services,...quotedServices].map(service=>[service.id,service]));
const clean=value=>String(value??'').replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').trim();
const money=pence=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0}).format(pence/100);
export function composeServiceEnquiry(values){
 const service=options.get(values.service);
 if(!service)throw Error('Choose the service or package you would like to discuss.');
 const guitar=clean(values.guitar);
 if(guitar.length<2||guitar.length>140)throw Error('Please enter your guitar make and model.');
 const sections=[
   'THE WORKSHOP — SERVICE ENQUIRY',
   'Service: '+service.name,
   'Published labour price: '+(Number.isInteger(service.pence)?money(service.pence):'By quotation'),
   'Guitar make and model: '+guitar,
   ['Existing issues',clean(values.issues)||'None specified'].join('\n'),
   ['Requested electronics or pickup configuration',clean(values.electronics)||'None specified'].join('\n'),
   ['Additional services or requirements',clean(values.additional)||'None specified'].join('\n'),
   'Preferred timescale: '+(clean(values.timescale)||'To be agreed'),
   'Parts and strings are additional unless agreed as included. Final scope, price, arrangements and turnaround are to be confirmed before work begins.'
 ];
 const message=sections.join('\n\n');
 if(message.length>5000)throw Error('Please shorten the details slightly before sending.');
 return message;
}
