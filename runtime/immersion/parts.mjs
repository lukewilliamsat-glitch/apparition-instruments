// Display geometry only. Never used by the wiring engine or the catalogue.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const pi=Math.PI,tau=pi*2;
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
function ink(label,colour='#282019',font='bold 84px monospace'){
 const c=document.createElement('canvas');c.width=768;c.height=128;
 const ctx=c.getContext('2d');ctx.fillStyle=colour;ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font=font;ctx.fillText(label,384,67,695);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return metal(0xffffff,.56,.15,{map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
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
// Use object space so highlights track the moving metalwork and mouldings.
function finish(m,type){
 m.customProgramCacheKey=()=>type;
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 local;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocal=position;');
  const effects={
   epoxy:`
    vec2 p=local.xy;
    vec2 shoulder=max(abs(p)-vec2(6.45,1.14),vec2(0.));
    float edge=smoothstep(2.4,4.55,length(shoulder));
    float body=.25+.57*smoothstep(-5.3,4.5,p.y);
    float sweep=p.x+.38*p.y-4.+17.*normalize(vViewPosition).x;
    float streak=exp(-.028*sweep*sweep);
    float bevel=1.-smoothstep(.0,.58,abs(length(shoulder)-4.17));
    float dimple=sin(p.y*27.+p.x)*sin(p.x*31.-p.y*2.);
    float broad=exp(-2.4*pow(abs(p.y-3.22+.12*cos(p.x)),2.));
    float grain=fract(52.982*fract(dot(floor(local.xy*32.),vec2(.06711,.00584))));
    outgoingLight=outgoingLight*vec3(.82,.33,.21)*(body+.18*streak+.014*dimple+.034*grain)*(1.-.67*edge);
    outgoingLight+=vec3(.22,.017,.001)*(1.-edge)+vec3(.96,.62,.4)*((broad+.7*bevel)*(.16+.46*streak)+.04*streak)+.023*dimple*streak;
   `,
   sleeve:`
    float side=local.y+.32*local.z;
    float bright=exp(-65.*pow(abs(side-.58),2.));
    outgoingLight*=.10+.42*smoothstep(-.75,.7,side);
    outgoingLight+=.085*bright;
   `,
   tin:`
    float r=length(local.xy);
    float theta=atan(local.y,local.x);
    float light=theta+normalize(vViewPosition).x*5.+.8*normalize(vViewPosition).y;
    float spin=pow(.5+.5*cos(2.*light),4.);
    float radial=smoothstep(8.6,11.51,r);
    float ring=1.-smoothstep(0.,.14,abs(r-9.5));
    float machined=sin(r*26.)+.32*sin(r*90.);
    float grain=fract(52.982*fract(dot(floor(local.xy*22.),vec2(.06711,.00584))));
    float top=.12+.23*spin+.16*radial+.035*machined+.042*grain;
    float band=.18+.32*pow(.5+.5*sin(5.*theta),2.);
    outgoingLight*=mix(band,top,step(5.47,abs(local.z)));
    outgoingLight+=vec3(.3,.27,.225)*(.25*spin+.3*ring+.58*pow(radial,6.));
   `};
  s.fragmentShader='varying vec3 local;\n'+s.fragmentShader.replace('#include <opaque_fragment>',effects[type]+'\n#include <opaque_fragment>');
 };
 return m;
}
export function bench(){
 const tin=finish(metal(0xbebbb2,.39,.87),"tin"),silver=metal(0xe5ded0,.22,.93),chrome=metal(0xb9b5a9,.145,.97);
 const brass=metal(0xbc8c47,.28),bronze=metal(0x87591f,.32),oxide=metal(0x4d3326,.44,.52);
 const amber=metal(0x7f3011,.52,.08),black=metal(0x1b1714,.49,.18),gap=metal(0x080605,.82,.07);
 const red=metal(0xc33811,.45,.06),fiber=metal(0x34302b,.57,.12),cream=metal(0xab824e,.5,.04);
 function potentiometer(){
  const [add,done]=batch();
  add(disc(12,10.5),tin);add(disc(11.4,.6),tin,0,0,-5.28);
  add(bead(11.42,.56),tin,0,0,-5);add(bead(9.5,.12),silver,0,0,-5.53);
  add(disc(11.65,.6),black,0,0,5.5);add(disc(11.93,1.32),amber,0,0,6.4);
  add(disc(11.56,.51),oxide,0,0,7.16); add(disc(11.4,.81),tin,0,0,7.68);
  for(let i=0;i<4;i++){
   const a=i*pi/2+.81,x=Math.cos(a),y=Math.sin(a);
   add(block(1.05,3.2,5.6),tin,11.83*x,11.83*y,5.4,a);
   add(block(3,3.2,.75),silver,10.68*x,10.68*y,8.25,a);
   add(disc(.58,.19,16),gap,10.6*x,10.6*y,-5.54);
  }
  add(press(10.9,3.3,1.5,1.27),amber,0,-10.3,6.35);
  for(const i of [-1,0,1]){
   const x=i*7.5,y=i===0?-18.15:-16.9;
   add(disc(1.82,.25,24),brass,x,-10.6,7.06);
   add(disc(.77,.3,18),oxide,x,-10.6,7.06);
   add(disc(1.46,.6,20),brass,x,-10.6,5.57);
   add(block(2.66,-13-y,.58),silver,x,(-10.7+y)/2,5.64);
   add(press(2.08,2.34,.85,.61,1.26),tin,x,y,5.64);
   add(bead(1.38,.12),silver,x,y,6);
  }
  add(disc(5,.58),black,0,0,8.11);add(disc(4.43,9),brass,0,0,12.77);
  for(let i=0;i<14;i++)add(bead(4.46,.22),i%3?brass:bronze,0,0,8.64+i*.62);
  add(disc(7.82,.54),silver,0,0,9.18);add(disc(7.56,2.04,6),brass,0,0,10.74,.3);
  add(disc(7.02,.26,6,7.55),brass,0,0,11.88,.3);add(disc(3.75,.43),gap,0,0,17.2);
  add(disc(2.78,8.2),brass,0,0,20.72);add(disc(2.92,.36),brass,0,0,24.92);
  for(let i=0;i<20;i++){const a=i*tau/20;
   add(block(.49,.56,5.85),brass,2.85*Math.cos(a),2.85*Math.sin(a),22.00,a)}
  add(block(5.7,.81,.09),gap,0,0,25.125,.48);
  add(new T.PlaneGeometry(16.5,3.8),ink('A500K','#24180d','bold 102px monospace'),0,0,-5.62,pi,0,pi);
  for(const s of [-1,1])add(block(11,.07,.06),oxide,0,s*2.05,-5.6);
  return done();
 }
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
 function drop(label,short=false){
  const [add,done]=batch();
  const epoxy=finish(metal(0xfb4c08,.276,.09,{emissive:0x511304,emissiveIntensity:.16}),'epoxy');
  add(press(10.82,5.53,4.36,4.2),epoxy);
  for(const i of [-1,1]){
   add(disc(1.57,4.4,24,.56),epoxy,i*8.55,-5,0,0,-pi/2);
   add(disc(.36,short?4:9.05,18),silver,i*8.55,short?-9:-11.54,0,0,-pi/2);
  }
  add(new T.PlaneGeometry(18.56,3.16),ink(label,'#1d0d05','bold 104px monospace'),0,.4,2.224);
  add(new T.PlaneGeometry(10.2,1.52),ink('APPARITION','#341003','bold 80px monospace'),0,-1.78,2.224);
  return done();
 }
 function resistor(){
  const [add,done]=batch();
  const coat=finish(metal(0xdcb478,.36,.025),'sleeve');
  const profile=[[-3.25,.29],[-3.19,.87],[-3,1.07],[-2.7,1.14],[-2.16,1.13],[-1.81,1],[1.81,1],[2.16,1.13],[2.7,1.14],[3,1.07],[3.19,.87],[3.25,.29]];
  add(new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),42),coat,0,0,0,-pi/2);
  for(const [x,r,c] of [[-2.44,1.15,0x542004],[-1.33,1.012,0x126534],[-.16,1.012,0xf5a702],[2.43,1.15,0xc6a665]]){
   add(disc(r,.51,44),finish(metal(c,.38,c===0xc6a665?.66:.08),'sleeve'),x,0,0,0,0,pi/2);
  }
  for(const side of [-1,1])add(wire([[side*3.12,0,0],[side*6,0,0],[side*7.15,-.3,.1],[side*7.74,-1,.08],[side*7.82,-2.98,0]],.212),silver);
  return done();
 }
 function leads(){
  const [add,done]=batch();
  for(const [m,pts,r] of [
   [fiber,[[-28,12,-3],[-37,19,-3],[-36,32,-2],[-16,34,-3],[9,30,-7],[27,21,-4]],.79],
   [cream,[[-30,10,-2],[-45,12,-6],[-49,-3,-5],[-34,-13,-3],[-21,-22,-5]],.79],
   [fiber,[[23,17,-6],[41,15,-4],[44,-4,-4],[37,-17,-6],[22,-23,-4]],.89],
   [red,[[-27,-20,-4],[-24,-30,-2],[-12,-32,1],[10,-29,-3],[25,-23,-6]],.75],
   [silver,[[-25,15,0],[-10,19,-1],[5,20,-4],[27,17,-3]],.36],
   [silver,[[-19,-18,1],[-5,-14,-4],[8,-12,-3],[24,-19,1]],.36]]){
   add(wire(pts,r),m)
  }
  return done();
 }
 return {potentiometer,drop,resistor,output,toggle,leads};
}
