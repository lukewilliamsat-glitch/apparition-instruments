import {createInstalledContext} from './installed.mjs';
import {preloadTrinity,createTrinity} from './trinity.mjs';
import {specimens} from './specimens.mjs';
import {dressTrinity} from './finishes.mjs';
import {glyphs} from './dot-glyphs.mjs';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {preloadSpecimen} from './specimen.mjs';
import {preloadOrangeDrop} from './orange-drop.mjs';
import {library} from './components.mjs';
import {createAssembly} from './assembly.mjs';
import {refineMaterials} from './materials104.mjs';
import {dressStudio} from './alchemy108.mjs';

function markingTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;let signature='',original=null;
 return {texture,update(lines,source){
 const next=JSON.stringify(lines);if(next===signature)return;signature=next;
 if(!original){original=document.createElement('canvas');original.width=original.height=1024;original.getContext('2d').drawImage(source.image,0,0,1024,1024);texture.offset.copy(source.offset);texture.repeat.copy(source.repeat);texture.rotation=source.rotation;texture.channel=source.channel;texture.flipY=source.flipY;texture.wrapS=source.wrapS;texture.wrapT=source.wrapT;texture.center.copy(source.center);texture.anisotropy=source.anisotropy;}
 const ctx=canvas.getContext('2d');ctx.drawImage(original,0,0);
 // Replace only the original printed band using the original unprinted epoxy texture.
 ctx.drawImage(original,125,240,810,150,125,425,810,150);
 ctx.fillStyle='#17140f';
 for(const [row,line] of lines.slice(0,2).entries()){
 const scale=Math.min(1,760/Math.max(1,line.length*68.6));
 for(const [index,char]of [...line.toUpperCase()].entries()){
 const mask=glyphs[char];if(!mask)continue;
 for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(mask[y][x]==='1'){
 ctx.beginPath();ctx.ellipse(139+(index*68.6+x*10.8)*scale,439+row*79+y*7,3.8*scale,3.05,0,0,Math.PI*2);ctx.fill();
 }
 }
 }
 texture.needsUpdate=true;
 }};
}
export async function createViewer(canvas,{onError}){
 const [cts,capacitor]=await Promise.all([preloadSpecimen(),preloadOrangeDrop()]);
 const sharedGeometry=new Set(),sharedMaterials=new Set();
 for(const root of [cts,capacitor])root.traverse(node=>{if(node.isMesh){sharedGeometry.add(node.geometry);sharedMaterials.add(node.material);}});
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
 renderer.setClearColor(0x090a09);renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.1,180);
 const installed=createInstalledContext();scene.add(installed.root);
 const controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.enablePan=false;controls.minDistance=3;controls.maxDistance=65;
 const studio=new T.Scene();studio.background=new T.Color(0x656b70);
 function panel(w,h,x,y,z,intensity,colour){
   const material=new T.MeshBasicMaterial({color:colour,side:T.DoubleSide});material.color.multiplyScalar(intensity);
   const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);mesh.position.set(x,y,z);mesh.lookAt(0,0,0);studio.add(mesh);
 }
 panel(24,16,-2,9,-8,2.6,0xf1f3f5);panel(4,12,-7,5,1,3,0xeaf2ff);
 panel(3,10,7,4,-3,2.2,0xffe2b9);panel(7,.7,0,7,2,4,0xffffff);panel(1,5,1,2,7,2,0xffffff);
 const pmrem=new T.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.02).texture;scene.environmentIntensity=1.1;pmrem.dispose();
 studio.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});
 const key=new T.DirectionalLight(0xe9efff,.84);key.position.set(-4,7,5);scene.add(key);
 const rim=new T.DirectionalLight(0xb0c9d8,1.2);rim.position.set(6,1,-3);scene.add(rim);
 scene.add(new T.HemisphereLight(0xb8b4a5,0x080908,.13));
 const lib=library(),palette=new Map(),labelers={neckCap:markingTexture(),bridgeCap:markingTexture()};
 for(const material of Object.values(lib.materials))sharedMaterials.add(material);
 const assemblyCache=new Map();
 let view='harness',focus='all',focusRing=null,loadGeneration=0;
 let assembly=null,topologyKey='',active=false,queued=0,hasCamera=false,framedAspect=0,current=null,failed=false;
 function draw(){queued=0;if(!active||failed)return;try{renderer.render(scene,camera);}catch{failed=true;active=false;onError();return;}canvas.dataset.rendered='true';canvas.dataset.camera=JSON.stringify(camera.position.toArray());canvas.dataset.frame=String((Number(canvas.dataset.frame)||0)+1);}
 function request(){if(active&&!queued&&!failed)queued=requestAnimationFrame(draw);}
 controls.addEventListener('change',request);
 function resize(){
   const host=canvas.parentElement,width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
   renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<760?1.8:1.6));renderer.setSize(width,height,false);
   camera.aspect=width/height;camera.updateProjectionMatrix();if(hasCamera&&Math.abs(Math.log(camera.aspect/framedAspect))>.10)reset();else request();
 }
 function reset(){
   if(!assembly)return;
   const subject=focus!=='all'?assembly.objects[focus]:null;
   assembly.rig.updateMatrixWorld(true);installed.root.updateMatrixWorld(true);
   const roots=subject?[subject]:view==='harness'?[assembly.rig]:[assembly.rig,installed.root];
   const bounds=new T.Box3(),points=[];
   for(const root of roots)root.traverseVisible(node=>{
     if(!node.isMesh)return;
     if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
     const box=node.geometry.boundingBox;
     for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
       const p=new T.Vector3(x,y,z).applyMatrix4(node.matrixWorld);points.push(p);bounds.expandByPoint(p);
     }
   });
   const center=bounds.getCenter(new T.Vector3()),direction=(view==='xray'?new T.Vector3(.12,-1,.84):view==='installed'?new T.Vector3(.30,.82,1):new T.Vector3(.12,.95,1)).normalize();
   const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),direction).normalize(),up=new T.Vector3().crossVectors(direction,right).normalize();
   const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
   let distance=subject?3:10;
   for(const point of points){const p=point.clone().sub(center);distance=Math.max(distance,p.dot(direction)+Math.max(Math.abs(p.dot(right))/(tan*camera.aspect*.86),Math.abs(p.dot(up))/(tan*.88)));}
   controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,distance);controls.update();hasCamera=true;framedAspect=camera.aspect;request();
 }
 function discard(group){
   const geometries=new Set(),materials=new Set();
   group.traverse(node=>{if(node.isMesh){if(!sharedGeometry.has(node.geometry))geometries.add(node.geometry);if(!sharedMaterials.has(node.material))materials.add(node.material);}});
   geometries.forEach(value=>value.dispose());materials.forEach(value=>value.dispose());
 }
 function finish(rig){
   const fresh=[];
   rig.traverse(node=>{if(!node.isMesh||!node.material.name)return;const cached=palette.get(node.material.name);if(cached){if(cached!==node.material)node.material.dispose();node.material=cached;}else fresh.push([node,node.material.name]);});
   if(!fresh.length)return;
   // Only new material categories are treated; shared accepted palettes are retained.
   const group=new T.Group();
   for(const [node] of fresh){const proxy=new T.Mesh(node.geometry,node.material);group.add(proxy);node.userData.finishProxy=proxy;}
   if(fresh.some(([,name])=>name.startsWith('SV001'))){refineMaterials(group,lib);dressStudio(group,scene,renderer);}
   if(fresh.some(([,name])=>name.startsWith('TRINITY')))dressTrinity(group,scene,renderer);
   for(const [node,name] of fresh){node.material=node.userData.finishProxy.material;delete node.userData.finishProxy;palette.set(name,node.material);sharedMaterials.add(node.material);if(name.includes('recessed'))node.receiveShadow=false;}
 }
 function build(topology,assetId){
   const began=performance.now(),old=assembly,geometry=specimens[assetId],key=JSON.stringify([assetId,topology.capLeads,topology.groundEdges,topology.bleeds]);
   const cached=assemblyCache.get(key);assembly=cached;
   if(!assembly){
    assembly=createAssembly({...lib,pot:geometry?()=>createTrinity(assetId):lib.pot},topology,geometry);
    for(const item of assembly.parts){item.obj.position.copy(item.end);item.obj.rotation.copy(item.rotation);}
    for(const wire of assembly.wires){wire.mesh.visible=true;wire.mesh.geometry.setDrawRange(0,wire.count);if(wire.mesh.userData.sleeve){wire.mesh.material.opacity=1;wire.mesh.material.transparent=false;}}
    for(const anchor of assembly.anchors){anchor.visible=true;anchor.scale.copy(anchor.userData.restScale);}
    finish(assembly.rig);assemblyCache.set(key,assembly);
   }
   scene.add(assembly.rig);installed.setView(view,assetId);
   if(old&&old!==assembly)scene.remove(old.rig);
   while(assemblyCache.size>6){const first=assemblyCache.keys().next().value,evicted=assemblyCache.get(first);if(evicted===assembly){assemblyCache.delete(first);assemblyCache.set(first,evicted);continue;}assemblyCache.delete(first);discard(evicted.rig);}
   canvas.dataset.potAsset=assetId;canvas.dataset.physicalAnchors=JSON.stringify(geometry?.anchorsMM||'SV-001 original anchors');
   canvas.dataset.assemblyCache=cached?'hit':'miss';canvas.dataset.buildMs=(performance.now()-began).toFixed(3);
   if(!hasCamera)reset();
 }
 function showFocus(){
   if(focusRing){scene.remove(focusRing);focusRing.geometry.dispose();focusRing.material.dispose();focusRing=null;}
   const object=assembly?.objects[focus];
   if(object){
     const bounds=new T.Box3().setFromObject(object);
     focusRing=new T.Box3Helper(bounds.expandByScalar(.11),0xcfa66e);
     focusRing.name='Selected component outline';
     scene.add(focusRing);
   }
   canvas.dataset.focus=focus;
 }
 function setFocus(id){
   focus=id;showFocus();reset();
 }
 function setView(next){
   if(next===view)return;
   view=next;canvas.dataset.view=next;
   installed.setView(view,current?.pot.assetId);
   reset();request();
 }
 function capacitorSurfaces(id){
   const surfaces=[];
   assembly.objects[id].getObjectByName('SV-002_epoxy_body')?.traverse(node=>{if(node.isMesh)surfaces.push(node);});
   if(!surfaces.length)throw Error('The capacitor specimen is unavailable.');
   return surfaces;
 }
 async function update(selection){
   const generation=++loadGeneration;
   const asset=selection.pot.assetId;
   if(specimens[asset]){
     const model=await preloadTrinity(asset);
     if(generation!==loadGeneration)return;
     model.traverse(node=>{if(node.isMesh){sharedGeometry.add(node.geometry);sharedMaterials.add(node.material);}});
   }
   current=selection;
   const next=JSON.stringify({capLeads:selection.topology.capLeads,groundEdges:selection.topology.groundEdges,bleeds:selection.topology.bleeds,pot:selection.pot.assetId});
   if(next!==topologyKey){build(selection.topology,selection.pot.assetId);topologyKey=next;showFocus();reset();}
   for(const [id,key] of [['cap0','neckCap'],['cap1','bridgeCap']]){
     for(const body of capacitorSurfaces(id)){
       if(!body.userData.architectLabel){body.material=body.material.clone();body.userData.architectLabel=true;}
       labelers[key].update(selection.capacitors[key].markings,body.material.map);
       body.material.map=labelers[key].texture;body.material.needsUpdate=true;
     }
   }
   canvas.dataset.wiring=selection.topology.wiring;
   canvas.dataset.connections=JSON.stringify(selection.topology);
   canvas.dataset.capMaps=JSON.stringify(['cap0','cap1'].map(id=>capacitorSurfaces(id)[0].material.map.uuid));
   canvas.dataset.products=JSON.stringify({pot:selection.pot.productId,neckCap:selection.capacitors.neckCap.productId,bridgeCap:selection.capacitors.bridgeCap.productId});
   canvas.dataset.markings=JSON.stringify({neck:selection.capacitors.neckCap.markings,bridge:selection.capacitors.bridgeCap.markings});
   request();
 }
 function zoom(factor){const offset=camera.position.clone().sub(controls.target);offset.setLength(T.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance));camera.position.copy(controls.target).add(offset);controls.update();request();}
 canvas.addEventListener('keydown',event=>{
   if(event.key==='Home'){event.preventDefault();reset();}
   if(['+','=','-'].includes(event.key)){event.preventDefault();zoom(event.key==='-'?1.18:.85);}
   if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
     event.preventDefault();
     const offset=camera.position.clone().sub(controls.target),spherical=new T.Spherical().setFromVector3(offset);
     if(event.key==='ArrowLeft')spherical.theta-=.12;if(event.key==='ArrowRight')spherical.theta+=.12;
     if(event.key==='ArrowUp')spherical.phi=Math.max(.1,spherical.phi-.12);if(event.key==='ArrowDown')spherical.phi=Math.min(Math.PI-.1,spherical.phi+.12);
     camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(spherical));controls.update();request();
   }
 });
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();failed=true;active=false;if(queued)cancelAnimationFrame(queued);queued=0;onError();});
 new ResizeObserver(resize).observe(canvas.parentElement);resize();
 canvas.dataset.view=view;
 return {update,setFocus,setView,reset,zoom,setVisible(value){
   active=value;
   if(value){resize();if(current&&!assembly)update(current);request();}
   else if(queued){cancelAnimationFrame(queued);queued=0;}
 }};
}
