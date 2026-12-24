import {publicBackendConfig as config} from '../backend/public-config.mjs'
const form=document.querySelector('#join-letter'),button=document.querySelector('#verify'),feedback=document.querySelector('#feedback')
const fragment=new URLSearchParams(location.hash.slice(1))
const action=fragment.has('stop')?'stop':fragment.has('confirm')?'confirm':'join'
if(location.hash)history.replaceState(null,'',location.pathname)
async function request(data,control){
 control.disabled=true
 feedback.textContent='Please wait…'
 try{
  const r=await fetch(config.url+'/functions/v1/apparition-newsletter',{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({action,...data})})
  if(!r.ok)throw Error()
  const {ok}=await r.json()
  if(!ok){feedback.textContent='This link has expired or already been used. Request another link or email luke@apparitioninstruments.co.uk.';button.hidden=true;return}
  button.hidden=form.hidden=true
  feedback.textContent=action==='stop'?'Unsubscribed. You won’t receive further newsletters.':action==='confirm'?'You’re subscribed. Welcome to the workshop.':'If you’re new, check your inbox and spam folder for a confirmation link. It lasts 24 hours. Allow 15 minutes before requesting another.'
 }catch{feedback.textContent='We couldn’t process that request. Please try again or email luke@apparitioninstruments.co.uk.'}
 finally{control.disabled=false}
}
if(action!=='join'){
 form.hidden=true;button.hidden=false
 button.textContent=action==='stop'?'Unsubscribe from the newsletter':'Confirm my subscription'
 button.onclick=()=>request({token:fragment.get(action)},button)
}else form.onsubmit=e=>{e.preventDefault();request({email:form.elements.email.value,company:form.elements.company.value,consent:form.elements.consent.checked},form.querySelector('button'))}