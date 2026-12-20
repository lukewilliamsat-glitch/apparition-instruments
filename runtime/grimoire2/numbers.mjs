export function marking(value){
 const code=value.trim().toUpperCase();
 if(!/^[1-9][0-9][0-7][JKM]?$/.test(code))throw Error('Enter a three-digit value code, optionally followed by J, K or M. Leave out series, voltage and date.');
 const pf=Number(code.slice(0,2))*10**Number(code[2]),tol=({J:5,K:10,M:20})[code[3]];
 return {code,pf,tol};
}
const ratio=n=>BigInt(n);
function scaled(raw,decimals){
 if(!new RegExp('^\\d{1,7}(?:\\.\\d{1,'+decimals+'})?$').test(raw))throw Error('Enter a positive number with up to '+decimals+' decimal places.');
 const [base,tail='']=raw.split('.');
 return ratio(base+tail.padEnd(decimals,'0'));
}
export function matching(nominal,spec,limit,values){
 if(![2,4].includes(values.length))throw Error('Enter a pair or a quad.');
 const target=scaled(nominal,6),tolerance=scaled(spec,2),allowed=scaled(limit,2);
 const numbers=values.map(raw=>scaled(raw,6));
 if(target<=0n||numbers.some(x=>x<=0n))throw Error('Nominal and measured values must be greater than zero.');
 if(tolerance>10000n||allowed>2000n)throw Error('Use 0–100% for part tolerance and 0–20% for the match limit.');
 const sorted=numbers.slice().sort((a,b)=>a<b?-1:a>b?1:0),min=sorted[0],distance=sorted.at(-1)-min;
 return {percent:Number(distance)*100/Number(min),within:distance*10000n<=min*allowed,
 inside:numbers.map(n=>(target>n?target-n:n-target)*10000n<=target*tolerance)};
}
export function scan(value){
 return String(value).toLowerCase().replace(/\b(?:volume rolled (?:back|down)|rolling (?:back|down)|turn down)\b/g,'volume down').replace(/\b(?:turning|turn|rolled|rolling|lose|losing|work|works|have|want|need|can|guitars|what|which|am|i'm|to|too)\b/g,' ').replace(/[µμ]/g,'u').replace(/[ωΩ]|ohms?/g,'').replace(/[’']/g,'')
  .replace(/(\d)\s+(nf|uf|pf|k)\b/g,'$1$2').replace(/(?:^|[^\d])0?\.(022|047)\s*(?:uf)?\b/g,' $1cap ')
  .replace(/\b(?:22nf|22000pf|223[jkm]?|022cap)\b/g,' 022cap ')
  .replace(/\b(?:47nf|47000pf|473[jkm]?|047cap)\b/g,' 047cap ')
  .replace(/\b(?:1000pf|1nf|102[jkm]?)\b/g,' 1nf ').replace(/\b(?:180pf|181[jkm]?)\b/g,' 180pf ')
  .replace(/\b(?:potentiometers?|pots?)\b/g,'pot').replace(/\b(?:capacitors?|caps?)\b/g,'cap')
  .replace(/\b(?:1950s|fifties)\b/g,'50s').replace(/\b(?:1960s|sixties)\b/g,'60s')
  .replace(/\b(?:treblebleed|treble-bleed)\b/g,'treble bleed').replace(/\b(?:i|a|is|my|an|in|of|the|and|to|why|how|does|do|when|guitar|with|for|vs|or)\b/g,' ')
  .replace(/[^a-z0-9]+/g,' ').trim();
}
export function labState(trial,side,position){
 const value=Number(position);
 if(!Number.isInteger(value)||value<1||value>10||![0,1].includes(side))throw Error('Invalid control position.');
 const {model,config}=trial.variants[side];
 const snapshot=structuredClone(config);
 snapshot.controlPositions.neck[trial.knob]=value;
 const state={...model,[trial.knob==='tone'?'tonePosition':'volume']:value};
 return {state,url:'/circuit-forge/?'+new URLSearchParams({sf:JSON.stringify(snapshot),mode:'signal'})};
}
