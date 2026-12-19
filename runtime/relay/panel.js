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
  const offers=tile(stock,'Listing stock',stock.matched+' of '+d.examined+' offers match',
   d.held+' held · '+d.confirmed+' changes confirmed');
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
   'Latest check of recent orders. Review exceptions before packing.');
  if(watch.issues?.length)workbench.append(button('Review fulfilment ('+watch.issues.length+')',()=>{caseFilter='fulfilment';return go('Requires attention');},busy));
  else workbench.append(button('Compare recent orders',()=>focusOrder(''),busy));
  const funds=tile(finance,'Financial reconciliation',f.stopped?'Safety stop':f.applied+' applied · '+f.deferred+' deferred',
   f.examined+' examined · '+f.review+' for review');
  funds.append(button('Review financial evidence',()=>go('Finances'),busy));
  panel.insertBefore(grid,panel.querySelector('.relay-details'));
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
   selectedLocal.clear();localOffset=0;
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
