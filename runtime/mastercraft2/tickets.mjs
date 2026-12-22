import QR from '../../initiation/qr.mjs';
import {guidePath,referenceFor,site} from '../../initiation/v1/reference.mjs';

function element(tag,cls,text){
 const el=document.createElement(tag);el.className=cls;
 if(text)el.textContent=text;
 return el;
}
export function matrix(path){
 const {modules}=QR.create(site+path,{errorCorrectionLevel:'M'});
 // Four clear modules on all sides. Vector paths keep the quiet zone sharp on paper.
 const n=modules.size,d=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(modules.get(y,x))d.push('M'+(4+x)+' '+(4+y)+'h1v1h-1z');
 return {size:n+8,ink:d.join('')};
}
function ticket(path,label,caption){
 const box=element('div','mc-ticket'),link=element('a','mc-scan');
 link.href=site+path;link.rel='noopener noreferrer';link.target='_blank';link.setAttribute('aria-label',label);
 const {size,ink}=matrix(path);
 const svg=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
 const code=svg('svg'),paper=svg('rect'),trace=svg('path');
 code.setAttribute('viewBox','0 0 '+size+' '+size);
 code.setAttribute('shape-rendering','crispEdges');
 paper.setAttribute('width','100%');paper.setAttribute('height','100%');paper.setAttribute('fill','#fff');
 trace.setAttribute('d',ink);trace.setAttribute('fill','#000');code.append(paper,trace);link.append(code);
 const text=element('div','mc-caption');
 text.append(element('strong','',label),element('small','',caption),element('small','',site.slice(8)+path));
 box.append(link,text);return box;
}
function componentTag(p){
 const path=referenceFor(p.members[0].symbol);
 return ticket(path,'Component guide',p.name+' · '+p.id.slice(0,8).toUpperCase());
}
function assemblyTag(c,serial){
 return ticket(guidePath(c),'Les Paul installation · V1',serial+' · '+c.wiring+' · Neck '+c.neckCap+' µF · Bridge '+c.bridgeCap+' µF · Bleed '+c.bleed);
}
export function componentTicket(box,p){box.append(componentTag(p));}
export function installationTicket(box,c,serial){box.append(assemblyTag(c,serial));}
export function packLabels(plan){
 const labels=[];
 for(const row of plan.list){
  for(const link of row.links)labels.push(componentTag(link.proof));
  if(row.test)labels.push(assemblyTag(row.test.circuit,row.test.serial));
 }
 const pages=[];
 while(labels.length){
  const page=element('div','mw-sheet mc-cut');
  page.append(element('div','mw-band','APPARITION  /  PARCEL INSERTS'),...labels.splice(0,5));pages.push(page);
 }
 return pages;
}
