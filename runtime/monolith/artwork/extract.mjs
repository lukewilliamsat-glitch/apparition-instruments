// Export the final, assembled pose. Only the local working copy of the
// pinned bundle exposes internal constructors for the offline render.
import fs from 'node:fs';import assert from 'node:assert/strict';
const src=fs.readFileSync('parent/assets/bleed115d/scene.bundle.mjs','utf8');
fs.writeFileSync("drawing.mjs",src+"\nexport {uc,fc,R, _e as Box,kt};");
global.self=global;
global.ProgressEvent=class{constructor(type,opts){Object.assign(this,opts)}};
const Req=global.Request;
global.Request=class extends Req{constructor(path,opts){super(new URL(path,'https://renderer.invalid/'),opts)}}
global.fetch=async req=>{let url=new URL(req.url||req,'https://renderer.invalid');if(!url.pathname.match(/^\/assets\/phantasm-home109\/sv-00[12].glb$/))throw Error('Unknown '+url);let f=fs.readFileSync("parent"+url.pathname);return new Response(f,{headers:{'Content-Type':'model/gltf-binary','Content-Length':f.length}})};
const engine=await import("./drawing.mjs");await engine.preloadSpecimen();
global.document={createElement:()=>({getContext:()=>new Proxy({createImageData:()=>({data:new Uint8Array(256*256*4)}),getImageData:()=>({data:new Uint8Array(4)})},{get:(t,p)=>t[p]||(()=>{})})})};
let factory=engine.uc(),{rig,parts,wires,anchors,objects,connections}=engine.fc(factory);
for(let p of parts){p.obj.position.copy(p.end);p.obj.rotation.copy(p.rotation)}
rig.updateMatrixWorld(true);
console.log(connections);
for(let i of [0,1])assert(connections.some(x=>x.from==='pot'+i*2+':lug3-input'&& x.via==='cap'+i&&x.to==='pot'+(i*2+1)+':lug2-wiper'));
function engineProbe(attribute){let array=new Float32Array(3*attribute.count),p=new engine.R();for(let i=0;i<attribute.count;i++)p.fromBufferAttribute(attribute,i).toArray(array,i*3);return new attrType(array,3)}
const attrType=wires[0].mesh.geometry.attributes.position.constructor;
const fd=fs.openSync('assembly.bin','w'),metadata=[];
const phi=Math.atan2(.65,6.85),c=Math.cos(phi),s=Math.sin(phi);
// Rigidly rotate the control row into the XY plane, then point the
// shafts up. All solder joints, leads and ground rails travel with it.
function transform(x,y,z){return [(x-.375)*c+(z+2.025)*s,-(x-.375)*s+(z+2.025)*c,-y]}
for(let p of parts){console.log(p.id,transform(...p.end.toArray()))}
rig.traverseVisible(o=>{
 if(!o.isMesh)return;
 const g=o.geometry.clone();g.setAttribute("position",new engineProbe(g.attributes.position));g.applyMatrix4(o.matrixWorld);g.computeBoundingBox();
 let m=o.material;let name=m.name||Object.keys(factory.materials).find(x=>factory.materials[x]===m)||'lead';
 const type=o.name||wires.find(w=>w.mesh===o)?.role||'hardware';
 const n=g.attributes.position.count;
 const pos=new Float32Array(n*3),point=new engine.R();
 for(let i=0;i<n;i++){point.fromBufferAttribute(g.attributes.position,i);pos.set(transform(...point.toArray()),i*3)}
 const indices=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:n},(_,i)=>i);
 fs.writeSync(fd,Buffer.from(pos.buffer));fs.writeSync(fd,Buffer.from(indices.buffer));
 metadata.push({name,type,n,k:indices.length,colour:m.color.toArray(),roughness:m.roughness,metalness:m.metalness});
 if(metadata.length<40||type.startsWith('SV-002'))console.log(name,type,n,transform(...g.boundingBox.min.toArray()).map(x=>+x.toFixed(2)),transform(...g.boundingBox.max.toArray()).map(x=>+x.toFixed(2)))
})
fs.closeSync(fd);fs.writeFileSync('assembly.json',JSON.stringify(metadata));
let buf=fs.readFileSync('parent/assets/phantasm-home109/sv-002.glb'),len=buf.readUInt32LE(12),def=JSON.parse(buf.subarray(20,len+20)),view=def.bufferViews[def.images[1].bufferView];fs.writeFileSync('colour.webp',buf.subarray(28+len+view.byteOffset,28+len+view.byteOffset+view.byteLength));
const cap=objects.cap0.getObjectByName('SV-002_epoxy_body');
cap.traverse(o=>{if(o.isMesh){let a=o.geometry.attributes.uv,uv=[];for(let i=0;i<a.count;i++)uv.push(a.getX(i),1-a.getY(i));fs.writeFileSync('uv.bin',Buffer.from(Float32Array.from(uv).buffer))}});
