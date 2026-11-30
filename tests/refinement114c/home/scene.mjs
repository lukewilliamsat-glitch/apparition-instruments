import {dressStudio} from './alchemy108.mjs';import * as T from 'three';import {preloadSpecimen as preloadCTS} from './specimen.mjs';import {preloadOrangeDrop,orangeDropInfo} from './orange-drop.mjs';export async function preloadSpecimen(){await Promise.all([preloadCTS(),preloadOrangeDrop()]);}import {specimenInfo} from './specimen.mjs';import {library,provenance} from './components.mjs';import {createAssembly} from './assembly.mjs';import {refineMaterials} from './materials104.mjs';
export function createScene(canvas,{onReady,onError}){
const host=canvas.parentElement;
const view={width:host.clientWidth,height:host.clientHeight};
const isCompact=()=>innerWidth<760||(innerWidth<1100&&innerHeight<600);
const size=()=>{view.width=Math.max(1,host.clientWidth);view.height=Math.max(1,host.clientHeight);};
let activeViewport=true;
const qualityCeiling=()=>Math.min(devicePixelRatio,isCompact()?(navigator.hardwareConcurrency<=4?1.8:2.25):1.6);
let quality=qualityCeiling(),frameAverage=16.7,qualitySamples=0,lastQualityChange=0;
function adaptQuality(t,elapsed){
 if(!isCompact()||elapsed<=0||elapsed>250)return;
 frameAverage=frameAverage*.94+elapsed*.06;
 qualitySamples++;
 if(qualitySamples<60||t-lastQualityChange<3000)return;
 const floor=Math.min(devicePixelRatio,1.5);
 const next=frameAverage>45?Math.max(floor,quality-.15):frameAverage<24?Math.min(qualityCeiling(),quality+.1):quality;
 if(Math.abs(next-quality)>.01){quality=next;renderer.setPixelRatio(quality);renderer.setSize(view.width,view.height,false);lastQualityChange=t;qualitySamples=0;}
}
let renderer;try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});}catch(e){onError(e);return null;}renderer.setClearColor(0x090a09);renderer.setPixelRatio(quality);renderer.setSize(view.width,view.height,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
const scene=new T.Scene();scene.fog=new T.FogExp2(0x090a09,.012);const camera=new T.PerspectiveCamera(36,view.width/view.height,.1,100);camera.position.set(3,3,11);const studio=new T.Scene();studio.background=new T.Color(0x656b70);const panel=(w,h,x,y,z,intensity,colour)=>{const p=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:colour,side:T.DoubleSide}));p.material.color.multiplyScalar(intensity);p.position.set(x,y,z);p.lookAt(0,0,0);studio.add(p);};panel(24,16,-2,9,-8,2.6,0xf1f3f5);panel(4,12,-7,5,1,3,0xeaf2ff);panel(3,10,7,4,-3,2.2,0xffe2b9);panel(7,.7,0,7,2,4,0xffffff);panel(1,5,1,2,7,2,0xffffff);const pmrem=new T.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.02).texture;scene.environmentIntensity=1.1;pmrem.dispose();const lib=library(),{rig,parts,wires,anchors,objects,connections}=createAssembly(lib);refineMaterials(rig,lib);dressStudio(rig,scene,renderer);scene.add(rig);
const sampledTextures=new Set();
rig.traverse(node=>{if(node.isMesh)for(const value of Object.values(node.material)){
 if(value?.isTexture&&!value.isRenderTargetTexture&&!sampledTextures.has(value)){
   sampledTextures.add(value);value.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());value.needsUpdate=true;
 }
}});

const key=new T.DirectionalLight(0xe9efff,1.1);key.position.set(-4,7,5);key.castShadow=true;key.shadow.mapSize.set(isCompact()?512:1024,isCompact()?512:1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:35});key.shadow.normalBias=.015;key.shadow.bias=-.0002;scene.add(key);const rim=new T.DirectionalLight(0xb0c9d8,1.2);rim.position.set(6,1,-3);scene.add(rim);const sweep=new T.PointLight(0xffe0b4,3,30,2);sweep.position.set(2,3,3);scene.add(sweep);scene.add(new T.HemisphereLight(0xb8b4a5,0x080908,.13));
const floor=new T.Mesh(new T.CircleGeometry(35,96),new T.MeshStandardMaterial({color:0x0a0c09,metalness:.5,roughness:.4}));floor.rotation.x=-Math.PI/2;floor.position.y=-3.4;scene.add(floor);floor.visible=false;
const pulses=[];for(let i=0;i<12;i++){const p=new T.Mesh(new T.SphereGeometry(.035,10,8),new T.MeshBasicMaterial({color:0xffc866}));rig.add(p);pulses.push(p);}
let inspectionCloned=false,inspectionCamera=null,inspectionLook=null,inspectionPart='pot';
let target=0,progress=0,paused=false,reduced=false,visible=true,selected='full',inspectionWeight=0,drag=0,pointerX=0,pointerY=0,down=false,signal=true,volume=7,last=0,frame=0,dirty=true,raf=0;const bases={pot:[1.3,-.15,.6],'715':[-1.8,.8,-1.6],'225':[3.4,-.8,-1.6],resistor:[-.6,-1.5,1.3],bleed:[3.5,1.4,-2.8],wire:[-.2,.3,-3.6]};const temp=new T.Vector3(),look=new T.Vector3();
function draw(t=0){raf=0;if(!visible||!activeViewport)return;const elapsed=last?t-last:0;adaptQuality(t,elapsed);const dt=Math.min(.12,elapsed/1000||.016);last=t;progress=reduced?target:T.MathUtils.damp(progress,target,7,dt);const chapter=Math.min(3,Math.floor(progress)),u=progress-chapter,mobile=isCompact();const inspect=chapter===1,signalPhase=chapter===2;const time=paused||reduced?0:t/1000;renderer.toneMappingExposure=mobile?.88:1.05;
rig.traverse(o=>{if(o.userData.inspectionRestore){o.material.opacity=o.userData.inspectionRestore.opacity;o.material.transparent=o.userData.inspectionRestore.transparent;delete o.userData.inspectionRestore;}});
const p=Math.max(0,Math.min(1,progress/3));rig.position.set(mobile?0:T.MathUtils.lerp(2.1,4.2,T.MathUtils.smoothstep(p,.15,.65)),mobile?0:0,0);rig.visible=true;rig.scale.setScalar(1);
const smooth=(lo,hi)=>T.MathUtils.smoothstep(p,lo,hi);
for(const item of parts){const raw=smooth(item.lo,item.hi),f=raw>.9999?1:raw;item.obj.position.copy(item.start).lerp(item.end,f);if(item.openingRotation){item.obj.rotation.set(T.MathUtils.lerp(item.openingRotation.x,item.rotation.x,f),T.MathUtils.lerp(item.openingRotation.y,item.rotation.y,f),0);item.obj.traverse(o=>{if(o.userData.straightLead)o.visible=false;if(o.userData.formedLead&&o.userData.lastMorph!==f){const d=o.userData,pos=o.geometry.attributes.position,n=o.geometry.attributes.normal;for(let k=0;k<pos.array.length;k++){pos.array[k]=T.MathUtils.lerp(d.startPositions[k],d.endPositions[k],f);n.array[k]=T.MathUtils.lerp(d.startNormals[k],d.endNormals[k],f);}pos.needsUpdate=n.needsUpdate=true;o.geometry.computeBoundingBox();o.geometry.setDrawRange(0,o.geometry.index.count);o.frustumCulled=false;if(d.sleeve){o.material.opacity=f;o.visible=f>0;}d.lastMorph=f;}});}else item.obj.rotation.set(item.rotation.x+(1-f)*.9,item.rotation.y+(1-f)*1.4,item.rotation.z+(1-f)*.6);item.obj.scale.setScalar(1);}
const binding=smooth(.6,.8);wires.forEach((w,i)=>{if(!w.persistent){w.mesh.visible=binding>0;w.mesh.geometry.setDrawRange(0,Math.floor(w.count*Math.max(0,Math.min(1,binding*1.4-i/wires.length*.4))/3)*3);}});anchors.forEach(o=>{o.visible=binding>0;o.scale.copy(o.userData.restScale).multiplyScalar(binding);});
for(let i=0;i<pulses.length;i++){const pulse=pulses[i];pulse.visible=signal&&p>=.8;const signalWires=wires.filter(w=>w.role==='capacitor-lead');const curve=signalWires[i%signalWires.length].curve;pulse.position.copy(curve.getPoint((time*.15+i/12)%1));pulse.scale.setScalar(.6+volume/10);}

const angle=(-.48+.46*smooth(.02,.42)+.37*smooth(.57,1))+pointerX*.03+Math.max(-1,Math.min(1,drag))*.15;
const radius=19.8-2.4*smooth(.08,.28)+1.3*smooth(.29,.58)-1.1*smooth(.89,1);
camera.position.set(Math.sin(angle)*radius,11.5+2.3*smooth(.15,.53)-1.4*smooth(.83,1),Math.cos(angle)*radius);
camera.fov=mobile?40:37;
look.set(mobile?0:1,T.MathUtils.lerp(3.8,1,smooth(.15,.45)),0);
camera.aspect=view.width/view.height;
if(mobile){
 // Fit individual oriented component boxes directly in camera space. A
 // union box in world space creates empty corners and unnecessarily distant framing.
 rig.updateMatrixWorld(true);
 const direction=camera.position.clone().sub(look).normalize();
 const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),direction).normalize();
 const up=new T.Vector3().crossVectors(direction,right).normalize();
 const points=[];
 const include=object=>object.traverseVisible(node=>{
   if(!node.isMesh)return;
   if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
   const b=node.geometry.boundingBox;
   for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
     points.push(new T.Vector3(x,y,z).applyMatrix4(node.matrixWorld));
   }
 });
 for(const item of parts)include(item.obj);
 for(const wire of wires)if(wire.mesh.visible&&wire.mesh.geometry.drawRange.count)include(wire.mesh);
 for(const anchor of anchors)if(anchor.visible)include(anchor);
 const projected=new T.Box3();
 for(const point of points)projected.expandByPoint(new T.Vector3(point.dot(right),point.dot(up),point.dot(direction)));
 const middle=projected.getCenter(new T.Vector3());
 const center=right.clone().multiplyScalar(middle.x).addScaledVector(up,middle.y).addScaledVector(direction,middle.z);
 const tanV=Math.tan(T.MathUtils.degToRad(camera.fov/2)),tanH=tanV*camera.aspect;
 let distance=0;
 for(const point of points){
   const offset=point.clone().sub(center);
   distance=Math.max(distance,offset.dot(direction)+Math.max(Math.abs(offset.dot(right))/(tanH*.88),Math.abs(offset.dot(up))/(tanV*.90)));
 }
 look.copy(center);
 camera.position.copy(center).addScaledVector(direction,distance);
}
// Inspection changes framing and transient emphasis only. Scroll remains the chapter authority.
const inAssembly=target/3>=.2&&target/3<.8;
const inspectionTarget=inAssembly&&selected!=='full'?1:0;
inspectionWeight=!inAssembly||paused||reduced?inspectionTarget:T.MathUtils.damp(inspectionWeight,inspectionTarget,8,dt);
if(inspectionWeight>.0001){
 rig.updateMatrixWorld(true);const object=objects[inspectionPart==='715'?'cap0':'pot0'];
 const body=inspectionPart==='715'?object.getObjectByName('SV-002_epoxy_body'):object;
 const bounds=new T.Box3().setFromObject(body),center=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3()).length()/2;
 const direction=new T.Vector3(.08+Math.sin(drag*.15)*.2,1,1).normalize();
 const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),direction).normalize();
 const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
 const distance=Math.max(4,extent/Math.min(tan*.72,tan*camera.aspect*(mobile?.80:.38)));
 const focus=center.clone().addScaledVector(right,mobile?0:-distance*tan*camera.aspect*.48);
 const position=focus.clone().addScaledVector(direction,distance);
 const ease=paused||reduced?1:1-Math.exp(-8*dt);
 if(!inspectionCamera){inspectionCamera=position.clone();inspectionLook=focus.clone();}else if(selected!=='full'){inspectionCamera.lerp(position,ease);inspectionLook.lerp(focus,ease);}
 camera.position.lerp(inspectionCamera,inspectionWeight);look.lerp(inspectionLook,inspectionWeight);
}
if(inspectionWeight>.0001){
 if(!inspectionCloned){rig.traverse(o=>{if(o.isMesh){const original=o.material;o.material=original.clone();o.material.onBeforeCompile=original.onBeforeCompile;o.material.customProgramCacheKey=original.customProgramCacheKey;}});inspectionCloned=true;}
 const focused=new Set();objects[inspectionPart==='715'?'cap0':'pot0'].traverse(o=>{if(o.isMesh)focused.add(o);});
 rig.traverse(o=>{if(!o.isMesh||focused.has(o))return;o.userData.inspectionRestore={opacity:o.material.opacity,transparent:o.material.transparent};o.material.opacity*=1-inspectionWeight*.84;o.material.transparent=true;});
}
if(!inAssembly){inspectionCamera=null;inspectionLook=null;}canvas.dataset.inspection=inAssembly?selected:'full';canvas.dataset.inspectionWeight=inspectionWeight.toFixed(3);
camera.lookAt(look);camera.updateProjectionMatrix();
sweep.position.set(-1+3*smooth(.10,.68),6,3);key.intensity=.74+.12*smooth(.67,1);
renderer.setViewport(0,0,view.width,view.height);
for(const item of parts)item.obj.traverse(o=>{if(o.isMesh&&o.material.emissive)o.material.emissive.setHex(item.id.startsWith('pot')?0x080503:0);});if(frame===0||Math.abs(progress-target)>.0005)renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);frame++;canvas.dataset.frame=String(frame);canvas.dataset.meshes=String(renderer.info.render.triangles);canvas.dataset.progress=p.toFixed(4);canvas.dataset.pose=JSON.stringify(parts.map(x=>x.obj.position.toArray().map(n=>+n.toFixed(3))));canvas.dataset.parts=String(parts.length);canvas.dataset.leadPairs=String(['cap0','cap1'].every(id=>{let duplicate=false;objects[id].traverse(o=>{if(o.userData.straightLead&&o.visible)duplicate=true;});return !duplicate&&objects[id].children.filter(o=>o.userData.leadMorph&&o.visible).length===2;}));canvas.dataset.capacitorPhase=p<=.4001?'standalone':p>=.5999?'installed':'forming';canvas.dataset.asset='SV-001';canvas.dataset.capacitorsComplete=String(['cap0','cap1'].every(id=>objects[id].children.filter(o=>o.userData.capLead&&o.visible&&o.geometry.drawRange.count>=o.geometry.index.count).length===2));if(frame===1)canvas.dataset.orangeDrop=JSON.stringify(orangeDropInfo);if(frame===1)canvas.dataset.specimen=JSON.stringify(specimenInfo);const ids=new Set();let meshes=0;for(const id of ['pot0','pot1','pot2','pot3'])objects[id].traverse(o=>{if(o.isMesh){ids.add(o.geometry.uuid);meshes++;}});canvas.dataset.assetGeometries=String(ids.size);canvas.dataset.assetMeshInstances=String(meshes);canvas.dataset.connections=JSON.stringify(connections);canvas.dataset.renderer='three-webgl';if(!paused&&!reduced||Math.abs(progress-target)>.002||dirty){dirty=false;raf=requestAnimationFrame(draw);}}
function wake(){dirty=true;if(!raf&&visible&&activeViewport)raf=requestAnimationFrame(draw);}canvas.addEventListener('pointerdown',e=>{down=true;canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointerup',()=>down=false);canvas.addEventListener('pointermove',e=>{const box=canvas.getBoundingClientRect();pointerX=(e.clientX-box.left)/box.width-.5;pointerY=(e.clientY-box.top)/box.height-.5;if(down){drag+=e.movementX*.012;wake();}});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);onError(Error('context lost'));});addEventListener('resize',()=>{size();quality=qualityCeiling();renderer.shadowMap.needsUpdate=true;renderer.setPixelRatio(quality);renderer.setSize(view.width,view.height,false);wake();});new ResizeObserver(()=>{size();renderer.setSize(view.width,view.height,false);wake();}).observe(host);document.addEventListener('visibilitychange',()=>{visible=!document.hidden;if(visible)wake();else{cancelAnimationFrame(raf);raf=0;}});onReady();wake();return {setVisible(value){if(activeViewport!==value)last=0;activeViewport=value;if(value)wake();else{cancelAnimationFrame(raf);raf=0;}},setProgress(v){target=v;renderer.shadowMap.needsUpdate=true;wake();},setPaused(v,r=false){paused=v;reduced=r;wake();},inspect(id){selected=['full','pot','715'].includes(id)?id:'full';if(selected!=='full')inspectionPart=selected;wake();},setSignal(v,level){signal=v;volume=level;wake();},rotate(delta){drag+=delta;wake();},provenance};}

