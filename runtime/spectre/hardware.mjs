// Display model, dimensions in mm. No correspondence with circuit anchors or stock.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import face from '@fontsource/unifrakturmaguntia/files/unifrakturmaguntia-latin-400-normal.woff2';
const tau=2*Math.PI;
const metal=(color,roughness,metalness=0,props={})=>new T.MeshStandardMaterial({color,metalness,roughness,...props});
function oblong(w,h,r) {
 const x=w/2-r,y=h/2-r,p=new T.Shape();
 p.absarc(x,-y,r,-Math.PI/2,0,false);p.absarc(x,y,r,0,Math.PI/2,false);
 p.absarc(-x,y,r,Math.PI/2,Math.PI,false);p.absarc(-x,-y,r,Math.PI,Math.PI*1.5,false);
 p.closePath();return p;
}
function bore(shape,x,y,r,n=0) {
 const p=new T.Path();
 if(n){for(let j=0;j<=n;j++){const a=-j*tau/n;p[j?'lineTo':'moveTo'](x+r*Math.cos(a),y+r*Math.sin(a))}}
 else p.absarc(x,y,r,0,-tau,true);
 shape.holes.push(p);
}
function press(shape,depth,b) {
 return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:b>0,bevelSegments:3,steps:1,bevelSize:b,bevelThickness:b,curveSegments:16});
}
function round(rt,rb,depth,n=40) {
 return new T.CylinderGeometry(rt,rb,depth,n).rotateX(Math.PI/2);
}
function fabric(){
 // Independent warp, weft and relief. Darken under the raised bobbin edge.
 const w=1024,h=128,rgb=new Uint8Array(w*h*4),height=new Uint8Array(w*h);
 let seed=576;
 const white=()=> (seed=16807*seed%2147483647)/2147483647;
 for(let i=0;i<w;i++){
  const row=white();
  for(let j=0;j<h;j++){
   const k=i+w*j,noise=white()-.5;
   const thread=Math.sin(i*.785+Math.sin(j*.28)*.72);
   const stitch=Math.sin(j*.785+thread*.37)*thread;
   const ao=.32+.68*Math.pow(Math.sin(j*Math.PI/h),.4);
   const color=(34+17*thread+10*stitch+15*noise+8*row)*ao;
   rgb.set([color,color,color+2,255],4*k);
   height[k]=128+stitch*48+thread*47+noise*41+(row-.5)*30;
  }
 }
 function map(bytes,channels){
  const t=new T.DataTexture(bytes,w,h,channels);
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
  t.needsUpdate=true;t.anisotropy=4;t.wrapS=T.RepeatWrapping;
  return t;
 }
 const t=map(rgb,T.RGBAFormat);t.colorSpace=T.SRGBColorSpace;
 return metal(0xc0c0c0,.87,.02,{map:t,bumpMap:map(height,T.RedFormat),bumpScale:.28});
}
function clothGeometry(){
 const g=press(oblong(68.4,35.3,6.55),9.68,.38);
 const {position:p,uv}=g.attributes;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  uv.setXY(i,(Math.abs(y)>15?x:y)/58,(z+.38)/10.44);
 }
 return g;
}
// A soft, curved studio reflection with local occlusion around the six
// counterbores. Local space keeps the finish locked to the injection moulding.
function finish(material,steel){
 material.customProgramCacheKey=()=>steel?'turned':'satin';
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 local;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocal=position;');
  const coat=steel?`
   vec2 ring=vec2(mod(local.x+30.12,10.04)-5.02,abs(local.y)-8.96);
   float radial=length(ring);
   float cut=atan(ring.y,ring.x)*2.;
   float spin=normalize(vViewPosition).x*8.+normal.x*3.;
   float glint=pow(max(0.,sin(cut+spin)),5.);
   outgoingLight*=.225+.95*glint+.27*smoothstep(1.72,2.04,radial);
   outgoingLight+=vec3(.19,.135,.062)*glint*smoothstep(1.35,1.6,radial);
  `:`
   vec2 ring=vec2(mod(local.x+30.12,10.04)-5.02,abs(local.y)-8.96);
   float distanceFromPole=abs(local.x)>30.12?10.:length(ring);
   float contact=mix(.12,1.,smoothstep(2.26,3.39,distanceFromPole));
   float seam=smoothstep(.18,1.8,abs(local.y));
   float sweep=local.x+.32*local.y+23.+38.*normal.x-68.*normalize(vViewPosition).x;
   float band=1./(1.+pow(abs(sweep/20.),4.));
   float edge=length(vec2(max(0.,abs(local.x)-25.28),abs(local.y)-8.96));
   float lip=smoothstep(8.36,8.81,edge);
   float dust=fract(52.982*fract(dot(floor(local.xy*27.),vec2(.06711,.00584))));
   outgoingLight*=contact*seam*(.28+.64*band+.88*lip)*(.86+.28*dust);
   outgoingLight+=contact*seam*(band*vec3(.009,.010,.013)+vec3(.06,.04,.02)*lip);
  `;
  shader.fragmentShader='varying vec3 local;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',coat+'\n#include <opaque_fragment>');
 };
 return material;
}
function grain() {
 const size=256,data=new Uint8Array(size*size);
 let seed=238;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
   seed=16807*seed%2147483647;
   const rough=seed/2147483647-.5;
   data[y*size+x]=128+rough*180;
 }
 const t=new T.DataTexture(data,size,size,T.RedFormat);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(.039);
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
 return t;
}
async function inlay(){
 const c=document.createElement('canvas');c.width=1024;c.height=256;
 const ctx=c.getContext('2d');
 let font;
 try {
  font=await new FontFace('SpectreInlay','url('+face+')').load();
  document.fonts.add(font);
 }catch{font=null}
 ctx.font=font?'210px SpectreInlay':'bold 184px Georgia, serif';
 ctx.textAlign='center';ctx.textBaseline='alphabetic';
 ctx.fillStyle='#fff';ctx.fillText('Apparition',512,183,1000);
 if(font)document.fonts.delete(font);
 const texture=new T.CanvasTexture(c);texture.anisotropy=4;
 const m=metal(0xffcd72,.31,.68,{map:texture,transparent:true,depthWrite:false,emissive:0x985011,emissiveIntensity:.38});
 return new T.Mesh(new T.PlaneGeometry(24.7,5.95),m);
}

export async function humbucker(){
 const model=new T.Group();model.name='Apparition • open twin coil';
 const batches=new Map();
 function add(geo,mat,x,y,z,rotation=0) {
  if(!batches.has(mat))batches.set(mat,[]);
  const g=geo.index?geo.toNonIndexed():geo;
  if(rotation)g.rotateZ(rotation);
  g.translate(x,y,z);
  batches.get(mat).push(g);
 }
 const grainMap=grain();
 const resin=finish(metal(0x17181a,.405,.12,{bumpMap:grainMap,bumpScale:.106}),false);
 const wrap=fabric();
 const nickel=finish(metal(0x978e83,.235,.95),true),gun=metal(0x514d48,.29,.93);
 const edge=metal(0x353433,.31,.88),black=metal(0x070604,.88,.1);
 const copper=metal(0x692811,.36,.68),dark=metal(0x171412,.43,.8);
 const recess=new T.MeshBasicMaterial({color:0x050403});
 // Stamped feet and mounting apertures.
 const foot=oblong(84,12.9,1.4);
 for(const side of [-1,1])bore(foot,side*38.7,0,1.55);
 add(press(foot,.78,.16),edge,0,0,-9.25);
 for(const side of [-1,1]){
  add(press(oblong(2.4,12.8,.45),2,.13),gun,side*34,0,-8.85);
  add(new T.RingGeometry(1.5,1.77,36),nickel,side*38.7,0,-8.3);
 }
 add(press(oblong(69.2,36,3.4),.9,.22),edge,0,0,-7.2);
 add(press(oblong(68.1,34.8,5.7),.48,.15),black,0,0,-5.93);
 add(clothGeometry(),wrap,0,0,-5.24);
 // Wound edges and fine breaks between the tape and flanges.
 for(const side of [-1,1]){
  const y=side*8.96;
  add(press(oblong(67,16.8,8.35),1.08,.14),dark,0,y,4.33);
  for(let i=0;i<3;i++)add(press(oblong(66.86,16.75,8.28),.042,.016),i===0?copper:gun,0,y,4.89+i*.15);
  add(press(oblong(67.4,17.15,8.48),.36,.08),black,0,y,5.42);
  const bobbin=oblong(67.7,17.22,8.57);
  for(let j=0;j<6;j++)bore(bobbin,(j-2.5)*10.04,0,2.65);
  for(const x of [-20.08,20.08])bore(bobbin,x,0,.97);
  bore(bobbin,-29.9,0,1.43,4);
  add(press(bobbin,1.51,.29),resin,0,y,5.97);
  add(round(1.1,1.1,.1),copper,-29.9,y,6.66);
  for(let j=0;j<6;j++){
   const x=(j-2.5)*10.04,angle=(j*17.8+side*.15)%tau;
   // Real socket, bevelled steel crown, dark cavity and concentric lathe detail.
   add(round(2.48,2.42,.21),black,x,y,7.36);
   add(new T.RingGeometry(2.13,2.45,40),dark,x,y,7.66);
   const socket=new T.Shape();socket.absarc(0,0,2.04,0,tau,false);bore(socket,0,0,1.36,6);
   add(press(socket,.47,.145),nickel,x,y,7.42,angle);
   add(round(1.35,1.35,.06,6),recess,x,y,7.45,angle);
   add(new T.TorusGeometry(2.18,.058,5,40),gun,x,y,7.79);
   add(new T.TorusGeometry(1.89,.021,4,40),gun,x,y,8.036);
  }
 }
 // Each surface draws once, including the repeated pole pieces.
 for(const [material,geos] of batches){
  const combined=mergeGeometries(geos);
  model.add(new T.Mesh(combined,material));
  for(const g of geos)g.dispose();
 }
 const logo=await inlay();logo.position.set(.2,-14.25,7.801);logo.renderOrder=1;model.add(logo);
 return model;
}
