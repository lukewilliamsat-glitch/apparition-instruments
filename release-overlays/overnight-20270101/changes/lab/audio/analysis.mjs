
// All amplitudes stay at input gain. No normalisation before comparison.
const validRate=r=>Number.isInteger(r)&&r>=8000&&r<=192000;
export const limit=16;
export const db=a=>20*Math.log10(Math.max(1e-7,a));
const bad=()=>{throw Error('Use a complete mono or stereo WAV, 16/24/32-bit PCM or 32-bit float, at 8–192 kHz.')};
export function readWave(ab,channel='mix'){
 const v=new DataView(ab),u=i=>v.getUint32(i,true),s=i=>v.getUint16(i,true);
 const tag=i=>String.fromCharCode(...new Uint8Array(ab,i,4));
 if(v.byteLength<44||v.byteLength>32*1024**2||tag(0)!=='RIFF'||tag(8)!=='WAVE'||u(4)+8!==v.byteLength)bad();
 let format,channels,rate,align,width,offset,size;
 for(let pos=12;pos+8<=v.byteLength;){
  const len=u(pos+4),name=tag(pos);pos+=8;if(pos+len>v.byteLength)bad();
  if(name==='fmt '){
   if(format||len<16)bad();
   format=s(pos);channels=s(pos+2);rate=u(pos+4);align=s(pos+12);width=s(pos+14)/8;
   if(![1,2].includes(channels)||![2,3,4].includes(width)||!(format===1||format===3&&width===4)||!validRate(rate)||align!==width*channels||u(pos+8)!==rate*align)bad();
  }
  if(name==='data'){if(offset)bad();offset=pos;size=len}
  pos+=len+(len%2);
 }
 if(!offset||!format||size%align||!['left','right','mix'].includes(channel))bad();
 if(size/align<.4*rate||size/align>rate*limit)throw Error('Choose a WAV between 0.4 and '+limit+' seconds long.');
 const data=new Float32Array(size/align);
 function read(i){
  if(format===3)return v.getFloat32(i,true);
  if(width===2)return v.getInt16(i,true)/32768;
  if(width===3)return ((s(i)+(v.getInt8(i+2)<<16)) /8388608);
  return v.getInt32(i,true)/2147483648
 }
 for(let i=0;i<data.length;i++){
  const left=read(offset+i*align),right=channels===2?read(offset+i*align+width):left;
  if(![left,right].every(n=>Number.isFinite(n)&&Math.abs(n)<=8))bad();
  data[i]=channel==='mix'?(left+right)/2:channel==='left'?left:right
 }
 return {data,rate,source:channels===1?'Mono':'Stereo · '+channel}
}
function spectrum(data,rate,centre){
 const n=2**Math.floor(Math.log2(Math.min(data.length,rate*1.8)));
 const re=new Float64Array(n),im=new Float64Array(n);
 const start=Math.max(0,Math.min(data.length-n,Math.floor(centre-n*.23)));
 let sum=0;
 for(let i=0,j=0;i<n;i++){
  const win=.5-.5*Math.cos(2*Math.PI*i/n);sum+=win;
  re[j]=data[start+i]*win;
  let bit=n>>1;while(j&bit){j^=bit;bit>>=1}j|=bit
 }
 for(let width=2;width<=n;width*=2){
  const half=width/2,angle=-2*Math.PI/width;
  for(let k=0;k<half;k++){
   const ca=Math.cos(k*angle),sa=Math.sin(k*angle);
   for(let i=k;i<n;i+=width){
    const j=i+half,a=ca*re[j]-sa*im[j],b=ca*im[j]+sa*re[j];
    re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b
   }
  }
 }
 const step=rate/n,amp=i=>Math.hypot(re[i],im[i])*2/sum;
 const bins=Float32Array.from({length:Math.floor(Math.min(n/2,16000/step))},(_,i)=>db(amp(i)));
 let top=Math.ceil(20/step);
 for(let i=top+1;i<bins.length-1;i++)if(bins[i]>bins[top])top=i;
 const a=bins[top-1],b=bins[top],c=bins[top+1];
 const adjust=(a-c)/((a+c-2*b)*2);
 const dominant=b> -108?step*(top+(Number.isFinite(adjust)&&Math.abs(adjust)<=.5?adjust:0)):null;
 const bands=[50,60,100,120,150,180,200,240].map(hz=>{
  const centre=Math.round(hz/step),side=[],span=Math.max(1,Math.ceil(1/step));
  let high=-140;
  for(let i=centre-span-5;i<=centre+span+5;i++){
   if(i<1)continue;
   if(Math.abs(centre-i)<=span)high=Math.max(high,bins[i]);
   else if(Math.abs(centre-i)>span+1)side.push(bins[i])
  }
  const floor=side.sort((a,b)=>a-b)[Math.floor(side.length/2)];
  return {hz,high,above:high-floor}
 });
 return {bins,step,dominant,bands,start:start/rate,duration:n/rate}
}
export function analyse(data,rate){
 if(!(data instanceof Float32Array)||!validRate(rate)||data.length<rate*.4||data.length>rate*limit)throw Error('Record at least 0.4 seconds and at most '+limit+' seconds.');
 const width=Math.round(rate*.04),windows=[];
 let max=0,peakFrame=0,raw=0,hot=0,power=0;
 for(let i=0;i+width<=data.length;i+=width){
  let sum=0,lo=1,hi=-1;
  for(let j=i;j<i+width;j++){
   const x=data[j];
   if(!Number.isFinite(x)||Math.abs(x)>8)bad();
   if(Math.abs(x)>=.999)hot++;
   sum+=x*x;lo=Math.min(lo,x);hi=Math.max(hi,x)
  }
  power+=sum;raw=Math.max(raw,-lo,hi);
  const value=Math.sqrt(sum/width);
  if(value>max){peakFrame=windows.length;max=value}
  windows.push({t:i/rate,lo,hi,level:db(value)})
 }
 const peak=db(max),dt=width/rate;
 let decay=null;
 if(peak>-90){
  for(let i=peakFrame+1;i+4<=windows.length;i++){
   if(windows.slice(i,i+4).every(w=>w.level<=peak-20)){
    decay=(i-peakFrame)*dt;break
   }
  }
 }
 const length=data.length/rate;
 return {length,rate,windows,hot,peakFrame,peak,raw:db(raw),rms:db(Math.sqrt(power/(windows.length*width))),
  decay,observed:dt*(windows.length-peakFrame-1),...spectrum(data,rate,(peakFrame+.5)*width)}
}
export function balance(a,b){
 if(!a||!b||Math.min(a.peak,b.peak)<-90||a.hot||b.hot)return null;
 return b.peak-a.peak
}
export function logBands(bins,step,count=100,lo=25,hi=12000){
 const end=Math.min(hi,step*(bins.length-1));
 return Array.from({length:count},(_,i)=>{
  const start=lo*(end/lo)**(i/count),stop=lo*(end/lo)**((i+1)/count);
  let value=-140;
  for(let j=Math.max(1,Math.round(start/step));j<=Math.round(stop/step);j++)value=Math.max(value,bins[j]);
  return {hz:start,value}
 })
}
