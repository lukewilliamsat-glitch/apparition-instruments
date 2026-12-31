import {editor,el,link} from '../forge-pro/guitar-editor.mjs?v=sf3';
import {openBook,confirmed} from '../forge-pro/guitar-record.mjs?v=sf3';

// The same account-scoped command and validation path as an edit in My guitars.
// This module and the customer client are loaded only on a visitor's request.
export function openVaultEditor(draft,after,loadAuth=async()=>(await import('../account/client.mjs?build=afbac1358e782b588d222960eebb03f170a026bb')).customerAuth){
 if(document.getElementById('guitar-editor'))return;
 const modal=el('dialog'),head=el('div',null,'gr-head'),heading=el('h2','Save to Guitar Vault'),close=el('button','Close ×');
 const body=el('div',null,'gr-body');
 modal.id='guitar-editor';heading.id='gr-title';modal.setAttribute('aria-labelledby',heading.id);
 close.autofocus=true;head.append(heading,close);modal.append(head,body);document.body.append(modal);
 let book,subscription,owner,watch,disposed=false,attempt=0;
 function dispose(){
  if(disposed)return;
  disposed=true;window.removeEventListener('pagehide',dispose);attempt++;watch?.disconnect();subscription?.unsubscribe();book?.close();
  body.replaceChildren();if(modal.open)modal.close();modal.remove();
 }
 window.addEventListener('pagehide',dispose,{once:true});
 modal.addEventListener('close',dispose);
 modal.addEventListener('cancel',event=>{if(close.disabled)event.preventDefault();});
 close.addEventListener('click',dispose);
 function retry(message,login=false){
  const again=el('button',login?'I’ve signed in':'Try again');
  body.replaceChildren(el('p',message));
  if(login){
   const a=link('Sign in or create an account ↗','/account/','gr-action');
   a.target='_blank';a.rel='noopener noreferrer';body.append(a);
  }
  again.addEventListener('click',check,{once:true});body.append(again);
 }
 async function check(){
  const seq=++attempt;
  const live=()=>!disposed&&modal.open&&seq===attempt;
  body.replaceChildren(el('p','Checking your account…'));
  subscription?.unsubscribe();book?.close();owner=null;
  try{
   const auth=await loadAuth();
   if(!live())return;
   // SDK startup may emit SIGNED_IN for the restored account. Finish recovery
   // first, then check the identity again with the server before opening records.
   const initialOwner=(await auth.getSession()).data?.session?.user?.id;
   if(!live())return;
   let changed=false;
   subscription=auth.onAuthStateChange((event,session)=>{
    if(!live())return;
    if(event==='SIGNED_OUT'||event==='PASSWORD_RECOVERY'||(owner&&session?.user?.id!==owner))dispose();
    else if(event==='SIGNED_IN'&&!owner&&session?.user?.id!==initialOwner)changed=true;
   }).data.subscription;
   const {data,error}=await auth.getUser();
   if(!live())return;
   if(error||!confirmed(data?.user)){
    retry('Sign in to a confirmed account in a new tab. Return here when ready. Your studio settings will stay open.',true);return;
   }
   if(changed||!initialOwner||data.user.id!==initialOwner||(draft.expectedOwner&&draft.expectedOwner!==initialOwner)){retry('Your account changed. Check the active account before saving.');return;}
   owner=data.user.id;
   const opened=await openBook(auth,owner);
   if(!live()){opened.close();return;}
   book=opened;
   const projects=await book.list();
   if(!live())return;
   if(draft.context&&draft.context.owner_id!==owner){
    retry('This project came from a different account. Sign in to the original account to save a revision.',true);return;
   }
   let attach,include;
   if(draft.packet)attach=(await import('./studio/bench-transfer.mjs?v=81a&cx=88')).attachBench;
   if(!live())return;
   const sessionBook={...book,async save(payload,project){
    const attached=!!include?.checked;
    const next=attached?attach(payload,draft.packet):payload;
    return opened.save(next,project);
   }};
   editor({book:sessionBook,box:{modal,head,body,close},projects,incoming:draft.local,context:draft.context,
    after:project=>{
     if(!live())return;
     if(include?.checked)body.append(el('p','Bench sheet saved. Continue from My guitars on another device. Further edits stay here until you save again.','gr-saved-bench'));
     after?.(project,!!include?.checked);
    }});
   if(draft.offer){
    const note=el('div',null,'gr-bench'),sheet=draft.packet?.sheet;
    if(sheet){
     const label=el('label');
     include=el('input');include.type='checkbox';include.id='gr-include-bench';include.checked=!!draft.include;
     label.append(include,el('strong','Include this bench sheet'));
     const totals=sheet.checked+' / '+sheet.total+' wiring checks · '+sheet.count+' / '+sheet.rows.length+' readings';
     const summary=el('span',totals);summary.id='gr-bench-summary';
     include.setAttribute('aria-describedby',summary.id);
     note.append(label,summary,el('small','Includes pickup reference values, finish, parts marked as owned and selected parts. Review before saving. No automatic sync.'));
     const list=el('details'),rows=el('ul');
     list.append(el('summary','Review sheet'));
     for(const r of sheet.rows)if(r.reading!==null)rows.append(el('li',[r.mode,r.selection+' · '+r.label,r.reading==='OL'?'OL':r.reading+' kΩ'].filter(Boolean).join(' / ')));
     for(const p of sheet.pickups)if(p.custom)rows.append(el('li',p.label+' pickup · '+p.kohm+' kΩ isolated'));
     for(const c of sheet.completed)rows.append(el('li',c));
     if(sheet.setup.strings)rows.append(el('li','Scale and gauges · '+sheet.setup.strings.scale+'″ · '+sheet.setup.strings.gauges.join(' / ')));
     rows.append(el('li','Parts marked as owned · '+sheet.raw.parts.have.length+' / Selected · '+sheet.raw.parts.picks.length));
     list.append(rows);note.append(list);
    }else note.append(el('p','Bench sheet unavailable. This saves the circuit and tuning only. Close and try again after Bench tests has loaded.'));
    body.querySelector('.gr-fields').before(note);
   }
   // The shared editor rebuilds fields after each destination change. Prefill
   // the displayed tuning once per field, leaving later user edits untouched.
   const seeded=new WeakSet();
   function prefill(){
    const tuning=body.querySelector('[name=tuning]');
    if(!tuning||seeded.has(tuning))return;
    seeded.add(tuning);
    const old=tuning.value;
    tuning.value=draft.tuning;
    if(old&&old!==draft.tuning)tuning.parentElement.append(el('small','Previously '+old+'. Check the tuning for this revision.'));
   }
   watch=new MutationObserver(prefill);
   watch.observe(body,{childList:true,subtree:true});prefill();
  }catch{
   if(live())retry('Cloud projects are unavailable. Check your connection and account access. No save has been requested.');
  }
 }
 modal.showModal();check();
 return {dispose};
}
