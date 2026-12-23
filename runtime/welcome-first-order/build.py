"""Apply candidate to the sealed release-41 static root; no network or deployment."""
from pathlib import Path
import sys
root=Path(sys.argv[1]);here=Path(__file__).parent

def patch(path,old,new):
 p=root/path;s=p.read_text()
 if s.count(old)!=1: raise RuntimeError(f'{path}: baseline anchor count {s.count(old)}: {old[:120]}')
 p.write_text(s.replace(old,new))

(root/'commercial/welcome.mjs').write_bytes((here/'welcome.mjs').read_bytes())
(root/'commercial/welcome-ref.mjs').write_text("import {mark,qrMarker} from './welcome.mjs?v=welcome2';\nif(new URL(location.href).searchParams.get('ref')==='welcome')mark(sessionStorage,qrMarker);\n")
patch('index.html','</head>','<script type="module" src="/commercial/welcome-ref.mjs?v=welcome2"></script></head>')
patch('commercial/checkout-quote.mjs','serverQuote(items,code){','serverQuote(items,code,accessToken=null){')
patch('commercial/checkout-quote.mjs',"headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:","headers:{apikey:config.publishableKey,'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{})},body:")
patch('commercial/checkout-quote.mjs',"if(!r.ok)throw Error(result.message||'Checkout quote is unavailable.');","if(!r.ok){const error=Error(result.message||'Checkout quote is unavailable.');error.status=r.status;throw error;}")
patch('checkout/checkout.mjs',"import {serverQuote,checkoutItems} from '../commercial/checkout-quote.mjs?build=coronation122b';", "import {serverQuote,checkoutItems} from '../commercial/checkout-quote.mjs?build=welcome2';\nimport {code as welcomeCode, marked, matches, clear as clearMarker, qrMarker, accountReturnMarker,mark,accountPath} from '../commercial/welcome.mjs?v=welcome2';")
patch('checkout/checkout.mjs',"let rateRequest=null,rateGeneration=0,lastQuoteKey=null,quoteError='',promoCode='';", "let rateRequest=null,rateGeneration=0,lastQuoteKey=null,quoteError='',verificationRequired=false,promoCode=(new URL(location.href).searchParams.get('welcome')==='verified'||marked(sessionStorage,qrMarker))?welcomeCode:''; if(new URL(location.href).searchParams.get('welcome')==='verified'){mark(sessionStorage,qrMarker);const url=new URL(location.href);url.searchParams.delete('welcome');history.replaceState(null,'',url.pathname+url.search+url.hash);}")
patch('checkout/checkout.mjs',"shipping=null;lastQuoteKey=null;quoteError='';\n try{", "shipping=null;lastQuoteKey=null;quoteError='';verificationRequired=false;\n try{")
patch('checkout/checkout.mjs',"  const quote=await serverQuote(items,promoCode||null),options=quote.delivery;", """  let token=null;
  if(matches(promoCode)){
   const session=await customerAuth.getSession();
   token=session.data?.session?.access_token||null;
   if(session.error)throw Error('Your account could not be checked. Please retry shortly.');
   if(!token){const e=Error('Sign in to a verified Apparition account to use the first-order offer.');e.status=401;throw e;}
  }
  const quote=await serverQuote(items,promoCode||null,token),options=quote.delivery;""")
patch('checkout/checkout.mjs',"quoteError=error.message;render();", "quoteError=error.message;verificationRequired=matches(promoCode)&&error.status===401;render();")
patch('checkout/checkout.mjs',"promoCode=next;rateRequest=null;lastQuoteKey=null;shipping=null;render();", "promoCode=next;if(matches(next))mark(sessionStorage,qrMarker);else{clearMarker(sessionStorage,qrMarker);clearMarker(localStorage,accountReturnMarker);}rateRequest=null;lastQuoteKey=null;shipping=null;render();")
patch('checkout/checkout.mjs',"promoCode='';rateRequest=null;lastQuoteKey=null;shipping=null;render();", "promoCode='';clearMarker(sessionStorage,qrMarker);clearMarker(localStorage,accountReturnMarker);rateRequest=null;lastQuoteKey=null;shipping=null;verificationRequired=false;render();")
patch('checkout/checkout.mjs',"function orderForm(items){", """function welcomeVerification(){
 const section=el('section','checkout-order-form welcome-account-panel'),heading=el('h2','','Your first-order offer'),note=el('p','','Create an Apparition account or sign in to use APPARITION10. Your basket and discount code will be saved while you confirm your email. You can still check out as a guest without the offer.');
 const actions=el('div','welcome-account-actions'),status=el('p','status-message');status.setAttribute('role','status');
 for(const [mode,label] of [['signup','Create account'],['signin','Sign in']]){
  const link=el('a','button',label);link.href=accountPath(mode);
  link.addEventListener('click',event=>{if(!mark(localStorage,accountReturnMarker)){event.preventDefault();status.textContent='Enable browser storage to save your basket and welcome offer.';}});actions.append(link);
 }
 const skip=el('button','button secondary','Continue without discount');skip.type='button';
 skip.addEventListener('click',()=>{promoCode='';clearMarker(sessionStorage,qrMarker);clearMarker(localStorage,accountReturnMarker);rateRequest=null;lastQuoteKey=null;shipping=null;verificationRequired=false;render();});
 section.append(heading,note,actions,skip,status);return section;
}
function orderForm(items){""")
patch('checkout/checkout.mjs',"if(!shipping||lastQuoteKey!==keyFor(items)){content.append(el('p','status-message',quoteError||'Loading current UK delivery pricing…'));", "if(!shipping||lastQuoteKey!==keyFor(items)){if(verificationRequired){content.append(welcomeVerification());return;}content.append(el('p','status-message',quoteError||'Loading current UK delivery pricing…'));")
p=root/'checkout/checkout.css'
p.write_text(p.read_text()+"""
.welcome-account-panel .welcome-account-actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.welcome-account-panel .welcome-account-actions .button{justify-content:center;min-height:48px;text-align:center}
.welcome-account-panel .welcome-account-actions .button+ .button,.welcome-account-panel .button.secondary{background:transparent;color:var(--ink);border-color:var(--line)}
.welcome-account-panel .button.secondary{justify-content:center}
@media(max-width:480px){.welcome-account-panel .welcome-account-actions{display:grid;width:100%}.welcome-account-panel .welcome-account-actions .button{width:100%;box-sizing:border-box}}
""")
patch('checkout/index.html','../checkout/checkout.css','../checkout/checkout.css?v=welcome2')
patch('storefront/entry.mjs','../checkout/checkout.mjs?build=coronation122b','../checkout/checkout.mjs?build=welcome2')
patch('checkout/index.html','../storefront/entry.mjs?build=coronation122b','../storefront/entry.mjs?build=welcome2')
patch('account/app.mjs',"export const accountRedirect=", "import {welcomeAccountIntent,completeAccountReturn} from '../commercial/welcome.mjs?v=welcome2';\nexport const accountRedirect=")
patch('account/app.mjs'," let currentView='signin'", " let welcomeStorage;try{welcomeStorage=document.defaultView?.localStorage;}catch{}const welcomeIntent=welcomeAccountIntent(location.href,welcomeStorage);\n let currentView='signin'")
patch('account/app.mjs',"   el('account-email').textContent=verifiedEmail(data.user);", "   if(welcomeIntent.pending&&completeAccountReturn(welcomeStorage,location,true,recoveryMode))return;\n   el('account-email').textContent=verifiedEmail(data.user);")
patch('account/app.mjs',"else{display('out');setStatus('');initializing=false;}", "else{if(welcomeIntent.pending){setView(welcomeIntent.view);setStatus('Your basket and welcome offer are saved. Create an account or sign in to return to checkout.');}else{display('out');setStatus('');}initializing=false;}")
patch('account/bootstrap.mjs','./app.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','./app.mjs?build=welcome2')
patch('account/index.html','/account/bootstrap.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','/account/bootstrap.mjs?build=welcome2')
patch('admin/herald/repository.mjs',"return {document,promotions:s=>call('rpc/masterwork_promotions',{},s),", "return {document,promotions:s=>call('rpc/masterwork_promotions',{},s),welcome:(range,s)=>call('rpc/welcome_campaign_summary',{p_from:range.from,p_to:range.to},s),welcomeConfig:(state,revision,s)=>call('rpc/welcome_campaign_config',{p_state:state,p_expected:revision},s),")
patch('admin/herald/entry.mjs',"./repository.mjs?v=herald-c2758b5ed50eaa68","./repository.mjs?v=welcome2")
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
patch('admin/herald/index.html','./entry.mjs?v=herald-c2758b5ed50eaa68','./entry.mjs?v=welcome2')
# Add a specific description to the existing privacy document, not consent to marketing.
patch('privacy/index.html','<section><h2>Customer Accounts and Google Sign-In</h2>','<section><h2>Welcome offer email verification</h2><p>To verify first-order offer eligibility, we use your confirmed email and customer identity and retain a restricted email fingerprint linked to the offer claim. The welcome offer requires a verified Apparition account. Creating an account does not opt you into marketing.</p></section><section><h2>Customer Accounts and Google Sign-In</h2>')
