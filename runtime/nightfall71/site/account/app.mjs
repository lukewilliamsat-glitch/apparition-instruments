import {welcomeAccountIntent,completeAccountReturn,callbackFlags,storageFor,
        accountReturnMarker,marked,forgetOffer,clear} from '../commercial/welcome.mjs?v=welcome4';
export const accountRedirect='https://apparitioninstruments.co.uk/account/';
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const callbackFields=['code','error','error_code','error_description','type','token_hash','access_token','refresh_token'];

export function createAccountApp({auth,document,location,history,loadOrders=async()=>[],onIdentity=()=>{},setTimeoutFn=setTimeout,callback=callbackFlags(location.href)}={}){
 if(!auth||!document||!location||!history)throw Error('Account setup is incomplete');
 const el=id=>document.getElementById(id);
 const status=el('account-status'),error=el('account-error');
 const sections={out:el('account-signed-out'),in:el('account-signed-in'),recovery:el('account-recovery')};
 const views={signin:el('account-signin'),signup:el('account-signup'),recover:el('account-recover'),confirmation:el('account-confirmation')};
 const local=storageFor(document.defaultView,'localStorage');
 const session=storageFor(document.defaultView,'sessionStorage');
 const intent=welcomeAccountIntent(location.href,local,callback);
 const requested=['signup','signin'].includes(new URL(location.href).searchParams.get('welcome'));
 const pending=()=>marked(local,accountReturnMarker);
 const checkout=el('welcome-checkout');
 const welcome=()=>!recoveryMode&&!callback.recovery&&(requested||((callback.code||callback.failed)&&pending()));
 let currentView='signin',recoveryMode=false,initializing=true,pendingEmail='',resendUntil=0,sequence=0;
 let manualReturn=false,leaving=false;
 function showWelcome(){
  checkout.hidden=!welcome();
  if(checkout.hidden)return;
  el('welcome-instructions').textContent=pending()?
   'Sign in or create an account to check your welcome code. Your basket stays in this browser.':
   'The automatic return has ended. Open checkout and enter your code again if you still want to use it.';
  el('welcome-guest').textContent=pending()?'Continue without discount':'Return to checkout';
  el('welcome-confirm-help').hidden=!pending();
 }
 el('welcome-guest').addEventListener('click',()=>{
  leaving=true;
  if(pending())forgetOffer(local,session);
 });
 const showError=message=>{error.textContent=message;error.hidden=!message;};
 const setStatus=message=>{status.textContent=message;};
 const display=section=>{
  if(section!=='in'){
   onIdentity(null);clearOrders();el('account-email').textContent='';
   el('welcome-resume')?.remove();
  }
  Object.entries(sections).forEach(([name,node])=>{node.hidden=name!==section;});
 };
 const clearOrders=()=>{el('my-orders-list').replaceChildren();el('my-orders-status').textContent='';};
 async function showOrders(run){
  const list=el('my-orders-list'),notice=el('my-orders-status');list.replaceChildren();notice.textContent='Loading your Orders…';
  try{
   const orders=await loadOrders();if(run!==sequence)return;
   if(!orders.length){notice.textContent='No paid Orders are available in this account yet. If you have just paid, please allow a moment for confirmation.';return;}
   notice.textContent='';
   const labels={pending:'Order Confirmed',in_production:'In Production',ready_to_dispatch:'Ready to Dispatch',dispatched:'Dispatched',completed:'Fulfilment complete'};
   for(const order of orders){
    const item=document.createElement('li'),link=document.createElement('a'),reference=document.createElement('strong'),details=document.createElement('span'),state=document.createElement('span');
    link.href='/account/order/?reference='+encodeURIComponent(order.reference);
    reference.textContent=order.reference;
    const date=new Date(order.createdAt);
    details.textContent=(Number.isNaN(date.getTime())?'Order date unavailable':new Intl.DateTimeFormat('en-GB',{dateStyle:'medium'}).format(date))+' · '+
     (Number.isSafeInteger(order.totalPence)?new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(order.totalPence/100):'Total unavailable');
    state.textContent=order.paymentStatus==='refunded'?'Refunded':labels[order.status]||'Status unavailable';
    link.append(reference,details,state);item.append(link);list.append(item);
   }
  }catch{if(run===sequence)notice.textContent='Your Orders could not be loaded. Please refresh this page to try again.';}
 }
 const setView=view=>{
  if(!views[view])return;
  currentView=view;
  el('confirmation-help').hidden=true;
  Object.entries(views).forEach(([name,node])=>{node.hidden=name!==view;});
  document.querySelectorAll('.account-tabs [data-view]').forEach(button=>button.setAttribute('aria-current',String(button.dataset.view===view)));
  el('account-google').hidden=view==='recover'||view==='confirmation';
  display('out');showError('');
 };
 const messageFor=(failure,action)=>{
  if(failure?.status===429||failure?.code==='over_email_send_rate_limit'||failure?.code==='over_request_rate_limit')return 'Too many attempts. Please wait before trying again.';
  if(failure?.code==='email_not_confirmed')return 'Please confirm your email using the link we sent before signing in.';
  if(action==='signin')return 'We could not sign you in. Check your details and try again.';
  if(action==='signup')return 'We could not create the account right now. Please try again later.';
  return 'That request could not be completed. Please try again later.';
 };
 async function submit(form,action,operation){
  const button=form.querySelector('button[type="submit"]');
  if(button.disabled)return;
  button.disabled=true;showError('');setStatus(action==='signin'?'Signing in…':'Please wait…');
  try{await operation();}
  catch(failure){
   showError(messageFor(failure,action));setStatus('');
   if(action==='signin'&&failure?.code==='email_not_confirmed'){
    el('confirmation-help').hidden=false;
    el('confirmation-link-form').elements.email.value=form.elements.email.value.trim();
   }
  }
  finally{button.disabled=false;}
 }
 function verifiedEmail(user){return user?.email&&user?.email_confirmed_at?user.email:null;}
 function refreshIdentity(){return readIdentity(++sequence);}
 async function readIdentity(run){
  try{
   const {data,error:failure}=await auth.getUser();
   if(run!==sequence)return;
   if(failure||!verifiedEmail(data?.user)){
    if(initializing)setStatus('');
    if(!failure&&data?.user)showError('Confirm your email to finish setting up your account.');
    display('out');return;
   }
   if(leaving)return;
   // The callback tab owns automatic navigation. A broadcast sign-in must
   // never divert a second tab containing the original confirmation screen.
   const resume=manualReturn||(intent.pending&&currentView!=='confirmation');
   if(resume&&!callback.recovery&&completeAccountReturn(local,location,true,recoveryMode,session)){
    leaving=true;return;
   }
   checkout.hidden=true;
   el('welcome-resume')?.remove();
   if(!recoveryMode&&!callback.recovery&&(requested||intent.pending||callback.code)){
    const link=document.createElement('a');
    link.id='welcome-resume';link.href='/checkout/';
    link.textContent='Return to checkout';
    link.addEventListener('click',event=>{
     if(!pending()||!(requested||intent.pending))return;
     if(completeAccountReturn(local,location,true,false,session))event.preventDefault();
    });
    el('account-email').parentElement.after(link);
   }
   el('account-email').textContent=verifiedEmail(data.user);
   display(recoveryMode?'recovery':'in');
   setStatus('');showError('');
   if(!recoveryMode){onIdentity(data.user,{defer:requested||intent.pending});await showOrders(run);}
  }catch{
   if(run!==sequence)return;
   display('out');setStatus('');showError('Account service is temporarily unavailable. Please try again shortly.');
  }finally{initializing=false;}
 }
 function explainCallback(){
  if(callback.expired&&sections.out.hidden){
   showError('That link has expired. You’re already signed in.');
  }else if(callback.expired){
   if(!sections.out.hidden){setView('signin');el('confirmation-help').hidden=false;}
   showError('This link has expired. For a new account, request another confirmation below. For a password reset, choose Forgot your password.');
  }else if(callback.failed){
   showError('We couldn’t complete that link. Sign in again or request a new link.');
  }else if(callback.code){
   showError('We couldn’t open that link here. If you confirmed in a different browser, go back to the browser where you started and sign in there.');
  }else showError('That account link could not be used. Please try again.');
 }
 function clearCallback(){
  const url=new URL(location.href);
  const ordinaryAnchor=['#my-orders-title','#instrument-collection'].includes(url.hash);
  if(callbackFields.some(key=>url.searchParams.has(key))||(url.hash&&!ordinaryAnchor)){
   // Some browsers deny history updates. The captured flags still apply.
   try{history.replaceState(history.state,'',new URL(accountRedirect).pathname)}catch{}
  }
 }
 async function start(){
  showWelcome();
  // The initial session, user and order reads share one revision. A later
  // provider event owns the screen even if startup finishes last.
  const initial=++sequence;
  auth.onAuthStateChange((event,session)=>{
   if(event==='PASSWORD_RECOVERY'||(event==='SIGNED_IN'&&session?.user?.email!==el('account-email').textContent)){
    onIdentity(null);clearOrders();el('account-email').textContent='';el('welcome-resume')?.remove();
   }
   if(event==='PASSWORD_RECOVERY'){recoveryMode=true;checkout.hidden=true;}
   if(event==='SIGNED_OUT'){
    sequence++;recoveryMode=false;display('out');setStatus('');return;
   }
   if(event==='SIGNED_IN'||event==='PASSWORD_RECOVERY'||event==='TOKEN_REFRESHED'){
    // Supersede outstanding reads now, before the deferred provider check.
    const run=++sequence;
    setTimeoutFn(()=>{if(run===sequence)refreshIdentity();},0);
   }
  });
  try{
   const result=await auth.getSession();
   clearCallback();
   if(sequence!==initial)return;
   if(result.error)throw result.error;
   if(result.data?.session){
    await readIdentity(initial);
    if(sequence!==initial)return;
   }
   else{setView(intent.view);setStatus('');initializing=false;}
   if(callback.failed||(callback.code&&!result.data?.session))explainCallback();
  }catch{
   clearCallback();if(sequence!==initial)return;setView('signin');setStatus('');explainCallback();initializing=false;
  }
 }
 document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
 el('signin-form').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;
  submit(form,'signin',async()=>{
   manualReturn=welcome()&&pending();
   const {data,error:failure}=await auth.signInWithPassword({email:form.elements.email.value.trim(),password:form.elements.password.value});
   if(failure||!data?.session){manualReturn=false;throw failure||Error('No session');}
   form.reset();await refreshIdentity();
  });
 });
 el('signup-form').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;
  submit(form,'signup',async()=>{
   const email=form.elements.email.value.trim(),password=form.elements.password.value;
   if(!emailPattern.test(email))throw Error('Invalid email');
   if(password.length<8){showError('Use a password of at least 8 characters.');setStatus('');return;}
   if(password!==form.elements.confirm.value){showError('The passwords do not match.');setStatus('');return;}
   const {error:failure}=await auth.signUp({email,password,options:{emailRedirectTo:accountRedirect}});
   if(failure)throw failure;
   form.reset();confirmationSent(email);
  });
 });
 function confirmationSent(email){
  pendingEmail=email;resendUntil=Date.now()+60000;
  const button=el('resend-confirmation');
  button.disabled=true;
  setTimeoutFn(()=>{button.disabled=false;},60000);
  setView('confirmation');
  setStatus('If this address can be registered, check your email for a confirmation link.');
 }
 async function resend(email){
  if(Date.now()<resendUntil){setStatus('Please wait a minute before requesting another email.');return;}
  if(!emailPattern.test(email))throw Error('Invalid email');
  const {error:failure}=await auth.resend({type:'signup',email,options:{emailRedirectTo:accountRedirect}});
  if(failure)throw failure;
  confirmationSent(email);
 }
 el('confirmation-link-form').addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.currentTarget;
  submit(form,'resend',async()=>{await resend(form.elements.email.value.trim());form.reset();});
 });
 el('resend-confirmation').addEventListener('click',async()=>{
  if(!pendingEmail||Date.now()<resendUntil)return;
  const button=el('resend-confirmation');button.disabled=true;showError('');
  try{await resend(pendingEmail);}
  catch(failure){showError(messageFor(failure,'resend'));button.disabled=false;}
 });
 el('recovery-request-form').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;
  submit(form,'recover',async()=>{
   const {error:failure}=await auth.resetPasswordForEmail(form.elements.email.value.trim(),{redirectTo:accountRedirect});
   if(failure)throw failure;
   clear(local,accountReturnMarker);manualReturn=false;showWelcome();
   form.reset();setStatus('If this address has an account, a recovery link is on its way.');
  });
 });
 el('password-update-form').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;
  submit(form,'update',async()=>{
   const password=form.elements.password.value;
   if(password.length<8){showError('Use a password of at least 8 characters.');setStatus('');return;}
   if(password!==form.elements.confirm.value){showError('The passwords do not match.');setStatus('');return;}
   const {error:failure}=await auth.updateUser({password});if(failure)throw failure;
   recoveryMode=false;form.reset();await refreshIdentity();setStatus('Your password has been updated.');
  });
 });
 el('google-signin').addEventListener('click',async()=>{
  const button=el('google-signin');button.disabled=true;showError('');setStatus('Opening Google sign-in…');
  try{const {error:failure}=await auth.signInWithOAuth({provider:'google',options:{redirectTo:accountRedirect}});if(failure)throw failure;}
  catch(failure){showError(messageFor(failure,'google'));setStatus('');button.disabled=false;}
 });
 el('account-signout').addEventListener('click',async()=>{
  sequence++;setView('signin');setStatus('Signing out…');
  try{const {error:failure}=await auth.signOut({scope:'local'});if(failure)throw failure;setStatus('You have signed out.');}
  catch{setStatus('');showError('Sign out could not be completed. Please reload and try again.');}
 });
 return {start,setView,refreshIdentity};
}
