// Display geometry only. Never used by the wiring engine or the catalogue.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const pi=Math.PI,tau=2*pi;
const metal=(color,roughness=.28,metalness=.86,props={})=>new T.MeshStandardMaterial({color,roughness,metalness,...props});
const disc=(r,h,n=60,rb=r)=>new T.CylinderGeometry(r,rb,h,n).rotateX(pi/2);
const bead=(r,b)=>new T.TorusGeometry(r,b,8,64);
const block=(x,y,z)=>new T.BoxGeometry(x,y,z);
function press(w,h,r,d,hole){
 const p=new T.Shape();
 for(const [i,[x,y]] of [[w-r,h-r],[r-w,h-r],[r-w,r-h],[w-r,r-h]].entries())p.absarc(x,y,r,i*pi/2,(i+1)*pi/2,false);
 p.closePath();
 if(hole){let c=new T.Path();c.absarc(0,0,hole,0,-tau,true);p.holes.push(c)}
 return new T.ExtrudeGeometry(p,{depth:d,bevelThickness:.11,bevelSize:.1,bevelSegments:2,curveSegments:7}).translate(0,0,-d/2);
}
function batch(){
 const pieces=new Map();
 function add(g,m,x=0,y=0,z=0,rz=0,rx=0,ry=0){
  if(!pieces.has(m))pieces.set(m,[]);
  if(g.index)g=g.toNonIndexed();
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);pieces.get(m).push(g);
 }
 function done(){
  const group=new T.Group();
  for(const [m,gs] of pieces){group.add(new T.Mesh(mergeGeometries(gs),m));for(const g of gs)g.dispose()}
  return group;
 }
 return [add,done];
}
export function bench(){
 const tin=metal(0xbebbb2,.39,.87),silver=metal(0xe5ded0,.22,.93),chrome=metal(0xb9b5a9,.145,.97);
 const brass=metal(0xbc8c47,.28),bronze=metal(0x87591f,.32);
 const amber=metal(0x7f3011,.52,.08),gap=metal(0x080605,.82,.07);

 function output(){
  const [add,done]=batch();
  for(let i=0;i<3;i++){
   add(disc(7.9,.91),i===1?amber:bronze,0,0,-4+i*1.38);
   add(disc(7.84,.33),silver,0,0,-3.38+i*1.38);
  }
  add(disc(5.43,9.6),tin,0,0,3.81);for(let i=0;i<13;i++)add(bead(5.39,.204),silver,0,0,-.31+.69*i);
  add(disc(8.05,2.03,6),chrome,0,0,4.81,.35);
  add(disc(7.72,.42,6,8.04),silver,0,0,6.01,.35);
  add(bead(4.62,.84),chrome,0,0,8.55);
  add(disc(3.9,.31),gap,0,0,8.7);add(bead(3.81,.14),bronze,0,0,8.9);
  add(block(3.2,.54,16),brass,0,7.13,-11.53);
  add(block(3.2,.5,6),brass,0,5.78,-21.91,0,-.5);
  for(const side of [-1,1]){
   add(block(3.5,6,.55),tin,side*6.8,-6,-3.9,side*.66);
   add(press(2.4,3,1.1,.54,1.29),silver,side*9,-9.04,-3.9,side*.66);
  }
  return done();
 }
 function toggle(model){
  const g=mount(model);
  // SV-012's local Z axis runs up the lever. Centre on the mounting axis.
  g.children[0].position.set(-10.015,3.953,-24);
  const pivot=new T.Group();pivot.add(g);g.rotation.z=-1.41;
  return pivot;
 }
 // Millimetre-scale mounts. Clone the object transforms only. The original
 // materials, textures and buffers stay shared, including all four CTS pots.
 function mount(model){
  const g=new T.Group();g.add(model.clone());return g;
 }
 function pot(model){
  const g=mount(model),body=g.children[0];
  body.rotation.x=pi/2;body.position.z=-5.15;
  return g;
 }
 function drop(model,length=9){
  const g=mount(model);
  // Trim only the straight sections, leaving their epoxy exit points fixed.
  for(let n=0;n<2;n++){
   const lead=g.getObjectByName('SV-002_straight_lead_'+n);
   lead.scale.y=length/32.5;
   lead.position.y=-(6.55+length/2)/1000;
  }
  return g;
 }
 return {pot,drop,output,toggle};
}
