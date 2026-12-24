import {welcomeAvailability} from '../../commercial/welcome.mjs?v=welcome4';
import {financeURL} from '../omniscience/scope.mjs?build=grand1';
import {repository} from './repository.mjs?v=welcome2';
import {angles,references} from './desk.mjs?v=herald-c2758b5ed50eaa68';
import {recent,earlier,day,ratio,measure,parseCSV,stages,channels,checkPeer,planState,validatePlan,campaignURL,need,host} from './model.mjs?v=herald-c2758b5ed50eaa68';
import {londonDay} from '../orders/commercial-date.mjs?build=sentinel77a-c1';

import {publicBackendConfig as config} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';

const welcomeURL='https://apparitioninstruments.co.uk/?ref=welcome';
const reservedCode=value=>String(value??'').trim().toUpperCase()==='APPARITION10';
const reservedPlan=key=>reservedCode(key)||key.toLowerCase()==='welcome';

// Read the saved terms separately. A status summary alone does not prove a
// draft matches the terms the owner is being asked to approve.
async function readWelcomeRules(auth,outer){
 const signal=AbortSignal.any([outer,AbortSignal.timeout(10000)]);
 const token=await auth.accessToken({signal,bounded:true});
 signal.throwIfAborted();
 const response=await fetch(config.url+'/rest/v1/rpc/coronation122b_workspace',{
  method:'POST',body:'{}',signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
  headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'}
 });
 const rows=await boundedJSON(response,900000,{signal});
 if(!Array.isArray(rows)||!rows.every(r=>r&&typeof r.id==='string'&&Object.hasOwn(r,'code')))throw Error('Incomplete offer data.');
 return rows.filter(r=>reservedCode(r.code)&&r.state!=='archived');
}
function matchesWelcome(w,rows){
 if(!w||!Array.isArray(rows))return false;
 if(w.state==='unconfigured')return rows.length===0&&w.revision===0;
 const r=rows[0],data=r?.data,t=data?.tiers?.[0];
 return rows.length===1&&r.state===w.state&&r.revision===w.revision&&r.code==='APPARITION10'&&
  r.name==='Apparition Welcome Offer'&&r.description==='10% off eligible first direct order merchandise, verified email required. Cannot be combined with other offers.'&&
  r.kind==='offer'&&r.priority===0&&r.starts_at===null&&r.ends_at===null&&
  data?.all===true&&data.stacking==='exclusive'&&
  Object.keys(data).every(k=>['all','products','categories','exclude','stacking','tiers'].includes(k))&&
  ['products','categories','exclude'].every(k=>Array.isArray(data[k])&&data[k].length===0)&&
  Array.isArray(data.tiers)&&data.tiers.length===1&&t?.minimum===1&&t.type==='percent'&&t.value===1000&&Object.keys(t).length===3;
}

function aggregate(rows,range){
 if(!Array.isArray(rows))return null;
 const dates=new Set(),result={impressions:0,clicks:0,sales:0,fees_minor:0,attributed_minor:0};
 let start,end;
 for(const x of rows){
  if(!/^\d{4}-\d\d-\d\d$/.test(x.day)||new Date(x.day+'T00:00Z').toISOString().slice(0,10)!==x.day)return null;
  if(x.day<range.from||x.day>range.to)continue;
  if(dates.has(x.day))return null;
  dates.add(x.day);
  if(!start||x.day<start)start=x.day;
  if(!end||x.day>end)end=x.day;
  for(const k in result){
   if(!Number.isSafeInteger(x[k])||x[k]<0||!Number.isSafeInteger(result[k]+=x[k]))return null;
  }
 }
 if(!dates.size)return null;
 const days=dates.size,complete=days===1+(Date.parse(range.to)-Date.parse(range.from))/86400000;
 return {...result,days,complete,start,end};
}
function campaignPanel(rows,range,{panel,p,table,money,pct}){
 const r=aggregate(rows,range),title='Promoted Listings · eBay';
 if(!r)return panel(title,p('No campaign snapshot for these dates. Order fee evidence is shown separately.'));
 return panel(title,p((r.complete?'Connected report':'Partial coverage')+' · '+r.days+' reported days · '+r.start+' to '+r.end),
  table(['Campaign report','Reported total'],[
   ['Impressions',r.impressions.toLocaleString('en-GB')],['Clicks',r.clicks.toLocaleString('en-GB')],
   ['Click-through rate',pct(r.impressions?r.clicks/r.impressions:null)],['Attributed sales',r.sales],
   ['Attributed value',money(r.attributed_minor)],['Campaign fees',money(r.fees_minor)],
   ['Return on ad spend',r.fees_minor?(r.attributed_minor/r.fees_minor).toFixed(2)+'×':'—']]),
  p('Windsor.ai snapshot · GBP · eBay attributes sales within 30 days of a click. Figures may change. Do not add these amounts to reconciled order totals.'));
}

const money=n=>n==null?'—':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);
const pct=x=>x==null?'—':(100*x).toFixed(1)+'%';
const date=x=>new Date(x+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const format=r=>date(r.from)+' – '+date(r.to);
const sections={dominion:'Overview',oracle:'Traffic & search',vanguard:'Research',amplify:'Campaigns'};
export function mountAdminWorkspace({document:d,auth}){
 const api=repository(auth),root=d.getElementById('herald'),win=d.defaultView;
 const el=(tag,text,cls)=>{const n=d.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const div=(cls,...nodes)=>{const n=el('div',null,cls);n.append(...nodes);return n};
 const p=t=>el('p',t),h=t=>el('h2',t),small=t=>el('small',t);
 function btn(t,click,cls=''){const n=el('button',t,cls);n.type='button';n.onclick=click;return n}
 function link(t,url){const a=el('a',t);a.href=url;if(url.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer'}return a}
 function input(label,type,value='',options={}){
  const wrap=el('label',null,'field'),box=el(type==='select'||type==='textarea'?type:'input');
  wrap.append(el('span',label),box);if(box.tagName==='INPUT')box.type=type;
  if(type==='select')for(const [k,v] of Object.entries(options)){const op=el('option',v);op.value=k;box.append(op)}
  box.value=value;box.required=true;box.autocomplete='off';return {wrap,box};
 }
 function panel(title,...nodes){return div('card',h(title),...nodes)}
 const grid=(...v)=>div('grid',...v),row=(...v)=>div('line',...v);
 function table(cols,data,empty='No results for this period.'){
  if(!data.length)return p(empty);
  const t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
  for(const k of cols){const th=el('th',k);th.scope='col';tr.append(th)}
  head.append(tr);t.append(head,body);
  for(const line of data){const tr=el('tr');for(const v of line){const td=el('td');td.append(v??'—');tr.append(td)}body.append(tr)}
  const sc=div('scroll',t);sc.tabIndex=0;sc.setAttribute('role','region');sc.setAttribute('aria-label',cols.join(', '));return sc;
 }
 const transient=new AbortController();
 let selected='dominion',n=30,run,range,now,prior,products,docs={},traffic,search,locked=false,busy=false,dirty=false;
 const title=div('identity',small('COMMAND   /   GROWTH INTELLIGENCE'),el('h1','HERALD'));
 const period=input('Complete days','select','30',{7:'Last 7 days',30:'Last 30 days',90:'Last 90 days'});
 const through=input('Through','date',day(londonDay(),-1));through.box.max=through.box.value;through.box.min='2020-01-01';
 const reload=btn('Refresh',()=>{if(leave())refresh()}),download=btn('Export report',report,'gold');
 const header=row(title,div('tools',period.wrap,through.wrap,reload,download));header.classList.add('mast');
 const nav=el('nav',null,'switch');nav.setAttribute('aria-label','Growth sections');
 const notice=el('p','','notice');notice.setAttribute('role','status');
 const body=div('body'),actions=div('actions');
 root.append(header,nav,notice,actions,body);
 const leave=()=>!busy&&(!dirty||win.confirm('Discard this unsaved edit?'));
 const mode=()=>Object.keys(sections).find(k=>win.location.hash==='#'+k)||'dominion';
 function setTab(k){
  if(!leave())return;
  win.history.replaceState(null,'','#'+k);selected=k;draw();
 }
 for(const [key,name] of Object.entries(sections)){
  const a=btn(name,()=>setTab(key));a.dataset.key=key;nav.append(a);
 }
 win.addEventListener('hashchange',()=>{if(leave()){selected=mode();draw()}else win.history.replaceState(null,'','#'+selected)},{signal:transient.signal});
 win.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=true}},{signal:transient.signal});
 through.box.onchange=()=>{if(!through.box.checkValidity()||!leave()){through.box.value=range.to;return}refresh()};
 period.box.onchange=()=>{if(!leave()){period.box.value=n;return}n=Number(period.box.value);refresh()};
 async function refresh(){
  run?.abort();run=new AbortController();const s=run.signal;
  range=recent(n,day(through.box.value,1));dirty=false;locked=true;download.disabled=true;
  notice.textContent='Reading COMMAND records for '+format(range)+'…';actions.replaceChildren();body.replaceChildren();
  const reads=[api.period(range,s),api.period(earlier(range),s),api.products(s),...['planner','traffic','search'].map(k=>api.document(k,s)),api.promotions(s),api.welcome(range,s)];
  const [a,b,c,planner,t,q,promoted,welcome]=(await Promise.allSettled(reads)).map(x=>x.status==='fulfilled'?x.value:null);
  if(s.aborted)return;
  now=a;prior=b;products=c;docs={planner,traffic:t,search:q,promoted,welcome};
  traffic=measure(t?.body,range);search=measure(q?.body,range);
  locked=false;download.disabled=!now;draw();
 }
 function draw(message=''){
  if(locked)return;
  dirty=false;actions.replaceChildren();body.replaceChildren();
  for(const b of nav.children){if(b.dataset.key===selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
  const issues=[!now&&'Sales unavailable. Try a shorter period.',!prior&&'Comparison unavailable.',!products&&'Catalogue unavailable.',!docs.planner&&'Planner storage unavailable. Saving is disabled.'].filter(Boolean);
  notice.textContent=(message||format(range)+'  ·  UK trading dates  ·  GBP')+'  '+issues.join(' ');
  const names={dominion:'04   /   DOMINION',oracle:'01   /   ORACLE',vanguard:'02   /   VANGUARD',amplify:'03   /   AMPLIFY'};
  actions.append(small(names[selected]));
  ({dominion,oracle,vanguard,amplify})[selected]();
 }
 function metric(label,value,note){return div('metric',small(label),el('strong',value??'—'),p(note))}
 const delta=(a,b,unit=String)=>a==null||b==null?'Comparison unavailable':a===b?'Unchanged':(a>b?'+':'−')+unit(Math.abs(a-b))+' vs previous';
 function trend(){
  const bars=div('bars'),max=Math.max(1,...now.daily.map(x=>Math.abs(x.net)));
  for(const item of now.daily){
   const title=date(item.date)+' · '+money(item.net)+' · '+item.n+' orders';
   const col=div('column');col.title=title;
   const fill=div(item.net<0?'negative':'positive');fill.style.height=(Math.abs(item.net)*100/max)+'%';col.append(fill);bars.append(col);
  }
  bars.setAttribute('aria-hidden','true');
  const data=el('details');data.append(el('summary','Daily figures'),table(['Date','Orders','After refunds'],now.daily.map(x=>[date(x.date),x.n,money(x.net)])));
  return panel('Sales after refunds',bars,row(small(date(range.from)),small(date(range.to))),data);
 }
 function recommendations(){
  const list=[];
  if(now?.ads.orders&&now.ads.matched<now.ads.orders)list.push(['Check eBay fee coverage',now.ads.matched+' of '+now.ads.orders+' eBay orders have paired fee evidence. Check OMNISCIENCE before changing ad rates.',financeURL(range)]);
  if(now&&now.covered<now.n)list.push(['Review commercial evidence',now.estimated+' estimated · '+now.unresolved+' unresolved. '+now.missing+' missing acquisition costs. Check the same dates in OMNISCIENCE.',financeURL(range)]);
  const idea=search?.queries.find(([,impressions,clicks])=>impressions>=20&&clicks===0);
  if(idea)list.push(['Review a search snippet',idea[0]+' received '+idea[1]+' impressions and no clicks in the imported data. Compare the page title with the query.','#vanguard']);
  const top=now?.products.find(g=>products?.some(x=>x.sku===g.product&&x.stock>0));
  if(top)list.push(['Plan a product guide',top.product+' sold '+top.units+' units on '+top.channel+'. Check current stock before promoting it.','#amplify']);
  if(!traffic||!search)list.push(['Complete source coverage',(!traffic?'Traffic':'Search')+' data does not cover this entire period. Import a dated report.','#oracle']);
  if(!list.length)list.push(['Prepare the next article','Compare a wiring question with the products currently in stock.','#vanguard']);
  return list;
 }
 function dominion(){
  body.append(div('metrics',metric('Sales after refunds',money(now?.net),delta(now?.net,prior?.net,money)),metric('Paid orders',now?.n,delta(now?.n,prior?.n)),metric('Contribution',money(now?.covered?now.contribution:null),now?now.covered+' of '+now.n+' orders verified':'No evidence'),metric('Website visits',traffic?.visits,traffic?docs.traffic.body.provider:'No full report')));
  const ideas=panel('Next actions');
  for(const [name,note,url] of recommendations().slice(0,3))ideas.append(div('advice',link(name+' ↗',url),p(note)));
  if(now)ideas.append(btn('Download written brief',brief));
  body.append(grid(now?trend():panel('Sales history',p('Unable to load current sales. Refresh or reduce the period.')),ideas));
  if(!now)return;
  const channels=panel('Sales by channel',table(['Channel','Orders','After refunds','Verified contribution'],Object.entries(now.channels).map(([k,x])=>[k==='EBAY'?'eBay':k==='WEBSITE'?'Website':k==='OTHER'?'Other marketplace':'Direct',x.n,money(x.net),x.covered?money(x.contribution)+' · '+x.covered+'/'+x.n:'—'])),
   p('Paid orders include refunds. '+now.excluded+' test or archived rows and '+now.other+' non-GBP orders excluded. Comparison period '+format(earlier(range))+'.'));
  const a=now.ads;
  const ads=panel('eBay advertising',a.orders?table(['Evidence','Amount','Orders'],[
   ['Linked ad debits',money(a.linked?a.linkedMinor:null),a.linked+' / '+a.orders],
   ['Paired ad fees',money(a.matched?a.minor:null),a.matched+' / '+a.orders],
   ['Fees on verified promoted orders',money(a.paired.n?a.cost:null),a.paired.n],
   ['Contribution after fees',money(a.paired.n?a.paired.contribution:null),a.paired.n]]):p('No eBay orders in this period.'),
   p('Linked and paired fees overlap. The last two rows use only positive paired ad fees with complete costs. Contribution already includes recorded fees. This does not measure incremental sales.'),link('Open OMNISCIENCE ↗',financeURL(range)));
  body.append(grid(channels,ads),campaignPanel(docs.promoted,range,{panel,p,table,money,pct}),panel('Products sold',table(['SKU / product','Channel','Units','Line sales','Contribution¹'],now.products.map(g=>[g.product,g.channel,g.units,money(g.sales),g.completeCount?money(g.complete)+' · '+g.completeCount+' orders':'—'])),p('¹ Complete single-line orders only. Line sales are before order-level refunds. '+now.missingLines+' product lines or orders omitted for missing detail.')));
 }
 function origin(k){
  const r=docs[k]?.body;
  return r?r.provider+' · '+format(r.range):docs[k]?'No report saved.':'Source storage unavailable.';
 }
 function oracle(){
  const rate=traffic&&now?ratio(now.channels.WEBSITE.n,traffic.visits):null;
  body.append(div('metrics',metric('Page views',traffic?.views,'Reported views'),metric('Visits',traffic?.visits,'Recorded entrances'),metric('Web orders / visit',pct(rate),'Period ratio, no attribution'),metric('Search CTR',pct(search&&ratio(search.clicks,search.impressions)),search?search.clicks+' clicks · '+search.impressions+' impressions':'No full report')));
  const t=panel('Traffic sources',p(origin('traffic'))),q=panel('Search performance',p(origin('search')));
  if(traffic)t.append(table(['Referrer','Visits'],traffic.sources),table(['Page','Views'],traffic.pages.slice(0,20)),p('Cloudflare estimates can include repeat visits. UK orders and UTC traffic may cross different day boundaries.'));
  else t.append(p('Select a covered period or import aggregate traffic. No tracking code is installed by HERALD.'));
  if(search)q.append(table(['Query','Impressions','Clicks','CTR'],search.queries.slice(0,40).map(([txt,i,c])=>[txt,i,c,pct(ratio(c,i))])));
  else q.append(p('Import dated Search Console query data. Research ideas are kept separate from measured searches.'));
  for(const [k,area] of [['traffic',t],['search',q]]){
   const data=docs[k]?.body;
   if(data&&data.range.to!==range.to)area.append(btn('End on '+date(data.range.to),()=>{if(!leave())return;through.box.value=data.range.to;refresh()}));
  }
  t.append(importer('traffic'));q.append(importer('search'));body.append(grid(t,q));
 }
 function importer(k){
  const box=el('details'),form=el('form'),hint=p('');box.append(el('summary','Import '+k+' CSV'),form);
  const from=input('From','date',range.from),to=input('Through','date',range.to),file=input('Aggregate CSV','file'),provider=input('Source name','text',k==='search'?'Google Search Console':'Cloudflare Web Analytics');
  file.box.accept='.csv,text/csv';const schema=k==='search'?'date,query,clicks,impressions':'date,source,path,views,visits';
  const preview=btn('Check file',async()=>{
   try{
    const f=file.box.files[0];need(f&&f.size<=400000,'Choose a CSV under 400 KB.');
    const data=parseCSV(await f.text(),k,{from:from.box.value,to:to.box.value},provider.box.value);
    const m=measure(data,data.range);
    const msg=data.rows.length+' rows · '+format(data.range)+' · '+(k==='search'?m.clicks+' clicks':m.visits+' visits');
    hint.textContent=msg;
    if(win.confirm(msg+'\nReplace the entire saved '+k+' report?'))await save(k,data,hint);
   }catch(e){hint.textContent=e.message}
  });
  preview.disabled=!docs[k];form.onsubmit=e=>e.preventDefault();hint.setAttribute('role','status');
  form.append(p('Use whole report dates and YYYY-MM-DD rows. Combine duplicate groups. Exclude personal data and URL parameters.'),el('code',schema),row(from.wrap,to.wrap),provider.wrap,file.wrap,preview,hint);
  return box;
 }

 function vanguard(){
  const peers=[...references,...(docs.planner?.body.peers||[])];
  const list=panel('Price references',p('Item prices in GBP, excluding delivery. Only owner-confirmed equivalents show a price gap. Supplier terms and tax may differ. Recheck before acting.'));
  const add=btn('Record a price',()=>editPeer());add.disabled=!docs.planner||!products?.length;list.append(add);
  list.append(table(['Source','Apparition','Per unit','Our price','Our gap','Evidence'],peers.map(x=>{
   const prod=products?.find(y=>y.id===x.product),unit=x.pence/x.pack;
   const cell=div('evidence',p(x.note),small(date(x.date)+' · '+x.pack+' for '+money(x.pence)+(day(x.date,30)<londonDay()?' · Recheck price':'')));
   if(!references.includes(x))cell.append(btn('Edit',()=>editPeer(x)));
   return [link(x.label+' ↗',x.url),prod?.name||x.product,money(unit),money(prod?.price),prod&&x.like?money(prod.price-unit):'Alternative',cell];
  })));
  body.append(list);
  const opportunities=panel('Search opportunities',p('Most impressions without a click, followed by low click-through queries. Only measured searches with at least 20 impressions qualify.'));
  if(search){
   const eligible=search.queries.filter(([,i,c])=>i>=20&&c/i<.05).sort((a,b)=>a[2]/a[1]-b[2]/b[1]||b[1]-a[1]).slice(0,12);
   opportunities.append(table(['Query','Impressions','CTR','Action'],eligible.map(([t,i,c])=>[t,i,pct(c/i),draft(t,'/luthier-hub/','Check which page appears for this query before writing a new guide.')]),'No queries meet this threshold.'));
  }else opportunities.append(link('Review search coverage ↗','#oracle'));
  body.append(opportunities,panel('Editorial ideas',p('These are writing prompts, not search volume estimates.'),table(['Topic','Destination','Available','Plan'],angles.map(([id,t,path,note])=>{
   const prod=products?.find(x=>x.id===id);
   return [t,link(path.startsWith('/products/')?'Product ↗':'Guide ↗',path),prod?prod.stock+' · '+prod.name:'Check listing',draft(t,path,note)];
  }))));
 }
 function draft(title,path,notes){
  const b=btn('Draft',()=>{selected='amplify';win.history.replaceState(null,'','#amplify');draw();editPlan(null,{title:title.slice(0,110),path,notes})});b.disabled=!docs.planner;return b;
 }
 function editor(title){
  const form=el('form');form.className='card editor';const hint=p('');hint.setAttribute('role','status');
  const cancel=btn('Cancel',()=>{if(leave())draw()});
  form.append(row(h(title),cancel));if(!leave())return;
  body.querySelector('.editor')?.remove();body.prepend(form);dirty=true;
  form.addEventListener('input',()=>dirty=true);
  const submit=el('button','Save','gold');submit.type='submit';
  function finish(f){
   form.append(hint,submit);form.onsubmit=async e=>{e.preventDefault();if(busy)return;try{const value=f();await save('planner',planState(value),hint)}catch(err){hint.textContent=err.message}};
   form.scrollIntoView({block:'center'});form.querySelector('input,select')?.focus({preventScroll:true});
  }
  return {form,finish,hint};
 }
 function editPeer(old){
  const panel=editor(old?'Edit reference':'Add a reference');if(!panel)return;
  const {form,finish}=panel;
  const val=old??{product:products[0].id,pack:1,date:londonDay()};
  const fields=[input('Retailer','text',val.label),input('Product','select',val.product,Object.fromEntries(products.map(x=>[x.id,x.name]))),input('Public HTTPS link','url',val.url),input('Observed','date',val.date),input('Price per pack £','text',val.pence?(val.pence/100).toFixed(2):''),input('Units per pack','number',val.pack),input('Comparison','select',val.like?'yes':'no',{no:'Alternative',yes:'Verified equivalent'}),input('Specification and differences','text',val.note)];
  form.append(grid(...fields.map(x=>x.wrap)));
  finish(()=>{
   const [label,product,url,date,amount,count,match,note]=fields.map(x=>x.box.value.trim());
   need(/^\d{1,6}(\.\d{1,2})?$/.test(amount),'Enter a positive GBP price to the penny.');
   const item=checkPeer({id:old?.id||crypto.randomUUID(),label,product,url,date,pence:Math.round(Number(amount)*100),pack:Number(count),like:match==='yes',note});
   const value=docs.planner.body;return {...value,peers:[item,...value.peers.filter(x=>x.id!==item.id)]};
  });
 }
 function editPlan(old,seed={}){
  const panel=editor(old?'Edit campaign':'New campaign');if(!panel)return;
  const {form,finish}=panel;
  const val=old||{channel:'instagram',date:londonDay(),stage:'Draft',path:'/components/',...seed};
  const paths={'/components/':'Component collection','/wiring-kits/':'Harness collection','/les-paul-kits/':'Les Paul studio','/interactive-tools/':'Signal workshop','/luthier-hub/':'Luthier hub'};
  for(const [,name,path] of angles)paths[path]=name;
  for(const x of products||[])paths[x.path]=x.name+(x.stock?'':' · sold out');
  if(!Object.hasOwn(paths,val.path))paths[val.path]=val.path;
  const title=input('Campaign title','text',val.title),ch=input('Channel','select',val.channel,channels),when=input('Planned date','date',val.date),stage=input('Stage','select',val.stage,Object.fromEntries(stages.map(k=>[k,k]))),path=input('Destination','select',val.path,paths),code=input('Campaign code','text',val.code||''),notes=input('Content brief','textarea',val.notes);
  title.box.maxLength=110;notes.box.maxLength=3000;notes.box.required=false;code.box.maxLength=90;
  const slug=()=>title.box.value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72)+'-'+when.box.value;
  let custom=!!old;code.box.oninput=()=>custom=true;
  function update(){if(!custom)code.box.value=slug()}
  title.box.oninput=when.box.onchange=update;update();
  form.append(grid(...[title,ch,when,stage,path,code].map(x=>x.wrap)),notes.wrap,p('Planning only. Saving does not schedule a post, contact a customer or buy an advert.'));
  finish(()=>{
   const [name,channel,date,status,target,key,brief]=[title,ch,when,stage,path,code,notes].map(x=>x.box.value.trim());
   need(!reservedPlan(key),'Use the dedicated HERALD link for the welcome offer.');
   const item=validatePlan({id:old?.id||crypto.randomUUID(),title:name,channel,date,stage:status,path:target,code:key,notes:brief});
   const value=docs.planner.body;return {...value,plans:[item,...value.plans.filter(x=>x.id!==item.id)]};
  });
 }
 async function save(key,value,hint){
  if(busy||!docs[key])return;
  busy=true;root.inert=true;hint.textContent='Saving…';
  try{
   const revision=docs[key].revision;
   const saved=await api.document(key,run.signal,value,revision);
   if(run.signal.aborted)return;
   docs[key]=saved;traffic=measure(docs.traffic?.body,range);search=measure(docs.search?.body,range);
   draw('Saved in COMMAND. Nothing was published.');
  }catch(err){hint.textContent=err.message?.includes('Another session')?err.message:'Save unconfirmed. Keep a copy and refresh before trying again.'}
  finally{busy=false;root.inert=false}
 }
 function amplify(){
  const welcome=docs.welcome,valid=welcome&&['redemptions','discountMinor','grossMinor','refundMinor','afterRefundsMinor'].every(k=>Number.isSafeInteger(welcome[k]));
  const stateKnown=Number.isSafeInteger(welcome?.revision)&&welcome.revision>=0&&
   (welcome.state==='unconfigured'?welcome.revision===0:welcome.revision>0&&['draft','active','paused','scheduled'].includes(welcome.state));
  const status=small(stateKnown?'Campaign status: '+welcome.state+' · Revision '+welcome.revision:'Campaign status unavailable');
  const feedback=p('Checking saved terms…');feedback.setAttribute('role','status');
  const lifecycle=div('line',status),checklist=div('body');
  const code=el('code',welcomeURL),copied=p('');copied.setAttribute('role','status');
  const copy=btn('Copy welcome link',async()=>{
   try{await win.navigator.clipboard.writeText(welcomeURL);copied.textContent='Welcome link copied.'}
   catch{copied.textContent='Select the full link above and copy it manually.'}
  });
  const terms=div('body',small('Standard terms'),p('10% off eligible components and configured wiring kits on the first website order. A verified account is required. Delivery is excluded and savings cannot be combined.'),
   p('No minimum spend, end date or campaign limit. Previous paid or refunded website orders count. Guests can pay without the code.'));
  const direct=div('body',small('Direct channels only'),p('Use this exact address for the QR code. Keep it private until activation is confirmed. Do not include the offer in eBay orders, listings or messages.'),
   code,row(copy,copied));
  body.append(panel('APPARITION10 · Welcome offer',lifecycle,feedback,grid(terms,direct),checklist,
   p('Confirmed direct website orders through '+date(range.to)+'. QR visits and printed cards are not measured.'),
   valid?div('metrics',metric('Redemptions',String(welcome.redemptions),'Paid orders, including refunded orders'),metric('Discount issued',money(welcome.discountMinor),'At the time of purchase'),metric('Revenue after refunds',money(welcome.afterRefundsMinor),'Includes delivery, before fees and fulfilment'),metric('Average order value',welcome.redemptions?money(Math.round(welcome.grossMinor/welcome.redemptions)):'—','Before refunds, includes delivery')):p('Campaign reporting unavailable. No figures inferred.')));
  const signal=run.signal;
  // Never make pausing an active or scheduled offer depend on the terms check.
  const pause=stateKnown&&['active','scheduled'].includes(welcome.state);
  const next=pause?'paused':welcome?.state==='unconfigured'?'draft':'active';
  let verified=false,attempted=false;
  const checks=[];
  const control=btn(pause?'Pause offer':next==='draft'?'Create draft':'Activate offer',async()=>{
   if(busy||attempted||signal.aborted||!stateKnown||control.disabled||!control.isConnected)return;
   if(!pause&&(!verified||!valid||checks.some(box=>!box.checked)))return;
   if(next==='active'&&!win.confirm('Activate APPARITION10 for eligible first website orders?'))return;
   busy=true;attempted=true;control.disabled=true;feedback.textContent='Saving campaign change…';
   try{
    if(!pause&&!matchesWelcome(welcome,await readWelcomeRules(auth,signal)))throw Error('Terms changed.');
    if(next==='active'&&await welcomeAvailability()!==false)throw Error('Storefront state changed.');
    if(signal.aborted)return;
    const saved=await api.welcomeConfig(next,welcome.revision,signal);
    if(saved?.state!==next||!Number.isSafeInteger(saved.revision)||saved.revision<=welcome.revision)throw Error('Unexpected revision.');
    if(!signal.aborted)await refresh();
   }catch{
    if(!signal.aborted)feedback.textContent='Campaign change unconfirmed. Refresh before retrying.';
   }finally{busy=false}
  },'gold');
  const update=()=>{control.disabled=attempted||(!pause&&(!verified||!valid||checks.some(box=>!box.checked)))};
  if(stateKnown){
   lifecycle.append(control);
   if(next==='active'){
    checklist.append(small('Owner checks before activation'));
    for(const text of ['I confirmed sign-up, email verification and return to the original basket.','I checked eligibility, guest checkout and the discount calculation.','I approve these terms for direct channels only.']){
     const box=el('input'),label=el('label');box.type='checkbox';box.onchange=update;
     box.style.minHeight='20px';box.style.width='20px';box.style.verticalAlign='middle';
     label.append(box,' '+text);checks.push(box);checklist.append(label);
    }
   }
   update();
  }
  Promise.all([readWelcomeRules(auth,signal).catch(()=>null),next==='active'?welcomeAvailability():false]).then(([rows,available])=>{
   if(signal.aborted||attempted||!feedback.isConnected)return;
   verified=stateKnown&&available===false&&matchesWelcome(welcome,rows);
   feedback.textContent=!stateKnown?'Refresh to verify the current campaign state.':
    available!==false?'Storefront status could not be confirmed. Activation is blocked. Refresh and check the public offer settings.':
    !verified?(rows?'Saved terms or revision differ from the standard offer.':'Saved terms unavailable.')+(pause?' You can still pause the offer.':' Activation is blocked. Refresh and check the saved rule.'):
    !valid?'Campaign reporting unavailable. Refresh to check the figures.':
    next==='draft'?'No saved rule. Creating a draft leaves the discount inactive.':
    'Saved terms match the standard offer.'+(next==='active'?' Complete all owner checks to enable activation.':'');
   update();
  });

  const add=btn('New campaign',()=>editPlan(),'gold');add.disabled=!docs.planner;
  const filter=input('Show stage','select','open',{open:'All active',...Object.fromEntries(stages.map(x=>[x,x]))});
  const list=div('cards');body.append(panel('Content planner',p('Planner links track traffic only. For the welcome offer, use the dedicated link above.'),row(filter.wrap,add)),list);
  function render(){
   const plans=docs.planner?.body.plans.filter(x=>filter.box.value==='open'?x.stage!=='Archived':x.stage===filter.box.value).sort((a,b)=>a.date.localeCompare(b.date))||[];
   list.replaceChildren();
   if(!plans.length)list.append(panel('No campaigns here yet',link('Start with an editorial idea ↗','#vanguard')));
   for(const x of plans){
    if(reservedPlan(x.code)){
     list.append(panel(x.title,p('Use the dedicated welcome link above. Choose another tracking code for this plan.'),btn('Edit campaign',()=>editPlan(x))));
     continue;
    }
    const url=campaignURL(x);
    const copy=btn('Copy link',async()=>{try{await win.navigator.clipboard.writeText(url);copy.textContent='Copied'}catch{copy.textContent='Select the link above'}});
    const product=products?.find(y=>y.path===x.path);
    const card=panel(x.title,small(date(x.date)+' · '+channels[x.channel]+' · '+x.stage),el('p',x.notes,'brief'),el('code',url),row(btn('Edit campaign',()=>editPlan(x)),copy));
    if(x.path.startsWith('/products/')&&!product?.stock)card.append(p('Check availability before sharing.'));list.append(card);
   }
  }
  filter.box.onchange=render;render();
 }
 function brief(){
  const a=now.ads,items=['APPARITION INSTRUMENTS    /    HERALD',format(range),'',
   'SALES',money(now.net)+' after refunds · '+now.n+' paid orders · '+delta(now.net,prior?.net,money),
   (now.covered?money(now.contribution):'Unverified')+' contribution from '+now.covered+' of '+now.n+' orders',
   now.estimated+' estimated orders · '+now.unresolved+' unresolved · '+now.provisional+' with provisional advertising evidence',
   'GBP only · '+now.other+' other-currency and '+now.excluded+' excluded records','',
   'EBAY ADVERTISING',a.paired.n?money(a.cost)+' in paired ad fees · '+money(a.paired.contribution)+' contribution after fees across '+a.paired.n+' complete promoted orders':'No complete promoted orders with paired positive fees.',
   'TRAFFIC',origin('traffic'),traffic?traffic.visits+' visits, '+traffic.views+' views':'No complete report for these dates.',
   'SEARCH',origin('search'),search?search.clicks+' clicks, '+search.impressions+' impressions':'No complete report for these dates.','',
   'NEXT ACTIONS',...recommendations().map(([name,note])=>name+' — '+note),'',
   'CONTENT PLAN',...(docs.planner?.body.plans.filter(x=>x.stage!=='Archived').sort((a,b)=>a.date.localeCompare(b.date)).map(x=>x.date+' · '+channels[x.channel]+' · '+x.title+' ('+x.stage+')')||['Unavailable'])];
  const url=URL.createObjectURL(new Blob([items.join('\\n')],{type:'text/plain;charset=utf-8'}));
  const file=link('Brief',url);file.download='HERALD-'+range.from+'-to-'+range.to+'.txt';file.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function report(){
  if(!now||locked)return;
  const summary={period:range,comparison:earlier(range),currency:'GBP',created:new Date().toISOString(),current:now,previous:prior,
   traffic,search,sourceNotes:[origin('traffic'),origin('search')],recommendations:recommendations().map(([action,reason])=>({action,reason})),
   campaigns:docs.planner?.body.plans.filter(x=>x.stage!=='Archived').map(({date,title,stage,channel})=>({date,title,stage,channel})),
   notes:['Net sales deduct refunds. Contribution is complete orders only.','Product contribution covers single-line orders.','Paired and linked fees overlap. No incremental return inferred.','Null or absent metrics indicate unavailable evidence.']};
  const url=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)],{type:'application/json'}));
  const aTag=link('Download',url);aTag.download='HERALD-'+range.from+'-to-'+range.to+'.json';aTag.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 selected=mode();refresh();
 return {destroy(){run?.abort();transient.abort();root.replaceChildren()}};
}
