import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {createBleedBody,packages} from './bleed-model.mjs';

globalThis.FileReader=class{
  readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend();}).catch(error=>this.onerror?.(error));}
};
const output=process.argv[2];
const metal=new T.MeshStandardMaterial({color:0xa5aeb0,metalness:.82,roughness:.32});
function lead(parent,id,start,end,radius){
  const a=new T.Vector3(...start),b=new T.Vector3(...end);
  const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,a.distanceTo(b),12),metal);
  mesh.position.copy(a).lerp(b,.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());
  mesh.name=id;
  parent.add(mesh);
}
function component(style,id){
  const part=new T.Group();
  part.name=id;
  const body=createBleedBody(style);
  body.name=id+' body';
  part.add(body);
  const [width,height]=packages[style].size;
  for(const [i,side] of [-1,1].entries()){
    const base=style==='resistor'?[side*width/2,0,0]:[side*width*.26,-height*.38,0];
    const tip=style==='resistor'?[side*(width/2+.5),0,0]:[base[0],-height-.35,0];
    lead(part,id+(i?'.b':'.a'),base,tip,packages[style].radius);
  }
  return part;
}
async function save(id,root){
  root.scale.setScalar(.01);
  const scene=new T.Scene();
  scene.add(root);
  const glb=await new GLTFExporter().parseAsync(scene,{binary:true});
  await writeFile(join(output,id.toLowerCase()+'.glb'),Buffer.from(glb));
  console.log(id,glb.byteLength);
}
for(const [id,style] of [['SV-003','orangeDrop'],['SV-004','resistor'],['SV-005','film']]){
  await save(id,component(style,id));
}
const assembly=new T.Group();
assembly.name='SV-006 representative parallel RC';
const capacitor=component('orangeDrop','SV-003');
const resistor=component('resistor','SV-004');
resistor.position.set(0,-.8,.5);
assembly.add(capacitor,resistor);
for(const side of [-1,1]){
  lead(assembly,'parallel junction '+side,[side*(packages.resistor.size[0]/2+.5),-.8,.5],[side*.4628,-.8,0],.032);
}
await save('SV-006',assembly);
