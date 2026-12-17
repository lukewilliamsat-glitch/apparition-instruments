// Display geometry only. Never used by the wiring engine or the catalogue.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const pi=Math.PI,tau=2*pi;
const metal=(color,roughness=.28,metalness=.86,props={})=>new T.MeshStandardMaterial({color,roughness,metalness,...props});
const disc=(r,h,n=60,rb=r)=>new T.CylinderGeometry(r,rb,h,n).rotateX(pi/2);
const bead=(r,b)=>new T.TorusGeometry(r,b,8,64);
const block=(x,y,z)=>new T.BoxGeometry(x,y,z);
const vec=p=>new T.Vector3(...p);
function wire(points,width){
 return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vec)),Math.max(20,points.length*6),width,9,false);
}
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
 const red=metal(0xc33811,.45,.06),fiber=metal(0x34302b,.57,.12),cream=metal(0xab824e,.5,.04);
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
 function toggle(){
  const [add,done]=batch();
  for(const k of [-1,1]){add(block(1,7,15),tin,k*4,0,-7.6);add(block(.7,6,13),amber,k*3,0,-7.5)}
  add(press(8.1,6.4,1,1),tin);
  add(disc(5.23,6.8),silver,0,0,3.6);
  for(let i=0;i<9;i++)add(bead(5.3,.22),chrome,0,0,1+i*.66);
  add(disc(7.35,1.8,6),silver,0,0,3.84,.4);add(disc(4,.22),gap,0,0,7.02);
  add(new T.SphereGeometry(3.3,30,18),chrome,0,0,6.8);
  add(disc(1.44,7),chrome,0,1.7,11.3,0,-.4);
  add(disc(3.4,12.5,38,4.2),cream,0,5.22,19.9,0,-.4);
  add(new T.SphereGeometry(3.4,32,16),cream,0,7.7,25.52);
  return done();
 }
 // Millimetre-scale mounts. Clone the object transforms only. The original
 // materials, textures and buffers stay shared, including all four CTS pots.
 function mount(model){
  const g=new T.Group();g.add(model.clone());return g;
 }
 function pot(model,rear=false){
  const g=mount(model),body=g.children[0];
  body.rotation.x=rear?-pi/2:pi/2;body.position.z=rear?5.15:-5.15;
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
 function resistor(model){
  const g=mount(model);
  for(const side of [-1,1]){
   const lead=g.getObjectByName(side<0?'SV-004a':'SV-004b');
   lead.scale.y=.56;lead.position.x=side*.465;
   const bend=new T.Mesh(wire([[side*6.04,0,0],[side*6.75,0,0],[side*7.47,-.32,0],[side*7.8,-1.1,0],[side*7.8,-3.37,0]],.299),lead.material);
   g.add(bend);
  }
  return g;
 }
 function harness(cts,cde){
  const g=new T.Group(),[add,done]=batch();
  const solder=metal(0xb2b5b6,.23,.92),tinned=metal(0xc3bcb1,.31,.88);
  const bead=new T.SphereGeometry(1,20,14);
  function joint([x,y,z],w=1.42){
   add(bead.clone().scale(w,1.28,.86),solder,x,y,z);
   add(bead.clone().scale(.67,.92,.4),silver,x+.44,y-.09,z+.5);
  }
  const route=(pts,r=.39,m=tinned)=>add(wire(pts,r),m);
  // Rear view in the same coordinate frame as SV-001 and SV-002. The
  // installed components move together so the formed ends stay on the lugs.
  for(const y of [14,-22]){
   for(const side of [-1,1]){
    const p=pot(cts,true);p.position.set(side*28,y,1.5);
    p.rotation.z=side*pi/2;g.add(p);
   }
   const capacitor=drop(cde,2.15);
   capacitor.position.set(0,y+10,8);g.add(capacitor);
   for(const side of [-1,1]){
    const end=[side*10,y+(side<0?-6.05:0),5.1];
    const x=side*8.75;
    route([[x,y+1.4,8],[x,y+.93,7.9],[side<0?-7.1:x,end[1]+(side<0?1.8:.6),6.85],end]);
    joint(end);
   }
  }
  const corners=[[-35,17,6.65],[-34,-19,6.65],[34,-19,6.65],[35,17,6.65]];
  // A continuous dressed earth bus. Leave the stamped case centres clear.
  for(const v of corners)joint(v,1.65);
  for(const [i,pts,mat] of [
   [0,[[-39,17,7.9],[-45,11,4],[-45,-9,4],[-39,-18,7.8]],cream],
   [1,[[-35,-24,7.2],[-32,-32,7.4],[-22,-37,4],[-6,-38,3],[20,-37,4],[32,-32,7.4],[35,-24,7.2]],red],
   [2,[[40,-19,7.9],[46,-12,4],[46,8,4],[41,16,7.9]],fiber]]){
   const a=pts[0],b=pts[pts.length-1];
   route([corners[i],a],.47);route(pts,.79,mat);route([b,corners[i+1]],.47);
  }
  bead.dispose();g.add(done());return g;
 }
 return {pot,drop,resistor,mount,output,toggle,harness};
}
