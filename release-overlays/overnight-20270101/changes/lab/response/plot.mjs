
import {frequency} from '../../circuit-forge/iv/model.mjs';
export function graph(a,b,reading){
 const values=[...a,...b.lo,...b.hi,...b.nominal,...(reading?.trace||[])].filter(Number.isFinite);
 const top=Math.max(5,Math.ceil(Math.max(...values)/5)*5),bottom=Math.min(-20,5*Math.floor(Math.min(...values)/5));
 const step=5*Math.ceil((top-bottom)/30);
 const X=i=>(58+i*2.14).toFixed(2),Y=db=>(16+235*(top-db)/(top-bottom)).toFixed(2);
 const points=line=>line.map((v,i)=>v==null?'':X(i)+','+Y(v)).filter(Boolean);
 const path=(line,ink,extra='')=>`<polyline points="${points(line).join(' ')}" fill="none" stroke="${ink}" stroke-width="2.6" ${extra}/>`;
 const h=[],v=[];
 for(let db=top;db>=bottom;db-=step)h.push(`<path d="M58 ${Y(db)}H700" stroke="#495043"/><text text-anchor="end" x="49" y="${+Y(db)+4}">${db}</text>`);
 for(const f of [20,50,100,200,500,1000,2000,5000,10000,20000]){
  const x=X(100*Math.log10(f/20));
  v.push(`<path d="M${x} 16V251" stroke="#373d34"/><text x="${x}" y="276" text-anchor="middle">${f<1000?f:f/1000+'k'}</text>`)
 }
 return `<svg width="100%" viewBox="0 0 730 290" role="img" aria-label="Frequency response, 20 Hz to 20 kHz. Use the frequency control for exact values." font-size="13" fill="#e3e2d6">
 ${v.join('')}${h.join('')}<polygon points="${[...points(b.lo),...points(b.hi).reverse()].join(' ')}" fill="#ebb86c" opacity=".25"/>
 ${path(a,'#97e3ce','stroke-dasharray="8 5"')}${path(b.nominal,'#ffce7e')}${reading?path(reading.trace,'#cfb6fa','stroke-dasharray="3 3"'):''}
 <path id="cursor" d="M58 14V252" stroke="#fff" stroke-dasharray="2 3"/></svg>`
}
export const centre=i=>2.14*i;
export function peak(line){
 const n=line.indexOf(Math.max(...line));return n===0||n===300||line[n]<-100?'No interior peak':Math.round(frequency(n))+' Hz'
}
