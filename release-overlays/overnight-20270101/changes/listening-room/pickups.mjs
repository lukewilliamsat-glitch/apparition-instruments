import {savePanel,node} from '../workshop/tone-form.mjs?v=253';
import {tally} from './rounds.mjs';
import {differences} from '../circuit-forge/iv/experiments.mjs?v=253';
import {compare,encode,decode,pots} from '../circuit-forge/iv/model.mjs?v=253';
import {profiles,modeList,modes} from '../circuit-forge/iv/profiles.mjs';
import {mountDeck} from './player.mjs?v=249';
export function listen(hash){
 const pair=decode(hash);
 if(!pair)throw Error('Incomplete comparison.');
 const room=document.querySelector('#room'),head=room.querySelector('.room-head'),root=room.querySelector('#lr-player');
 head.querySelector('p').textContent='Listen to both pickup circuits on the same take. Edit B here or return to Pickup Lab to change either side.';
 const nav=document.createElement('nav');
 nav.className='room-next';nav.setAttribute('aria-label','Pickup comparison');
 const edit=document.createElement('a'),classic=document.createElement('a');
 edit.textContent='Edit both in Pickup Lab ↗';classic.href='/listening-room/';classic.textContent='Open the original controls';
 nav.append(edit,classic);
 const info=document.createElement('p');info.className='iv-room-info';
 const notebook=node('div',null,'tn tn-room');
 let results;
 savePanel(notebook,()=>({pair,choice:results?.count?(results.a===results.b?'tie':results.a>results.b?'A':'B'):'',
  note:results?.count?tally(results):''}));
 room.replaceChildren(head,root,info,notebook,nav);root.hidden=false;room.classList.add('lr-on','iv-room');
 let update;
 function save(sliding=false){
  const link=encode(pair);edit.href='/circuit-forge/'+link;
  clearTimeout(update);
  const sync=()=>{if(location.hash!==link)try{history.replaceState(history.state,'',location.pathname+location.search+link)}catch{}};
  if(sliding)update=setTimeout(sync,110);else sync();
  const describe=(s,k)=>k+' · '+s.volPot+'k volume at '+s.volume+' / '+(s.cap?s.tonePot+'k tone at '+s.tone+' / '+s.cap+' nF':'No tone branch');
  const changes=differences(pair);
  info.textContent=describe(pair.a,'A')+'     •     '+describe(pair.b,'B')+
   (changes.length?' · '+changes.map(d=>d.label+' '+d.a+' → '+d.b).join(' · '):' · Same settings')+
   ([pair.a,pair.b].some(s=>profiles[s.id].active)?'   Active curves start at the preamp output. The EMG example uses 25k controls. Other loads are for comparison.':'');
 }
 const b=pair.b,m=modeList(profiles[b.id]);
 const options=m.length>1?[{key:'mode',label:'B · Coils',value:b.mode,values:Object.fromEntries(m.map(x=>[x,modes[x]]))}]:[];
 options.push({key:'volPot',label:'B · Volume pot',value:b.volPot,values:Object.fromEntries([...new Set([...pots,b.volPot])].map(v=>[v,v+' kΩ'+(pots.includes(v)?'':' · Entered')]))});
 const session={
  title:'Adjust B',side:pair.side,tuning:pair.tuning,
  dials:[['volume','Volume'],...(b.cap?[['tone','Tone']]:[])].map(([key,label])=>({key,label:'B · '+label,value:b[key],step:.1})),options,
  set(key,value){b[key]=key==='mode'?value:+value;save(key==='volume'||key==='tone')},
  select(k){pair.side=k;save()},retune(t){pair.tuning=t;save()},
  score(value){results=value},
  blind(hidden){notebook.hidden=hidden;room.classList.toggle('lr-masked',hidden);info.hidden=hidden;nav.hidden=hidden},
  read(){
   const result=compare(pair);
   const changes=differences(pair),first=changes[0];
   const showDelta=result.labels[0]===result.labels[1]&&first;
   result.labels=result.labels.map((label,n)=>label+' / '+(showDelta?
    first.label+' '+(n?first.b:first.a)+(changes.length>1?' +'+(changes.length-1):''):(n?pair.b:pair.a).volPot+'k'));
   if(profiles[pair.a.id].active||profiles[pair.b.id].active)result.hint+=' Active comparisons use the output load only.';
   return result;
  }
 };
 save();mountDeck(root,session);
}
