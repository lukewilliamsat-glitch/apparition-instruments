// Fixed page dimensions and raw vector strokes avoid browser page margins.
// X and Y are in mm from the top left. All annotations are fixed ASCII.
const point=72/25.4;
const f=n=>Number(n.toFixed(4));
const fmt=n=>n.toFixed(2);
const label=s=>String(s).replace(/[^\x20-\x7e]/g,'?').replace(/[()\\]/g,'\\$&');
function pdf(pages,width,height){
 const objects=['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
  '<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>4+i*2+' 0 R').join(' ')+'] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(const content of pages){
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(width*point)} ${f(height*point)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length+2} 0 R >>`);
  objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`)
 }
 let src='%PDF-1.4\n',offsets='0000000000 65535 f \n';
 objects.forEach((obj,i)=>{offsets+=String(src.length).padStart(10,'0')+' 00000 n \n';src+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const start=src.length;
 return src+`xref\n0 ${objects.length+1}\n${offsets}trailer\n<< /Root 1 0 R /Size ${objects.length+1} >>\nstartxref\n${start}\n%%EOF\n`
}
export function template(g,s,paper='a4'){
 const [w,h]=paper==='letter'?[279.4,215.9]:[297,210];
 const span=Math.floor(w-56),step=span-20;
 const count=Math.max(1,Math.ceil((g.overall+10-20)/step)),pages=[];
 for(let i=0;i<count;i++){
  const from=step*i-5,mid=h/2,X=x=>28+x-from;
  let stream=`q ${point.toFixed(9)} 0 0 ${(-point).toFixed(9)} 0 ${f(h*point)} cm\n`;
  const line=(x,y,x2,y2,l=.18,grey=0)=>stream+=`${grey} G ${l} w ${f(x)} ${f(y)} m ${f(x2)} ${f(y2)} l S\n`;
  const text=(x,y,v,size=3)=>stream+=`0 g BT /F1 ${size} Tf 1 0 0 -1 ${f(x)} ${f(y)} Tm (${label(v)}) Tj ET\n`;
  const segment=([x,y],[x2,y2],...a)=>line(X(x),mid+y,X(x2),mid+y2,...a);
  text(16,17,'APPARITION     /     FRETBOARD   +   SCALE     /     '+(i+1)+' OF '+count,4.2);
  text(w-80,17,'1 : 1    /    '+(paper==='letter'?'US LETTER':'A4')+'    /    MILLIMETRES');
  text(16,26,`Bass ${s.bass}"    /    Treble ${s.treble}"    /    Neutral fret ${g.neutral}    /    ${s.frets} frets    /    Nut centres ${s.spread} mm    /    Bridge centres ${s.bridge} mm`);
  text(16,33,'Bass side at top. Join matching crosses. X origin is the earliest nut contact. Centre line is the longitudinal datum.');
  text(16,39,'SCALE LINE IS UNCOMPENSATED. Check saddle travel, hardware footprint, neck and string margins separately.');
  stream+=`q 28 46 ${span} 118 re W n\n`;
  line(28,mid,28+span,mid,.12,.64);
  for(const p of g.paths)segment(p.a,p.b,.11,.56);
  for(const {n,ends:[a,b]} of [...g.lines,{n:'S',ends:g.at(1)}]){
   const ext=(p,q)=>[p[0]+(p[0]-q[0])*4/(b[1]-a[1]),p[1]+Math.sign(p[1]-q[1])*4];
   segment(ext(a,b),ext(b,a),(n===0||n==='S') ? .28 : .16);
   text(X(a[0])-1,mid+a[1]-6,n===0?'N':n,2.6);
   if(n===g.neutral)text(X(b[0])-3,mid+b[1]+9,'REF',2.5)
  }
  for(const {a,b} of g.paths)for(const [x,y] of [a,b]){
   line(X(x)-.8,mid+y,X(x)+.8,mid+y,.18);
   line(X(x),mid+y-.8,X(x),mid+y+.8,.18)
  }
  for(const k of [i,i+1])if(k>0&&k<count){
   const x=X(k*step+5);
   for(const y of [52,158]){line(x-4,y,x+4,y);line(x,y-4,x,y+4);text(x+4.5,y+.9,String.fromCharCode(64+k),2.7)}
  }
  stream+='Q\n';
  line(18,80,18,130);line(16,80,20,80);line(16,130,20,130);text(13,76,'50 mm',2.8);
  line(24,182,124,182,.2);
  for(let n=0;n<=10;n++)line(24+10*n,182,24+10*n,n%5?179:177);
  text(24,188,'100 mm   /   CHECK HORIZONTAL AND VERTICAL BARS BEFORE USE',2.7);
  text(140,180,'Print actual size. Disable fit and borderless expansion.',3.1);
  text(140,187,'N = nut witness line    S = scale    REF = perpendicular fret',2.9);
  text(24,197,`Projected nut centres from bass edge (mm)     ${g.paths.map(v=>fmt(v.y)).join('    /    ')}    |    ${s.spacing==='equal'?'Equal centres':'Equal clear gaps'}`,2.9);
  pages.push(stream+'Q\n')
 }
 return pdf(pages,w,h)
}
export function vector(g){
 const paths=g.paths.map(p=>`<line x1="${f(p.a[0])}" y1="${f(p.a[1])}" x2="${f(p.b[0])}" y2="${f(p.b[1])}"/>`).join('');
 const lines=g.lines.concat({ends:g.at(1)}).map(({ends:[a,b]})=>`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}"/>`).join('');
 const w=f(g.overall+20);
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="120mm" viewBox="-10 -60 ${w} 120"><title>Apparition | Construction lines in mm. Uncompensated scale. Check reference bar.</title><g id="strings" stroke="#888" stroke-width=".1">${paths}</g><g id="frets-and-uncompensated-scale" stroke="#111" stroke-width=".15">${lines}</g><path stroke="#000" stroke-width=".2" d="M0 48v4m0-2h100m0-2v4"/><text x="104" y="51" font-family="sans-serif" font-size="3">100 mm</text></svg>`
}
