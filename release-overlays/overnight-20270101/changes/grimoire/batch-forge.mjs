import {preset,partAllowed,encode} from '../circuit-forge/iv/model.mjs?v=253';
// The batch worksheet stores millionths of the chosen unit. Convert to
// whole pF or Ω without rounding. No bag names or other readings travel.
const factors={'µF':1n,nF:1000n,pF:1000000n,'kΩ':1000n,'Ω':1000000n};
export function study(group,unit,key){
 const capacitor=['µF','nF','pF'].includes(unit);
 if(!Object.hasOwn(factors,unit)||!(capacitor?['cap']:['volPot','tonePot']).includes(key))return null;
 const divisor=factors[unit],ends=[group.members[0],group.members.at(-1)];
 if(!ends.every(item=>item.n%divisor===0n))return null;
 const values=ends.map(item=>Number(item.n/divisor)/1000);
 if(!values.every(v=>v>0&&partAllowed(key,v)))return null;
 const ref={...preset('generic'),tone:capacitor?4:8,volume:10};
 const pair={a:{...ref,[key]:values[0]},b:{...ref,[key]:values[1]},side:1,tuning:'standard'};
 const hash=encode(pair);
 return {pair,hash,values};
}
export function mountStudy(el,result){
 const {unit}=result.settings,cap=['µF','nF','pF'].includes(unit);
 function tag(name,text){
  const node=document.createElement(name);node.textContent=text;return node;
 }
 const set=tag('select',''),role=tag('select','');
 const setTitle=tag('label','Set'),roleTitle=tag('label','Model as');
 setTitle.append(set);roleTitle.append(role);
 const links=tag('div',''),summary=tag('p','');
 summary.setAttribute('role','status');
 result.groups.forEach((g,i)=>set.add(new Option(String(i+1).padStart(2,'0')+' · '+g.members[0].label+' / '+g.members.at(-1).label,String(i))));
 if(cap)role.add(new Option('Tone capacitor','cap'));
 else{
  role.add(new Option('Volume pot','volPot'));role.add(new Option('Tone pot','tonePot'));
 }
 const show=()=>{
  const item=study(result.groups[+set.value],unit,role.value);
  links.replaceChildren();
  if(!item){
   summary.textContent=cap?'Use 1 to 220 nF in whole picofarads for a tone capacitor comparison.':'Use 10 to 2,000 kΩ in whole ohms for a pot comparison.';
   return;
  }
  const u=cap?' nF':' kΩ';
  summary.textContent='A = '+item.values[0]+u+' · B = '+item.values[1]+u+'. '+
   'Compare the lowest and highest readings on the same modelled pickup at volume 10 and tone '+item.pair.a.tone+'. Only these two values travel with the example circuit. Bag labels stay here.';
  for(const [text,path] of [['Compare in Pickup Lab ↗','/circuit-forge/'],['Listen to A and B ↗','/listening-room/']]){
   const a=tag('a',text);a.href=path+item.hash;a.target='_blank';a.rel='noopener noreferrer';links.append(a);
  }
 };
 set.onchange=role.onchange=show;
 const pair=tag('div','');pair.className='bm-pickers';pair.append(setTitle,roleTitle);
 links.className='bm-actions';el.replaceChildren(pair,summary,links);show();set.focus();
}
