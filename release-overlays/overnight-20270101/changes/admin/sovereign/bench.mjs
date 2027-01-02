import {picker} from './bags.mjs';
import {esc,btn,input,num,select,fmt,money,today} from '../../lab/ui.mjs';
import {table} from '../../lab/tables.mjs';
import {display,unit,label,categories,url,pairsText} from '../../verified/measurement.mjs';
import {layouts,auxiliary,verifySpec,valueOf,wiring,tapers,shafts} from '../../lab/harness/spec.mjs';
import {measure} from './runs.mjs';
import {simulate} from './production.mjs';
export function details(brief){
 const {circuits:c,settings:s}=brief;
 const parts=verifySpec(s,c).map(r=>[r.label,valueOf(r),r.kind==='pot'?[tapers[r.key.startsWith('v')?s.volumeTaper:s.toneTaper],shafts[s.shaft]].join(' · '):'—',s.picks[r.key]||'Confirm source']);
 const wire=s.layout==='dual'?'A · '+wiring[c[0].wire]+' / B · '+wiring[c[1].wire]:wiring[c[0].wire];
 const dims=['length','hole','depth','width'].map((k,i)=>s[k]?['Thread','Hole','Depth','Body width'][i]+' '+esc(s[k])+' mm':'').filter(Boolean);
 return `<div class="build-targets"><h3>${esc(layouts[s.layout])}</h3><p>${wire} · ${dims.join(' · ')||'Check dimensions on the instrument'}</p>
 ${table(['Position','Target','Pot fit','Listing ID'],parts,'Harness brief · recheck listings and fit')}
 <p>${auxiliary(s).map(r=>esc(r.value)).join(' · ')}</p>
 ${['push','two'].includes(s.split)?'<p class="note">Allow for the push-pull upgrade in the pot cost. Mark the switched positions on the bench sheet before proceeding.</p>':''}</div>`
}
export function sheet(name,rev,plan,meta){
 const result=simulate(plan,today());
 const provided=result.materials.map(({m,needed})=>[m.name,m.per,needed,'__________________']);
 const references=meta.profile.map(r=>[label(r.key,meta.category),display(r.key,r.nominal),'____________','________']);
 return `<div class="line"><span class="stamp">Apparition Instruments · Production</span><b>${rev?'Revision '+rev:'Working copy'} · ${fmt(today())}</b></div>
 <h1>${esc(name||'Production run')}</h1><p>${plan.qty} units · Required ${fmt(plan.targetDate)} · ${result.time.planned} bench minutes · Start by ${fmt(result.time.start)}</p>
 ${meta.brief?details(meta.brief):''}
 ${table(['Material','Each','Total','Lot / tick'],provided,'Batch pick list · includes allowances')}
 <h2>Bench record</h2><p>Unit ________ of ${plan.qty} · Date _________________ · Inspector _________________</p>
 <p>□ Confirm specification and physical fit &nbsp; □ Prepare parts &nbsp; □ Assembly &nbsp; □ Inspect joints and insulation &nbsp; □ Check function</p>
 ${references.length?table(['Component','Nominal','Measured','Limit ± %'],references,'Measure components individually before installation'):''}
 <p>Meter and lot reference _________________________________________</p>
 <p>Rework / notes ________________________________________________________</p>
 <p>Final check ____________________ &nbsp; Certificate reference _________________________</p>
 <small>Internal build sheet. Retain measurements before attaching components. Record results in Production for a live certificate.</small>`
}
export const standalone=`<details><summary>Set up a component inspection</summary><p>For a standalone part or matched set. Set the nominal per piece and check that materials per sale include both parts for pairs.</p>
 <form data-do="runTargets" class="stack">
 <div class="fields">${select('kind','Part',{cap:'Capacitor',pot:'Potentiometer',bleed:'Treble bleed'},'cap')}${select('count','Pieces per sale',{1:'Single',2:'Pair'},1)}
 ${num('nominal','Cap · nF or pot · kΩ',22,.001,2000,.001)}${select('network','For bleeds only',{cap:'1 nF',prs:'180 pF',duncan:'1 nF ∥ 150 kΩ'},'cap')}</div>
 <button>Set test values</button></form></details>`;
const mark=(k,t)=>`<label class="qc-tick"><input type="checkbox" name="${k}" required> ${esc(t)}</label>`;
function field(r,category){
 const u=unit(r.key),name=label(r.key,category);
 return `<div class="qc-line"><b>${name}<br><small>${display(r.key,r.nominal)} nominal</small></b>${num('value'+r.key,'Measured · '+u,'',.001,9999.999,.001)}${num('tol'+r.key,'Tolerance ± %','',.01,25,.01)}</div>`
}
export function inspection(p,meta){
 return `<details class="qc-area" id="inspect-run"><summary>Apparition Verified · Inspect one unit</summary>
 <p>Enter actual readings for this sale unit, measured before assembly. Set limits from the specification. Use the meter and lot references from your bench sheet. Leave personal details out.</p>
 <form data-do="runIssue" class="stack" autocomplete="off">
 ${['cap','pot'].includes(meta.category)&&meta.profile.length===2?picker:''}
 <div class="fields">${num('piece','Unit number','',1,p.qty,1)}${input('trace','Meter and lot · private','','required maxlength="160"')}</div>
 <div class="fields">${num('common','Fill tolerance ± %','',.01,25,.01).replace(' required','')}${btn('applyLimit','Fill empty limits')}</div>
 ${meta.profile.map(r=>field(r,meta.category)).join('')}
 ${meta.profile.some(r=>r.key.endsWith('1')&&meta.profile.some(t=>t.key===r.key[0]+'0'&&t.nominal===r.nominal))?num('pair','Maximum pair spread · % (0 disables this check)',0,0,20,.01):'<input type="hidden" name="pair" value="0">'}
 <div id="verdict" aria-live="polite"></div>
 ${mark('inspected','Visual inspection passed.')}${mark('functionTest','Continuity and function checked as applicable.')}
 ${mark('confirmed','I measured these parts and checked all values. Anyone with the QR link may view the readings, limits, product type and date.')}
 <div class="actions"><button type="submit" class="primary" disabled>Issue certificate</button>${btn('cancelInspection','Discard inspection')}</div></form></details>`
}
export function preview(form,meta){
 const host=form.querySelector('#verdict'),button=form.querySelector('button[type=submit],button:not([type])');
 button.disabled=true;
 try{
  const {payload,readings,result,table:rows}=measure(meta,Object.fromEntries(new FormData(form)));
  host.innerHTML=table(['Part','Target','Measured','Deviation','Result'],rows,'Measured values')+
   (result.pairs.length?'<p>'+esc(pairsText(result,{category:meta.category,pair:payload.pair}))+'</p>':'')+
   (result.pass?'<b class="mint">Within the entered limits</b>':'<p class="note">Hold · '+esc(result.errors.join(' · '))+'</p>');
  button.disabled=!(result.pass&&payload.inspected&&payload.functionTest&&payload.confirmed&&payload.trace&&form.checkValidity())
 }catch{host.textContent='Complete the measurements and limits to see deviations and pair results.'}
}
export function cardLink(code){
 return `<a href="${url(code)}" target="_blank" rel="noopener noreferrer">Check &amp; print ↗</a>`+btn('runCard','QR card',code)+btn('measuredLabel','50 mm PNG',code)+btn('runWithdraw','Withdraw',code)
}
export function register(rows){
 if(!rows)return '';
 const controls=rows.slice(0,50).some(r=>!r.revoked)?`<fieldset class="box"><legend>Round labels · 50 mm</legend>
  <p>Tick up to 12 active certificates on this page. The PDF places them in the order shown. Print at actual size on plain A4 or full-sheet sticker paper and cut to the outer circle.</p>
  <div class="actions">${btn('sheetLabels','Download selected PDF')}<span role="status" id="label-count">0 selected</span></div></fieldset>`:'';
 return rows.length?controls+rows.slice(0,50).map(r=>`<div class="row"><b>Unit ${esc(r.unit)} · V${esc(r.revision)} · ${esc(r.issued.slice(0,10))}</b>
 <p>${esc(r.trace)} · <code>${esc(r.code)}</code></p>
 <div class="actions">${!r.revoked?`<label class="line"><input type="checkbox" name="sheetChoice" value="${esc(r.code)}"> Label for unit ${esc(r.unit)}</label>`:''}${r.revoked?'Withdrawn · '+esc(r.reason):cardLink(r.code)}</div></div>`).join(''):'<p>No certificates in this run.</p>'
}
