import {publicBackendConfig as config} from '../backend/public-config.mjs'
const $=id=>document.getElementById(id)
const form=$('join-letter'),button=$('verify'),feedback=$('feedback')
const fragment=new URLSearchParams(location.hash.slice(1))
const links=[...fragment.keys()].filter(k=>k==='confirm'||k==='stop')
const action=links[0]||'join'
const token=fragment.get(action)?.toLowerCase()
if(links.length)history.replaceState(null,'',location.pathname)
let busy=false,done=false

function title(text,intro){
 $('letter-title').textContent=text
 $('intro').textContent=intro
 $('intro').hidden=!intro
}
function finish(text,intro){
 done=true
 button.hidden=form.hidden=true
 form.reset()
 feedback.textContent=''
 title(text,intro)
 $('letter-title').focus({preventScroll:true})
}
function expired(){
 if(action==='stop'){
  finish('Check the link.','We couldn’t verify this unsubscribe link. Use the link in your latest issue or email the workshop to unsubscribe.')
 }else{
  finish('Check the link.','This confirmation link has expired or has already been used.')
  $('retry').hidden=false
 }
}

async function showOffer(){
 // No offer details in the signup, opt-in request or unsubscribe screens.
 // A separate, public availability check never receives the email or a ticket.
 try{
  const {welcomeAvailability}=await import('../commercial/welcome.mjs?v=welcome4')
  if(await welcomeAvailability()!==true)return
  const copy=document.createElement('p'),go=document.createElement('a')
  copy.textContent='Save 10% on eligible items in your first website order. Shop in this tab and sign in with a verified account at checkout. Delivery is excluded. You can’t combine offers. No subscription is required.'
  go.textContent='Shop with APPARITION10'
  go.href='/?ref=welcome'
  go.className='shop'
  $('offer').replaceChildren(copy,go)
  $('offer').hidden=false
 }catch{/* The subscription is confirmed independently of the offer. */}
}
async function request(data,control){
 if(busy||done)return
 busy=control.disabled=true
 feedback.textContent='Please wait…'
 try{
  const response=await fetch(config.url+'/functions/v1/apparition-newsletter',{
   method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},
   body:JSON.stringify({action,...data}),cache:'no-store',credentials:'omit',
   redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)
  })
  if(!response.ok)throw Error()
  const result=await response.json()
  if(result?.ok===false&&action!=='join')return expired()
  if(result?.ok!==true)throw Error()
  if(action==='stop'){
   finish('You’re unsubscribed.','We won’t send you any more newsletters. This doesn’t change your account or your order emails.')
  }else if(action==='confirm'){
   finish('You’re subscribed.','Welcome to the workshop. You’ll receive occasional news, product releases and offers by email.')
   void showOffer()
  }else{
   finish('Check your inbox.','If you’re new, look for a confirmation link in your inbox or spam folder. It lasts 24 hours. Allow 15 minutes before requesting another.')
   $('retry').textContent='Use another email address'
   $('retry').hidden=false
  }
 }catch{
  feedback.textContent='We couldn’t verify the result. Please try again or email the workshop.'
 }finally{busy=control.disabled=false}
}
if(action==='join'){
 form.onsubmit=e=>{
  e.preventDefault()
  if(!form.reportValidity()||!form.elements.consent.checked)return
  request({email:form.elements.email.value.trim(),company:form.elements.company.value,consent:true},form.querySelector('button'))
 }
 form.hidden=false
}else{
 const stop=action==='stop'
 $('exit-note').hidden=stop
 if(links.length!==1||!token||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token))expired()
 else{
  title(stop?'Unsubscribe?':'Confirm your subscription.',stop?'Stop receiving From the Bench by email. Your account and order emails will stay the same.':'Confirm you’d like workshop news, product releases and offers by email from Apparition Instruments Ltd.')
  button.textContent=stop?'Unsubscribe from the newsletter':'Confirm my subscription'
  button.onclick=()=>request({token},button)
  button.hidden=false
 }
}
