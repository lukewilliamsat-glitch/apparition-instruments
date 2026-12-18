import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {humbucker,premiumBleed} from './models.mjs';
import {specimen} from '../immersion/specimens.mjs';

const finishes=['Baseplate','Feet and pole rims','Nickel hardware','Bobbin seats','Cloth wrap','Bobbin rims','Copper','Resin bobbins','Pole sockets','Apparition inlay'];
function measure(root){
 root.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(root,true);
 let triangles=0,meshes=0;
 root.traverse(o=>{
  if(!o.isMesh)return;
  meshes++;
  triangles+=(o.geometry.index||o.geometry.attributes.position).count/3;
 });
 return {meshes,triangles,bounds:[...bounds.min,...bounds.max].map(x=>Math.round(x*1e6)/1000)};
}
export async function generate(id){
 const pickup=id==='SV-020';
 const model=pickup?await humbucker():premiumBleed(await specimen(2),await specimen(4));
 const root=new T.Group();root.name=id;root.scale.setScalar(.001);root.add(model);
 const before=measure(root);
 let i=0;
 model.traverse(o=>{
  if(!o.isMesh)return;
  o.name=pickup?finishes[i]:(o.name||o.parent.name||'Enamel end '+i);
  o.userData={part:o.name};i++;
  const g=o.geometry.clone();
  for(const [key,a] of Object.entries(g.attributes)){
   if(!['position','normal','uv','uv1'].includes(key)){g.deleteAttribute(key);continue;}
   if(a.array instanceof Float32Array&&!a.isInterleavedBufferAttribute)continue;
   const out=new T.BufferAttribute(new Float32Array(a.count*a.itemSize),a.itemSize);
   for(let j=0;j<a.count;j++)for(let k=0;k<a.itemSize;k++)out.setComponent(j,k,a.getComponent(j,k));
   g.setAttribute(key,out);
  }
  if(g.attributes.normal)g.normalizeNormals();
  o.geometry=g.index?g:mergeVertices(g,1e-6);
  const m=o.material;
  if(m.bumpMap?.format===T.RedFormat){
   const {data,width,height}=m.bumpMap.image;
   const rgba=new Uint8Array(width*height*4);
   data.forEach((v,j)=>rgba.set([v,v,v,255],4*j));
   m.bumpMap=m.bumpMap.clone();
   m.bumpMap.source=new T.Source({data:rgba,width,height});
   m.bumpMap.format=T.RGBAFormat;
  }
  m.name=m.name||o.name;
  if(m.color)m.color.fromArray(m.color.toArray().map(x=>Math.min(1,x)));
 });
 const buffer=await new GLTFExporter().parseAsync(root,{binary:true,trs:true});
 const {scene}=await new GLTFLoader().parseAsync(buffer,'');
 const after=measure(scene);
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error(JSON.stringify({before,after}));
 const bytes=new Uint8Array(buffer);
 let base64='';
 for(let i=0;i<bytes.length;i+=24576)base64+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
 return {base64,...after};
}
