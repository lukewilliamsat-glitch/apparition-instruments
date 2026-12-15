import {reportRange,validateRange} from './omniscience/model.mjs';
export function controls(d){
 const node=(tag,text,cls='')=>{const n=d.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n};
 const box=(title,cls='')=>{const n=node('section',null,'cp-box '+cls);if(title)n.append(node('h3',title));return n};
 const paths={
  package:'M3 7L12 2L21 7V17L12 22L3 17Z M3 7L12 12L21 7 M12 12V22 M8 5L16 9',
  truck:'M2 17V5H14V17H8 M14 9H19L22 13V17H20 M4 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M16 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  layers:'M2 7L12 2L22 7L12 12Z M2 12L12 17L22 12 M2 17L12 22L22 17',
  alert:'M2 21L12 3L22 21Z M12 10V14 M12 17V18',
  pulse:'M1 12H7L10 4L14 20L17 12H23',
  file:'M5 2H15L20 7V22H5Z M9 10H16 M9 14H16 M9 18H13',
  plus:'M12 3V21 M3 12H21',arrow:'M5 12H19 M13 6L19 12L13 18'
 };
 function icon(key){
  const ns='http://www.w3.org/2000/svg',svg=d.createElementNS(ns,'svg'),p=d.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',paths[key]||paths.file);svg.append(p);return svg
 }
 function card(title,value,kind,tone='',tag='div'){
  const n=node(tag,null,'cp-card '+tone),copy=node('div');copy.append(node('span',title),node('strong',value??'Unavailable'));n.append(icon(kind),copy);return n
 }
 function period(change){
  const wrap=node('div',null,'cp-range'),select=node('select'),custom=node('div'),start=node('input'),end=node('input'),apply=node('button','Apply'),error=node('span');
  error.setAttribute('role','alert');apply.type='button';
  select.setAttribute('aria-label','Reporting period');
  for(const [v,t] of [['day','Today'],['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days'],['month','Month to date'],['year','Year to date'],['12m','Last 12 months'],['custom','Custom range']]){
   const option=node('option',t);option.value=v;select.append(option)
  }
  const today=reportRange('day').to,iso=n=>new Date(n).toISOString().slice(0,10);
  start.type=end.type='date';start.max=end.max=today;start.setAttribute('aria-label','From');end.setAttribute('aria-label','To');
  select.value='30';custom.hidden=true;custom.append(start,end,apply);wrap.append(select,custom,error);
  function update(){
   error.textContent='';const v=select.value;
   const date=new Date(today);date.setUTCFullYear(date.getUTCFullYear()-1);
   try{
    const range=v==='custom'?validateRange(start.value,end.value):v==='12m'?{from:iso(+date+86400000),to:today}:
     Number(v)?{from:iso(Date.parse(today)-(Number(v)-1)*86400000),to:today}:reportRange(v);
    if(range.to>today)throw Error('Choose an end date up to today.');
    start.value=range.from;end.value=range.to;change(range,v==='custom'?range.from+' – '+range.to:select.selectedOptions[0].textContent)
   }catch(e){error.textContent=e.message}
  }
  select.onchange=()=>{custom.hidden=select.value!=='custom';error.textContent='';if(custom.hidden)update()};
  apply.onclick=update;update();return wrap
 }
 return {node,box,icon,card,period}
}
