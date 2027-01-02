export const categories={lp:'Les Paul / SG harness',pr:'PRS-style harness',te:'Tele-style harness',st:'Strat-style harness',other:'Custom harness',cap:'Capacitor',pot:'Potentiometer',bleed:'Treble bleed',custom:'Custom assembly'};
const names={v:'Volume pot',t:'Tone pot',c:'Tone capacitor',b:'Bleed capacitor',r:'Bleed resistor'};
export const isCode=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
export function label(key,category){
 const name=category==='cap'?'Capacitor':category==='pot'?'Potentiometer':names[key[0]];
 return name+' '+(Number(key[1])+1)
}
export const unit=key=>['b','c'].includes(key[0])?'nF':'kΩ';
export const display=(key,n)=>n/1000+' '+unit(key);
export const delta=(v,n)=>100*(v-n)/n;
export const spread=(a,b)=>100*Math.abs(a-b)/Math.min(a,b);
export const percent=x=>(x>0?'+':'')+x.toFixed(2)+'%';
export const url=code=>'https://apparitioninstruments.co.uk/verified/#'+code;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function assess(rows,pair){
 if(!Array.isArray(rows)||!rows.length||rows.length>10||!integer(pair,0,2000))throw Error('Check the measurements and pair limit.');
 const seen=new Map(),pairs=[],errors=[];
 for(const r of rows){
  const {key,nominal,value,tol}=r;
  if(typeof key!=='string'||!(/^[vtcbr][01]$/).test(key)||seen.has(key)||!integer(nominal,1,2000000)||!integer(value,1,9999999)||!integer(tol,1,2500))throw Error('Complete each reading and tolerance.');
  if(Math.abs(value-nominal)*10000>nominal*tol)errors.push(key+' is outside tolerance');
  if(key[1]==='1'){
   const previous=seen.get(key[0]+'0');
   if(previous&&previous.nominal===nominal){
    const difference=spread(value,previous.value);
    const pass=pair===0||Math.abs(value-previous.value)*10000<=Math.min(value,previous.value)*pair;
    pairs.push({a:previous.key,b:key,difference,pass});
    if(!pass)errors.push(previous.key+' and '+key+' exceed the pair limit')
   }
  }else if(seen.has(key[0]+'1'))throw Error('Check the order of the readings.');
  seen.set(key,r)
 }
 if(pair&&!pairs.length)errors.push('Use matching nominal values or set the pair limit to zero');
 return {pairs,errors,pass:!errors.length}
}
export function validateReceipt(value,code){
 if(!isCode(code)||value?.status!=='issued'||value.code!==code.toLowerCase()||typeof value.category!=='string'||!Object.hasOwn(categories,value.category)||
    !/^20\d\d-\d\d-\d\d$/.test(value.issued)||new Date(value.issued).toISOString().slice(0,10)!==value.issued)throw Error('Check the certificate code.');
 const a=assess(value.readings,value.pair);
 if(!a.pass)throw Error('Check the measurement record.');
 return a
}
export function pairsText(result,data){
 return result.pairs.map(x=>label(x.a,data.category)+' & '+label(x.b,data.category)+' · '+x.difference.toFixed(2)+'% spread'+(data.pair?' · limit '+data.pair/100+'%':'')).join(' / ')
}
