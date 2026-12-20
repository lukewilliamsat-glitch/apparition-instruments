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
