export function aggregate(rows,range){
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
