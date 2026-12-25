import {serverQuote,checkoutItems} from '../commercial/checkout-quote.mjs?build=nightfall-0645';
import {welcomeAvailability,code as welcomeCode, marked,matches,forgetOffer,storageFor,qrMarker,accountReturnMarker,mark,accountPath} from '../commercial/welcome.mjs?v=welcome4';
import {readBasket,resetBasket,hasUnavailableItems} from '../commerce.mjs?build=coronation122b';
import {el,itemCard,totalCard,refreshTotal,emptyBasket,errorBasket} from '../basket-ui.mjs?build=nightfall-0645';
import {createSecureCheckoutRepository} from '../backend/order-data.mjs?build=2e3c45a6836bd5c9a1e6ec39acab027eaeb0bf8f';
import {customerAuth} from '../account/client.mjs?build=2e3c45a6836bd5c9a1e6ec39acab027eaeb0bf8f';
const content=document.querySelector('#checkout-content'),repository=createSecureCheckoutRepository();
let requestId=crypto.randomUUID(),shipping=null,mounted=null,renderKey=null,submitting=false,uncertain=false,queued=false;
window.apparitionStoreState||={state:'UNAVAILABLE',customer_message:'Checking current store availability…'};
const local=storageFor(window,'localStorage'),tab=storageFor(window,'sessionStorage');
let leaving=false,identityRevision=0;
let rateRequest=null,rateGeneration=0,lastQuoteKey=null,quoteError='',verificationRequired=false;
let promoCode=marked(tab,qrMarker)?welcomeCode:'',guestOnly=false;
const returned=new URL(location.href);
let manualHint=returned.searchParams.get('welcome')==='manual'&&!promoCode;
// A public query string alone cannot signal a successful verification.
if(returned.searchParams.has('welcome')){
 returned.searchParams.delete('welcome');
 try{history.replaceState(history.state,'',returned.href)}catch{}
}
function invalidateQuote(){
 rateGeneration++;rateRequest=null;lastQuoteKey=null;shipping=null;
 quoteError='';verificationRequired=false;
}
function changeCode(next,guest=false){
 if(submitting||uncertain)return;
 manualHint=false;guestOnly=guest;
 promoEditor=null;promoCode=next;
 if(matches(next))mark(tab,qrMarker);
 else forgetOffer(local,tab);
 invalidateQuote();render();
}
const keyFor=items=>JSON.stringify([checkoutItems(items),promoCode]);
async function loadShipping(items,resumeRate){
 const key=keyFor(items);if(rateRequest===key)return;rateRequest=key;const generation=++rateGeneration;
 shipping=null;lastQuoteKey=null;quoteError='';verificationRequired=false;
 try{
  let token=null,quotedOwner=null;
  if(matches(promoCode)){
   // Never send a guest through registration for an unavailable campaign.
   // Check again on checkout even if the card link was valid earlier.
   const available=await welcomeAvailability();
   if(generation!==rateGeneration)return;
   if(available!==true){
    quoteError=available===false?'This welcome offer is not active. You can continue without the discount.':
     'We couldn’t check the welcome offer. Try again or continue without the discount.';
    render();return;
   }
   const session=await customerAuth.getSession();
   if(generation!==rateGeneration)return;
   token=session.data?.session?.access_token||null;
   quotedOwner=session.data?.session?.user?.id||null;
   if(session.error)throw Error('Your account could not be checked. Please retry shortly.');
   if(!token){const e=Error('Sign in to a verified Apparition account to use the first-order offer.');e.status=401;throw e;}
  }
  const quote=await serverQuote(items,promoCode||null,token),options=quote.delivery;
  if(matches(promoCode)&&quote.discountMinor<=0)throw Error('That code is unavailable for this basket.');
  if(!Array.isArray(options)||options.length<1||options.length>5||new Set(options.map(m=>m?.id)).size!==options.length||options.some(m=>typeof m?.id!=='string'||!/^[a-z][a-z0-9-]{1,20}$/.test(m.id)||!Number.isSafeInteger(m.price)||m.price<0||typeof m.name!=='string'||typeof m.description!=='string'))throw Error('UK delivery response is incomplete.');
  if(generation!==rateGeneration)return;
  if(key!==keyFor(readBasket())){render();return}
  // Restore a choice by ID only. All amounts come from the new quote.
  const selected=(resumeRate?.key===key&&options.find(m=>m.id===resumeRate.id))||options[0];
  lastQuoteKey=key;requestId=crypto.randomUUID();shipping={...quote,options,selected,quotedOwner};render();
 }catch(error){
  if(generation!==rateGeneration)return;
  verificationRequired=matches(promoCode)&&error.status===401;
  if(promoCode&&error.status===409){
   quoteError=matches(promoCode)&&error.message==='This first-order offer is not available for your account.'?
    error.message:'That code is unavailable for this basket.';
  }else quoteError=promoCode?'We couldn’t check your code. Try again or continue without it.':
    (error.message||'We couldn’t check delivery. Please try again.');
  render();
 }
}
let promoEditor=null;
function promoForm(items){
 const form=el('form','checkout-order-form'),label=el('label','','Promotional code'),field=el('input'),apply=el('button','button','Apply code');
 field.value=promoCode;field.maxLength=32;field.autocomplete='off';field.name='promoCode';
 label.append(field);form.append(label,apply);
 promoEditor={form,field,key:keyFor(items)};
 const current=()=>promoEditor?.form===form&&form.isConnected;
 form.addEventListener('submit',event=>{
  event.preventDefault();if(!current()||submitting||uncertain)return;
  changeCode(field.value.trim().toUpperCase());
 });
 if(promoCode){
  const clear=el('button','button','Remove code');
  clear.type='button';clear.addEventListener('click',()=>{if(current())changeCode('');});
  form.append(clear);
 }
 return form;
}
function welcomeVerification(){
 const section=el('section','checkout-order-form welcome-account-panel');
 const heading=el('h2','','Check your welcome code');
 heading.id='welcome-heading';section.setAttribute('aria-labelledby',heading.id);
 const note=el('p','','Sign in or confirm a new account to check APPARITION10. Eligible first website orders save 10% on components and wiring kits. Delivery is excluded and offers cannot be combined.');
 const help=el('p','','Keep this browser open. If you confirm your email on another device, come back here and sign in. You can also pay as a guest without the code.');
 const actions=el('div','welcome-account-actions'),status=el('p','status-message');
 status.setAttribute('role','status');
 for(const [mode,label] of [['signup','Create account'],['signin','Sign in']]){
  const link=el('a','button',label);link.href=accountPath(mode);
  link.addEventListener('click',event=>{
   if(!mark(local,accountReturnMarker)){
    event.preventDefault();status.textContent='Allow site storage to return to this basket after sign-in.';
   }
  });
  actions.append(link);
 }
 const skip=el('button','button secondary','Continue without discount');skip.type='button';
 skip.addEventListener('click',()=>changeCode('',true));
 section.append(heading,note,actions,help,skip,status);
 return section;
}
function showQuoteStatus(){
 const note=el('p','status-message',quoteError||(promoCode?'Checking your code and delivery options…':'Loading current UK delivery pricing…'));
 note.setAttribute('role',quoteError?'alert':'status');content.append(note);
 if(!quoteError)return;
 const actions=el('div','welcome-retry-actions');
 if(promoCode){
  const skip=el('button','button','Continue without discount');skip.type='button';
  skip.addEventListener('click',()=>changeCode(''));
  actions.append(skip);
 }
 const retry=el('button','button secondary',promoCode?'Check code again':'Retry delivery estimate');
 retry.type='button';retry.addEventListener('click',()=>{invalidateQuote();render();});
 actions.append(retry);content.append(actions);
}
function orderForm(items){
 const form=el('form','checkout-order-form'),title=el('h2','','Secure checkout'),note=el('p','','Stripe will collect your email, name, payment details and UK delivery address. Your order remains Pending and Unpaid until payment is independently confirmed.');
 const quote=shipping,subtotal=quote.subtotalMinor;
 const method=el('select'),methodLabel=el('label','','UK delivery method');
 methodLabel.append(method);method.setAttribute('aria-describedby','delivery-method-details');
 for(const rate of quote.options){const option=el('option','',rate.name+' · '+(rate.price===0?'Free':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(rate.price/100)));option.value=rate.id;method.append(option);}
 method.value=quote.selected.id;
 const description=el('p','status-message');description.id='delivery-method-details';description.setAttribute('role','status');
 const describe=()=>{const x=quote.selected;description.textContent=x.description+(Number.isInteger(x.dispatchDays)&&Number.isInteger(x.deliveryDays)?' · Estimated dispatch '+x.dispatchDays+' days, delivery '+x.deliveryDays+' days.':'');};describe();
 method.addEventListener('change',()=>{
  if(submitting||uncertain||mounted?.form!==form||!form.isConnected||quote!==shipping)return;
  const next=quote.options.find(m=>m.id===method.value);
  if(!next){method.value=quote.selected.id;return;}
  quote.selected=next;requestId=crypto.randomUUID();describe();
  content.querySelector('.basket-total')?.replaceWith(totalCard(items,true,quote));renderKey=JSON.stringify([items,quote]);
 });
 const button=el('button','button','Proceed to Secure Checkout'),status=el('p','status-message'),availability=el('p','status-message');button.type='submit';button.id='checkout-submit';status.setAttribute('role','status');availability.setAttribute('role','status');form.append(title,note,methodLabel,description,button,status,availability);
 let availabilityKey=null;
 const updateAvailability=()=>{
  const store=window.apparitionStoreState,open=store?.state==='OPEN',next=JSON.stringify([store?.state,store?.customer_title,store?.customer_message]),hadFocus=document.activeElement===button;
  button.disabled=submitting||uncertain||!open;method.disabled=submitting||uncertain;form.setAttribute('aria-busy',String(submitting));
  if(next!==availabilityKey){
   const initial=availabilityKey===null;availabilityKey=next;
   availability.textContent=open?(initial?'':'Ordering is available. Current prices and stock are checked before payment.'):(store?.customer_message||'Checkout availability could not be checked. Your basket stays saved.');
   if(submitting&&!open)availability.textContent+=' The current checkout request is still being checked. Please do not submit again.';
   if(hadFocus&&!open){availability.tabIndex=-1;availability.focus();}
   return true;
  }return false;
 };
 mounted={form,button,status,availability,updateAvailability};updateAvailability();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(submitting||uncertain||button.disabled||mounted?.form!==form||!form.isConnected||quote!==shipping)return;
  const ownedFocus=form.contains(document.activeElement),identity=identityRevision;
  const accountChanged=()=>!guestOnly&&identityRevision!==identity;
  submitting=true;updateAvailability();status.textContent='Preparing secure checkout…';
  let creating=false,confirmed=false;
  function readForSubmit(){
   try{return readBasket()}catch(error){queued=true;throw error}
  }
  try{
   if(window.apparitionStoreState?.state!=='OPEN')throw new Error(window.apparitionStoreState?.customer_message||'Checkout availability could not be checked. Please retry shortly.');
   const current=readForSubmit();
   if(hasUnavailableItems(current)||JSON.stringify(current)!==JSON.stringify(items)){
    queued=true;throw new Error('Your basket changed. Review it before submitting.');
   }
   const {data:session,error:sessionError}=guestOnly?{}:await customerAuth.getSession();
   if(sessionError)throw new Error('Your account session could not be checked. Please reload and try again.');
   // Do not create a checkout from state that changed during the session read.
   if(accountChanged()||(matches(promoCode)&&(!session?.session?.access_token||quote.quotedOwner!==(session?.session?.user?.id||null)))){
    invalidateQuote();queued=true;
    throw new Error(matches(promoCode)?'Your account changed. Review your welcome code and total before payment.':'Your account changed. Review checkout before continuing.');
   }
   if(window.apparitionStoreState?.state!=='OPEN'||shipping!==quote||JSON.stringify(readForSubmit())!==JSON.stringify(current)){
    queued=true;throw new Error('Ordering availability or your basket changed. Review checkout before continuing.');
   }
   creating=true;const delivery=quote.selected.price;
   const result=await repository.create({requestId,quoteId:quote.quoteId,code:promoCode||null,
    deliveryMethod:quote.selected.id,expectedDeliveryPence:delivery,items:checkoutItems(current)},{accessToken:session?.session?.access_token||null});confirmed=true;
   if(result.totalPence!==subtotal+delivery)throw new Error('The current checkout price differs from your basket. Refresh and review your kit.');
   if(accountChanged()||window.apparitionStoreState?.state!=='OPEN'||JSON.stringify(readBasket())!==JSON.stringify(current)){uncertain=true;throw new Error('Ordering availability or your basket changed while checkout was being prepared. Please contact us before starting another checkout.');}
   window.location.assign(result.url);
   // Keep the form locked while navigation is pending.
   leaving=true;
  }catch(error){
   if(!confirmed&&shipping===quote&&accountChanged()&&matches(promoCode)){invalidateQuote();queued=true;}
   if(confirmed)uncertain=true;
   if(creating&&!confirmed&&(['TypeError','SyntaxError','AbortError','TimeoutError'].includes(error?.name)||/secure checkout link was unreadable/i.test(error?.message||'')))uncertain=true;
   status.textContent=uncertain?'We could not confirm a safe checkout handoff. Your basket is still here. Please avoid starting another checkout straight away. Contact us if you need help.':error.message;
   if(uncertain)button.textContent='Checkout outcome unconfirmed';
  }finally{
   submitting=leaving;updateAvailability();
   if(queued&&!uncertain&&!leaving){const feedback=status.textContent;queued=false;render();if(mounted&&feedback)mounted.status.textContent=feedback;}
   if(!leaving&&ownedFocus&&document.activeElement===document.body){const target=mounted?.button.disabled?mounted.status:mounted?.button;if(target){if(target!==mounted.button)target.tabIndex=-1;target.focus();}}
  }
 });return form;
}
function render({resumeRate}={}){try{
 const items=readBasket();
 // Reconstructed records have a fresh timestamp on every read. They need
 // explicit Builder review before any stable quotation can be requested.
 const legacy=items.some(item=>item.product==='les-paul'&&item.record?.legacyReconstructed);
 const available=items.length&&!hasUnavailableItems(items)&&!legacy;
 if(!submitting&&!uncertain&&available&&keyFor(items)!==lastQuoteKey&&rateRequest!==keyFor(items))void loadShipping(items,resumeRate);
 if(!available&&rateRequest)invalidateQuote();
 const key=JSON.stringify([items,shipping]);
 if(mounted&&content.contains(mounted.form)&&(key===renderKey||submitting||uncertain)){
  const availabilityChanged=mounted.updateAvailability();
  if(availabilityChanged)refreshTotal(content.querySelector('.basket-total'),totalCard(items,true,shipping));
  if(key!==renderKey){queued=true;if(submitting)mounted.status.textContent='Your basket changed while checkout is being checked. Please do not submit again.';}
  return;
 }
 if(submitting){queued=true;mounted?.updateAvailability();return;}
 const hadFocus=mounted?.form.contains(document.activeElement);mounted=null;renderKey=key;
 // A late delivery estimate must not detach a focused field, reset its caret,
 // or commit unfinished text. Only preserve this basket's unapplied draft.
 const editing=available&&!promoCode&&promoEditor?.field===document.activeElement&&
  content.contains(promoEditor.form)&&promoEditor.key===keyFor(items);
 const keep=editing?promoEditor.form:null;
 if(keep){
  for(const node of [...content.childNodes])if(node!==keep)node.remove();
 }else{promoEditor=null;content.replaceChildren();}
 const insert=node=>keep?keep.before(node):content.append(node);
 const outcome=new URLSearchParams(location.search).get('checkout');
 if(outcome==='success')insert(el('p','status-message',"Thanks. We're confirming your payment. Your order is not marked Paid until Stripe confirmation is processed."));
 if(outcome==='cancel')insert(el('p','status-message','Checkout was cancelled. Your basket is still here; your Order remains Pending and Unpaid.'));
 if(!items.length){content.append(emptyBasket());return;}
 if(manualHint){
  const note=el('p','status-message','We couldn’t save your welcome code in this tab. Enter APPARITION10 below to check it before paying. The total shown does not include the welcome discount.');
  note.setAttribute('role','alert');insert(note);
 }
 const layout=el('div','basket-layout'),list=el('div','basket-items');if(shipping?.lines){for(const line of shipping.lines)list.append(el('p','basket-item',line.quantity+' × '+line.name+' · '+new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(line.lineMinor/100)));}else items.forEach(item=>list.append(itemCard(item)));layout.append(list,totalCard(items,true,shipping));insert(layout);if(!keep)content.append(promoForm(items));
 if(hasUnavailableItems(items)){const note=el('p','status-message','Some saved items are unavailable. Review your basket before checkout.');note.setAttribute('role','alert');content.append(note);return;}
 if(legacy){content.append(el('p','status-message','Review and resave older kit configurations in the Builder before secure checkout.'));return;}
 if(!shipping||lastQuoteKey!==keyFor(items)){
  if(verificationRequired)content.append(welcomeVerification());
  else showQuoteStatus();
  return;
 }
 if(matches(promoCode)){
  const approved=el('p','status-message','Welcome code applied. Your savings are shown in the order summary.');
  approved.setAttribute('role','status');content.append(approved);
 }
 if(window.apparitionStoreState?.state!=='OPEN')return;
 content.append(orderForm(items));
 if(hadFocus)mounted?.button.focus();
 }catch(error){if(submitting||uncertain){queued=true;if(mounted)mounted.status.textContent='Your saved basket needs review. The current checkout outcome must be checked before another attempt.';return;}invalidateQuote();mounted=null;renderKey=null;content.replaceChildren(errorBasket(error,()=>{try{resetBasket();}catch(e){content.prepend(el('p','status-message',e.message));}},render));}}
window.addEventListener('apparition:store-status',render);
window.addEventListener('storage',event=>{
 if(event.key===null||event.key==='apparition.customer.auth.v1'){
  identityRevision++;
  if(!submitting&&!uncertain&&matches(promoCode))invalidateQuote();
 }
 render();
});
window.addEventListener('apparition:basket-changed',render);
window.addEventListener('pageshow',event=>{
 let resumeRate;
 if(event.persisted&&!uncertain){
  if(leaving){leaving=false;submitting=false;queued=false;}
  if(!submitting){
   resumeRate={key:lastQuoteKey,id:shipping?.selected?.id};
   if(matches(promoCode)&&!marked(tab,qrMarker))promoCode='';
   invalidateQuote();
  }
 }
 render({resumeRate});
});
render();
