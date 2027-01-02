import {sharedPanel} from './shared-stock.mjs?v=108a';
import {recentChecks} from './receipt-review.mjs?v=108a';
const whole=v=>Number.isSafeInteger(v)&&v>=0;
function dispatchEvidence(events,now=Date.now()){
 const data=Array.isArray(events)?events.filter(a=>a?.action==='nexus-outbound'&&a.data?.operation==='Dispatch'):[];
 return data.slice(0,8).map(({at,data:d})=>{
  const age=now-Date.parse(at);
  const valid=Number.isFinite(age)&&age>=-60000&&[d.examined,d.confirmed,d.held].every(whole)&&
   d.confirmed+d.held===d.examined&&d.examined<=3;
  const text=!valid?'Incomplete receipt':d.held?'Check before retrying':d.confirmed?'Tracking matched on eBay':'No shipment examined';
  return {at,valid,fresh:valid&&age<1200000,text,examined:d.examined,confirmed:d.confirmed,held:d.held};
 });
}


const countOk=n=>Number.isSafeInteger(n)&&n>=0;
export function evidencePulse(overview,now=Date.now()){
 const events=(Array.isArray(overview?.activity)?overview.activity:[]).filter(x=>x?.data);
 function latest(action,operation){
  const row=events.find(e=>e.action===action&&(!operation||operation===e.data.operation));
  const elapsed=now-Date.parse(row?.at);
  const fresh=overview?.connected===true&&Number.isFinite(elapsed)&&elapsed>=-60000&&elapsed<1200000;
  return {data:row?.data??{},at:row?.at,fresh};
 }
 const stock=latest('nexus-outbound','Listing stock'),d=stock.data;
 const rows=Array.isArray(d.readings)?d.readings:[],seen=new Set(),invalid=new Set();
 for(const x of rows){
  if(typeof x?.key!=='string'||!x.key.trim()||seen.has(x.key)||!countOk(x.available)||!countOk(x.expected))invalid.add(x?.key);
  seen.add(x?.key);
 }
 const matched=rows.filter(x=>!invalid.has(x?.key)&&x.available===x.expected).length;
 const valid=[d.examined,d.held,d.aligned,d.confirmed].every(countOk)&&d.examined>0&&d.examined<=40&&
  d.examined===d.aligned+d.confirmed+d.held&&rows.length===d.examined&&!invalid.size&&(!d.reasons||Object.values(d.reasons).every(countOk));
 const reasons=d.reasons&&typeof d.reasons==='object'?Object.entries(d.reasons).filter(([,v])=>countOk(v)&&v>0):[];
 const finance=latest('autonomy-finance-reconciliation'),f=finance.data;
 const watch=latest('fulfilment-check'),w=watch.data;
 const issues=Array.isArray(overview?.issues)?overview.issues.filter(i=>i.kind==='fulfilment'):null;
 const financeOk=[f.examined,f.applied,f.deferred,f.review].every(countOk)&&typeof f.stopped==='boolean'&&f.applied+f.deferred<=f.examined;
 const watchOk=[w.checked,w.updated,w.held].every(countOk)&&w.checked===w.updated+w.held;
 return {
  stock:{...stock,rows,invalid,matched,valid,reasons,clear:valid&&stock.fresh&&matched===d.examined&&!d.held&&!reasons.length},
  finance:{...finance,valid:financeOk,clear:financeOk&&finance.fresh&&!f.deferred&&!f.review&&!f.stopped},
  watch:{...watch,issues,valid:watchOk,clear:watchOk&&watch.fresh&&!w.held&&issues?.length===0&&countOk(overview.issueCount)&&overview.issueCount===overview.issues.length}
 };
}
function orderConcern(row){
 if(!row.local&&row.commercial?.mode==='historical')return 'history';
 const open=['pending','ready_to_dispatch','in_production'].includes(row.local?.status);
 if(open&&(row.payment!=='PAID'||row.cancellation!=='NONE_REQUESTED'||row.refunds?.length||
     row.cost!==row.local.total_pence||row.postage!==row.local.delivery_pence||
     row.local.payment_status!=='paid'||row.local.refunded_pence!==0))return 'conflict';
 if(open&&row.fulfilment==='FULFILLED')return 'shipped';
 if(open&&row.fulfilment!=='NOT_STARTED')return 'conflict';
 if(!row.local&&row.fulfilment==='FULFILLED')return 'history';
 return '';
}
function mappedUnits(line){
 const units=line.mapping?.units;
 const qty=line.qty;
 const count=Number.isSafeInteger(units)&&units>0&&Number.isSafeInteger(qty)&&qty>0&&Number.isSafeInteger(qty*units)?qty*units:null;
 return (count===null?qty+' offers · verify pack size':count+' × '+line.mapping.sku+(units>1?' ('+qty+' × '+units+')':''));
}

// Use only already-authorised Marketplace responses. Enabled is a setting,
// and a successful dispatch poll is not proof that a parcel was dispatched.
const sentinelOperations=['Order retrieval','Order import','Listing stock','Financial retrieval','Financial reconciliation','Dispatch'];
const outboundJob=name=>name==='Listing stock'||name==='Dispatch';
const jobError=row=>row.last_error!=null&&row.last_error!=='';
// An inactive outbound schedule is normal during import-only operation.
// Never exempt a safety stop, an error, or missing or contradictory settings.
const outboundOff=j=>outboundJob(j?.operation)&&j.tone==='off'&&j.row?.enabled===false&&
 j.row.failures===0&&!jobError(j.row)&&j.row.next_due==null;
const needsCheck=j=>j.tone!=='green'&&!outboundOff(j);
export function syncSummary({review}){
 const imports=review.filter(j=>!outboundJob(j.operation)&&j.tone==='green').length;
 const outbound=review.filter(j=>outboundJob(j.operation));
 const state=outbound.map(j=>(j.operation==='Dispatch'?'Outbound dispatch':j.operation)+' '+
  (outboundOff(j)?'off':j.tone==='green'?'current':'needs review')).join(' · ');
 return imports+' of 4 imports current · '+state;
}
export function receiptStatus(events,review,now=Date.now()){
 return recentChecks(events,review,now).map(check=>{
  const job=review.find(j=>j.operation===check.job);
  if(!outboundOff(job)||check.concerns||check.seen)return check;
  return {...check,detail:'No scheduled runs',note:'Off'};
 });
}
// Display-only dependency checks. Never start, disable or retry an operation.
// Report only what the current snapshot proves. Never initiate an operation.
export function reviewPriorities(data,received,now=Date.now()){
 const age=now-Date.parse(received);
 const refresh=detail=>({title:'Refresh status',detail,target:'Overview'});
 if(!data||!Number.isFinite(age)||age<0||age>=300000)return refresh('Get a current overview before using these figures.');
 const scan=privacyScreening(data.privacyScreening,now);
 const privacy=detail=>({title:'Review privacy',detail,target:'Privacy'});
 if(!scan||scan.stale||scan.partial||scan.activeGaps)return privacy('Screening is missing, overdue or incomplete. Check coverage before reviewing notices.');
 if(scan.flagged)return privacy(scan.flagged.toLocaleString('en-GB')+' flagged for review. Check identity and order matches.');
 const jobs=sentinelHealth(data,now);
 if(data.connected!==true||!Array.isArray(data.automation)||data.automation.length!==jobs.review.length)
  return {title:'Check connection',detail:'Confirm the seller connection and all six schedules.',target:'Settings'};
 const issue=jobs.review.find(needsCheck);
 if(issue)return {title:'Check schedules',detail:issue.operation+' · '+issue.title,target:'Settings'};
 const warning=upstreamWarnings(data,now)[0];
 if(warning)return {title:'Check activity',detail:warning.target+' depends on '+warning.source+'. '+warning.reason+'.',target:'Activity'};
 const syncAge=now-Date.parse(data.sync?.last_success);
 if(typeof data.sync?.last_success!=='string'||!Number.isFinite(syncAge)||syncAge< -60000||syncAge>=(jobs.review[0].row.minutes*2+3)*60000||!whole(data.issueCount))
  return refresh('Current order retrieval and exception counts could not be confirmed.');
 if(data.issueCount)return {title:'Review exceptions',detail:data.issueCount.toLocaleString('en-GB')+' open. Check the affected orders.',target:'Requires attention'};
 return {title:'Review balances',target:'Reconciliation',detail:'Confirm balances separately. '+scan.watching.toLocaleString('en-GB')+' notices under monitoring.'};
}

export function upstreamWarnings(data,now=Date.now()){
 const status=sentinelHealth(data,now).review;
 const find=name=>status.find(item=>item.operation===name);
 const routes=[
  ['Order retrieval','Order import'],
  ['Order import','Listing stock'],
  ['Order import','Dispatch'],
  ['Financial retrieval','Financial reconciliation']
 ];
 const warnings=[];
 for(const [source,target] of routes){
  const input=find(source),output=find(target);
  if(output?.row?.enabled!==true)continue;
  const age=now-Date.parse(input?.row?.last_success);
  if(input?.tone!=='green'||!Number.isFinite(age)||(source==='Order import'&&age>=1200000)){
   warnings.push({source,target,reason:input?.tone==='green'?'No success in the last 20 minutes':input?.title||'Unavailable'});
  }
 }
 return warnings;
}

export function sentinelHealth(data,now=Date.now()){
 const rows=Array.isArray(data?.automation)?data.automation:[];
 const find=name=>{const hits=rows.filter(row=>row?.operation===name);return hits.length===1?hits[0]:null;};
 const age=value=>typeof value==='string'&&value.trim()?now-Date.parse(value):NaN;
 const importer=find('Order import');
 const importerAge=age(importer?.last_success);
 const blocked=importer&&(importer.enabled!==true||!countOk(importer.failures)||importer.failures>0||!!importer.last_error||
  !Number.isFinite(age(importer.next_due))||age(importer.next_due)>180000||![5,10,15,30,60].includes(importer.minutes)||importerAge>(importer.minutes*2+3)*60000||importerAge< -60000||importerAge>=1200000||!Number.isFinite(importerAge));
 const review=sentinelOperations.map(operation=>{
  const row=find(operation),elapsed=age(row?.last_success),late=age(row?.next_due);
  const n=Number.isSafeInteger(row?.failures)&&row.failures>0?row.failures:0;
  const problem=typeof row?.last_error==='string'?row.last_error.trim():'';
  const result=(title,detail,tone='amber')=>({operation,row,title,detail,tone,failures:n});
  if(!row||typeof row.enabled!=='boolean'||!countOk(row.failures))return result('Unavailable','Refresh to load the current settings.','unknown');
  if(!row.enabled){
   if(problem.startsWith('Automation stopped for review')){
    const detail=problem.endsWith(' - lease')?'A work lease expired. Check job activity and receipts before restarting.':
     problem.endsWith(' - privacy')?'Resolve the privacy hold before restarting.':'Check activity and resolve the stop reason before restarting.';
    return result('Safety stop',detail);
   }
   if(n||jobError(row)||row.next_due!=null)return result('Review required','Check activity and the disabled schedule in Settings.');
   return result('Disabled',row.canAuthorize?'Authorisation is available in Settings.':'No scheduled runs.','off');
  }
  if(!data.connected)return result('Connection required','Check the seller connection in Settings.');
  if(outboundJob(operation)){
   if(!importer)return result('Unverified','Order import status is unavailable.');
   if(blocked)return result('Waiting for import','Requires a successful order import within 20 minutes.');
  }
  if(problem==='Unstarted job expired. Retry scheduled'){
   if(!Number.isFinite(late))return result('Review required','No retry time recorded.');
   if(late>180000)return result('Overdue','The replacement job is more than three minutes overdue.');
   return result('Retry scheduled','The previous job never started. A fresh attempt is scheduled.');
  }
  if(jobError(row)||n)return result('Review required',problem||'Review recent Marketplace activity.');
  if(!Number.isFinite(late)||![5,10,15,30,60].includes(row.minutes))return result('Unverified','A valid schedule is unavailable.');
  if(late>180000)return result('Overdue','The scheduled start is more than three minutes overdue.');
  if(!Number.isFinite(elapsed))return result('Awaiting first run','No successful run recorded.','unknown');
  if(elapsed< -60000)return result('Check clock','Last success is in the future.');
  if(elapsed>(row.minutes*2+3)*60000)return result('Stale','No recent success. Check the scheduler.');
  return result('Current','Every '+row.minutes+' min','green');
 });
 return {review,current:review.filter(x=>x.tone==='green').length,alerts:review.filter(x=>x.tone==='amber').length};
}

import {controls} from '../panels.mjs?v=1';
import {createFinancialRepository} from '../orders/financial-record.mjs?build=nexus-scoped-gates';
import {preview} from '../orders/nexus.mjs?build=direct100';
import {readDirect} from './direct-review.mjs?v=101a';
import {readParts} from './parts101.mjs?v=101a';
import {readReconciliation} from './reconciliation.mjs?v=100a';
import {reconciliationPanel} from './reconciliation-panel.mjs?v=146';
import {readRecovery,historicalWindow} from './recovery.mjs?v=96a';
import {recoveryPanel} from './recovery-panel.mjs?v=96a';
import {historyWindows} from './history.mjs?build=nexus-scoped-gates';
import {publicBackendConfig} from '../../backend/public-config.mjs?build=nexus-scoped-gates';
import {boundedJSON} from '../command/bounded-json.mjs?build=nexus-scoped-gates';

function resolutionCoverageView(value){
 const countKeys=['orders','exact','unavailable','ambiguous','invalidReference','withoutIdentity','storedAgreement','missingStoredKeys','newKeys','storedKeysNotObserved'];
 const integer=v=>Number.isSafeInteger(v)&&v>=0;
 if(!value||!value.counts||!value.namespaces||!value.privacy||value.mayClose!==false||value.mayActivate!==false||typeof value.snapshotStable!=='boolean')throw Error('Identity coverage response could not be verified.');
 const counts=Object.fromEntries(countKeys.map(k=>[k,value.counts[k]]));
 const namespaces=Object.fromEntries(['id','username','eias'].map(k=>[k,value.namespaces[k]]));
 const privacy=Object.fromEntries(['pending','observedMatches','recordedMatches'].map(k=>[k,value.privacy[k]]));
 if(![...Object.values(counts),...Object.values(namespaces),...Object.values(privacy)].every(integer)||counts.orders>100||
    counts.exact+counts.unavailable+counts.ambiguous+counts.invalidReference!==counts.orders||
    Object.entries(counts).some(([k,v])=>k!=='orders'&&v>counts.orders)||
    Object.values(namespaces).some(v=>v>counts.exact)||privacy.observedMatches>privacy.pending||privacy.recordedMatches>privacy.pending)
  throw Error('Identity coverage response could not be verified.');
 let stableEvidence;
 if(value.stableEvidence!==undefined){
  const source=value.stableEvidence,keys=['eligible','exact','usernameAgreement','sellerMismatch','identityMismatch','stableObserved','unavailable','matchingNotifications','pendingAtComparison'];
  if(!source||!['not-attempted','observed','permission-denied','rate-limited','unavailable','unverified','retired'].includes(source.status)||source.mayClose!==false||source.mayActivate!==false)throw Error('Stable identity response could not be verified.');
  const numbers=Object.fromEntries(keys.map(k=>[k,source[k]]));
  if(!Object.values(numbers).every(integer)||numbers.eligible>counts.exact||numbers.exact+numbers.unavailable!==numbers.eligible||
     numbers.usernameAgreement+numbers.sellerMismatch+numbers.identityMismatch!==numbers.exact||numbers.stableObserved>numbers.usernameAgreement||
     numbers.matchingNotifications>numbers.pendingAtComparison||(source.status!=='observed'&&numbers.exact!==0))
   throw Error('Stable identity response could not be verified.');
  if(source.savedKeyConflicts!==undefined&&(!integer(source.savedKeyConflicts)||source.savedKeyConflicts>numbers.exact))throw Error('Invalid saved identity conflict count');
  stableEvidence={status:source.status,...numbers,...(source.savedKeyConflicts!==undefined?{savedKeyConflicts:source.savedKeyConflicts}:{}),mayClose:false,mayActivate:false};
 }
 let captureEvidence;
 if(value.captureEvidence!==undefined){
  const v=value.captureEvidence;
  if(!v||!stableEvidence||!['captured','privacy-match-held'].includes(v.status)||v.mayClose!==false||v.mayActivate!==false||
   ![v.eligible,v.inserted,v.matchingNotifications].every(integer)||v.eligible!==stableEvidence.eligible||v.inserted>v.eligible||
   (v.status==='captured'&&v.matchingNotifications!==0)||(v.status==='privacy-match-held'&&(v.inserted!==0||v.matchingNotifications===0)))
   throw Error('Stable linkage receipt could not be verified.');
  captureEvidence={status:v.status,eligible:v.eligible,inserted:v.inserted,matchingNotifications:v.matchingNotifications,mayClose:false,mayActivate:false};
 }
 return {counts,namespaces,privacy,snapshotStable:value.snapshotStable,...(stableEvidence?{stableEvidence}:{}),...(captureEvidence?{captureEvidence}:{}),mayClose:false,mayActivate:false};
}
// The server sends a recent sample and (separately) whole-queue counts.
// No sample or count constitutes permission to close a privacy case.
// This is the full scheduled review. The existing recent-case sample stays independent.
export function privacyScreening(v,now=Date.now()){
 if(!v||v.version!==159||typeof v.scheduled!=='boolean'||!Number.isFinite(now))return null;
 const {pending,matches,incomplete,watching,activeGaps,archivedGaps,changed,scans24h,attention}=v;
 const at=typeof v.checkedAt==='string'?Date.parse(v.checkedAt):NaN;
 if(!Number.isFinite(at)||at>now+60000||![pending,matches,incomplete,watching,activeGaps,archivedGaps,changed,scans24h].every(whole)
  ||matches+incomplete+watching!==pending||changed>pending||!Array.isArray(attention)||attention.length>50)return null;
 const refs=new Set();let linked=0;
 for(const r of attention){
  if(!r||typeof r.caseRef!=='string'||!/^[0-9a-f]{16}$/.test(r.caseRef)||refs.has(r.caseRef)
    ||typeof r.arrivedAt!=='string'||!Number.isFinite(Date.parse(r.arrivedAt))||!['identity','order'].includes(r.reason))return null;
  refs.add(r.caseRef);if(r.reason==='order')linked++;
 }
 if(linked>matches||attention.length-linked>incomplete)return null;
 const flagged=matches+incomplete,stale=!v.scheduled||now-at>=720000||scans24h===0;
 const partial=attention.length!==Math.min(50,flagged);
 return {pending,matches,incomplete,watching,activeGaps,archivedGaps,changed,scans24h,attention,at,flagged,stale,partial,
  label:!v.scheduled?'Job paused':stale?'Scan overdue':partial?'Refresh needed':activeGaps?'Check coverage':flagged.toLocaleString('en-GB')+' flagged'};
}
// Keep the original provider-test action behind explicit confirmation.
// No automated review can grant the operator permission to close an actual case.
export function mayConfirmTest(overview,row,now=Date.now()){
 if(!overview||row?.test_candidate!==true||privacyRowGroup(row)!=='unlinked')return false;
 if(!Object.hasOwn(overview,'privacyScreening'))return false;
 const screen=privacyScreening(overview.privacyScreening,now);
 if(!screen||screen.stale||screen.partial||screen.activeGaps||
   screen.flagged!==screen.attention.length||!screen.pending||
   typeof row.caseId!=='string'||!/^[a-f0-9]{64}$/.test(row.caseId))return false;
 const at=typeof row.arrived_at==='string'?Date.parse(row.arrived_at):NaN;
 return Number.isFinite(at)&&at<=screen.at&&at<=now&&
  !screen.attention.some(r=>r.caseRef===row.caseId.slice(0,16));
}
export function privacyNoticeStatus(overview,row,now=Date.now()){
 if(row?.outcome!=='pending_review')return '';
 if(row.matched_count>0)return 'Order evidence';
 const s=privacyScreening(overview?.privacyScreening,now);
 if(!s)return 'Screening unavailable';
 const alert=s.attention.find(n=>n.caseRef===row.caseId?.slice(0,16));
 if(alert)return alert.reason==='order'?'Order evidence':'Incomplete notice';
 if(s.stale||s.partial)return 'Refresh screening';
 if(!Number.isFinite(Date.parse(row.arrived_at))||row.matched_count!==0)return 'Review data';
 if(Date.parse(row.arrived_at)>s.at)return 'Awaiting next scan';
 return s.flagged>s.attention.length?'Outside priority sample':s.activeGaps?'Check buyer coverage':'No flag in last scan';
}
// Compare the two overlapping samples in memory. A visible case prefix alone is
// never enough to associate an audit entry with a recent receipt.
export function reviewNotices(overview,rows,loadedAt,now=Date.now()){
 const s=privacyScreening(overview?.privacyScreening,now);
 const stale=!Number.isFinite(loadedAt)||loadedAt>now||now-loadedAt>=720000;
 const links=new Map(),refs=new Map(),priority=new Map(),counts={evidence:0,identity:0,conflict:0,waiting:0,other:0};
 for(const item of s?.attention||[])priority.set(item.caseRef,item);
 for(const row of rows){
  const ref=row.caseId?.slice(0,16);
  refs.set(ref,(refs.get(ref)||0)+1);
 }
 let paired=0;
 for(const row of rows){
  const ref=row.caseId?.slice(0,16),flag=priority.get(ref),at=Date.parse(row.arrived_at);
  const pending=row.outcome==='pending_review',direct=pending&&whole(row.matched_count)&&row.matched_count>0;
  const ambiguous=refs.get(ref)!==1||typeof row.caseId!=='string'||!/^[a-f0-9]{64}$/.test(row.caseId)||
    !!flag&&(!pending||Date.parse(flag.arrivedAt)!==at);
  const matched=!!flag&&!ambiguous;
  if(matched)paired++;
  let type='other',label=privacyNoticeStatus(overview,row,now)||row.outcome||'Unverified',hint='';
  if(ambiguous){
   type='conflict';label=direct?'Order evidence · verify reference':'Check case reference';
   hint='Keep open. Compare the original reference and receipt time.';
  }else if(direct||matched&&flag.reason==='order'){
   type='evidence';label=direct?'Order evidence':'Order evidence at screening';
   hint=direct?'Review the linked orders first':'Check the later buyer link before reviewing this notice.';
  }else if(pending&&(matched||!whole(row.matched_count)||!Number.isFinite(at))){
   type='identity';hint='Keep open until the missing evidence is verified.';
  }else if(pending&&(!s||stale||s.partial||s.stale||s.activeGaps||s.flagged>s.attention.length||at>s.at||at>now)){
   type='waiting';hint=stale?'Refresh privacy cases.':'Check the latest complete scan before review.';
  }
  counts[type]++;
  links.set(row,{type,label,hint,eligible:type==='other'&&!stale&&mayConfirmTest(overview,row,now)});
 }
 // Only this aggregate is suitable for a review handover. No rows, IDs or tokens.
 return {links,summary:{total:rows.length,paired,unpaired:s?s.attention.length-paired:null,stale,...counts}};
}
export function privacyQueueSummary(entry,rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.some(row=>!row||typeof row.caseId!=='string'||!row.caseId.trim()))
  throw Error('The privacy list could not be verified. Refresh to try again.');
 const pending=whole(entry?.pending)?entry.pending:null;
 const count=value=>pending!==null&&whole(value)&&value<=pending?value:null;
 const oldest=Date.parse(entry?.oldest);
 const days=pending&&Number.isFinite(oldest)&&oldest<=now?Math.floor((now-oldest)/86400000):null;
 return {pending,days,evidence:count(entry?.hasOrderEvidence),limited:count(entry?.thinIdentity),
  incomplete:count(entry?.unlinkedCoverageIncomplete),recent:rows.length};
}
export function privacyRowGroup(row){
 if(row.outcome==='pending_review'){
  if(!whole(row.matched_count))return 'unknown';
  return row.matched_count?'linked':'unlinked';
 }
 return row.outcome==='provider-test'?'test':'other';
}
// Disjoint age bands for the recent sample only. Never infer a disposition.
export function noticeAge(row,now){
 const at=typeof row?.arrived_at==='string'?Date.parse(row.arrived_at):NaN;
 if(!Number.isFinite(at)||!Number.isFinite(now))return 'undated';
 const age=(now-at)/86400000;
 return age<0?'future':age<1?'fresh':age<7?'week':age<30?'month':'older';
}
export function noticeBands(rows,now){
 const entries=[['all','Any age'],['fresh','Under 24 hours'],['week','1–6 days'],['month','7–29 days'],['older','30 days or more'],['undated','No valid date'],['future','Future date']];
 const totals=new Map(entries.map(([k])=>[k,0]));
 for(const r of rows){const k=noticeAge(r,now);totals.set(k,totals.get(k)+1)}
 totals.set('all',rows.length);
 return entries.map(([k,label])=>[k,label+' ('+totals.get(k)+')']);
}
export function privacySample(rows,filter){
 const selected=rows.filter(row=>filter==='all'||privacyRowGroup(row)===filter);
 const rank={linked:0,unknown:1,unlinked:2,other:3,test:4};
 const time=row=>Date.parse(row.arrived_at)||0;
 return selected.sort((a,b)=>rank[privacyRowGroup(a)]-rank[privacyRowGroup(b)]||time(a)-time(b));
}
const sections=['Overview','Add new orders','Sync existing orders','Product mappings','Requires attention','Dispatch','Finances','Reconciliation','Activity','Recovery','Privacy','Settings'];
const cash=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const money=v=>Number.isSafeInteger(v)?cash.format(v/100):'Unavailable';
const day=v=>v?String(v).slice(0,10):'Unavailable';
const slug=v=>v.toLowerCase().replaceAll(' ','-');
const inputId=()=>crypto.randomUUID();

export function createClient(auth,endpoint=publicBackendConfig.url,fetcher=fetch){
 return async(action,data={},signal)=>{
  const timeout=AbortSignal.timeout(70000);
  const lifetime=signal?AbortSignal.any([timeout,signal]):timeout;
  const token=await auth.accessToken({signal:lifetime,bounded:true});
  const response=await fetcher(endpoint+'/functions/v1/marketplace116',{method:'POST',credentials:'omit',redirect:'error',
   headers:{Authorization:'Bearer '+token,apikey:publicBackendConfig.publishableKey,'Content-Type':'application/json'},
   body:JSON.stringify({action,...data}),signal:lifetime});
  if(!response.ok){
   let error;
   try{error=(await response.json()).error;}catch{}
   const problem=new Error(error||(response.status===401?'Sign in again to continue.':'Marketplace is temporarily unavailable.'));
   problem.status=response.status;
   throw problem;
  }
  return boundedJSON(response,850000,{signal:lifetime});
 };
}

export async function mountAdminWorkspace({document,auth,services}){
 const root=document.querySelector('[data-marketplace]'),client=services?.marketplace||createClient(auth);
 return mountMarketplace({document,root,client,auth});
}
export function mountMarketplace({document,root,client,auth}){
 const window=document.defaultView,controller=new AbortController();
 const url=new URL(window.location.href),callback=url.searchParams.get('code'),consentState=url.searchParams.get('state');
 if(callback||consentState||url.searchParams.has('error')){
  for(const key of ['code','state','error','error_description','expires_in'])url.searchParams.delete(key);
  window.history.replaceState(null,'',url.href);
 }
 let env=sessionValue(),overview=null,rows=[],ordersLoaded=false,local=[],localTotal=0,localNext=null,localOffset=0,
  finances=null,importReceipts=[],importBatch=[],
  section=sections.find(x=>slug(x)===url.hash.slice(1))||'Overview',busy=false,open=true,lastAttempt=0;
 let overviewAt=null,settingsAt=null,caseFilter='all',caseQuery='';
 let privacyAt=null,ageFilter='all',privacyFilter='all',privacyRows=null,privacyTriage=null,settingsState=null,settingsUnavailable=false,resolutionCoverage=null;
 const selected=new Set(),selectedLocal=new Set(),settingResults=new Map();
 const today=new Date(),date=new Date(today-14*86400000);
 let from=day(date.toISOString()),through=day(today.toISOString()),search='',filter='all',mappingEditing=null;
 let financeFrom=from,financeThrough=through;
 const localFilter={q:'',from:'',through:'',status:'all'};
 const stamp=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(value)):'Unavailable';
 const el=(tag,value)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=String(value);return node;};
 const link=(label,href)=>{const node=el('a',label);node.href=href;return node;};
 function bind(node,event,fn){
  node.addEventListener(event,async event=>{
   try{await fn(event);}
   catch(error){
    if(!open)return;
    const alert=node.closest('dialog')?.querySelector('[role="alert"]');
    const failure=error instanceof Error&&error.message?' '+error.message:'';
    if(alert)alert.textContent='This action could not be completed.'+failure;
    else message('This action could not be completed.'+failure);
   }
  });
 }
 const button=(label,fn,disabled=false)=>{const node=el('button',label);node.type='button';node.disabled=disabled;bind(node,'click',fn);return node;};
 const checkbox=(label,value,fn,disabled=false)=>{const input=el('input');input.type='checkbox';input.checked=value;input.disabled=disabled;input.setAttribute('aria-label',label);bind(input,'change',()=>fn(input.checked));return input;};
 const field=(label,type,value,fn)=>{const wrap=el('label',label),input=el('input');input.type=type;input.value=value;bind(input,'input',()=>fn(input.value));wrap.append(input);return wrap;};
 const select=(label,options,value,fn)=>{const wrap=el('label',label),input=el('select');input.setAttribute('aria-label',label);for(const [key,label] of options){const option=el('option',label);option.value=key;input.append(option);}input.value=value;bind(input,'change',()=>fn(input.value));wrap.append(input);return wrap;};
 const group=(...nodes)=>{const div=el('div');div.className='market-toolbar';div.append(...nodes);return div;};
 const table=(head,records)=>{const wrap=el('div'),view=el('table'),thead=el('thead'),title=el('tr'),body=el('tbody');wrap.className='market-scroll';
  for(const h of head){const th=el('th',h);th.scope='col';title.append(th);}thead.append(title);view.append(thead,body);
  for(const record of records){const tr=el('tr');for(const [index,content] of record.entries()){
   const td=el('td'), caption=el('span',head[index]), value=el('div');caption.className='market-cell-caption';caption.setAttribute('aria-hidden','true');
   value.append(content?.nodeType?content:document.createTextNode(String(content??'Unavailable')));
   td.append(caption,value);tr.append(td);
  }body.append(tr);}
  wrap.append(view);return wrap;};
 const details=(caption,content)=>{const item=el('details');item.append(el('summary',caption),content);return item;};
 let expire=null,caseExpiry=null;
 const status=el('p');status.className='market-status';status.setAttribute('role','status');
 const heading=el('h1','Marketplace'),tabs=el('nav'),content=el('section');
 const shell=el('div');shell.className='market-layout';tabs.className='market-tabs';tabs.setAttribute('aria-label','Marketplace sections');
 shell.append(heading,tabs,status,content);root.replaceChildren(shell);
 function sessionValue(){try{return window.sessionStorage.getItem('marketplace116-env')==='sandbox'?'sandbox':'production';}catch{return 'production';}}
 function message(value){if(open)status.textContent=value;}
 const call=(action,data={})=>client(action,{...data,env},controller.signal);
 async function refreshSettings(){
  try{settingsState=await call('settingsStatus');settingsAt=new Date().toISOString();settingsUnavailable=false;}
  catch(error){settingsState=null;settingsUnavailable=true;throw error;}
  finally{if(open)render();}
 }
 async function refresh(){
  if(section==='Settings'){await refreshSettings();return;}
  try{overview=await call('overview');overviewAt=new Date().toISOString();}catch(error){overview=null;overviewAt=null;throw error;}if(open)render();
 }
 async function work(fn){if(busy||!open)return;busy=true;const n=++lastAttempt;message('Working…');render();
  try{const result=await fn();if(n===lastAttempt)message(result??'');}
  catch(error){if(n===lastAttempt)message(error.message);}
  finally{busy=false;if(open)render();}
 }
 let recovery=null,comparison=null,reconciliation=null;
 function resetRecovery(){recovery=null;comparison=null;reconciliation=null}
 async function checkDirect(){
  reconciliation=null;
  if(!open||env!=='production'||section!=='Reconciliation')return '';
  try{
   const result=await readDirect(auth,publicBackendConfig,controller.signal);
   if(open&&env==='production'&&section==='Reconciliation')reconciliation=result;
   return 'Direct costs checked against the refreshed balances.';
  }catch{throw Error('Direct costs could not be verified. Check your staff session and refresh balances. No costs have been assumed.')}
 }
 async function refreshReconciliation(){
  reconciliation=null;
  if(!open||env!=='production'||section!=='Reconciliation')return '';
  try{
   const result=await readReconciliation(auth,publicBackendConfig,controller.signal);
   if(open&&env==='production'&&section==='Reconciliation')reconciliation=result;
   return '';
  }catch{throw Error('The balance review could not be verified. Check the connection and staff session, then refresh.')}
 }
 function reconciliationView(){
  if(env!=='production'){content.append(el('p','Reconciliation is available in Production only.'));return}
  const report=reconciliation;
  const current=()=>open&&!busy&&section==='Reconciliation'&&env==='production'&&report===reconciliation;
  reconciliationPanel({el,button,field,select,group,table,stamp,money,content,report,busy,document,current,
   checkParts:async()=>{
    if(!current()||!report?.complete)return;
    reconciliation=null;
    await work(async()=>{
     try{
      const result=await readParts(auth,publicBackendConfig,controller.signal);
      if(open&&env==='production'&&section==='Reconciliation')reconciliation=result;
      return 'Component costs checked. Saved records are unchanged.';
     }catch{throw Error('Component costs could not be checked. Refresh balances and verify staff access to orders and IRONCLAD.')}
    });
    if(open&&reconciliation?.parts&&section==='Reconciliation'){
     const title=content.querySelector('.mf101 h3');
     title?.focus?.({preventScroll:true});title?.scrollIntoView?.({block:'start'});
    }
   },
   checkDirect:async()=>{
    if(!current()||!report?.complete)return;
    reconciliation=null;
    await work(checkDirect);
    if(open&&reconciliation?.direct&&section==='Reconciliation'){
     const title=content.querySelector('.mf100 h3');
     title?.focus?.({preventScroll:true});title?.scrollIntoView?.({block:'center'});
    }
   },
   refresh:()=>{if(current()){reconciliation=null;return work(refreshReconciliation)}}});
 }
 async function refreshRecovery(){
  resetRecovery();
  if(!open||env!=='production'||section!=='Recovery')return '';
  render();
  try{
   const fresh=await readRecovery(auth,publicBackendConfig,controller.signal);
   if(!open||env!=='production'||section!=='Recovery')return '';
   recovery=fresh;
   return 'Read-only snapshot refreshed.';
  }catch{
   resetRecovery();
   throw Error('The recovery check could not be verified. Check the connection and staff session, then refresh.');
  }
 }
 function recoveryView(){
  if(env!=='production'){content.append(el('p','Recovery is available in Production only.'));return}
  const snapshot=recovery;
  function current(){return open&&!busy&&section==='Recovery'&&env==='production'&&snapshot===recovery}
  recoveryPanel({el,button,group,table,stamp,money,content,report:snapshot,comparison,busy,
   refresh:()=>current()&&work(refreshRecovery),
   go:target=>current()&&go(target),
   prepare:row=>{
    if(!current()||!snapshot?.missing.includes(row))return;
    const range=historicalWindow(row);if(!range)return;
    return work(async()=>{
     if(!overview)await refresh();
     if(!open||env!=='production'||section!=='Recovery'||snapshot!==recovery)return '';
     if(!overview?.connected)return 'Connect the production seller in Settings before preparing an order lookup.';
     selected.clear();search=range.ref;filter='all';from=range.from;through=range.through;
     rows=[];ordersLoaded=false;resetRecovery();
     section='Add new orders';window.history.replaceState(null,'','#'+slug(section));
     return 'Reference and dates prepared. Choose Retrieve orders to check eBay. Nothing has been selected or imported.';
    });
   },
   read:file=>{
    if(!current()||!snapshot)return;
    comparison=null;
    return work(async()=>{
     try{
      const {compare,readFile}=await import('./export-review.mjs?v=96a');
      if(!open||snapshot!==recovery)return '';
      const data=await readFile(file);
      if(!open||snapshot!==recovery||section!=='Recovery'||env!=='production')return '';
      comparison=compare(snapshot,data);
      return 'Compared in this tab. No file was uploaded.';
     }catch{
      throw Error('Could not compare the file. Choose an unedited UK eBay orders or transactions CSV up to 5 MiB, with unique order totals.');
     }
    });
   },
   clear:()=>{if(current()){comparison=null;render();message('File comparison cleared.')}}
  });
 }
 async function go(next){
  if(!open||busy)return;
  resetRecovery();
  section=next;window.history.replaceState(null,'','#'+slug(next));render();
  if(next==='Reconciliation'){await work(refreshReconciliation);return;}
  if(next==='Recovery'){await work(refreshRecovery);return;}
  if(next==='Settings'){await work(refreshSettings);return;}
  if(next==='Overview'||next==='Dispatch'||next==='Privacy'||!overview){await work(refresh);}
  if(next==='Add new orders'&&overview?.connected)await work(async()=>{
   if(!rows.length)await loadOrders(false);
   if(env==='production')await refreshImportReceipts();
  });
  if(next==='Sync existing orders')await work(async()=>{await loadLocals(localOffset);await restoreSync();});
 }
 function dialog(title,nodes,buttons){
  const pane=el('dialog'),heading=el('h2',title),alert=el('p'),body=el('div'),footer=group(...buttons(pane));
  heading.id='market-dialog-title';pane.setAttribute('aria-labelledby',heading.id);
  alert.setAttribute('role','alert');body.className='market-dialog-body';footer.classList.add('market-dialog-actions');
  body.append(...nodes,alert);pane.append(heading,body,footer);
  pane.addEventListener('close',()=>pane.remove(),{once:true});shell.append(pane);pane.showModal();return pane;
 }
 function notificationDialog(count){
  const queue=overview?.notifications??[],choice=new Set(),body=el('div'),picked=el('p');
  const rerender=()=>{body.replaceChildren(
    group(checkbox('Select all notifications',queue.length>0&&queue.every(row=>choice.has(row.order_id)),value=>{for(const row of queue)value?choice.add(row.order_id):choice.delete(row.order_id);rerender();}),el('span','Select all for review')),
    table(['Select','Order','Status','Communication'],queue.map(row=>[checkbox('Review '+row.reference,choice.has(row.order_id),value=>{value?choice.add(row.order_id):choice.delete(row.order_id);rerender();}),
      link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.order_id)),row.status,'Use eBay Messages'])));
    picked.textContent=choice.size+' selected for review';};
  rerender();
  dialog(count?'Dispatch synchronisation complete':'Dispatch notifications',[
    el('p',count?count+' newly dispatched order'+(count===1?'':'s'):queue.length+' pending for review'),
    el('p','Use eBay Messages for permitted order updates. Direct dispatch emails are unavailable for this marketplace.'),body,picked
  ],pane=>[link('Preview email template','/admin/email-templates/'),button('Send later',async()=>{
     if(!choice.size){pane.querySelector('[role="alert"]').textContent='Select at least one notification first.';return;}
     await call('defer',{ids:[...choice]});pane.close();await refresh();message('Selected notifications deferred.');
    }),button('Close',()=>pane.close())]);
 }
 async function loadOrders(incremental){
  const start=Date.parse(from+'T00:00:00Z'),end=Math.min(Date.now(),Date.parse(through+'T00:00:00Z')+86400000);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end-start>90*86400000)throw Error('Choose a valid order date range of up to 90 days.');
  rows=[];ordersLoaded=false;selected.clear();
  const result=await call('orders',{from:new Date(start).toISOString(),to:new Date(end).toISOString(),incremental});
  if(!Array.isArray(result.rows)||result.rows.some(r=>!r?.ref||!Array.isArray(r.lines))||
    new Set(result.rows.map(r=>r.ref.toLowerCase())).size!==result.rows.length)
   throw Error('Incomplete or duplicate order results. Retrieve the orders again.');
  rows=result.rows;ordersLoaded=true;
  await refresh();
  if(result.dispatched)notificationDialog(result.dispatched);
  return rows.length+' eBay orders checked.';
 }
 const importIssues=row=>row.commercial?.issues??['Refresh eBay retrieval to review this order.'];
 const eligible=row=>env==='production'&&overview?.connected&&overview?.manualImportReady&&
  ['new','historical'].includes(row.commercial?.mode)&&importIssues(row).length===0&&!row.local&&
  !(row.commercial.mode==='new'&&row.fulfilment!=='NOT_STARTED')&&
  ![...importBatch,...importReceipts].some(x=>x.ref===row.ref&&x.state==='pending');
 const importErrors={
  'stock-review':'Choose whether historical stock was already accounted for.',
  'provider-unavailable':'eBay order evidence was unavailable. Retrieve the orders and try again.',
  'missing-order':'eBay did not return this exact order. Verify the external reference.',
  'review-changed':'Order evidence or its mapping changed. Retrieve the order and review it again.',
  'staging-failed':'The order evidence could not be saved. Retrieve the order and try again.',
  'retry-after-check':'No commit was recorded for this attempt. Retrieve the order and retry if it remains eligible.',
  'stock-busy':'Stock is busy. Refresh availability and retry.',
  'insufficient-stock':'There is insufficient available stock. Review the shared stock in IRONCLAD.',
  'privacy-review':'Review the linked account privacy case before retrying.',
  'transaction-rejected':'The order transaction was rolled back. Review the mapping, available stock and financial evidence.'
 };
 function markRecorded(receipts){
  for(const result of receipts){
   if(!result.id)continue;
   const row=rows.find(x=>x.ref===result.ref);
   if(row)row.local={id:result.id};
   selected.delete(result.ref);
  }
 }
 async function refreshImportReceipts(){
  const {results}=await call('importReceipts');
  if(!Array.isArray(results))throw Error('Saved import outcomes could not be loaded.');
  importReceipts=results;
  const saved=new Map(results.map(row=>[row.requestId,row]));
  importBatch=importBatch.map(row=>saved.get(row.requestId)??row);
  markRecorded(results);
 }
 function importSummary(receipts){
  const count=state=>receipts.filter(x=>x.state===state).length;
  return [receipts.length+' selected',count('imported')+' imported',count('existing')+' already recorded',
   count('failed')+' failed',count('pending')+' unconfirmed',count('unattempted')+' not attempted'].join(' · ');
 }
 function importOutcome(row){
  if(row.state==='imported')return 'Imported';
  if(row.state==='existing')return 'Already recorded';
  if(row.state==='unattempted')return 'Not attempted';
  if(row.state==='pending')return 'Outcome unconfirmed. Check saved outcomes and retrieve the order before retrying.';
  return importErrors[row.code]??'Requires review before retrying.';
 }
 function orderList(){
  const searchBar=field('Search orders','search',search,value=>{search=value;results();});
  const filters=select('Status',[['all','All returned'],['concerns','Fulfilment and stock review'],['eligible','Eligible'],['blocked','Needs review'],['recorded','Already recorded']],filter,value=>{filter=value;results();});
  const wrap=el('div');
  content.append(group(field('From','date',from,v=>{from=v;}),field('Through','date',through,v=>{through=v;}),
   button('Retrieve orders',()=>work(()=>loadOrders(false)),busy||!overview?.connected),searchBar,filters,link('Enter manual marketplace order','/admin/orders/?new=external')),wrap);
  function results(){
   const filtered=rows.filter(row=>(filter==='all'||filter==='concerns'&&orderConcern(row)||filter==='eligible'&&eligible(row)||filter==='blocked'&&importIssues(row).length&&!row.local||filter==='recorded'&&row.local)&&
    [row.ref,...row.lines.map(l=>l.title+' '+l.sku)].join(' ').toLowerCase().includes(search.toLowerCase()));
   const available=filtered.filter(eligible),chosen=rows.filter(row=>selected.has(row.ref)&&eligible(row));
   const all=checkbox('Select all displayed eligible orders',available.length>0&&available.every(row=>selected.has(row.ref)),value=>{for(const row of available)value?selected.add(row.ref):selected.delete(row.ref);results();},!available.length);
   wrap.replaceChildren(group(all,el('span','Select all displayed eligible orders'),
    el('span',chosen.length+' selected · '+money(chosen.reduce((n,row)=>n+row.cost,0))),
    button('Import selected orders',()=>confirmImport(chosen),busy||!overview?.manualImportReady||!chosen.length)));
   if(!filtered.length){
    const empty=el('div');empty.className='market-empty';
    empty.append(el('p',overview?.connected?(ordersLoaded?'No orders match this range or filter.':'Retrieve eBay orders to start.'):
     'Order retrieval requires a connected eBay seller.'));
    if(!overview?.connected)empty.append(button('Open Settings',()=>go('Settings')));
    wrap.append(empty);
   }
   else wrap.append(table(['Select','eBay order','Date','Products and mapping','Qty','Amount','Fulfilment','Eligibility'],
    filtered.map(row=>[checkbox('Select '+row.ref,selected.has(row.ref),value=>{value?selected.add(row.ref):selected.delete(row.ref);results();},!eligible(row)),
     row.local?link(row.ref,'/admin/orders/?id='+encodeURIComponent(row.local.id)):row.ref,day(row.date),
     row.lines.map(line=>line.title+' · '+(line.variation?line.variation+' · ':'')+(line.mapping.sku||line.mapping.issue||'Mapping')).join(' / '),
     row.lines.reduce((n,line)=>n+line.qty,0),money(row.cost),row.fulfilment,reviewOrder(row)])));
   const receipts=importBatch.length?importBatch:importReceipts;
   if(env==='production'&&overview?.connected)wrap.append(button('Check saved import outcomes',()=>work(refreshImportReceipts),busy));
   if(importBatch.length)wrap.append(el('p',importSummary(importBatch)));
   if(receipts.length)wrap.append(table(['eBay order','Outcome','Apparition order','Recorded'],receipts.map(row=>
    [row.ref,importOutcome(row),row.id?link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)):'—',row.at?stamp(row.at):'—'])));
  }
  results();
 }
 function confirmImport(chosen){
  const stockOptions=[['review','Requires review'],['accounted','Stock already accounted for'],['deduct','Stock not accounted for — deduct now']];
  let batchStock='review';
  const decisions=new Map();
  const historic=chosen.filter(row=>row.commercial.mode==='historical');
  const nodes=[el('p',chosen.length+' orders · '+money(chosen.reduce((n,row)=>n+row.cost,0)))];
  if(historic.length)nodes.push(select('Historical stock treatment',stockOptions,'review',v=>{batchStock=v;}),
   el('p','Historical fulfilments will be recorded as completed. Check for a later stocktake or receipt before choosing the stock treatment. A second deduction can understate current inventory.'));
  nodes.push(table(['Reference','Mapped inventory','Value','Stock treatment'],chosen.map(row=>[row.ref,
   row.lines.map(mappedUnits).join(', '),money(row.cost),row.commercial.mode==='historical'?
    select('Stock for '+row.ref,[['batch','Use batch choice'],...stockOptions],'batch',v=>{v==='batch'?decisions.delete(row.ref):decisions.set(row.ref,v);}):'Deduct through IRONCLAD'])));
  dialog('Review selected orders',nodes,pane=>[button('Cancel',()=>pane.close()),button('Confirm import',()=>{
   if(historic.some(row=>!['deduct','accounted'].includes(decisions.get(row.ref)??batchStock))){
    pane.querySelector('[role="alert"]').textContent='Choose a stock treatment for every historical sale before importing.';return;
   }
   pane.close();void work(async()=>{
   const selection=chosen.map(row=>({
    ref:row.ref,fingerprint:row.commercial.fingerprint,requestId:inputId(),
    stock:row.commercial.mode==='new'?'deduct':decisions.get(row.ref)??batchStock
   }));
   importBatch=selection.map(({ref,requestId})=>({ref,requestId,state:'unattempted'}));
   for(let at=0;at<selection.length;at+=3){
    const slice=selection.slice(at,at+3),ids=new Set(slice.map(row=>row.requestId));
    importBatch=importBatch.map(row=>ids.has(row.requestId)?{...row,state:'pending'}:row);
    try{
     const batch=await call('importCommercial',{selection:slice});
     if(!Array.isArray(batch.results))throw Error('The import receipt was unavailable.');
     const updated=new Map(batch.results.map(row=>[row.requestId,row]));
     importBatch=importBatch.map(row=>updated.get(row.requestId)??row);
     markRecorded(batch.results);
    }catch{
     await refreshImportReceipts().catch(()=>{});
     if(importBatch.some(row=>ids.has(row.requestId)&&row.state==='pending'))break;
    }
    message(importSummary(importBatch));
   }
   await refresh();
   return importSummary(importBatch);
  });})]);
 }
 async function loadLocals(offset){
  if(offset===0)appliedSyncFilters={...localFilter};
  const page=await call('syncList',{...appliedSyncFilters,offset});
  local=await preview(page.rows,createFinancialRepository({auth}));localTotal=page.total;localNext=page.next??null;localOffset=offset;
 }
 let syncReceipt=null,syncRun=null,appliedSyncFilters={...localFilter};
 async function restoreSync(){
  if(!overview?.connected||env!=='production')return;
  const {active}=await call('syncActive');
  syncRun=active?.run??null;
  if(active)syncReceipt=active;
 }
 const syncLabels={unchecked:'Awaiting first sync',updated:'Updated',current:'Up to date',attention:'Requires attention',missing:'Missing eBay reference'};
 const syncMetrics=[['checked','Orders checked'],['matched','Orders matched'],['updated','Orders updated'],
  ['unchanged','Already up to date'],['fields','Financial fields updated'],['attention','Require attention'],
  ['unavailable','Provider information unavailable'],['failed','Failed operations']];
 async function synchronise(ids){
  if(ids&&(!Array.isArray(ids)||!ids.length||syncRun))throw Error('Check the order selection and current run first.');
  if(!syncRun)syncRun=(await call('syncStart',ids?{ids}:{...appliedSyncFilters})).run;
  const accepted=await call('syncBackground',{run:syncRun});
  let stalls=0,elapsed=0;
  if(accepted.done||accepted.expired)syncReceipt=accepted;
  else do{
   syncReceipt=await call(accepted.background?'syncProgress':'syncStep',{run:syncRun});
   if(syncReceipt.done||syncReceipt.expired)break;
   message((syncReceipt.phase??'Synchronising')+' · '+syncReceipt.checked+' of '+syncReceipt.orders+' orders processed'+
    (syncReceipt.observed!==undefined?' · '+syncReceipt.observed+' eBay lookups completed':''));
   stalls=syncReceipt.waiting||syncReceipt.retry?stalls+1:0;
   if(stalls>=4||elapsed>=86)return 'Synchronisation paused. Use Resume synchronisation to continue the same run.';
   if(accepted.background||stalls){await new Promise(resolve=>setTimeout(resolve,2000));elapsed+=2;}
  }while(open);
  if(syncReceipt.expired){syncRun=null;return 'This run expired. Completed changes are retained. Select orders or start a new filtered run.';}
  if(!syncReceipt.done)return 'Synchronisation paused. Resume the same run to continue.';
  syncRun=null;selectedLocal.clear();rows=[];ordersLoaded=false;selected.clear();await loadLocals(localOffset);await refresh();
  return 'Synchronisation finished.';
 }
 function orderSyncHistory(row){
  const panel=el('details'),body=el('div');panel.append(el('summary','Audit history'),body);
  let loaded=false;
  panel.addEventListener('toggle',async()=>{
   if(!panel.open||loaded)return;
   loaded=true;body.replaceChildren(el('p','Loading synchronisation history…'));
   try{
    const {rows}=await call('syncHistory',{id:row.id});body.replaceChildren();
    if(!rows.length)body.append(el('p','No synchronisation history.'));
    for(const {finished_at,outcome,provider} of rows){
     const entry=el('details');entry.append(el('summary',new Date(finished_at).toLocaleString('en-GB')+' · '+(outcome.issues?.length?syncLabels.attention:syncLabels[outcome.state]??'Checked')));
     if(provider?.ref){
      entry.append(el('p',[provider.payment,provider.fulfilment,provider.cancellation].filter(Boolean).map(status=>status.toLowerCase().replaceAll('_',' ')).join(' · ')));
      for(const item of provider.tracking??[])entry.append(el('p',[item.carrier,item.tracking,item.shippedAt].filter(Boolean).join(' · ')));
     }
     if(outcome.changes?.length)entry.append(table(['Field','Previous','Verified value'],outcome.changes.map(x=>[x.field,money(x.previous),x.summary??money(x.value)])));
     for(const [label,value] of Object.entries(outcome.fieldStatus??{}))entry.append(el('p',label[0].toUpperCase()+label.slice(1)+' · '+value));
     for(const issue of outcome.issues??[])entry.append(el('p',issue));
     body.append(entry);
    }
   }catch(error){loaded=false;body.replaceChildren(el('p',error.message));}
  });
  return panel;
 }
 function existing(){
  const apply=()=>work(async()=>{selectedLocal.clear();local=[];localTotal=0;localNext=null;await loadLocals(0);});
  const searchBar=field('Search orders','search',localFilter.q,v=>{localFilter.q=v;});
  searchBar.querySelector('input').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();void apply();}});
  content.append(group(searchBar,field('From','date',localFilter.from,v=>{localFilter.from=v;}),
   field('Through','date',localFilter.through,v=>{localFilter.through=v;}),
   select('Synchronisation status',[['all','All statuses'],...Object.entries(syncLabels)],localFilter.status,v=>{localFilter.status=v;}),
   button('Apply filters',apply,busy)));
  const disabled=busy||!overview?.connected||env!=='production';
  content.append(syncRun?group(button('Resume synchronisation',()=>work(()=>synchronise()),disabled)):group(
   button('Synchronise all orders',()=>work(()=>synchronise()),disabled||!localTotal),
   button('Synchronise selected orders',()=>work(()=>synchronise([...selectedLocal])),disabled||!selectedLocal.size),
   el('span',selectedLocal.size+' selected · '+localTotal+' within filters')));
  if(syncReceipt)content.append(table(['Result','Count'],syncMetrics.map(([key,label])=>[label,String(syncReceipt[key]??0)])));
  if(local.length)content.append(table(['Select','Order','eBay reference','Date','Status','Last synchronised','Current ECLIPSE contribution','History'],local.map(row=>[
   checkbox('Select '+row.reference,selectedLocal.has(row.id),value=>{value?selectedLocal.add(row.id):selectedLocal.delete(row.id);render();},busy),
   link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)),row.external_reference||'—',day(row.order_date),
   syncLabels[row.sync_state]??syncLabels.unchecked,row.synchronised_at?new Date(row.synchronised_at).toLocaleString('en-GB'):'—',
   row.nexusPreview,orderSyncHistory(row)])));
  else content.append(el('p','No existing eBay orders match these filters.'));
  if(localOffset||localNext!==null)content.append(group(
   button('Previous page',()=>work(()=>loadLocals(Math.max(0,localOffset-60))),busy||!localOffset),
   button('Next page',()=>work(()=>loadLocals(localNext)),busy||localNext===null)));
 }
  function maps(){
  const rows=overview?.catalogue??[],overrides=overview?.mappings??[],names=overview?.mappingNames??{};
  const editable={listing:'',sku:'',target:'',kind:'component',active:true,variationId:'',revision:0};
  const values=mappingEditing??editable;
  const matches=el('div'),form=el('div'),selector=el('select'),optionNote=el('p');
  let q='',productQuery='',searchGeneration=0;
  selector.setAttribute('aria-label','Apparition catalogue product');
  function choices(products=[]){
   const current=names[values.target]||products.find(x=>x.id===values.target);
   const items=current&&!products.some(r=>r.id===current.id)?[current,...products]:products;
   selector.replaceChildren(...[['','Choose a product'],...items.map(p=>[p.id,p.name+' · '+p.sku+(p.category?' · '+p.category:'')])].map(([key,label])=>Object.assign(el('option',label),{value:key})));
   selector.value=values.target;
  }
  const find=async()=>{
   const ticket=++searchGeneration;
   optionNote.textContent='Searching catalogue…';
   try{const result=await call('products',{kind:values.kind,q:productQuery});if(ticket!==searchGeneration||!form.isConnected)return;
    choices(result.rows);optionNote.textContent=result.rows.length?'':'No matching products.';
   }catch(error){if(ticket===searchGeneration)optionNote.textContent=error.message;}
  };
  const productInput=field('Search product name, SKU or category','search','',v=>{productQuery=v;});
  productInput.querySelector('input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void find();}});
  const selectedLabel=el('label','Apparition product');selectedLabel.append(selector);
  selector.addEventListener('change',()=>{values.target=selector.value;});
  const activeLabel=el('label','Active');activeLabel.append(checkbox('Mapping active',values.active,v=>{values.active=v;}));
  form.append(group(field('eBay listing ID','text',values.listing,v=>{values.listing=v;}),
   field('eBay seller SKU','text',values.sku,v=>{values.sku=v;}),
   field('Verified variation ID','text',values.variationId||'',v=>{values.variationId=v;}),
   select('Product type',[['component','Component'],['assembly','Fixed assembly / bundle']],values.kind,v=>{values.kind=v;values.target='';void find();})),
   group(productInput,button('Search catalogue',find,busy),selectedLabel,activeLabel,
    button('Save mapping',()=>work(async()=>{await call('mapping',{mapping:values});mappingEditing=null;await refresh();return 'Mapping saved.';}),!overview?.connected||busy)),optionNote);
  const editor=details(mappingEditing?'Edit mapping':'Create mapping',form);
  editor.open=!!mappingEditing;
  editor.addEventListener('toggle',()=>{if(editor.open)void find();});
  content.append(group(field('Search mappings','search',q,v=>{q=v.toLowerCase();paint();})),matches,editor);
  const ebayListing=value=>{
   if(!/^[0-9]{6,20}$/.test(value))return el('span',value);
   return Object.assign(link(value,'https://www.ebay.co.uk/itm/'+value),{rel:'noopener noreferrer',target:'_blank'});
  };
  const edit=row=>{
   mappingEditing={...editable,listing:row.listing,sku:row.sku,target:row.target,kind:row.kind||'component',
    active:row.active!==false,revision:row.revision??0,variationId:row.variation_id??''};
   render();
  };
  function paint(){
   const entries=[...rows.map(row=>({...row,default:true})),...overrides];
   matches.replaceChildren(table(['Apparition product','eBay listing','eBay seller SKU','Apparition SKU','Units per sale','Status','Actions'],
    entries.filter(r=>[...Object.values(r),names[r.target]?.name,names[r.target]?.sku].join(' ').toLowerCase().includes(q)).map(r=>{
     const chosen=names[r.target]??{},mechanism=el('div');
     mechanism.append(el('p','Inventory ID '+r.target),el('p','Historical alias '+(r.alias||'None recorded')),
      el('p','Variation '+(r.variation_id||'Unverified')),el('p','Version '+(r.revision||'Catalogue')),
      ...(r.issue?[el('p',r.issue)]:[]));
     return [chosen.name||'Catalogue name unavailable',ebayListing(r.listing),r.sku,chosen.sku||'Unavailable',r.units||1,
      r.active===false?'Disabled':r.issue||'Mapped',group(button('Edit mapping',()=>edit(r),busy||!!r.issue),details('Mapping details',mechanism))];
    })));
  }
  choices();paint();
 }
 function financial(){
  content.append(group(button('Review historical refunds',()=>work(async()=>{
   const review=async (p_apply)=>{
    const token=await auth.accessToken({bounded:true});
    const response=await fetch(publicBackendConfig.url+'/rest/v1/rpc/nexus_refund_review',{method:'POST',headers:{Authorization:'Bearer '+token,apikey:publicBackendConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_apply}),signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Could not verify the refund records. Review again before retrying.');
    return response.json();
   };
   const rows=await review(false);
   if(!rows.length)return 'No eligible historical refund corrections.';
   const describe=list=>list.map(x=>x.reference+' · £'+(x.refundMinor/100).toFixed(2)).join(', ');
   if(!window.confirm('Record existing refunds locally? '+describe(rows)+'. No eBay payments or stock changes.'))return 'Cancelled.';
   const receipts=await review(true);return receipts.length?'Refund entries verified · '+describe(receipts):'No outstanding corrections.';
  }),busy)));

  content.append(group(field('From transaction date','date',financeFrom,v=>{financeFrom=v;}),field('Through transaction date','date',financeThrough,v=>{financeThrough=v;}),
   button('Read signed transactions and payouts',()=>work(async()=>{
    const end=Math.min(Date.now(),Date.parse(financeThrough+'T00:00:00Z')+86400000-1);
    const slices=historyWindows(financeFrom+'T00:00:00Z',new Date(end).toISOString());
    const transactions=new Map(),payouts=new Map();
    for(const [index,window] of slices.entries()){
     const result=await call('finances',window);
     result.transactions.forEach(row=>transactions.set(row.id,row));result.payouts.forEach(row=>payouts.set(row.id,row));
     finances={transactions:[...transactions.values()],payouts:[...payouts.values()],complete:index+1===slices.length};
     message((index+1)+' of '+slices.length+' date windows retrieved.');
    }
    return 'Signed financial evidence retrieved.';
   }),busy||!overview?.connected||!overview?.signing)));
  if(!finances){content.append(el('p',overview?.signing?'Choose transaction dates within the available five-year history.':'UK Finances signing and seller consent are required.'));return;}
  if(!finances.complete)content.append(el('p','Partial retrieval. The displayed evidence covers completed windows.'));
  content.append(table(['Transaction','Order','Class','Amount','Direction','Payout'],
   finances.transactions.map(t=>[t.id,t.ref||'—',t.type,money(t.amount),t.direction||'—',t.payout||'—'])),
   table(['Payout','Date','Amount','Status'],finances.payouts.map(p=>[p.id,day(p.at),money(p.amount),p.status])));
 }
 function sentinelStrip(result,checked){
  const line=el('div');line.className='sentinel-strip';
  const summary=el('strong',syncSummary(result));
  summary.setAttribute('role','status');
  line.append(summary,el('small','Last checked · '+stamp(checked)),button('Refresh status',()=>work(refresh),busy));
  return line;
 }
 function dispatchPanel(){
  const box=el('section');box.className='dispatch-review';
  const report=env==='production'&&overview?.connected?dispatchEvidence(overview.activity):[];
  const latest=report[0],setting=overview?.automation?.find(row=>row.operation==='Dispatch');
  const header=group(el('h3','Dispatch receipts'),button('Refresh receipts',()=>work(refresh),busy));
  const hint=el('p');hint.setAttribute('role','status');
  const active=setting?.enabled===true;
  const problem=active&&(Number(setting.failures)>0||setting.last_error);
  const label=env!=='production'?'Production only':!overview?.connected?'Seller disconnected':!setting?'Setting unavailable':
   !active?'Automation disabled':problem?'Check automation':'Automation enabled';
  hint.textContent=label+' · '+(!latest?.valid?'No reliable receipt in recent activity':(latest.fresh?'Latest check':'Older check')+' · '+stamp(latest.at));
  box.append(header,hint);
  if(latest?.valid){
   const line=el('strong',latest.text);
   line.className=latest.held||!latest.fresh||problem?'warn':'';
   box.append(line,el('p',latest.examined+' examined · '+latest.confirmed+' matched · '+latest.held+' held'));
   if(latest.held)box.append(el('p','Check the eBay order and tracking before taking any action. A held submission may already have reached eBay.','warn'));
  }
  box.append(el('p','A match means eBay returned the shipment details. It may have been recorded earlier. An empty check gives no proof of dispatch.'));
  if(report.length)box.append(details('Recent dispatch checks',table(['Checked','Examined','Matched','Held','Result'],report.map(r=>
   [stamp(r.at),r.valid?r.examined:'—',r.valid?r.confirmed:'—',r.valid?r.held:'—',r.text]))));
  const steps=el('ol');
  for(const text of ['Check the eBay order is still awaiting dispatch before packing.',
    'For tracked services, save the exact carrier and tracking number with the packed order. Only mark it dispatched after handover.',
    'Check Seller Hub after the next scheduled run. For untracked post, use eBay directly and leave tracking blank.'])steps.append(el('li',text));
  box.append(el('h3','Before the next shipment'),steps,link('Open Quartermaster','/admin/quartermaster/'));
  content.append(box);
 }

 function evidencePanel(){
  const {box}=controls(document);
  const panel=box('eBay checks','cp-wide relay-panel');
  if(env!=='production'||!overview?.connected){
   panel.append(el('p',env!=='production'?'Available for the production seller only.':'Connect or refresh to see the latest checks.'));
   return panel;
  }
  const {stock,finance,watch}=evidencePulse(overview),grid=el('div');
  grid.className='relay-grid';
  const tile=(record,label,title,detail)=>{
   const article=el('article');
   article.dataset.tone=record.clear?'good':record.valid?'hold':'unknown';
   article.append(el('h4',label),el('strong',record.valid?title:'Check unavailable'),
    el('small',record.valid?detail:'No complete receipt in recent activity.'),
    el('time',record.at?(record.fresh?'Checked · ':'Out of date · ')+stamp(record.at):'No recent receipt'));
   grid.append(article);return article;
  };
  const d=stock.data,f=finance.data,w=watch.data;
  const {review}=sentinelHealth(overview);
  const paused=outboundOff(review.find(j=>j.operation==='Listing stock'))&&
   !overview.activity?.some?.(a=>a?.action==='nexus-outbound'&&a.data?.operation==='Listing stock');
  const offers=paused&&!stock.at?el('article'):tile(stock,'Listing stock',stock.matched+' of '+d.examined+' offers match',
   d.held+' held · '+d.confirmed+' changes confirmed');
  if(paused&&!stock.at){
   offers.append(el('h4','Listing stock'),el('strong','Automatic updates off'),el('small','No scheduled quantity checks.'));
   grid.append(offers);
  }
  if(stock.reasons.length){
   const messages={unimported:'Awaiting order import',pending:'Waiting for confirmation',transport:'Provider unavailable',zero:'Zero stock held',batch:'Next batch',readback:'Recheck required'};
   offers.append(el('small',stock.reasons.map(([key,n])=>(messages[key]||'Review '+key)+' × '+n).join(' · ')));
  }
  if(stock.rows.length){
   const view=table(['Listing / SKU','Expected','eBay','Result'],stock.rows.map(r=>[
    String(r?.key||'Unknown').replace(':',' · '),r?.expected,r?.available,stock.invalid.has(r?.key)?'Check reading':r.available===r.expected?'Match':'Difference']));
   const list=details('Compare listing quantities',view);list.className='relay-details';panel.append(list);
  }
  const workbench=tile(watch,'Fulfilment',w.updated+' updated · '+w.held+' held',
   'Confirmed eBay dispatches update eligible orders here. Check holds before packing.');
  if(watch.issues?.length)workbench.append(button('Review fulfilment ('+watch.issues.length+')',()=>{caseFilter='fulfilment';caseQuery='';return go('Requires attention');},busy));
  else workbench.append(button('Compare recent orders',()=>focusOrder(''),busy));
  const funds=tile(finance,'Financial reconciliation',f.stopped?'Safety stop':f.applied+' applied · '+f.deferred+' deferred',
   f.examined+' examined · '+f.review+' for review');
  funds.append(button('Review financial evidence',()=>go('Finances'),busy));
  panel.insertBefore(grid,panel.querySelector('.relay-details'));
  const snapshot=overview;
  const checks=receiptStatus(snapshot.activity,review);
  const list=el('div');
  list.append(el('p','Based on the last 30 activity entries. A fulfilment check records order status work. It cannot prove that every sale was imported. A poll can succeed with no shipments or sales.'),
   table(['Job','Last observation','Result','Recent concerns','Checked'],checks.map(x=>[
    x.job,x.detail,x.note,x.seen?x.concerns+' of '+x.seen:'—',x.at?stamp(x.at):'—'])));
  const alerts=checks.filter(c=>c.note!=='Recent'&&c.note!=='Off').length;
  const recent=checks.filter(c=>c.note==='Recent').length;
  const trail=details('Automation receipts · '+(alerts?alerts+' to check':recent+' recent checks'),list);trail.className='relay-details';
  panel.append(trail);
  if(stock.rows.length){
   const pools=sharedPanel({el,button,link,details,table,overview:snapshot,reading:stock,
    current:()=>open&&!busy&&section==='Overview'&&env==='production'&&overview===snapshot,
    load:async()=>{
     const [{createArmouryRepository},{collectPages}]=await Promise.all([
      import('../ironclad/repository.mjs?build=operations108'),import('../ironclad/stock-read.mjs?build=grand1')]);
     const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(18000)]);
     const repo=createArmouryRepository({auth});
     return collectPages(page=>repo.read('inventory',page,signal),'component_id',signal);
    }});
   pools.className='relay-details';panel.append(pools);
  }
  return panel;
 }
 function focusOrder(ref){
  // Clear selections before replacing the view. A review never selects or imports.
  if(busy||env!=='production'||!overview?.connected)return;
  selected.clear();search=ref||'';filter=ref?'all':'concerns';ordersLoaded=false;rows=[];
  const today=new Date();from=day(new Date(today-14*86400000).toISOString());through=day(today.toISOString());
  return go('Add new orders');
 }
 function reviewOrder(row){
  const groupName=orderConcern(row);
  if(!groupName)return row.local?'Already recorded':importIssues(row).join(' · ')||'Eligible for active fulfilment';
  const wrap=el('div');wrap.className='relay-warning';
  const text=groupName==='history'?'Historical sale · check stock before import':
    groupName==='shipped'?'Fulfilled on eBay · do not dispatch again':'Check payment and fulfilment before packing';
  wrap.append(el('strong',text));
  if(!row.local&&importIssues(row).length)wrap.append(el('small',importIssues(row).join(' · ')));
  if(row.local?.id)wrap.append(button('Review local record',()=>{
   selectedLocal.clear();local=[];localTotal=0;localNext=null;localOffset=0;
   Object.assign(localFilter,{q:row.local.external_reference||row.ref,from:'',through:'',status:'all'});
   return go('Sync existing orders');
  },busy));
  return wrap;
 }
 function cases(){
  const all=overview?.issues;
  if(!Array.isArray(all)||!overview?.connected){
   content.append(el('p','Exception details unavailable.'),button('Reload exceptions',()=>work(refresh),busy));return;
  }
  const types=[['all','All'],['fulfilment','Fulfilment'],['financial','Financial'],['mapping','Product mappings'],['other','Other']];
  const matches=i=>caseFilter==='all'||(caseFilter==='other'?!types.slice(1,-1).some(([key])=>key===i.kind):caseFilter===i.kind);
  const filtered=all.filter(matches).filter(i=>[i.ref,i.detail].join(' ').toLowerCase().includes(caseQuery.trim().toLowerCase()));
  content.append(group(select('Exception type',types,caseFilter,value=>{caseFilter=value;render();}),
   field('Find an exception','search',caseQuery,value=>{caseQuery=value;}),
   button('Search exceptions',()=>render(),busy),
   button('Clear filters',()=>{caseQuery='';caseFilter='all';render();},busy),
   button('Reload exceptions',()=>work(refresh),busy)));
  content.append(el('p',filtered.length+' shown · '+all.length+' loaded · '+(overview.issueCount??'Unknown')+' open'));
  if(filtered.length)attention(content,filtered);
  else content.append(el('p',all.length?'No loaded exceptions match these filters.':overview.issueCount===0?'No open exceptions.':'No exception details available.'));
 }

 function dashboard(){
  const {node,box,icon,card,period}=controls(document),o=overview;
  const board=node('div',null,'cp-board cp-market'),cards=node('div',null,'cp-wide cp-grid'),health=box('Marketplace health','cp-wide');
  const auto=Array.isArray(o?.automation)?o.automation.filter(Boolean):[],retrieval=auto.find(r=>r.operation==='Order retrieval');
  const route=(label,target)=>button(label,()=>go(target),busy);
  const scan=privacyScreening(o?.privacyScreening);
  for(const [title,n,key,target,tone] of [
   ['New eligible orders',ordersLoaded&&o?.connected&&o.manualImportReady?rows.filter(eligible).length:null,'package','Add new orders'],
   ['Orders requiring attention',o?.connected&&o.sync?.last_success?o.issueCount:null,'alert','Requires attention',o?.issueCount>0?'amber':''],
   ['Pending dispatch notifications',o?.notifications?.length,'truck','Dispatch'],
   env==='production'?['Financial reconciliation','Review balances','layers','Reconciliation']:['Order synchronisation','View orders','layers','Sync existing orders'],
   ['Imports enabled',auto.length?sentinelHealth(o).review.filter(r=>!outboundJob(r.operation)&&r.row?.enabled===true).length+' of 4':null,'pulse','Settings'],
   ...(env==='production'?[['Privacy screening',scan?.label??'Check status','alert','Privacy',
    !scan||scan.stale||scan.partial||scan.activeGaps||scan.flagged?'amber':'']]:[])
  ]){
   const item=card(title,n,key,tone,'button');item.type='button';item.disabled=busy;bind(item,'click',()=>go(target));cards.append(item)
  }
  const systems=node('div',null,'cp-grid sentinel-jobs');
  const result=sentinelHealth(o);
  const warnings=upstreamWarnings(o);
  if(warnings.length){
   const warning=el('div');warning.className='receipt-expired';warning.dataset.upstreamCheck='';
   warning.append(el('strong','Check source data before relying on these jobs'));
   const list=el('ul');
   for(const {source,target,reason} of warnings)list.append(el('li',target+' depends on '+source+' · '+reason));
   warning.append(list,el('small','This check does not change schedules or retry any job.'));health.append(warning);
  }
  if(env==='production'&&!busy){
   const line=el('div'),description=el('p'),action=button('',()=>{
    const current=reviewPriorities(o,overviewAt);
    // When a suspended tab resumes, an old label must not take staff to a different workspace.
    if(current.target!==line.dataset.target){update(current);return}
    go(current.target);
   });
   line.dataset.reviewPriority='';line.className='cp-row';
   description.setAttribute('role','status');line.append(description,action);health.prepend(line);
   const update=(state=reviewPriorities(o,overviewAt))=>{
    line.dataset.target=state.target;action.textContent=state.title;
    description.textContent=state.detail;
   };
   update();
   if(o&&overviewAt){
    const tick=()=>{
     if(!open||section!=='Overview'||overview!==o||!line.isConnected)return;
     const remaining=Date.parse(overviewAt)+300000-Date.now();
     if(remaining<=0){update();board.dataset.expired='true';line.classList.add('receipt-expired');return}
     const next=reviewPriorities(o,overviewAt);
     if(next.target!==line.dataset.target||next.detail!==description.textContent)update(next);
     expire=setTimeout(tick,Math.min(15000,remaining));expire?.unref?.();
    };
    expire=setTimeout(tick,Math.max(0,Math.min(15000,Date.parse(overviewAt)+300000-Date.now())));expire?.unref?.();
   }
  }else if(o&&overviewAt&&!busy){
   expire=setTimeout(()=>{
    if(open&&section==='Overview'&&overview===o&&health.isConnected){
     const old=el('p','This overview is over five minutes old. Refresh status before relying on the figures below.');
     old.className='receipt-expired';old.setAttribute('role','status');health.prepend(old);board.dataset.expired='true';
    }
   },Math.max(0,300000-(Date.now()-Date.parse(overviewAt))));expire?.unref?.();
  }
  health.append(sentinelStrip(result,overviewAt));
  for(const item of result.review){
   const {row,operation,title,detail,tone,failures}=item,tile=box();
   tile.classList.add(tone);tile.dataset.operation=operation;
   tile.append(node('strong',operation),node('span',title,'cp-badge'),node('small',detail));
   if(failures)tile.append(node('small','Consecutive failures · '+failures));
   if(row)tile.append(node('small','Last success · '+stamp(row.last_success)),
     node('small','Next due · '+(row.enabled?stamp(row.next_due):'Disabled')));
   systems.append(tile);
  }
  if(Array.isArray(o?.mappings))health.append(node('small','Product mappings · '+o.mappings.filter(m=>m.active===true).length+' active overrides'));
  health.append(systems);
  function panel(title,target,cls){
   const pane=box('',cls),head=node('div',null,'cp-row');
   head.append(node('h3',title),route('View all ↗',target));pane.append(head);return pane
  }
  const issues=panel('Requires attention','Requires attention','cp-issues'),audit=panel('Recent Marketplace activity','Activity','cp-audit'),evidence=panel('Financial evidence','Finances','cp-evidence');
  if(Array.isArray(o?.issues)&&o.issues.length)attention(issues,o.issues.slice(0,3));
  else issues.append(node('small',o?.connected&&o.sync?.last_success&&o.issueCount===0?'No unresolved exceptions.':'Exception details unavailable.'));
  const preview=node('div'),filter=period(range=>{
   const history=(o?.activity??[]).filter(r=>{
    if(!Number.isFinite(Date.parse(r.at)))return false;
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(r.at));
    return date>=range.from&&date<=range.to
   }).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,6);
   preview.replaceChildren(history.length?table(['When','Action','Details'],history.map(r=>{
    const action=node('span',String(r.action).replace(/[-_]/g,' '));action.title=r.action;
    const details=Object.entries(r.data??{}).filter(([,v])=>typeof v!=='object').map(([k,v])=>k+' '+v).join(' · ');
    return [stamp(r.at),action,details||'—']
   })):node('small',o?.activity?'No matching events in the recent feed.':'Activity unavailable.'))
  });
  audit.append(node('small','Filter recent activity only'),filter,preview);
  if(finances){
   evidence.append(node('small',(finances.complete?'Retrieved transactions':'Partial retrieval')+' · Reconciliation tracked separately'));
   evidence.append(table(['Transaction','Class','Amount','Direction'],finances.transactions.slice(0,4).map(t=>[t.id,t.type,money(t.amount),t.direction||'—'])))
  }else evidence.append(node('small','No signed transactions loaded in this session. Open Finances to retrieve evidence.'));
  const quick=box('Quick actions','cp-quick');
  for(const [name,target,key] of [['Add new orders','Add new orders','plus'],['Sync existing orders','Sync existing orders','pulse'],['Review mappings','Product mappings','layers'],['Open finances','Finances','file'],['Open dispatch','Dispatch','truck'],['Settings','Settings','arrow']]){
   const a=route(name,target);a.prepend(icon(key));quick.append(a)
  }
  const sync=button('Sync now',()=>work(()=>loadOrders(true)),busy||!o?.connected);
  sync.prepend(icon('pulse'));quick.append(sync);
  const strip=box('','cp-wide cp-grid');
  for(const [title,v] of [['Seller',o?.seller],['Marketplace','EBAY_GB · '+env],['Last successful retrieval',stamp(o?.sync?.last_success)],['Next scheduled retrieval',!retrieval?'Unavailable':retrieval.enabled?stamp(retrieval.next_due):'Disabled'],['Financial signing',o?.signing?'Configured':'Unavailable']]){
   const cell=node('div');cell.append(node('small',title),node('strong',v||'Unavailable'));strip.append(cell)
  }
  quick.append(route('Order recovery','Recovery'),route('Reconcile fees','Reconciliation'));
  quick.append(link('Review acquisition gaps','/admin/ironclad/?view=review'));
  board.append(cards,health,evidencePanel(),issues,audit,quick,evidence,strip);content.append(board)
 }
 function attention(target=content,issues=overview?.issues??[]){
  if(!issues.length){
   content.append(el('p',overview?.connected?'No unresolved exceptions are recorded for this seller.':'Provider exceptions will appear after connection and retrieval.'));return;
  }
  const localLink=issue=>link('Open local order','/admin/orders/?id='+encodeURIComponent(issue.issue_key.split(':')[1]||''));
  target.append(table(['Reference','Issue','Status','Resolution'],issues.map(issue=>{
   const type=issue.kind,allocation=/matched|allocat|stock/i.test(issue.detail);
   const actions=group();
   if(type==='fulfilment'){
    actions.append(button(issue.ref?'Compare eBay order':'Check recent orders',()=>focusOrder(issue.ref),busy||env!=='production'||!overview?.connected));
   }else if(type==='mapping'&&!allocation){
    actions.append(button('Resolve mapping',async()=>{
     const [listing,sku]=issue.detail.split(' · ');mappingEditing={listing,sku:sku==='No seller SKU'?'':sku,target:'',kind:'component',active:true,revision:0,variationId:''};
     await go('Product mappings');
    },busy));
   }else if(allocation)actions.append(link('Review inventory and measurements','/admin/ironclad/'));
   else if(type==='financial'||type==='local-order'){
    actions.append(localLink(issue));
    if(type==='financial')actions.append(button('Review synchronisation',()=>go('Sync existing orders'),busy));
   }else actions.append(button(type==='provider'?'Retry order retrieval':'Review provider order',()=>go('Add new orders'),busy));
   if(type!=='fulfilment')actions.append(button('Dismiss with reason',()=>{
    let reason='';
    dialog('Dismiss exception',[field('Reason','text','',v=>{reason=v;})],pane=>[button('Back',()=>pane.close()),button('Dismiss',()=>{
     if(reason.trim().length<5){pane.querySelector('[role="alert"]').textContent='Enter a reason of at least five characters.';pane.querySelector('input').focus();return;}
     pane.close();void work(async()=>{await call('dismiss',{key:issue.issue_key,reason:reason.trim()});await refresh();return 'Exception dismissed.';});
    })]);
   },busy));
   return [issue.ref||'Seller connection',issue.detail,type==='fulfilment'?'Check before packing':type==='financial'?'Financial review':type==='provider'?'Retrieval blocked':'Review required',actions];
  })));
 }
 function screeningPanel(){
  const s=privacyScreening(overview?.privacyScreening);
  const panel=el('div');panel.dataset.privacyScreening='';
  panel.append(el('h3','Automatic screening'));
  const refreshScan=button('Refresh screening',async()=>{
   await work(refresh);
   if(open&&section==='Privacy')content.querySelector('[data-screen-refresh]')?.focus();
  },busy);refreshScan.dataset.screenRefresh='';
  const state=el('p');state.setAttribute('role','status');
  panel.append(state,group(refreshScan));content.append(panel);
  if(!s){state.textContent=busy?'Checking screening status…':'Screening unavailable. Refresh before reviewing cases.';return}
  const asNumber=n=>n.toLocaleString('en-GB');
  const warning=()=>{
   state.textContent='Screening needs attention. Last scan '+stamp(new Date(s.at).toISOString())+' London time. Refresh before relying on these counts.';
   state.className='relay-warning';
  };
  if(s.stale||s.partial)warning();
  else{
   state.textContent='Every 5 minutes · Last scan '+stamp(new Date(s.at).toISOString())+' London time · '+asNumber(s.pending)+' open notices';
   expire=setTimeout(()=>{
    if(!open||!panel.isConnected)return;
    warning();
    const info=content.querySelector('[data-review-freshness]');
    if(info)info.textContent='Screening expired. Refresh screening and cases to compare current data.';
    for(const button of content.querySelectorAll('[data-test-confirm]'))button.disabled=true;
    for(const entry of content.querySelectorAll('[data-receipt-status]'))entry.textContent='Refresh screening';
   },Math.max(0,720000-(Date.now()-s.at)));expire?.unref?.();
  }
  const counts=el('div');counts.className='relay-grid';
  for(const [name,count,detail,hold] of [
   ['Order evidence',s.matches,'Check these cases first',s.matches],
   ['Incomplete notice',s.incomplete,'Check identity or status',s.incomplete],
   ['Monitoring',s.watching,'Rechecked for new buyer links',false]
  ]){
   const card=el('article');card.dataset.tone=hold?'hold':'unknown';
   card.append(el('h4',name),el('strong',asNumber(count)),el('small',detail));counts.append(card);
  }
  panel.append(counts);
  if(s.activeGaps||s.archivedGaps){
   const gaps=el('p','Orders with incomplete buyer links · '+asNumber(s.activeGaps)+' active · '+asNumber(s.archivedGaps)+' archived. A match could be missed.');
   gaps.className='relay-warning';panel.append(gaps);
  }
  if(s.flagged){
   panel.append(el('h4','Priority notices'),el('p','Showing '+s.attention.length+' of '+asNumber(s.flagged)+' flagged at the last scan. Order evidence comes first, including older notices.'));
   if(s.attention.length){
    const slot=el('div'),note=el('p');note.setAttribute('role','status');
    const list=filter=>{
     const rows=s.attention.filter(r=>filter==='all'||r.reason===filter);
     note.textContent=rows.length+' of '+s.attention.length+' loaded priority notices';
     slot.replaceChildren(rows.length?table(['Received','Case reference','Reason'],rows.map(r=>[
      stamp(r.arrivedAt),r.caseRef,r.reason==='order'?'Order evidence':'Incomplete notice'])):el('p','No loaded priority notices in this category.'));
    };
    panel.append(group(select('Filter priority notices',[['all','All priorities'],['order','Order evidence'],['identity','Incomplete notices']],'all',list)),note,slot);
    list('all');
   }
  }
  panel.append(el('p',asNumber(s.scans24h)+' checks in 24 hours · '+asNumber(s.changed)+' new or updated audit entries on the last scan. Flags stay visible until review. Screening never closes cases or changes orders.'));
 }
 function privacyCases(){
  if(env!=='production'){content.append(el('p','Account-deletion cases are available in Production.'));return;}
  screeningPanel();
  const loadCases=async()=>{
   privacyRows=null;privacyTriage=null;privacyAt=null;resolutionCoverage=null;render();
   const result=await call('privacyCases');
   if(!open||env!=='production')return '';
   privacyQueueSummary(result?.triage,result?.rows);
   privacyRows=result.rows;privacyTriage=result.triage??null;privacyAt=new Date().toISOString();
   return 'Privacy cases refreshed.';
  };
  // Keep both samples together on a combined refresh. In particular, never
  // offer an old row with fresh screening if the second request fails.
  const both=button('Refresh screening and cases',async()=>{
   if(!open||busy||section!=='Privacy'||env!=='production'||!both.isConnected)return;
   await work(async()=>{
    privacyRows=null;privacyTriage=null;privacyAt=null;resolutionCoverage=null;
    overview=null;overviewAt=null;render();
    const snapshot=await call('overview');
    if(!open||env!=='production'||section!=='Privacy')return '';
    overview=snapshot;overviewAt=new Date().toISOString();
    const scan=privacyScreening(snapshot?.privacyScreening);
    if(!scan)return 'Screening unavailable. No cases loaded.';
    await loadCases();
    if(!open||env!=='production'||section!=='Privacy')return '';
    const last=privacyScreening(snapshot?.privacyScreening);
    return !last||last.stale||last.partial||last.activeGaps?'Cases loaded. Screening needs attention before any confirmation.':'Screening and recent cases refreshed. No decisions made.';
   });
   if(open&&section==='Privacy'&&env==='production')content.querySelector('[data-review-refresh]')?.focus();
  },busy);
  both.dataset.reviewRefresh='';
  content.append(el('h3','Manual review'),
   group(button('Check the full queue and order gaps',()=>go('Recovery'),busy)),
   group(both,button('Refresh privacy cases',()=>work(loadCases),busy),link('Open the privacy review procedure','https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-phase-a/docs/operations/marketplace116b/PHASE-A.md#private-cases-and-erasure')));
  if(!privacyRows){
   content.append(el('p','Refresh to load current totals and the most recent notices. No cases will be changed.'));
  }else{
   const q=privacyQueueSummary(privacyTriage,privacyRows,Date.parse(privacyAt));
   const display=n=>whole(n)?n.toLocaleString('en-GB'):'Unavailable';
   const cards=el('div');cards.className='relay-grid';
   for(const [title,value,detail,flag] of [
    ['Open notices',display(q.pending),'Includes automatically monitored notices',false],
    ['Current order evidence',display(q.evidence),'Recorded or linked at refresh',q.evidence],
    ['Oldest open notice',q.days===null?(q.pending===0?'None':'Unavailable'):q.days+' '+(q.days===1?'day':'days'),q.days===null?'No confirmed start date':stamp(privacyTriage.oldest),q.days]
   ]){
    const card=el('article');card.dataset.tone=flag?'hold':'unknown';
    card.append(el('h4',title),el('strong',value),el('small',detail));cards.append(card);
   }
   content.append(cards,el('p','Checked '+stamp(privacyAt)+' London time. No recorded order link does not rule out a match. Keep the case open until the evidence has been reviewed.'));
   if(privacyTriage)content.append(table(['Limited identifiers','Unlinked with incomplete coverage','Legacy orders without account evidence'],
    [[display(q.limited),display(q.incomplete),display(privacyTriage.legacyOrdersWithoutAccountEvidence)]]));
  }
  content.append(el('h3','Seller identity coverage'),
   el('p','Read-only comparison of saved eBay orders against the connected seller account. No privacy cases are closed and no order or financial records are changed.'),
   group(button('Verify seller identity coverage',()=>work(async()=>{
    resolutionCoverage=null;render();
    const result=resolutionCoverageView(await call('privacyIdentityCoverage'));
    resolutionCoverage={...result,observedAt:new Date().toISOString()};
    return 'Seller identity coverage report received. Review the evidence before any disposition.';
   }),busy),button('Verify stable buyer identifiers',()=>work(async()=>{
    resolutionCoverage=null;render();
    const result=resolutionCoverageView(await call('privacyStableIdentityCoverage'));
    if(!result.stableEvidence)throw Error('The temporary stable identifier check is not yet available.');
    resolutionCoverage={...result,observedAt:new Date().toISOString()};
    return 'Stable identifier evidence report received. Review the separate provider status and counts.';
   }),busy),button('Save verified stable identity links',()=>{
    if(!window.confirm('Save freshly verified pseudonymous EIAS links for the complete eligible order scope? Existing links are preserved. No privacy case will be closed and no automation activated.'))return;
    return work(async()=>{
     resolutionCoverage=null;render();
     const result=resolutionCoverageView(await call('privacyCaptureStableIdentity'));
     if(!result.captureEvidence)throw Error('The verified linkage capture is not yet available.');
     resolutionCoverage={...result,observedAt:new Date().toISOString()};
     return result.captureEvidence.status==='captured'?'Verified stable links saved. Privacy cases remain open.':'Matching notification detected; no links written. Review required.';
    });
   },busy)));
  content.append(el('p','The stable identifier check uses the temporary eBay Trading read for already verified orders only. It may be unavailable under existing seller permissions; no permission expansion is attempted.'));
  if(resolutionCoverage){
   const {counts:c,namespaces:n,privacy:p,snapshotStable,observedAt}=resolutionCoverage;
   content.append(el('p','Observed '+stamp(observedAt)+(snapshotStable?' — saved order inventory unchanged during this read.':' — saved inventory changed during this read; repeat before relying on the report.')),
    table(['Evidence','Count'],[
     ['Saved eBay orders',c.orders],['Exact provider matches',c.exact],['Unavailable provider records',c.unavailable],
     ['Ambiguous references',c.ambiguous],['Invalid references',c.invalidReference],['Matched orders without typed identity',c.withoutIdentity],
     ['Stored identity agrees',c.storedAgreement],['Matched orders without saved keys',c.missingStoredKeys],
     ['Orders with additional observed keys',c.newKeys],['Orders with stored keys not observed',c.storedKeysNotObserved],
     ['Provider user ID present',n.id],['Provider username present',n.username],['Provider legacy token present',n.eias],
     ['Pending notifications',p.pending],['Matching observed identifiers',p.observedMatches],['Recorded matching notifications',p.recordedMatches]
    ]),
    el('p','Order evidence only: other data stores, notification provenance and retention policy still need verification. Zero matches is not a closure decision.'));
   if(resolutionCoverage.stableEvidence){
    const v=resolutionCoverage.stableEvidence;
    const labels={'not-attempted':'No eligible records',observed:'Provider response verified','permission-denied':'Existing consent did not permit this read','rate-limited':'Provider rate limited this read',unavailable:'Provider read unavailable',unverified:'Provider response could not be verified',retired:'Temporary provider operation retired'};
    content.append(el('h3','Stable identifier evidence'),el('p',labels[v.status]),
     table(['Evidence','Count'],[['Eligible exact orders',v.eligible],['Exact Trading matches',v.exact],['Username agreement',v.usernameAgreement],['Seller mismatches',v.sellerMismatch],['Identity mismatches',v.identityMismatch],['Stable EIAS tokens observed',v.stableObserved],['Unavailable records',v.unavailable],['Matching notifications using stable tokens',v.matchingNotifications],['Pending at stable comparison',v.pendingAtComparison]]),
     el('p','This separate evidence read does not close notifications, change identity links or activate automations. A denied, unavailable or incomplete result is not a zero-match assurance.'));
   }
   if(resolutionCoverage.captureEvidence){
    const v=resolutionCoverage.captureEvidence;
    content.append(el('h3','Verified stable linkage receipt'),el('p',v.status==='captured'?'Fresh provider-backed linkage saved; existing links preserved.':'Privacy match held; no links saved.'),
     table(['Evidence','Count'],[['Eligible orders',v.eligible],['New stable links',v.inserted],['Matching notifications',v.matchingNotifications]]),
     el('p','Snapshot stability refers to the read before capture. Case disposition and activation remain held.'));
   }
   const report=el('textarea');report.readOnly=true;report.rows=8;report.setAttribute('aria-label','Aggregate coverage report to copy');report.value=JSON.stringify(resolutionCoverage,null,2);
   content.append(el('p','Copy this aggregate report for engineering review (no order references, buyer identities or hashes).'),report);
  }
  if(!privacyRows)return;
  content.append(el('h3','Recent notices'),el('p','A zero count does not identify an eBay test. Only use the provider test procedure for a test you sent and independently verified.'));
  if(!privacyRows.length){content.append(el('p','No recent notices were returned. Check the queue totals above.'));return;}
  const at=Date.parse(privacyAt),review=reviewNotices(overview,privacyRows,at),stats=review.summary;
  const excluded=stats.unpaired===null?'Screening unavailable.':stats.unpaired+' loaded priority notices could not be paired with a unique recent receipt.';
  const audit=el('div');audit.dataset.reviewSummary='';
  audit.append(el('h4','Compare recent notices with screening'),
   el('p',stats.paired+' priority references matched by receipt time. '+excluded),
   el('p',stats.evidence+' with order evidence · '+stats.identity+' incomplete · '+stats.conflict+' reference checks · '+stats.waiting+' awaiting checks.'));
  const caution=el('p',stats.stale?'Recent sample expired. Refresh privacy cases.':'These counts describe the loaded rows only. No review decision has been made.');
  const screenState=privacyScreening(overview?.privacyScreening);
  if(!stats.stale&&(!screenState||screenState.partial||screenState.stale||screenState.activeGaps)){
   caution.textContent='Screening needs attention. Refresh screening and cases before using this comparison.';
  }
  caution.dataset.reviewFreshness='';
  if(Number.isFinite(at))audit.append(el('p','Recent cases loaded at '+stamp(privacyAt)+' London time. Only loaded rows are compared.'));
  caution.setAttribute('role','status');audit.append(caution);content.append(audit);
  if(!stats.stale){
   caseExpiry=setTimeout(()=>{
    if(!open||!audit.isConnected)return;
    caution.textContent='Recent sample expired. Refresh privacy cases.';
    for(const control of content.querySelectorAll('[data-test-confirm]'))control.disabled=true;
   },Math.max(0,720000-(Date.now()-at)));caseExpiry?.unref?.();
  }
  const types=['evidence','identity','conflict','waiting'];
  const byReview=types.includes(privacyFilter);
  const sample=privacySample(privacyRows,byReview?'all':privacyFilter).filter(r=>!byReview||review.links.get(r).type===privacyFilter);
  if(privacyFilter==='all'||byReview){
   // A flagged buyer link can have arrived after the original notice was stored.
   const rank={evidence:0,conflict:1,identity:2,waiting:3,other:4};
   sample.sort((a,b)=>rank[review.links.get(a).type]-rank[review.links.get(b).type]);
  }

  const shown=sample.filter(r=>ageFilter==='all'||noticeAge(r,at)===ageFilter);
  const age=select('Age at refresh',noticeBands(sample,at),ageFilter,v=>{
   ageFilter=v;render();content.querySelector('[aria-label="Age at refresh"]')?.focus();
  });
  const reset=button('Clear filters',()=>{privacyFilter=ageFilter='all';render();content.querySelector('[aria-label="Filter recent notices"]')?.focus()},busy);
  const note=el('p','The recent sample is separate from the automatic scan. New arrivals wait for the next five-minute check.');
  const summary=el('p','Showing '+shown.length+' of '+privacyRows.length+' recent notices. Order evidence and reference conflicts appear first in the full list.');
  summary.setAttribute('role','status');
  const selector=select('Filter recent notices',[['all','All recent notices'],['evidence','Order evidence, including later links'],['conflict','Reference checks'],['identity','Incomplete evidence'],['waiting','Awaiting checks'],['linked','Pending with recorded matches'],['unlinked','Pending with no recorded match'],['unknown','Pending without a match count'],['test','Provider tests'],['other','Other outcomes']],privacyFilter,v=>{
   privacyFilter=v;render();content.querySelector('[aria-label="Filter recent notices"]')?.focus();
  });
  content.append(group(selector,age,reset),summary,note);
  if(!shown.length){content.append(el('p','No recent notices match this filter.'));return;}
  content.append(table(['Received','Case','Status','Recorded order matches','Action'],shown.map(row=>{
   const allowed=()=>open&&env==='production'&&section==='Privacy'&&privacyRows?.includes(row)&&reviewNotices(overview,privacyRows,Date.parse(privacyAt)).links.get(row)?.eligible===true;
   const decision=review.links.get(row);
   const action=allowed()?details('Verified test only',button('Close confirmed provider test',()=>{
    if(!allowed()){message('Refresh screening before confirming a provider test.');return}
    let confirmed=false,reference='';
    const label='I matched this case to the test sent from eBay';
    const acknowledgement=el('label');acknowledgement.className='privacy-test-check';
    acknowledgement.append(checkbox(label,false,v=>{confirmed=v;}),el('span',label));
    dialog('Confirm the eBay test notification',[
     el('p','Match the receipt time to the test you sent through eBay. An unmatched case can be genuine.'),
     field('Internal privacy reference','text','',v=>{reference=v.trim();}),
     acknowledgement
    ],pane=>[button('Cancel',()=>pane.close()),button('Confirm test',()=>{
     if(!allowed()){
      const warning=pane.querySelector('[role="alert"]');warning.textContent='Screening has changed or expired. Cancel and refresh before confirming a test.';
      warning.tabIndex=-1;warning.focus();
      return;
     }
     if(!confirmed||!/^PRIV-[A-Z0-9]{4,60}$/.test(reference)){pane.querySelector('[role="alert"]').textContent='Enter a valid PRIV reference and confirm the evidence first.';pane.querySelector('input').focus();return;}
     pane.close();
     void work(async()=>{
      if(!allowed())throw Error('Refresh screening before confirming a provider test.');
      await call('privacyCloseTest',{caseId:row.caseId,reference,confirmed:true});
      await refresh();await loadCases();settingsState=null;return 'Confirmed provider test closed.';
     });
    })]);
   },busy)):el('span',decision.hint||({linked:'Review the linked orders first',unlinked:'Check identity coverage',unknown:'Verify the match count',test:'Provider test recorded',other:'Check the recorded outcome'})[privacyRowGroup(row)]);
   if(action.querySelector?.('button'))action.querySelector('button').dataset.testConfirm='';
   const label=el('span',decision.label);
   if(row.outcome==='pending_review'&&!row.matched_count&&!['evidence','conflict'].includes(decision.type))label.dataset.receiptStatus='';
   return [stamp(row.arrived_at),row.caseId.slice(0,16),label,whole(row.matched_count)?row.matched_count:'Unavailable',action];
  })));
 }
 function settings(){
  const controls=group(select('Environment',[['production','Production'],['sandbox','Sandbox']],env,v=>{
   if(busy){render();return;}
   caseFilter='all';caseQuery='';search='';filter='all';importBatch=[];importReceipts=[];
   Object.assign(localFilter,{q:'',from:'',through:'',status:'all'});appliedSyncFilters={...localFilter};
   env=v;window.sessionStorage.setItem('marketplace116-env',v);overview=null;privacyRows=null;privacyTriage=null;privacyAt=null;ageFilter='all';privacyFilter='all';resolutionCoverage=null;settingsState=null;settingsUnavailable=false;rows=[];ordersLoaded=false;local=[];localOffset=0;localTotal=0;localNext=null;syncReceipt=null;syncRun=null;finances=null;
   selected.clear();selectedLocal.clear();settingResults.clear();void work(refresh);
  }),button('Connect or reauthorise eBay',()=>work(async()=>{const {url}=await call('connect');window.location.assign(url);}),busy||!settingsState?.configured));
  const connectionMessage=!settingsState
   ?settingsUnavailable?'Marketplace connection and automation settings could not be loaded.':'Loading Marketplace settings…'
   :settingsState.configured
    ?settingsState.connected?'Seller consent expires '+day(settingsState.expiresAt):'Seller consent is required.'
    :env==='production'&&!settingsState.privacyTestVerified?'Confirm the signed eBay test under Privacy before connecting.'
    :!settingsState.privacyRuntimeConfigured?'The eBay deletion callback configuration is unavailable.'
    :'Production OAuth application, seller or RuName configuration is unavailable.';
  content.append(controls,el('p',connectionMessage));
  if(!settingsState){if(settingsUnavailable)content.append(button('Retry Marketplace settings',()=>work(refreshSettings),busy));return;}
  if(env==='production'){
   content.append(group(button('Authorise eBay updates',()=>work(async()=>{
     if(!window.confirm('Request eBay permission to update listing quantities and submit tracked dispatches? Each automation still needs its own switch.'))return;
     const {url}=await call('connect',{outbound:true});window.location.assign(url);
    }),busy||!settingsState.configured),button('Review privacy cases',()=>go('Privacy')),
    button('Verify UK seller connection',()=>work(async()=>{
     const r=await call('verifyConnection');
     return 'Verified UK seller '+r.seller+'.';
    }),busy||!settingsState?.connected)));
  }
  const names={'Dispatch':'Dispatch synchronisation','Listing stock':'Listing stock synchronisation'};
  const monitoring=sentinelHealth(settingsState);
  content.append(sentinelStrip(monitoring,settingsAt));
  const cards=el('div');cards.className='market-automation';
  for(const row of settingsState.automation){
   const card=el('article'),title=names[row.operation]??row.operation;
   const previous=settingResults.get(row.operation);
   const pending=previous?.kind==='saving',disabled=busy||pending||env!=='production';
   const interval=select('Minutes for '+row.operation,[[5,'5 min'],[10,'10 min'],[15,'15 min'],[30,'30 min'],[60,'60 min']],
    pending?previous.minutes:row.minutes,v=>saveSetting(row,{minutes:Number(v)}));
   interval.querySelector('select').disabled=disabled;
   const external=['Dispatch','Listing stock'].includes(row.operation);
   const toggle=checkbox('Enable '+row.operation,pending?previous.enabled:row.enabled,v=>{if(v&&external){
    const question=row.operation==='Dispatch'?'Send confirmed tracked shipments to eBay automatically?':'Update eBay quantities from shared stock without reservations? A pair counts as two units. Simultaneous sales can oversell.';
    if(!window.confirm(question)){render();return;}void saveSetting(row,{enabled:true,providerWrite:true});return;
   }if(v&&row.canAuthorize&&!row.canEnable){if(!window.confirm('Enable '+row.operation+' automatically? This grants only the tested local operation; eBay listing and dispatch write permissions are unchanged.')){render();return;}void saveSetting(row,{enabled:true,authorize:true});return;}void saveSetting(row,{enabled:v});},disabled||!row.canEnable&&!row.canAuthorize&&!row.enabled);
   const toggleLabel=el('label',row.enabled?'Enabled':'Disabled');toggleLabel.prepend(toggle);
   const state=el('p',row.canEnable?row.enabled?'Scheduled':'Disabled':row.canAuthorize?external?'Authorise eBay updates, then enable':'Ready — enable to authorise once':row.authorizationReason||'Awaiting provider capability');
   const info=monitoring.review.find(item=>item.operation===row.operation);
   if(info){
    card.dataset.health=info.tone;
    if(row.enabled||info.tone==='amber')state.textContent=info.title+' · '+info.detail;
    if(info.failures)state.append(' · Consecutive failures '+info.failures);
   }
   state.className='market-automation-state';
   const feedback=el('p',previous?.message??'');feedback.setAttribute('role','status');
   card.append(el('h3',title),state,group(toggleLabel,interval),
    el('p','Last success · '+stamp(row.last_success)),
    el('p','Next run · '+(row.enabled?stamp(row.next_due):'Disabled')),feedback);
   if(row.last_error&&row.last_error!==info?.detail)card.append(el('p',row.last_error));
   cards.append(card);
  }
  content.append(cards);
 }
 async function saveSetting(row,change){
  if(env!=='production'||settingResults.get(row.operation)?.kind==='saving')return;
  const previous=settingsState,setting={operation:row.operation,enabled:row.enabled,minutes:row.minutes,revision:row.revision,...(row.enabled&&['Listing stock','Dispatch'].includes(row.operation)?{providerWrite:true}:{}),...change};
  settingResults.set(row.operation,{...setting,kind:'saving',message:'Saving…'});render();
  try{
   const result=await call('settings',{setting});
   const actual=await call('settingsStatus');
   const saved=actual.automation.find(item=>item.operation===row.operation);
   if(env!=='production'||!open)return;
   settingsState=actual;settingsAt=new Date().toISOString();overview=null;overviewAt=null;
   if(!saved||saved.minutes!==setting.minutes||saved.enabled!==setting.enabled||saved.revision!==result.setting.revision)
    throw Error('The server returned a different value. Review the refreshed configuration and try again.');
   settingResults.set(row.operation,{kind:'saved',message:'Saved'});
  }catch(error){
   if(env!=='production'||!open)return;
   const actual=await call('settingsStatus').catch(()=>null);
   if(env!=='production'||!open)return;
   settingsState=actual??settingsState??previous;if(actual)settingsAt=new Date().toISOString();overview=null;overviewAt=null;
   settingResults.set(row.operation,{kind:'error',message:'Unable to save. '+error.message});
  }finally{if(open&&section==='Settings')render();}
 }
 function render(){
  clearTimeout(expire);clearTimeout(caseExpiry);
  tabs.replaceChildren();
  for(const name of sections){const item=button(name,()=>go(name),busy);if(name===section)item.setAttribute('aria-current','page');tabs.append(item);}
  content.replaceChildren(el('h2',section));
  switch(section){
   case 'Overview':dashboard();break;
   case 'Add new orders':orderList();break;
   case 'Sync existing orders':existing();break;
   case 'Product mappings':maps();break;
   case 'Requires attention':cases();break;
   case 'Dispatch':dispatchPanel();content.append(group(button('Dispatch notifications',()=>notificationDialog(0),busy),link('Open Orders & Fulfilment','/admin/orders/')),
    el('p','Outbound dispatch updates require validated eBay write permissions. Packing and dispatch are managed in Orders.'));break;
   case 'Finances':financial();break;
   case 'Activity':content.append(table(['When','Action','Details'],(overview?.activity??[]).map(r=>[r.at,r.action,Object.entries(r.data??{}).filter(([,v])=>typeof v!=='object').map(([k,v])=>k+' '+v).join(' · ')])));break;
   case 'Reconciliation':reconciliationView();break;
   case 'Recovery':recoveryView();break;
   case 'Privacy':privacyCases();break;
   case 'Settings':settings();break;
  }
 }
 render();void work(async()=>{
  if(callback&&consentState){
   section='Settings';
   try{await call('callback',{code:callback,state:consentState});}
   catch(error){await refreshSettings().catch(()=>{});throw error;}
  }
  if(section==='Reconciliation')return refreshReconciliation();
  if(section==='Recovery')return refreshRecovery();
  await refresh();if(section==='Sync existing orders'){await loadLocals(0);await restoreSync();}
  if(section==='Add new orders'&&overview?.connected){
   const result=await loadOrders(false);
   if(env==='production')await refreshImportReceipts();
   return result;
  }
  return '';
 });
 return {lock(){open=false;clearTimeout(expire);clearTimeout(caseExpiry);resetRecovery();privacyRows=null;privacyTriage=null;resolutionCoverage=null;controller.abort();root.replaceChildren();},destroy(){this.lock();}};
}
