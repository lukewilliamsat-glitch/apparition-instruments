import {profiles,leads,modes,coloursURL} from './profiles.mjs';
import {dc,check} from './model.mjs?v=253';
const ink='#302a21',gold='#94621e',green='#216450';
const wires={black:'#211f20',white:'#fffef5',green:'#30735b',red:'#a73529'};
const line=(d,color=ink,w=2)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-width="'+w+'"/>';
const label=(x,y,t,size=13,color=ink,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" text-anchor="'+anchor+'">'+t+'</text>';
const dot=(x,y,c=ink)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="'+c+'" stroke="#f8edd7" stroke-width="1.2"/>';
const box=(x,y,w,h,fill='none',stroke=ink,r=5)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const sheet=(alt,body,h=193)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 486 '+h+'" role="img" aria-label="'+alt+'" font-family="monospace" font-weight="bold">'+body+'</svg>';
const pretty=n=>+n.toFixed(4);
export function plan(s){
 check(s);
 const p=profiles[s.id],full=s.mode==='series',parallel=s.mode==='parallel',split=s.mode.startsWith('split');
 const [hot,end,start,ground]=leads(p);
 const toneNode=s.wire==='50s'?'volume wiper':'volume input';
 const controls=['Pickup signal to volume input. Wiper to output tip. Return the remaining volume terminal to common ground.',
  s.cap?s.cap+' nF capacitor and '+s.tonePot+' kΩ variable tone resistance in series from '+toneNode+' to ground.':'Leave the tone branch disconnected.',
  s.bleed==='none'?'':(s.bleed==='prs'?'180 pF':s.bleed==='cap'?'1 nF':'1 nF in parallel with 150 kΩ')+' across volume input and wiper.'].filter(Boolean);
 if(p.active)return {
  rows:[['Output','Pickup signal to volume input, then wiper to the output tip.'],['Supply','Battery positive to the V+ bus. Connect pickup power to the same bus.'],['Jack','Signal ground to sleeve. Battery negative to ring. A mono plug closes the battery return.']],
  note:'Use the EMG connector drawing for pin order. Disconnect the battery before rewiring. For this EMG set leave the string ground isolated. Unplug the guitar after use.',
  controls:controls,nodes:[],resistance:'10 kΩ output impedance'
 };
 const resistance=pretty(dc(s))+' kΩ nominal DC';
 if(!p.twin)return {rows:[['Hot','Signal lead to the volume input.'],['Return','Pickup return and any separate cover or baseplate ground to common ground.']],controls,nodes:[],resistance,
 note:'Check the exact pickup instructions for lead identification. No internal coil junction is assumed.'};
 const link=full?'Link':parallel?null:s.mode==='splitA'?'Ground':'Hot';
 const nodes=['Hot',link||'Ground',link||'Hot','Ground'];
 const rows=['Hot','Link','Ground'].map(net=>[net,leads(p).filter((x,n)=>nodes[n]===net).join(' + ')]).filter(x=>x[1]);
 for(const row of rows)if(row[0]==='Ground')row[1]+=' + bare shield';
 const note=full?'Join the two link leads and insulate the joint. Keep it away from the shield.':parallel?
  'Each coil spans hot and ground. Keep the two finish leads separate.':
  'Keep the link joined. Take it to '+link.toLowerCase()+' to bypass coil '+(s.mode==='splitA'?'B':'A')+'. The remaining coil can pick up hum.';
 const toggle=split?['Series / '+modes[s.mode],'Join '+end+' and '+start+' at the switch common. Connect one throw to '+link.toLowerCase()+'. Leave the other throw open for series.']:
  ['Series / Parallel','Use a DPDT on-on. Centre terminals take '+end+' and '+start+' respectively. Join the two series throws to each other only. On the opposite row, connect the first throw to ground and the second to hot.'];
 return {nodes,rows,note,resistance,controls,toggle,hot,ground};
}
function bobbin(x,y,id,enabled=true){
 const c=enabled?'#29251f':'#756e61',t=enabled?'#f7d89d':'#efe7d7';
 let svg=box(x,y,144,45,c,ink,13)+box(x+4,y+4,136,37,'none','#a37d45',10);
 for(let n=0;n<6;n++){
  const a=x+18+n*21.5;
  svg+='<circle cx="'+a+'" cy="'+(y+22)+'" r="6.4" fill="'+t+'"/>';
  if(id==='B')svg+=line('M'+(a-3)+' '+(y+25)+'l6 -6',c,1.5);
 }
 return svg+label(x+72,y+61,id+(enabled?' · In circuit':' · Bypassed'),12,enabled?green:ink,'middle');
}
export function diagram(s){
 const p=profiles[s.id],d=plan(s);
 if(p.active){
  let v=box(18,20,115,64,'#28251f')+label(75,47,'EMG '+p.name.slice(0,2),17,'#f5dfb4','middle')+label(75,66,'PREAMP',12,'#efe4cd','middle');
  v+=box(194,19,127,50,'#f6ebd8')+label(257,40,s.volPot+' kΩ VOL',String(s.volPot).length>5?11:14,ink,'middle')+label(257,57,'WIPER →',11,ink,'middle');
  v+=line('M133 43H194M321 43H390',green,3)+label(397,48,'TIP',14,green);
  v+=line('M113 84V101H390M260 69V101',ink,2)+dot(260,101)+label(397,106,'SLEEVE',14);
  v+=box(160,132,124,39,'#f6ebd8')+label(222,157,'+  9 V  −',16,ink,'middle');
  v+=line('M46 84V152H160','#af392e',3)+label(60,145,'V+ BUS',13,'#9a2920');
  v+=line('M284 152H390')+label(397,157,'RING',14);
  return sheet('Active signal, supply and switched jack. Ring and sleeve are separate with the plug removed.',v);
 }
 if(!p.twin){
  return sheet('Single coil connection',bobbin(18,55,'SC')+line('M162 69H323',green,3)+line('M162 90H278V141H323')+dot(323,69,green)+dot(323,141)+label(337,74,'HOT',16,green)+label(337,146,'GROUND',16));
 }
 let svg=bobbin(15,18,'A',s.mode!=='splitB')+bobbin(15,105,'B',s.mode!=='splitA');
 const names=leads(p);
 for(let n=0;n<4;n++){
  const y=[28,55,115,142][n],name=names[n],net=d.nodes[n],color=net==='Hot'?green:net==='Link'?gold:ink;
  svg+=line('M159 '+y+'H233',ink,6)+line('M159 '+y+'H233',wires[name]||'#b4a68b',3);
  svg+=dot(233,y)+label(246,y+5,name.toUpperCase(),14)+line('M321 '+y+'H364',color)+dot(364,y,color)+label(378,y+5,net.toUpperCase(),15,color);
 }
 svg+=label(207,178,'BARE SHIELD  →  GROUND',13);
 return sheet('Coil lead destinations. '+d.rows.map(r=>r.join(' to ')).join('. '),svg);
}
export function switchDiagram(s){
 const d=plan(s);
 if(!d.toggle)return '';
 const single=s.mode.startsWith('split');
 let svg=label(14,22,'SERIES',13)+label(14,69,'COMMON',13)+label(14,116,single?modes[s.mode].toUpperCase():'PARALLEL',13);
 if(!single)svg+=line('M135 18H271',ink,2)+label(291,23,'LINK BOTH',13);
 else svg+=label(161,23,'OPEN',13);
 for(let i=0;i<(single?1:2);i++){
  const x=135+i*136;
  svg+=line('M'+x+' 65V'+(s.mode==='series'?18:112),green,5);
  for(const y of [18,65,112])svg+=dot(x,y);
  svg+=label(x+17,70,single?leads(profiles[s.id]).slice(1,3).join(' + ').toUpperCase():leads(profiles[s.id])[i+1].toUpperCase(),14);
  svg+=label(x+17,117,single?d.nodes[1].toUpperCase():i?'HOT':'GROUND',14);
 }
 return sheet('Switch contact map, logical rows. '+d.toggle[1],svg,135);
}
// A one-branch connection map. The pot is shown as two resistances with
// the wiper at their junction. All ground marks refer to the same node.
export function controlsDiagram(s){
 const bleed=s.bleed!=='none',out=s.wire==='50s',tone=!!s.cap;
 const y=bleed?85:36,base=y+115;
 const ground=(x,z)=>line('M'+x+' '+z+'v8m-12 0h24m-19 5h14m-10 5h6');
 const zig=(a,b)=>line('M'+a+' '+b+'h10l5 -6 9 12 9 -12 9 12 9 -12 9 12 5 -6h10');
 let v=label(12,y-10,'IN',14,green)+label(462,y-10,'TIP',14,green,'end');
 v+=line('M23 '+y+'H182M257 '+y+'H460',green,3)+zig(182,y)+dot(23,y,green)+dot(460,y,green);
 v+=label(218,y-13,s.volPot+'k VOL',String(s.volPot).length>5?11:13,ink,'middle')+label(293,y-10,'WIPER',12);
 v+=dot(288,y)+line('M288 '+y+'v19l-6 6 12 10 -12 10 12 10 -12 10 12 10 -6 6V'+(base-18))+ground(288,base-18);
 if(bleed){
  v+=line('M153 '+y+'V20H288V'+y,gold,2)+dot(153,y);
  v+=box(130,5,180,32,'#f4e9d1',gold)+label(220,26,s.bleed==='prs'?'180 pF':s.bleed==='cap'?'1 nF':'1 nF ∥ 150 kΩ',14,gold,'middle');
 }
 if(tone){
  const x=out?431:48;
  v+=dot(x,y)+line('M'+x+' '+y+'v16l-6 6 12 9 -12 9 12 9 -6 6v15m-13 0h26m-26 6h26m-13 0V'+(base-18))+ground(x,base-18);
  const align=out?'end':'start',a=x+(out?-19:19);
  v+=label(a,y+44,s.tonePot+'k TONE',String(s.tonePot).length>5?11:13,ink,align)+label(a,y+79,s.cap+' nF',14,ink,align);
 }
 v+=label(468,base+7,'GND = SLEEVE',12,ink,'end');
 return sheet('Volume, tone and output. '+plan(s).controls.join(' '),v,base+20);
}

export function sheetText(s){
 const d=plan(s),p=profiles[s.id];
 const row=([a,b])=>'<div><b>'+a+'</b><span>'+b+'</span></div>';
 return '<div class="iv-paper">'+diagram(s)+'</div><div class="iv-nets">'+d.rows.map(row).join('')+'</div><p>'+d.note+'</p>'+
  (d.toggle?'<details><summary>Switch contacts · '+d.toggle[0]+'</summary><div class="iv-paper">'+switchDiagram(s)+'</div><p>'+d.toggle[1]+'</p><p>Keep '+d.hot+' on hot, '+d.ground+' and the bare shield on ground. Verify the common and both throws with continuity before soldering. The rows show contact function, not physical lever direction.</p></details>':'')+
  '<details><summary>Volume, tone &amp; output</summary><div class="iv-paper">'+controlsDiagram(s)+'</div><p>'+d.controls.join(' ')+'</p><p>Use the grounded sleeve as the signal return. This drawing covers one pickup branch. Follow the maker’s connector diagram and check pot rotation before soldering.</p></details>'+
  (p.twin&&p.code!=='generic'?'<a target="_blank" rel="noopener noreferrer" href="'+coloursURL+'">Check the lead colours ↗</a>':'');
}
