// Original, unbranded platform studies. Millimetres in the local body frame.
// The featured instrument has a routed back. Only the kit, not this illustrative
// body, defines the wiring. No catalogue fitment or availability comes from here.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {layout} from '../immersion/home/assembly.mjs';

const {PI,sin,cos,exp,pow}=Math;
const outlines={
 lp:[[-215,0],[-211,85,-171,134,-108,131],[-57,129,-46,88,19,129],[134,205,221,137,221,0],[221,-137,134,-205,19,-129],[-49,-86,-53,-138,-135,-132],[-75,-70,-138,-27,-215,-28]],
 sg:[[-222,0],[-168,40,-205,94,-244,117],[-166,141,-115,95,-26,115],[83,140,203,176,205,0],[203,-176,83,-140,-26,-115],[-108,-97,-131,-143,-218,-114],[-155,-82,-170,-35,-222,-25]],
 dc:[[-215,0],[-170,37,-182,75,-237,87],[-271,97,-245,132,-177,132],[-98,130,-62,77,14,124],[133,197,216,133,216,0],[216,-133,121,-194,14,-124],[-84,-74,-76,-132,-165,-119],[-199,-114,-202,-89,-177,-82],[-98,-54,-149,-18,-215,-26]],
 st:[[-219,0],[-168,46,-183,68,-252,86],[-295,97,-280,137,-221,138],[-146,140,-109,105,-69,105],[31,105,38,159,100,159],[188,159,202,82,202,0],[202,-85,196,-161,96,-161],[22,-161,8,-92,-77,-101],[-116,-105,-172,-141,-208,-118],[-257,-86,-158,-80,-159,-45],[-160,-28,-199,-25,-219,-25]]
};
function path(commands){
 const shape=new T.Shape();
 shape.moveTo(...commands[0]);
 for(const points of commands.slice(1))points.length===2?shape.lineTo(...points):shape.bezierCurveTo(...points);
 shape.closePath();return shape;
}
// Bookmatched ripple maple. Generate just once per body, retaining the centre seam.
function timber(tint,plain=false){
 const n=plain?384:768,px=new Uint8Array(n*n*4);
 let state=731;
 const noise=()=> (state=state*16807%2147483647)/2147483647-.5;
 const [edge,mid,centre]=tint.map(col=>new T.Color(col).convertLinearToSRGB().toArray());
 const clamp=v=>Math.max(0,Math.min(1,v));
 for(let j=0;j<n;j++){
  const y=(j/n-.5)*2,b=plain?y:Math.abs(y),grain=noise()*13+6*cos(88*b)+4*cos(193*b);
  for(let i=0;i<n;i++){
   const x=(i/n-.5)*2,u=x+.036*sin(5*b+.4*sin(9*x))+.017*cos(21*x-6*b)+.005*sin(31*b+9*x);
   const r=Math.hypot(x*1.16,y*1.37)+.21*exp(-((x+.22)**2)/.065)*b-.13*x;
   const t=clamp((r-.33)*1.58),s=clamp((r-.83)*5.2);
   const flame=10*sin(120*u)+7*cos(164*u+sin(b*14))+6*sin(72*u+8*b)+7*cos(48*u);
   const dark=plain?0:flame*(1-.8*s)+(j<n/2?-3:4);
   const streak=grain+4*cos(b*476+x*4+cos(x*3+b*76))+noise()*12;
   const k=4*(j*n+i);
   for(let c=0;c<3;c++){
    const base=(centre[c]*(1-t)+mid[c]*t)*(1-s)+edge[c]*s;
    px[k+c]=255*clamp(base+(dark+streak)*(base+.14)/295);
   }
   px[k+3]=255;
  }
 }
 const map=new T.DataTexture(px,n,n);
 map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.anisotropy=4;map.needsUpdate=true;
 return map;
}
export function instrument(id,assembly){
 const lp=id==='lp',sg=id==='sg',st=id==='st',dc=id==='dc';
 const frame=new T.Group(),root=new T.Group();root.scale.x=-1;frame.add(root);
 const standard=(color,metalness=0,roughness=.34)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const cover=standard(0xb7aea0,.83,.24);
 const chrome=standard(0xc6c2bb,.91,.26),dark=standard(0x0c0908,.14,.31),ivory=standard(0xe0c69a),black=standard(0x090807);
 const pearl=standard(0xcdbda8,.36,.21),gold=standard(0xb68847,.85,.27),nickel=standard(0x878886,.91,.28);
 const mahogany=standard(0x63240f,.035,.27);
 const back=new T.MeshPhysicalMaterial({map:timber([0x270c08,0x581d0d,0x792d12],true),roughness:.34,clearcoat:.58,clearcoatRoughness:.23});
 const lacquer=new T.MeshPhysicalMaterial({color:st?0xdacead:0xffffff,roughness:.33,clearcoat:.72,clearcoatRoughness:.21});
 if(!st)lacquer.map=timber(lp?[0x200908,0xae3c0c,0xed9e34]:dc?[0x031117,0x0b5357,0x469998]:[0x2f0404,0x721011,0x92190f],sg);
 const resin=new T.MeshPhysicalMaterial({color:lp?0x9e5318:0x100f0c,roughness:.24,clearcoat:1,clearcoatRoughness:.09});
 const geometry=new Map();
 function add(shape,mat,x=0,y=0,z=0,parent=root){
  const o=new T.Mesh(shape,mat);o.position.set(x,y,z);parent.add(o);
  o.castShadow=o.receiveShadow=true;
  return o;
 }
 function cached(key,fn){if(!geometry.has(key))geometry.set(key,fn());return geometry.get(key)}
 const box=(x,y,z,w,h,d,m,r=0)=>add(cached([w,h,d,r].join(),()=>r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)),m,x,y,z);
 const disc=(x,y,z,r,d,m,b=r)=>add(cached('d'+[r,d,b].join(),()=>new T.CylinderGeometry(r,b,d,r>4?48:12).rotateX(PI/2)),m,x,y,z);
 function screw(x,y,z,r=1.8){
  disc(x,y,z,r,1,chrome);
  box(x,y,z+.52,r*1.61,.5,.16,dark).rotation.z=x*.84+y*.53;
 }
 function slab(shape,z,depth,bevel,material){
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:6,curveSegments:24});
  const {position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+270)/540,(p.getY(i)+180)/360);
  return add(geo,material,0,0,z);
 }
 const body=path(outlines[id]);
 if(lp){
  // Real aperture with a recessed floor, rather than an image over the rear.
  const chamber=[[18,-48],[20,-25,50,-21,70,-32],[109,-49,146,-32,160,-55],[173,-80,140,-117,113,-139],[68,-153,16,-133,16,-92]];
  body.holes.push(path(chamber));
  slab(path(chamber),10,1,0,standard(0x251811,.23,.56));
  const rear=new T.Group();rear.rotation.y=PI;rear.scale.x=-1;root.add(rear);
  assembly.position.set(90,-84,7);rear.add(assembly);
  assembly.traverse(o=>{if(o.isMesh)o.castShadow=true});
  for(const [x,y] of [[8,-49],[78,-25],[166,-43],[148,-131],[13,-125]]){
   disc(x,y,-22.1,3.7,1,mahogany);disc(x,y,-22.9,2,.9,black);
  }
  disc(-133,67,-22.7,36,2,dark);disc(-133,67,-24,34,1,black);
  for(let i=0;i<3;i++)screw(-133+30*cos(i*2*PI/3),67+30*sin(i*2*PI/3),-25.4);
 }
 const bevel=st?7:sg?5:3;
 slab(body,-22+bevel,38-2*bevel,bevel,st||sg?lacquer:back);
 if(lp||dc)slab(path(outlines[id]),14.2,4,2.9,ivory);
 slab(path(outlines[id]),18,3,lp||dc?2.7:bevel,lacquer);
 // Subtle arch in the reflection across the maple top.
 if(lp||dc){
  lacquer.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 topLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntopLocal=position;');
   shader.fragmentShader='varying vec3 topLocal;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec2 slope=(topLocal.xy-vec2(25.,0.))/vec2(190.,135.);
    if(topLocal.z>5.65){
     vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);
     vec2 uvx=dFdx(topLocal.xy),uvy=dFdy(topLocal.xy);
     vec3 tang=normalize(dx*uvy.y-dy*uvx.y),bitang=normalize(dy*uvx.x-dx*uvy.x);
     normal=normalize(normal+.18*(slope.x*tang+slope.y*bitang)*smoothstep(.25,1.,length(slope)));
    }`);
  };
 }
 const top=21+(lp||dc?2.7:bevel);
 if(st){
  const guard=path([[-195,0],[-160,48,-157,57,-217,99],[-234,114,-175,130,-116,105],[-22,62,-43,74,5,58],[27,51,10,25,24,25],[32,-27],[48,-63,54,-76,33,-106],[7,-127,-23,-75,-72,-73],[-128,-71,-163,-115,-188,-101],[-144,-61,-116,-32,-195,-25]]);
  slab(guard,top+.1,2,.8,standard(0x2d100b));
  for(const [x,y] of [[-191,111],[-127,102],[-80,83],[-29,68],[5,49],[-168,-97],[-107,-76],[-27,-78],[27,-98]])screw(x,y,top+3.1);
 }
 if(sg)slab(path([[-148,33],[-43,41],[24,24],[33,-43],[-6,-47],[-53,-86,-80,-58,-126,-80],[-104,-42,-115,-24,-148,-27]]),top+.1,2,1,dark);
 // Neck, bound board, graduated fret spacing and inlaid position markers.
 const end=dc?-135:-151,nut=-615,scale=dc?635:st?648:629,frets=dc?24:22;
 const width=x=>43+13*(x-nut)/(end-nut);
 const neck=()=>path([[nut,-21.5],[nut,21.5],[end,28],[end,-28]]);
 slab(neck(),-8,top+5,3,st?ivory:mahogany);
 box((end+nut)/2,0,-6,end-nut,40,19,st?ivory:mahogany,8);
 slab(neck(),top-1,5,1,lp?ivory:dark);
 const board=standard(st?0xbe8643:0x21110b,.04,.46);
 slab(neck(),top+4,1.1,0,board);
 const fret=i=>nut+scale*(1-pow(.5,i/12));
 for(let i=1;i<=frets;i++){
  const x=fret(i);
  if(x>end)break;
  box(x,0,top+6,1.8,width(x)-1.5,1.6,nickel,.68);
  if(![3,5,7,9,12,15,17,19,21,24].includes(i))continue;
  const a=(fret(i-1)+x)/2;
  if(lp||sg)slab(path([[a-5,-12],[a-5,12],[a+5,15],[a+5,-15]]),top+5.2,.2,0,pearl);
  else for(const y of i%12===0?[-9,9]:[0])disc(a,y,top+5.3,3,.3,st?dark:pearl);
 }
 const spacing=i=>(i-2.5)*10.35;
 const bridge=nut+scale;
 if(!st){
  for(const x of [end+31,bridge-44]){
   const mount=lp?ivory:dark;
   box(x,0,top+3,47,92,6,mount,3);
   box(x,0,top+6,41,73,3,black,1.4);
   box(x,0,top+8,38,70,8,dc?dark:cover,3.5);
   for(const sy of [-1,1]){
    for(const sx of [-1,1])screw(x+sx*19,sy*41,top+6.3,1.45);
    screw(x,sy*39,top+6.5,2.5);
   }
   for(let j=0;j<6;j++){
    screw(x+(x<-75?-9:9),spacing(j),top+12.2,2.4);
    if(dc)disc(x+(x<-75?9:-9),spacing(j),top+12.2,2.38,1,nickel);
   }
  }
 }else{
  for(const x of [-117,-63,0]){
   const angle=x===0?-.19:0;
   box(x,0,top+6,19,71,8,ivory,4).rotation.z=angle;
   for(let j=0;j<6;j++)disc(x-spacing(j)*sin(angle),spacing(j)*cos(angle),top+10.4,2.48,1.3,nickel);
   for(const side of [-1,1])screw(x-39*side*sin(angle),side*39,top+3.2,2);
  }
  const plate=disc(92,-76,top+.9,17,2,chrome);
  plate.scale.x=2.1;plate.rotation.y=.51;
  disc(91,-76,top+2.1,11,1,dark).scale.x=1.55;
  disc(98,-76,top+4,7,4,chrome);disc(98,-76,top+6.2,4,.7,black);
 }
 const stop=bridge+(dc||st?12:42);
 if(st||dc)box(bridge+4,0,top+4,40,82,8,chrome,2);
 else{
  box(bridge,0,top+8,13,81,9,chrome,2).rotation.z=.052;
  box(stop,0,top+8,15,88,12,chrome,5);
  for(const sign of [-1,1])for(const x of [bridge,stop]){
   disc(x,sign*38,top+6,x===stop?7:4,13,nickel);
   screw(x,sign*38,top+13.1,x===stop?6:3);
  }
 }
 for(let j=0;j<6;j++){
  const y=spacing(j),at=bridge-y*.05;
  box(at,y,top+11,st||dc?23:7,8,6,chrome,1.2);
  box(at,y,top+14,2.5,7.2,2,nickel,.7);
  if(!st&&!dc)disc(stop-5,y,top+12.7,2,3,black);
  const cord=new T.CatmullRomCurve3([new T.Vector3(stop,y,top+12),new T.Vector3(at+1,y,top+15),new T.Vector3(at-2,y,top+15),new T.Vector3(nut,y*.71,top+7.5)],false,'chordal');
  add(new T.TubeGeometry(cord,36,.2+.073*j,8,false),nickel);
 }
 const controls=lp?layout.map(p=>[90+p.p[0]*10,-84-p.p[2]*10]):dc?[[47,-63],[99,-84]]:st?[[-8,-43],[9,-68],[26,-95]]:[[69,-49],[114,-49],[55,-89],[99,-90]];
 for(const [x,y] of controls){
  const tint=st?ivory:resin;
  disc(x,y,top+3,12,5,tint,13);
  disc(x,y,top+6.6,8.5,6,tint,10.5);
  disc(x,y,top+9.9,7.5,1,lp?gold:st?ivory:nickel);
  disc(x,y,top+10.6,6,.7,lp?resin:st?ivory:dark);
  for(let j=0;j<11;j++){
   const a=j*.5+.65;
   box(x+cos(a)*11,y+sin(a)*11,top+5.65,1.4,.55,.3,st?dark:ivory).rotation.z=a;
  }
 }
 if(!st){
  const [x,y]=lp?[-133,67]:sg?[20,-84]:[112,-48];
  disc(x,y,top+1,lp?17:9,1.5,lp?ivory:dark);disc(x,y,top+3,8,4,chrome);
  disc(x,y,top+6,5,2,dark);disc(x,y,top+9,2,10,nickel);
  disc(x,y,top+19,3.6,12,lp?ivory:black,3.35);
 }
 return frame;
}
