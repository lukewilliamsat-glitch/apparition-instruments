import QR from '../../initiation/qr.mjs';
import {fmt} from '../../lab/ui.mjs';

// 6 × 4 inch landscape at 300 pixels per inch. Fixed artwork only.
export async function render({label,layout,dates,link}){
 const qr=document.createElement('canvas');
 await QR.toCanvas(qr,link,{scale:12,errorCorrectionLevel:'M',margin:4});
 const canvas=document.createElement('canvas');
 canvas.width=1800;canvas.height=1200;
 const c=canvas.getContext('2d',{alpha:false});
 const ink='#151913',brass='#886025';
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
 const text=(value,x,y,size,color=ink,weight=500,max=1660)=>{
  c.font=weight+' '+size+'px system-ui, sans-serif';c.fillStyle=color;c.fillText(value,x,y,max)
 };
 rect(0,0,1800,1200,'#faf6eb');
 rect(0,0,1800,190,ink);
 text('APPARITION   /   INSTRUMENTS',80,113,51,'#eec887',750);
 text('WORKSHOP     +     AFTERCARE',1160,110,32,'#faf6eb',600,560);
 text(label,80,350,90,ink,700,1000);
 text(layout,85,420,43,brass,650,990);
 text('RECORDED AT THE BENCH',85,555,34,brass,750);
 const steps=['Assembled','Continuity checked','Function tested','Archived'];
 steps.forEach((step,i)=>{
  const y=650+100*i;
  rect(85,y-62,940,2,'#cfbd99');
  text('0'+(i+1),85,y,33,brass,650);
  text(step,180,y,41,ink,580,480);
  text(fmt(dates[i]),700,y,38,ink,500,320)
 });
 const mid=1410;
 c.drawImage(qr,mid-qr.width/2,560-qr.height/2);
 c.textAlign='center';
 text('Installation checklist',mid,930,42,ink,700,620);
 text('Scan to open the guide',mid,987,34,brass,550);
 c.textAlign='left';rect(85,1042,1630,3,brass);
 text('apparitioninstruments.co.uk/lab/aftercare/',85,1123,40,ink,600,1560);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Cannot prepare a PNG on this device.')),'image/png'))
}
