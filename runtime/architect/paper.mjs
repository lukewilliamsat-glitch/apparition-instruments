import {drawCircuit} from '../../wiring-generator/render.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {finding,toleranceText,plot,describe} from './graph.mjs';
import {esc} from './parts.mjs';
import {layoutInfo} from '../../wiring-generator/model.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
export function identity(c){
 const {guitar,wiring,position}=c.state;
 return [layoutInfo[guitar]?.label||'Custom instrument',wiring+' wiring','Selector '+position].join(' · ');
}
function download(name,data,type){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
 a.download='Apparition-'+name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function csv(rows){
 return rows.map(row=>row.map(v=>typeof v==='number'?String(v):'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
}
export function table(headers,rows){
 return '<table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
const bom=['Qty','Component','Nominal specification'];
const wires=['Wire','From terminal','To terminal'];
const heading=(title,c)=>'<header><b>APPARITION INSTRUMENTS</b><span>SIGNAL FORGE</span></header><h1>'+title+'</h1><p>'+esc(identity(c))+'</p>';
export const limits='Illustrative voltage transfer from an ideal 1 V source per active pickup. Two pickups use equal in-phase sources and one shared output load. Actual pickup phase, string motion, component losses and amplifier sound can differ.';
export function notes(s,a,b){
 return '<section>'+heading('Electrical comparison',b.circuit)+plot(s,720,true).svg+
 '<p>A · Original (dashed) &nbsp; / &nbsp; B · Trial (solid) &nbsp; / &nbsp; dB relative to source, frequency in Hz</p><h2>A · '+esc(identity(a.circuit))+'</h2><p>'+esc(describe(a.model))+'</p><h2>B · '+esc(identity(b.circuit))+'</h2><p>'+esc(describe(b.model))+'</p><h2>'+esc(finding(s))+'</h2><p>'+esc(toleranceText(s))+'</p><p>'+limits+(s.percent?' The shaded band samples one component at nine values within the chosen tolerance. No tolerance is guaranteed.':'')+'</p></section>';
}
export function readings(s){
 download('response.csv',csv([['Hz','A dB','B dB','B minus A dB (blank at floor)','B low dB','B high dB','Channel','Component','Tolerance percent'],...s.points.map(p=>[p.hz,p.a,p.b,p.delta,p.lo,p.hi,s.channel,s.part,s.percent])]),'text/csv');
}
export function showBuild(host,c,d,comparison,applied,inspect){
 const diagram=drawCircuit(c,{exporting:true,mode:'trace'});
 const image='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(diagram);
 const items=d.items.map(p=>[1,p.label,p.value]),edges=d.links.map(x=>[x.id,x.from,x.to]);
 const desc='Logical requirements only. Verify pinouts, shaft lengths, mounting space and conductor colours before soldering. Wire lengths and consumables are excluded.';
 const printable='<section>'+heading('Wiring diagram',c)+'<img alt="Rear wiring diagram" src="'+image+'"><p>'+desc+'</p></section>'+
 '<section>'+heading('Component schedule',c)+table(bom,items)+'<p>'+desc+'</p><h2>Graph checks</h2><p>'+esc(d.checks.map(a=>a[1]).join(' '))+' These checks describe the diagram only. Test continuity on the finished instrument.</p></section>'+
 '<section>'+heading('Connection list',c)+table(wires,edges)+'</section>'+comparison;
 host.innerHTML='<div class="ar-panel"><div class="ar-line"><h3>Wiring diagram</h3><button data-print class="ar-primary">Print / PDF</button></div><img class="ar-paper" alt="Rear wiring diagram" src="'+image+'"><div class="ar-line"><button data-svg>Wiring SVG</button><button data-bom>Parts CSV</button><button data-edges>Connections CSV</button></div><p>'+desc+'</p><details><summary>Component schedule · '+items.length+'</summary>'+table(bom,items)+'</details><details><summary>Connections · '+edges.length+'</summary>'+table(wires,edges)+'</details></div>'+
 '<div class="ar-panel"><h3>Circuit checks</h3><dl>'+d.checks.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><p>Check continuity on the finished instrument.</p><button data-locate>Inspect components</button><hr><h3>Source the parts</h3><div data-kit></div></div>';
 const frame=document.createElement('iframe');frame.title='Local circuit print preview';frame.tabIndex=-1;frame.className='ar-print';frame.setAttribute('aria-hidden','true');
 const print=host.querySelector('[data-print]');print.disabled=true;
 frame.onload=()=>{if(frame.contentDocument?.querySelector('section img')?.naturalWidth)print.disabled=false;};
 frame.srcdoc='<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>Apparition · Circuit study</title><style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#22241f;font:10pt/1.35 Arial}header{display:flex;justify-content:space-between;color:#654d28;border-bottom:2px solid #a87a38;font:10pt monospace;letter-spacing:.1em;padding-bottom:3mm}section+section{break-before:page}h1{font:25pt Georgia;margin:4mm 0 1mm}p{white-space:pre-line;margin:2mm 0 4mm}img{width:100%;max-height:205mm;object-fit:contain}table{width:100%;border-collapse:collapse;font:8.5pt/1.3 monospace;table-layout:fixed}th,td{text-align:left;padding:1.2mm;border-bottom:1px solid #c8bfad;overflow-wrap:anywhere}th{color:#684005}section:nth-child(2) th:first-child{width:12%}tr,h2{break-inside:avoid}h2{font:14pt Georgia;margin:5mm 0 1mm;break-after:avoid}svg{width:100%}</style><body>'+printable+'</body></html>';
 host.append(frame);
 print.onclick=()=>frame.contentWindow.print();
 host.querySelector('[data-svg]').onclick=()=>download('wiring.svg',diagram,'image/svg+xml');
 host.querySelector('[data-bom]').onclick=()=>download('parts.csv',csv([['ID',...bom],...items.map((r,i)=>[d.items[i].id,...r])]),'text/csv');
 host.querySelector('[data-edges]').onclick=()=>download('connections.csv',csv([wires,...edges]),'text/csv');
 host.querySelector('[data-locate]').onclick=inspect;
 const kit=host.querySelector('[data-kit]');
 if(!applied){kit.innerHTML='<p>Apply the trial in Compare to update Forge and check current kit and component options.</p>';return;}
 const link=document.querySelector('#forge-kit');
 if(link&&!link.hidden&&link.getAttribute('href')){
  const builder=document.createElement('a');builder.href=link.href;builder.textContent='Review in Kit Builder →';kit.append(builder);
 }
 const reason=document.createElement('p');reason.textContent=document.querySelector('#forge-kit-limit')?.textContent||'Confirm fit and availability in Kit Builder.';kit.append(reason);
 kit.insertAdjacentHTML('beforeend','<p>Individual parts match nominal values only. Verify shaft, fit and ratings separately. Ordering parts and ordering a kit are separate options.</p><div class="ar-line"><button data-check>Find matching parts</button><a href="/basket/">Basket →</a></div><div data-offers></div>');
}
