import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as base from '../../before/wiring-generator/model.mjs';
import * as next from '../../static/wiring-generator/model.mjs';
import {drawCircuit as oldDraw} from '../../before/wiring-generator/render.mjs';
import {drawCircuit as newDraw} from '../../static/wiring-generator/render.mjs';
import {componentArtwork} from '../../static/electronics/presentation/component-artwork.mjs';
const clean=s=>s.replace(/<g data-finish="vc" aria-hidden="true" pointer-events="none">[\s\S]*?<\/g>/g,'')
 .replace(/<g transform="translate\([^"]+\)" class="[^"]*"><text [^>]+data-vc-mark="value"[^>]*>[^<]*<\/text><\/g>/g,'');
let count=0,draws=0,types=new Set(),rejected=0,layouts=new Set();
const hash=s=>createHash('sha256').update(s).digest('hex');
const cases=[];
for(const guitar of base.allowed.guitar)
 for(const position of Object.keys(base.layoutInfo[guitar].positions))
 for(const wiring of base.allowed.wiring)
 for(const bleed of base.allowed.bleed)
 cases.push({guitar,position,wiring,bleed,shielding:cases.length%2?'no':'yes',colours:base.allowed.colours[cases.length%base.allowed.colours.length]});
import {toneSplitModifier,bridgeSplitModifier,hshSplitModifier,prsSplitModifier} from '../../before/electronics/switching/devices.mjs';
for(const pos of ['down','up']){
 for(const guitar of ['les-paul','sg'])cases.push({guitar,position:'both',switching:[toneSplitModifier('neck',pos),toneSplitModifier('bridge',pos)]});
 cases.push({guitar:'hss',controlLayout:'1V2T',position:'1',switching:[bridgeSplitModifier(pos)]},
 {guitar:'prs-se',position:'2',switching:[prsSplitModifier(pos)]},
 {guitar:'hsh',controlLayout:'1V2T',position:'3',switching:[hshSplitModifier('neck',pos),hshSplitModifier('bridge',pos)]});
}
cases.push({guitar:'les-paul',position:'neck',volumeBleeds:{neck:'duncan',bridge:'prs'},neckCap:'0.047',bridgeCap:'0.015'});
for(const opts of cases){
 let a;
 try{a=base.makeCircuit(opts)}catch(e){if(opts.switching||opts.volumeBleeds)throw e;assert.throws(()=>next.makeCircuit(opts));rejected++;continue}
 const b=next.makeCircuit(opts);
 assert.deepEqual(b,a);next.validateCircuit(b);next.routeClearance(b);
 layouts.add(opts.guitar);count++;
 for(const item of b.components){
  types.add(item.type);
  for(const key of Object.keys(item.terminals)){
   const t=item.id+'.'+key;
   assert.deepEqual(next.endpoint(b,t),base.endpoint(a,t));
  }
 }
 for(const options of [{mode:'trace'},{mode:'build',exporting:true},{mode:'explain',palette:'editorial',selection:{kind:'component',id:a.components[0].id}}]){
  const old=oldDraw(a,options),now=newDraw(b,options);
  assert(now.includes('data-finish="vc"'));assert.equal(hash(clean(now)),hash(old),JSON.stringify({opts,options}));
  draws++;
 }
}
assert.equal(layouts.size,base.allowed.guitar.length);
for(const type of ['pot','pushpull','humbucker','singlecoil','p90','capacitor','resistor','toggle','jack','ground','dpdt']){
 const body=componentArtwork({type,value:'',terminals:{},label:type});
 assert(body.includes('data-finish="vc"'));assert(!/NaN|undefined/.test(body));
}
const result={cases:cases.length,count,layouts:[...layouts],draws,rejected,types:[...types]};
console.log(result);fs.mkdirSync('review',{recursive:true});fs.writeFileSync('review/electrical.json',JSON.stringify(result,null,2));
