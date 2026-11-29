import {createContactController} from '../contact/contact.mjs?v=p09a&build=afbac1358e782b588d222960eebb03f170a026bb';
import {services,quotedServices} from './options.mjs';
import {composeServiceEnquiry} from './message.mjs';
const options=new Set([...services,...quotedServices].map(service=>service.id));
if(typeof document!=='undefined'){
 const form=document.querySelector('#service-enquiry');
 if(form){
   const notice=document.querySelector('#enquiry-status');
   // Compose before the shared controller reads FormData. All normal field
   // validation, submission identity and transport handling remain shared.
   form.addEventListener('submit',event=>{
     try{form.elements.message.value=composeServiceEnquiry(Object.fromEntries(new FormData(form)));}
     catch(error){event.preventDefault();event.stopImmediatePropagation();notice.textContent=error.message;notice.dataset.state='error';}
   });
   const request=async(...args)=>{
     const response=await fetch(...args);
     if(response.status>=500||response.status===202){
       notice.textContent='Delivery is not confirmed. Your details are still here. Please wait before trying again.';
       notice.dataset.state='uncertain';
     }
     return response;
   };
   createContactController({form,notice,success:document.querySelector('#enquiry-success'),request});
   form.querySelector('button[type=submit]').disabled=false;
   document.querySelectorAll('[data-service-request]').forEach(link=>link.addEventListener('click',()=>{
     if(options.has(link.dataset.serviceRequest))form.elements.service.value=link.dataset.serviceRequest;
   }));
 }
}
