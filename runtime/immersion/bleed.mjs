import * as T from 'three';

// Workshop display only. The shared tone capacitor and harness retain the
// original 715P surface maps. Print the owner's example on the RC copy.
function ink(ctx,label,y,width,height){
 ctx.save();
 ctx.fillStyle='#140e11';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='bold 100px Arial, sans-serif';
 const {width:w,actualBoundingBoxAscent:a,actualBoundingBoxDescent:d}=ctx.measureText(label);
 ctx.translate(ctx.canvas.width/2,y);
 ctx.scale(width/w,height/(a+d));
 ctx.fillText(label,0,(a-d)*.5);
 ctx.strokeStyle=ctx.fillStyle;ctx.lineJoin='round';ctx.lineWidth=3;
 ctx.strokeText(label,0,(a-d)*.5);
 ctx.restore();
}
function marking(mesh){
 const original=mesh.material,source=original.map;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d');
 ctx.drawImage(source.image,0,0,1024,1024);
 ctx.drawImage(source.image,125,240,810,152,125,425,810,152);
 ink(ctx,'CDE225P100V',511,608,50);
 ink(ctx,'102K  2620',588,470,50);
 const texture=new T.CanvasTexture(canvas);
 for(const key of ['offset','repeat','center'])texture[key].copy(source[key]);
 for(const key of ['rotation','channel','flipY','wrapS','wrapT','anisotropy','colorSpace'])texture[key]=source[key];
 mesh.material=original.clone();
 mesh.material.map=texture;
 mesh.material.color.setRGB(1.2,1.44,.78);
 mesh.material.onBeforeCompile=original.onBeforeCompile;
 mesh.material.customProgramCacheKey=original.customProgramCacheKey;
}

// Keep the Vault axial body. Give it the rounded dipped ends and stamped
// pink finish of the CMF55 in the reference, in its own local coordinates.
function dale(axial){
 const body=axial.getObjectByName('SV-004_body');
 const c=document.createElement('canvas');c.width=1024;c.height=512;
 const ctx=c.getContext('2d');
 ctx.fillStyle='#c17a85';ctx.fillRect(0,0,c.width,c.height);
 ink(ctx,'DALE',126,491,101);
 ink(ctx,'CMF55',256,660,108);
 ink(ctx,'150K',386,474,99);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 // Centre the print on the front arc. Keep the rear seam off the ink.
 const g=body.geometry.clone(),p=g.attributes.position;
 body.geometry=g;
 const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
 for(let i=0;i<p.count;i++){
  const angle=Math.atan2(p.getY(i),p.getZ(i));
  uv.setXY(i,p.getZ(i)<-.06?0:.5+p.getX(i)/.65,T.MathUtils.clamp(.5+angle/2.28,0,1));
 }
 g.setAttribute('uv',uv);
 const enamel=new T.MeshStandardMaterial({color:0xc17a85,roughness:.36});
 enamel.color.multiplyScalar(.76);
 const printed=enamel.clone();printed.color.set(0xffffff);printed.map=map;
 printed.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
   'outgoingLight *= mix(.05,.76,smoothstep(.05,.31,diffuseColor.r));\n#include <opaque_fragment>');
 };
 body.material=printed;
 body.scale.set(1.14,1.5,1.5);
 for(const side of [-1,1]){
  const end=new T.Mesh(new T.SphereGeometry(.125,24,18).rotateZ(Math.PI/2),enamel);
  end.scale.set(1.38,1.5,1.5);end.position.x=side*.325*body.scale.x;
  body.parent.add(end);
 }
}
const vec=(...p)=>new T.Vector3(...p);
function wire(group,name,curve,steps,radius,finish){
 const part=new T.Mesh(new T.TubeGeometry(curve,steps,radius,16,false),finish);
 part.name=name;group.add(part);
}

export function parallelBleed(cap,resistor){
 const network=new T.Group();network.name='Parallel RC';
 marking(cap.getObjectByName('SV-002_epoxy_body').getObjectByProperty('isMesh',true));
 const axial=resistor.clone(),level=-11.7;
 axial.position.y=level;dale(axial);
 network.add(cap,axial);
 const tin=new T.MeshStandardMaterial({color:0xb1b5b9,roughness:.21,metalness:.9});
 const solder=new T.MeshStandardMaterial({color:0xadb1b4,roughness:.26,metalness:.86});
 for(const [i,sign] of [-1,1].entries()){
  const leg=cap.getObjectByName('SV-002_straight_lead_'+i);
  const from=leg.position.x*1000,top=leg.position.y*1000+16.25*leg.scale.y;
  const x=sign*6.99,neck=level+1,bottom=-20.2;
  // Form an S bend between the existing epoxy exit and the straight pin.
  const bend=new T.CubicBezierCurve3(vec(from,top+.22,0),vec(from,top-2.3,0),
   vec(x,neck+2.2,0),vec(x,neck,0));
  wire(network,'bend-'+i,bend,32,.525,tin);
  leg.scale.set(1.31,(neck-bottom)/32.5,1.31);
  leg.position.set(x/1000,(neck+bottom)/2000,0);
  leg.getObjectByProperty('isMesh',true).material=tin;

  // Approach the pin tangentially, then wind down it. Solder wets the
  // spaces between turns while leaving the outline of the wire visible.
  const lead=axial.getObjectByName(sign<0?'SV-004a':'SV-004b');
  const inner=4.85,span=Math.abs(x)-inner,r=.88;
  lead.scale.set(1.42,span/5,1.42);
  lead.position.set(sign*(inner+span/2)/10,0,r/10);
  lead.material=tin;
  const helix=new T.Curve();
  helix.getPoint=(t,out=vec())=>{
   const a=2*Math.PI*3.4*t;
   return out.set(x+sign*r*Math.sin(a),level-3.18*t,r*Math.cos(a));
  };
  wire(network,'wrap-'+i,helix,112,.438,tin);
  const profile=[[.45,.83],[.55,.59],[.88,.41],[1.09,.20],[1.19,-.06],
   [1.16,-2.95],[1.04,-3.22],[.72,-3.43],[.48,-3.55]];
  const fillet=new T.Mesh(new T.LatheGeometry(profile.reverse().map(p=>new T.Vector2(...p)),40),solder);
  fillet.name='solder-'+i;fillet.position.set(x,level,0);network.add(fillet);
 }
 return network;
}
