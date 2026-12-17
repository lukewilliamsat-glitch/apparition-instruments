// The home/ factory is the Synthesis 118 landing page source, in 10 mm units.
// Supply already decoded specimens to it, then settle at the end of the build.
import * as T from 'three';
import {createAssembly} from './home/assembly.mjs';

function fitted(model){
 const part=new T.Group(),copy=model.clone();
 copy.scale.setScalar(100);
 part.add(copy);
 part.userData.asset=model.name;
 return part;
}

function cloth(){
 const n=256,data=new Uint8Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  data[y*n+x]=130+82*Math.sin((x+y)*Math.PI/8)*Math.sin((x-y)*Math.PI/8);
 }
 const texture=new T.DataTexture(data,n,n,T.RedFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.repeat.set(6,1);
 texture.generateMipmaps=true;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.needsUpdate=true;
 return texture;
}

export function harness(cts,cde){
 const weave=cloth(),edge=cde.getObjectByName('SV-002_straight_lead_0').getObjectByProperty('isMesh',true).material;
 const solder=new T.MeshStandardMaterial({color:0xbec4c6,metalness:1,roughness:.28});
 const profile=[[0,0],[.12,0],[.19,.018],[.17,.065],[.09,.11],[0,.12]].map(p=>new T.Vector2(...p));
 const joint=new T.LatheGeometry(profile,40);
 const {rig,parts}=createAssembly({
  pot:()=>fitted(cts),
  capacitor(){
   const cap=fitted(cde);
   cap.userData.exits=[[-.875,-.675,0],[.875,-.675,0]];
   return cap;
  },
  leadMaterial:edge,
  materials:{
   edge,
   yellow:new T.MeshStandardMaterial({color:0xbca14e,roughness:.83,bumpMap:weave,bumpScale:.018}),
   cloth:new T.MeshStandardMaterial({color:0x24241f,roughness:1,bumpMap:weave,bumpScale:.045})
  },
  solder(){
   const mesh=new T.Mesh(joint,solder);mesh.scale.set(1,1,.83);return mesh;
  }
 });
 // The home inspection chapter clones materials to dim individual components.
 // Share the Workshop finishes and case stamps across all four pots instead.
 const finishes=new Map();
 for(const model of [cts,cde])model.traverse(o=>{if(o.isMesh)finishes.set(o.geometry,o.material)});
 for(const {obj,end,rotation} of parts){
  obj.position.copy(end);obj.rotation.copy(rotation);
  obj.traverse(o=>{
   if(finishes.has(o.geometry))o.material=finishes.get(o.geometry);
   if(o.userData.sleeve)o.material.transparent=false;
   // No opening morph in this chapter. Keep just the installed vertex buffers.
   if(o.userData.formedLead)for(const key of ['startPositions','startNormals','endPositions','endNormals'])delete o.userData[key];
  });
 }
 rig.name='Landing page harness';
 rig.rotation.x=Math.PI/2;rig.scale.setScalar(10);
 return rig;
}
