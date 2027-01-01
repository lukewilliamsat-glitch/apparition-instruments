// Six-string D’Addario XL Nickel estimates, low string to high. Gauge in
// thousandths of an inch, scale in inches and output force in lbf.
// UK string tension charts, with a 25.5 inch reference scale assumed.
// https://www.daddario.com/en-gb/products/exl140-xl-nickel-wound-electric-guitar-strings-light-topheavy-bottom-10-52
// https://www.daddario.com/en-gb/products/exl148-xl-nickel-wound-electric-guitar-strings-extra-heavy-12-60
// https://www.daddario.com/blogs/guitar/all-about-string-tension
// Each gauge is tied to one construction. See qa/83/strings.md for every source.
// Values are [published kgf, pitch]. PL plain steel through 20, NW wound from 22.
const reference={
 9:[5.973,'E4'], // EXL120
 10:[7.375,'E4'], // EXL140
 11:[8.923,'E4'], // EXL115
 12:[6.690,'C4'], // EXL148
 13:[6.995,'B3'], // EXL140
 14:[8.112,'B3'], // EXL115
 15:[5.866,'G3'], // EXL120BT
 16:[6.675,'G3'], // EXL148
 17:[7.535,'G3'], // EXL140
 18:[8.447,'G3'], // EXL115
 19:[7.470,'F3'], // EXL117
 20:[6.570,'Eb3'], // EXL148
 22:[6.034,'D3'], // EXL120BT
 24:[7.148,'D3'], // EXL120
 26:[8.356,'D3'], // EXL110
 28:[9.600,'D3'], // EXL115
 30:[11.245,'D3'], // EXL140
 32:[9.967,'C3'], // EXL117
 34:[8.788,'Bb2'], // EXL148
 36:[8.655,'A2'], // EXL110
 37:[9.196,'A2'], // EXL115BT
 38:[9.526,'A2'], // EXL115
 40:[5.990,'E2'], // EXL120BT
 42:[11.636,'A2'], // EXL140
 44:[10.036,'G2'], // EXL117
 46:[8.629,'F2'], // EXL148
 49:[8.621,'E2'], // EXL115
 50:[8.945,'E2'], // EXL115BT
 52:[9.612,'E2'], // EXL140
 54:[10.734,'E2'], // EXL145
 56:[9.099,'D2'], // EXL117
 60:[8.403,'C2'], // EXL148
};
export const gauges=Object.freeze(Object.keys(reference).map(Number));

const pack=(id,sizes)=>Object.freeze({
 id, label:sizes[5]+'–'+sizes[0]+' · '+id, gauges:Object.freeze(sizes)
});
export const sets=Object.freeze([
 pack('EXL120',[42,32,24,16,11,9]),
 pack('EXL120BT',[40,30,22,15,12,9]),
 pack('EXL125',[46,36,26,16,11,9]),
 pack('EXL110',[46,36,26,17,13,10]),
 pack('EXL140',[52,42,30,17,13,10]),
 pack('EXL115',[49,38,28,18,14,11]),
 pack('EXL115BT',[50,37,28,19,15,11]),
 pack('EXL116',[52,42,30,18,14,11]),
 pack('EXL117',[56,44,32,19,14,11]),
 pack('EXL145',[54,42,32,20,16,12]),
 pack('EXL148',[60,46,34,20,16,12])
]);

import {tunings} from '../tunings.mjs?cx=88';
export {tunings};
// The absolute octave origin cancels. Every label is from a fixed list above.
function semitone(note){
 const natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[note[0]];
 return 12*Number(note.slice(-1))+natural+(note[1]==='#'?1:note[1]==='b'?-1:0);
}

export function tension({scale,set,tuning}){
 if(!Number.isFinite(scale)||scale<20||scale>32)throw new RangeError('Use a scale length between 20 and 32 inches.');
 const target=tunings.find(t=>t.id===tuning);
 if(!target)throw new RangeError('Choose a listed tuning.');
 const sizes=Array.isArray(set)?set:sets.find(s=>s.id===set)?.gauges;
 if(sizes?.length!==6)throw new RangeError('Choose a set or enter six gauges.');
 // Map the known six notes, so sparse custom arrays never skip validation.
 const rows=target.notes.map((note,i)=>{
  const gauge=sizes[i];
  if(!Object.hasOwn(sizes,i)||!gauges.includes(gauge))throw new RangeError('Choose a listed gauge for each string.');
  if(i>0&&gauge>=sizes[i-1])throw new RangeError('Choose decreasing gauges from the lowest string to the highest.');
  const lb=stringForce(gauge,scale,note);
  return {gauge,note,lb};
 });
 return {total:rows.reduce((sum,row)=>sum+row.lb,0),rows};
}

export function stringForce(gauge,scale,note){
  if(!gauges.includes(gauge)||!Number.isFinite(scale)||scale<19.9||scale>32.1||!tunings.some(t=>t.notes.includes(note)))throw Error('Use a supported string, scale and note.');
  const [kgf,origin]=reference[gauge];
  // With the same string, unit weight cancels. T ∝ L²f². In 12-TET,
  // one semitone multiplies f² by 2^(1/6). EXL148 uses C standard as its origin.
  const lb=kgf/0.45359237*(scale/25.5)**2*2**((semitone(note)-semitone(origin))/6);
  return lb
}
