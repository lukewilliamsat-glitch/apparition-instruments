"""Apply candidate to the sealed release-41 static root; no network or deployment."""
from pathlib import Path
import sys
root=Path(sys.argv[1]);here=Path(__file__).parent

def patch(path,old,new):
 p=root/path;s=p.read_text()
 if s.count(old)!=1: raise RuntimeError(f'{path}: baseline anchor count {s.count(old)}: {old[:120]}')
 p.write_text(s.replace(old,new))

(root/'commercial/welcome.mjs').write_bytes((here/'welcome.mjs').read_bytes())
(root/'commercial/welcome-ref.mjs').write_text("import {mark,qrMarker} from './welcome.mjs?v=welcome1';\nif(new URL(location.href).searchParams.get('ref')==='welcome')mark(sessionStorage,qrMarker);\n")
patch('index.html','</head>','<script type="module" src="/commercial/welcome-ref.mjs?v=welcome1"></script></head>')
patch('commercial/checkout-quote.mjs','serverQuote(items,code){','serverQuote(items,code,accessToken=null){')
patch('commercial/checkout-quote.mjs',"headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:","headers:{apikey:config.publishableKey,'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{})},body:")
patch('commercial/checkout-quote.mjs',"if(!r.ok)throw Error(result.message||'Checkout quote is unavailable.');","if(!r.ok){const error=Error(result.message||'Checkout quote is unavailable.');error.status=r.status;throw error;}")
patch('checkout/checkout.mjs',"import {serverQuote,checkoutItems} from '../commercial/checkout-quote.mjs?build=coronation122b';", "import {serverQuote,checkoutItems} from '../commercial/checkout-quote.mjs?build=welcome1';\nimport {code as welcomeCode, marked, matches, clear, qrMarker, verifyMarker,emailLink} from '../commercial/welcome.mjs?v=welcome1';")
patch('checkout/checkout.mjs',"let rateRequest=null,rateGeneration=0,lastQuoteKey=null,quoteError='',promoCode='';", "let rateRequest=null,rateGeneration=0,lastQuoteKey=null,quoteError='',verificationRequired=false,promoCode=(new URL(location.href).searchParams.get('welcome')==='verified'||marked(sessionStorage,qrMarker))?welcomeCode:''; if(new URL(location.href).searchParams.get('welcome')==='verified'){const url=new URL(location.href);url.searchParams.delete('welcome');history.replaceState(null,'',url.pathname+url.search+url.hash);}")
patch('checkout/checkout.mjs',"shipping=null;lastQuoteKey=null;quoteError='';\n try{", "shipping=null;lastQuoteKey=null;quoteError='';verificationRequired=false;\n try{")
patch('checkout/checkout.mjs',"  const quote=await serverQuote(items,promoCode||null),options=quote.delivery;", """  let token=null;
  if(matches(promoCode)){
   const session=await customerAuth.getSession();
   token=session.data?.session?.access_token||null;
   if(!token){const e=Error('Verify your email to use the first-order offer.');e.status=401;throw e;}
  }
  const quote=await serverQuote(items,promoCode||null,token),options=quote.delivery;""")
patch('checkout/checkout.mjs',"quoteError=error.message;render();", "quoteError=error.message;verificationRequired=matches(promoCode)&&error.status===401;render();")
patch('checkout/checkout.mjs',"promoCode='';rateRequest=null;lastQuoteKey=null;shipping=null;render();", "promoCode='';clear(sessionStorage,qrMarker);clear(localStorage,verifyMarker);rateRequest=null;lastQuoteKey=null;shipping=null;verificationRequired=false;render();")
patch('checkout/checkout.mjs',"function orderForm(items){", """function welcomeVerification(){
 const form=el('form','checkout-order-form'),heading=el('h2','','Verify your email'),note=el('p','','We will email you a secure link. No password is needed. This uses or creates a verified Apparition customer identity so the welcome offer can only be used once. Open the link in this browser.');
 const label=el('label','','Email address'),email=el('input'),send=el('button','button','Send verification link'),status=el('p','status-message');
 email.type='email';email.required=true;email.maxLength=254;email.autocomplete='email';label.append(email);status.setAttribute('role','status');send.type='submit';form.append(heading,note,label,send,status);
 form.addEventListener('submit',async event=>{event.preventDefault();if(send.disabled)return;send.disabled=true;status.textContent='Sending verification link…';try{await emailLink(customerAuth,email.value,localStorage);status.textContent='Check your inbox and open the verification link to return to checkout.';}catch(e){status.textContent=e.message;}finally{send.disabled=false;}});
 return form;
}
function orderForm(items){""")
patch('checkout/checkout.mjs',"if(!shipping||lastQuoteKey!==keyFor(items)){content.append(el('p','status-message',quoteError||'Loading current UK delivery pricing…'));", "if(!shipping||lastQuoteKey!==keyFor(items)){if(verificationRequired){content.append(welcomeVerification());return;}content.append(el('p','status-message',quoteError||'Loading current UK delivery pricing…'));")
patch('storefront/entry.mjs','../checkout/checkout.mjs?build=coronation122b','../checkout/checkout.mjs?build=welcome1')
patch('checkout/index.html','../storefront/entry.mjs?build=coronation122b','../storefront/entry.mjs?build=welcome1')
patch('account/app.mjs',"export const accountRedirect=", "import {marked,clear,verifyMarker} from '../commercial/welcome.mjs?v=welcome1';\nexport const accountRedirect=")
patch('account/app.mjs'," let currentView='signin'", " const welcomeCallback=!new URL(location.href).searchParams.has('error')&&marked(document.defaultView?.localStorage,verifyMarker);\n let currentView='signin'")
patch('account/app.mjs',"   el('account-email').textContent=verifiedEmail(data.user);", "   if(welcomeCallback&&!recoveryMode){clear(document.defaultView?.localStorage,verifyMarker);location.assign('/checkout/?welcome=verified');return;}\n   el('account-email').textContent=verifiedEmail(data.user);")
patch('account/bootstrap.mjs','./app.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','./app.mjs?build=welcome1')
patch('account/index.html','/account/bootstrap.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','/account/bootstrap.mjs?build=welcome1')
patch('admin/herald/repository.mjs',"return {document,promotions:s=>call('rpc/masterwork_promotions',{},s),", "return {document,promotions:s=>call('rpc/masterwork_promotions',{},s),welcome:(range,s)=>call('rpc/welcome_campaign_summary',{p_from:range.from,p_to:range.to},s),welcomeConfig:(state,revision,s)=>call('rpc/welcome_campaign_config',{p_state:state,p_expected:revision},s),")
patch('admin/herald/entry.mjs',"./repository.mjs?v=herald-c2758b5ed50eaa68","./repository.mjs?v=welcome1")
patch('admin/herald/entry.mjs','api.promotions(s)];','api.promotions(s),api.welcome(range,s)];')
patch('admin/herald/entry.mjs','[a,b,c,planner,t,q,promoted]=','[a,b,c,planner,t,q,promoted,welcome]=')
patch('admin/herald/entry.mjs','docs={planner,traffic:t,search:q,promoted};','docs={planner,traffic:t,search:q,promoted,welcome};')
patch('admin/herald/entry.mjs'," function amplify(){", """ function amplify(){
  const welcome=docs.welcome,valid=welcome&&['redemptions','discountMinor','grossMinor','refundMinor','afterRefundsMinor'].every(k=>Number.isSafeInteger(welcome[k]));
  const lifecycle=el('div',null,'line');
  if(valid&&Number.isSafeInteger(welcome.revision)&&['unconfigured','draft','active','paused'].includes(welcome.state)){
   const state=welcome.state==='unconfigured'?'draft':welcome.state==='active'?'paused':'active';
   const message=p('Campaign status: '+welcome.state);
   const control=btn(state==='draft'?'Create draft':state==='paused'?'Pause offer':'Activate offer',async()=>{
    if(busy)return;if(state==='active'&&!win.confirm('Activate APPARITION10 for eligible first website orders?'))return;
    busy=true;control.disabled=true;try{await api.welcomeConfig(state,welcome.revision,run.signal);busy=false;refresh();}catch{busy=false;control.disabled=false;message.textContent='Campaign change unconfirmed. Refresh before retrying.';}
   },'gold');lifecycle.append(message,control);
  }
  body.append(panel('APPARITION10 · Welcome offer',lifecycle,p('Confirmed direct website orders in this reporting period. QR visits and printed cards are not measured.'),valid?grid(metric('Redemptions',String(welcome.redemptions),'Paid orders, including refunded orders'),metric('Discount issued',money(welcome.discountMinor),'At the time of purchase'),metric('Revenue after refunds',money(welcome.afterRefundsMinor),'Includes delivery; before fees and fulfilment'),metric('Average order value',welcome.redemptions?money(Math.round(welcome.grossMinor/welcome.redemptions)):'—','Before refunds; includes delivery')):p('Campaign reporting unavailable. No figures inferred.'),el('code','https://apparitioninstruments.co.uk/?ref=welcome')));
""")
patch('admin/herald/index.html','./entry.mjs?v=herald-c2758b5ed50eaa68','./entry.mjs?v=welcome1')
# Add a specific description to the existing privacy document, not consent to marketing.
patch('privacy/index.html','<section><h2>Customer Accounts and Google Sign-In</h2>','<section><h2>Welcome offer email verification</h2><p>To verify first-order offer eligibility, we use your confirmed email and customer identity and retain a restricted email fingerprint linked to the offer claim. A verification link uses or creates a passwordless customer identity; this does not opt you into marketing.</p></section><section><h2>Customer Accounts and Google Sign-In</h2>')
