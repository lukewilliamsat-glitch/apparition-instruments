import {dbFloor,title,bleedSummary} from './analysis.mjs';
export const hz=f=>f<1000?Math.round(f)+' Hz':Number((f/1000).toFixed(2))+' kHz';
export const db=v=>v==null?'Clipped':v<=dbFloor?'≤ −100 dB':(v>=0?'+':'−')+Math.abs(v).toFixed(2)+' dB';
export const names={toneCap:'Tone capacitor',volumePot:'Volume pot',tonePot:'Tone pot'};
export function describe(m){
 if(!m.ok)return m.reason;
 const entries=Object.entries(m.channels),s=entries[0][1];
 return [title(m.wiring)+' · '+s.cableC+' pF cable · '+s.loadR+' MΩ input',...entries.map(([ch,x])=>title(ch)+' · '+x.pickupR+' kΩ / '+x.pickupL+' H / '+x.pickupC+' pF · Vol '+x.volume+' / Tone '+x.tonePosition+' · '+x.volumePot+' / '+x.tonePot+' kΩ · '+x.toneCap+' nF · '+bleedSummary(x)+' bleed')].join('\n');
}
export function finding(s){
 const p=s.largest;
 if(!p||s.points.some(x=>x.delta===null))return 'At least one trace reaches the −100 dB display floor. A zero volume setting grounds the output of this shared-wiper circuit.';
 if(Math.abs(p.delta)<.005)return 'The traces agree within 0.005 dB at all 301 frequencies.';
 return 'Largest sampled change at '+hz(p.hz)+' · B gives '+Math.abs(p.delta).toFixed(2)+' dB '+(p.delta>0?'more':'less')+' output than A.';
}
export const toleranceText=s=>s.percent?title(s.channel)+' '+names[s.part].toLowerCase()+' · '+Number((s.nominal*(1-s.percent/100)).toFixed(3))+'–'+Number((s.nominal*(1+s.percent/100)).toFixed(3))+(s.part==='toneCap'?' nF':' kΩ')+' · '+(s.points.some(p=>p.lo<=dbFloor)?'Clipped at the display floor.':(s.widest.hi-s.widest.lo<.005?'under 0.01':(s.widest.hi-s.widest.lo).toFixed(2))+' dB maximum spread at '+hz(s.widest.hz)+'.'):'Tolerance sweep off';
export function plot(s,width,print=false){
 const small=width<490,W=Math.max(246,Math.round(width)),H=print?211:small?212:Math.round(Math.min(330,Math.max(238,width*.41))),L=small?32:43,R=W-19,T=19,D=H-28;
 const vals=s.points.flatMap(p=>[p.a,p.lo,p.hi]);
 const top=Math.max(0,Math.ceil(Math.max(...vals)/5)*5),bottom=Math.min(top-10,Math.floor(Math.min(...vals)/5)*5);
 const step=[2,5,10,20,25].find(v=>(top-bottom)/v<=6)||25;
 const x=i=>L+(R-L)*i/300,y=v=>T+(D-T)*(top-v)/(top-bottom);
 const xy=(i,k)=>x(i).toFixed(2)+','+y(s.points[i][k]).toFixed(2);
 const path=k=>s.points.map((p,i)=>xy(i,k)).join(' ');
 const ref=print?'#116b69':'#77cfca',trial=print?'#91520b':'#f8bf65',faint=print?'#d2d2cc':'#353832',label=print?'#323534':'#bfc3b9';
 let grid='';
 for(let v=top;v>=bottom;v-=step)grid+='<path stroke="'+faint+'" d="M'+L+' '+y(v)+'H'+R+'"/><text x="'+(L-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>';
 for(const f of [20,30,40,50,60,70,80,90,100,200,300,400,500,600,700,800,900,1000,2000,3000,4000,5000,6000,7000,8000,9000,10000,20000]){
  const a=x(100*Math.log10(f/20)),tick=(small?[20,100,1000,5000,20000]:[20,50,100,200,500,1000,2000,5000,10000,20000]).includes(f);
  grid+='<path opacity="'+(tick?1:.42)+'" stroke="'+faint+'" d="M'+a+' '+T+'V'+D+'"/>';
  if(tick)grid+='<text x="'+a+'" y="'+(H-8)+'" text-anchor="middle">'+(f<1000?f:f/1000+'k')+'</text>';
 }
 const band=s.percent?'<polygon points="'+path('hi')+' '+path('lo').split(' ').reverse().join(' ')+'" fill="'+trial+'" fill-opacity=".28"/>':'';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Voltage transfer in decibels, 20 Hz to 20 kHz. A dashed, B solid."><g fill="'+label+'" font-size="'+(small?10:11)+'" font-family="monospace">'+grid+'</g>'+band+
 '<polyline points="'+path('b')+'" fill="none" stroke="'+trial+'" stroke-width="2.7"/><polyline points="'+path('a')+'" fill="none" stroke="'+ref+'" stroke-width="2.1" stroke-dasharray="6 5"/>'+
 (print?'':'<g data-marker><path stroke="#ece3d2" stroke-opacity=".6" d="M0 '+T+'V'+D+'"/><circle r="4.6" fill="'+ref+'" stroke="#111"/><circle r="3.5" fill="'+trial+'" stroke="#111"/></g>')+'</svg>';
 return {svg,x,y,index:(offset)=>Math.max(0,Math.min(300,Math.round(300*(offset-L)/(R-L))))};
}
export function bindChart(panel,s,index,move){
 const canvas=panel.querySelector('.ar-chart'),range=panel.querySelector('[data-frequency]');
 let axes;
 function point(i){
  const row=s.points[i],marker=canvas.querySelector('[data-marker]');
  marker.setAttribute('transform','translate('+axes.x(i)+' 0)');
  marker.firstElementChild.nextElementSibling.setAttribute('cy',axes.y(row.a));marker.lastElementChild.setAttribute('cy',axes.y(row.b));
  for(const [key,str] of Object.entries({hz:hz(row.hz),a:db(row.a),b:db(row.b),delta:db(row.delta)}))panel.querySelector('[data-read="'+key+'"]').textContent=str;
  range.value=String(i);range.setAttribute('aria-valuetext',hz(row.hz)+', A '+db(row.a)+', B '+db(row.b)+', change '+db(row.delta));index=i;move(i);
 }
 function paint(){axes=plot(s,canvas.clientWidth);canvas.innerHTML=axes.svg;point(index);}
 paint();
 const observer=new ResizeObserver(paint);observer.observe(canvas);
 range.oninput=()=>point(+range.value);
 function probe(e){const r=canvas.getBoundingClientRect();point(axes.index(e.clientX-r.left));}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);probe(e);};
 canvas.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)probe(e);};
 panel.querySelector('[data-jump]').onclick=()=>point(s.points.indexOf(s.largest));
 return ()=>observer.disconnect();
}
