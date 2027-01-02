// All geometry in millimetres. The page and single-label exports share one drawing.
import QR from '../../initiation/qr.mjs';
import {categories,validateReceipt,url,display,delta,percent} from '../../verified/measurement.mjs';
const plain=s=>String(s).replaceAll('Ω','Ohm').replaceAll('·','/').replace(/[^ -~]/g,'?');
const unitLine=rows=>rows.map(r=>r.value/1000).join(' / ')+(rows[0].key[0]==='c'?' nF':' kOhm');
function caption(data,result){
 const rows=data.readings;
 if(['cap','pot'].includes(data.category)&&rows.length<=2){
  const detail=result.pairs.length?result.pairs[0].difference.toFixed(2)+'% spread':percent(delta(rows[0].value,rows[0].nominal))+' from nominal';
  return [unitLine(rows),display(rows[0].key,rows[0].nominal)+' nominal / '+detail]
 }
 if(data.category==='bleed'){
  const part=key=>rows.filter(r=>r.key[0]===key).map(x=>x.value/1000);
  const caps=part('b'),resistors=part('r');
  if(caps.length)return [caps.join(' / ')+' nF',resistors.length?resistors.join(' / ')+' kOhm':'Treble bleed / '+data.issued]
 }
 return [categories[data.category],rows.length+' readings / '+data.issued]
}
export function marks(data,code){
 const test=!data&&!code;
 const result=test?null:validateReceipt(data,code);
 const [title,detail]=test?['TEST PRINT','50 mm / No certificate']:caption(data,result);
 const link=test?'https://apparitioninstruments.co.uk/verified/?print=50mm-round-label-calibration-only':url(code);
 const qr=QR.create(link,{errorCorrectionLevel:'M'}).modules;
 const list=[['ring',25,25,22.95,.16]];
 const row=(text,y,h,width,mono=false)=>list.push(['text',plain(text),y,h,width,mono]);
 row('APPARITION',6.4,2.22,20);
 row(test?'C A L I B R A T I O N':'V E R I F I E D',8.5,1.36,21);
 // Store each horizontal run as a single rectangle. Leave four quiet modules on every side.
 const size=26.5,step=size/(qr.size+8),start=25-size/2+4*step,top=8.75+4*step;
 for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;){
  if(!qr.get(y,x)){x++;continue}
  const left=x;
  while(x<qr.size&&qr.get(y,x))x++;
  list.push(['ink',start+left*step,top+y*step,(x-left)*step,step])
 }
 row(title,36.5,2.02,34.6);
 row(detail,39.45,1.53,32.2);
 row(test?'SCAN TO OPEN THE':code.slice(0,18),42.1,1.47,23.5,true);
 row(test?'VERIFICATION PAGE':code.slice(18),44.1,1.47,21,true);
 return list
}
export function png(list){
 const canvas=document.createElement('canvas'),x=24;
 canvas.width=canvas.height=50*x;
 const g=canvas.getContext('2d',{alpha:false});
 g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);g.fillStyle=g.strokeStyle='black';
 for(const [kind,a,b,c,d,mono] of list){
  if(kind==='ring'){g.lineWidth=d*x;g.beginPath();g.arc(a*x,b*x,c*x,0,Math.PI*2);g.stroke()}
  if(kind==='ink'){
   const left=Math.round(a*x),top=Math.round(b*x);
   g.fillRect(left,top,Math.round((a+c)*x)-left,Math.round((b+d)*x)-top)
  }
  if(kind==='text'){
   g.font='bold '+(c*x)+'px '+(mono?'monospace':'Arial, sans-serif');
   g.textAlign='center';g.fillText(a,25*x,b*x,d*x)
  }
 }
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not render that label.')),'image/png'))
}
// One A4 page with fixed geometry and base PDF fonts, no raster dependency.
const n=x=>String(+x.toFixed(4)),quoted=s=>plain(s).replace(/[()\\]/g,'\\$&');
function circle(x,y,r,ink){
 const k=r*.55228475;
 let s=n(x+r)+' '+n(y)+' m ';
 for(const row of [[x+r,y+k,x+k,y+r,x,y+r],[x-k,y+r,x-r,y+k,x-r,y],[x-r,y-k,x-k,y-r,x,y-r],[x+k,y-r,x+r,y-k,x+r,y]])
  s+=row.map(n).join(' ')+' c ';
 return n(ink)+' w '+s+'S\n'
}
function printed(text,x,y,size,width,mono=false,center=true){
 const g=document.createElement('canvas').getContext('2d');
 g.font='bold 1000px Arial, sans-serif';
 const span=(mono ? .6*text.length:g.measureText(text).width/1000)*size;
 const f=Math.min(1,width/(span||1));
 return 'BT /'+(mono?'B':'A')+' '+n(size)+' Tf '+n(f)+' 0 0 1 '+n(center?x-span*f/2:x)+' '+n(297-y)+' Tm ('+quoted(text)+') Tj ET\n'
}
function encode(body){
 const parts=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.2756 841.8898] /Resources << /Font << /A 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>',
  '<< /Length '+body.length+' >>\nstream\n'+body+'endstream'
 ];
 let src='%PDF-1.4\n',offsets='0000000000 65535 f \n';
 parts.forEach((part,i)=>{offsets+=String(src.length).padStart(10,'0')+' 00000 n \n';src+=(i+1)+' 0 obj\n'+part+'\nendobj\n'});
 return new Blob([src+'xref\n0 7\n'+offsets+'trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n'+src.length+'\n%%EOF\n'],{type:'application/pdf'})
}
export function sheet(lists,proof=false){
 if(!lists.length||lists.length>12)throw Error('Choose one to twelve certificates on this page.');
 let body='q 2.83464567 0 0 2.83464567 0 0 cm\n';
 body+=printed('APPARITION INSTRUMENTS',22,15,3.35,91,false,false);
 body+=printed(proof?'TEST PRINT  /  50 mm':'VERIFIED  /  50 mm',164,15,2.5,50);
 body+='.24 w 22 276 m 188 276 l S\n';
 lists.forEach((list,i)=>{
  const x=22+i%3*58,y=30+Math.floor(i/3)*59;
  body+='.62 G '+circle(x+25,297-y-25,25,.1)+'0 G\n';
  let paint='';
  for(const [kind,a,b,c,d,mono] of list){
   if(kind==='ring')body+=circle(x+a,297-y-b,c,d);
   if(kind==='text')body+=printed(a,x+25,y+b,c,d,mono);
   if(kind==='ink')paint+=[x+a,297-y-b-d,c,d].map(n).join(' ')+' re\n'
  }
  body+=paint+'f\n'
 });
 body+='0.2 w 22 21 m 22 17 l 72 17 l 72 21 l S\n';
 body+=printed('50 mm / check before cutting',22,286,2.25,54,false,false);
 body+=printed('Print at 100% on plain A4 or full-sheet adhesive paper.',84,278,2.45,106,false,false);
 body+=printed('Cut around the outer circle. Scan each code before use.',84,283,2.45,106,false,false);
 return encode(body+'Q\n')
}
