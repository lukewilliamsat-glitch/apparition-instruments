import QR from '../../initiation/qr.mjs';
import {validateReceipt,categories,url} from '../../verified/measurement.mjs';
// High-contrast square artwork. All marks and text fit within a circle for
// round label stock. Render the QR at an integer number of pixels per module.
export async function receipt(data,code){
 validateReceipt(data,code);
 const c=document.createElement('canvas'),mark=document.createElement('canvas');
 c.width=c.height=1200;
 const g=c.getContext('2d',{alpha:false});
 g.fillStyle='#fff';g.fillRect(0,0,1200,1200);g.fillStyle=g.strokeStyle='#090908';
 g.lineWidth=4;g.beginPath();g.arc(600,600,552,0,Math.PI*2);g.stroke();
 const row=(s,y,px,width,face='system-ui')=>{
  g.font='700 '+px+'px '+face;g.textAlign='center';g.fillText(s,600,y,width)
 };
 row('APPARITION',154,53,476);
 row('V E R I F I E D',197,33,440);
 const link=url(code),options={margin:4,errorCorrectionLevel:'M'};
 const scale=Math.floor(665/(QR.create(link,options).modules.size+8));
 await QR.toCanvas(mark,link,{...options,scale});
 g.drawImage(mark,(1200-mark.width)>>1,Math.round(549-mark.height/2));
 row(categories[data.category],907,40,725);
 row(data.issued+'   /   '+data.readings.length+' readings',962,35,640);
 row(code.slice(0,18),1012,30,520,'monospace');
 row(code.slice(18),1050,30,450,'monospace');
 return new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(Error('QR card unavailable.')),'image/png'))
}
