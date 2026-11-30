import * as T from 'three';import {OrbitControls} from 'three/addons/controls/OrbitControls.js';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
export function createInspector(canvas,onParts){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});renderer.setClearColor('#121312');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.001,100),controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.minDistance=.015;controls.maxDistance=10;
 // Continuous reflection field reveals stamped geometry without reflecting hard card boundaries.
 const w=512,h=256,pixels=new Float32Array(w*h*4);
 const lobes=[[-.65,.5,1,2.2,14],[.8,.3,-.6,.9,10],[-.4,-.8,-.3,.4,7]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const theta=(y+.5)/h*Math.PI,phi=((x+.5)/w-.5)*2*Math.PI;
  const d=new T.Vector3(-Math.cos(phi)*Math.sin(theta),Math.cos(theta),Math.sin(phi)*Math.sin(theta));
  let value=.065;for(const[a,b,c,g,f]of lobes)value+=g*Math.exp((d.dot(new T.Vector3(a,b,c).normalize())-1)*f);
  pixels.set([value*.98,value,value*1.025,1],(y*w+x)*4);
 }
 const field=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.FloatType);field.mapping=T.EquirectangularReflectionMapping;field.needsUpdate=true;
 const pmrem=new T.PMREMGenerator(renderer),target=pmrem.fromEquirectangular(field);scene.environment=target.texture;field.dispose();pmrem.dispose();
 const fill=new T.HemisphereLight(0xdde7f5,0x29221b,.45);scene.add(fill);
 const key=new T.DirectionalLight(0xf6f8ff,1.7);key.position.set(-2,1,3);scene.add(key);
 const rim=new T.DirectionalLight(0xffe3bd,.65);rim.position.set(2,.5,-2);scene.add(rim);
 function lighting(value='studio'){const detail=value==='detail';scene.environmentIntensity=detail?.85:.7;renderer.toneMappingExposure=detail?.95:.9;key.intensity=detail?2.5:1.7;key.position.set(detail?-3:-2,detail?.3:1,3);fill.intensity=detail?.3:.45;rim.intensity=detail?.9:.65;request();}

 let rig=null,model=null,anchors=null,selected=null,drawId=0,visible=true,destroyed=false,loadId=0,extent=.1,parts=[];const rest=new Map(),originals=new Map();
 function draw(){drawId=0;if(!visible||destroyed)return;renderer.render(scene,camera);canvas.dataset.rendered='true';}
 function request(){if(visible&&!destroyed&&!drawId)drawId=requestAnimationFrame(draw);}
 controls.addEventListener('change',request);
 function resize(){const r=canvas.parentElement.getBoundingClientRect();renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();request();}
 const observer=new ResizeObserver(resize);observer.observe(canvas.parentElement);
 const intersection=new IntersectionObserver(rows=>{visible=rows.some(x=>x.isIntersecting);request();});intersection.observe(canvas);
 function preset(view='iso',focus=rig){if(!focus)return;const b=new T.Box3().setFromObject(focus),center=b.getCenter(new T.Vector3()),size=b.getSize(new T.Vector3()),length=Math.max(size.x,size.y,size.z),dir={front:[0,0,1],rear:[0,0,-1],side:[1,0,0],iso:[.9,.5,1]}[view]||[.9,.5,1];extent=length;const distance=Math.max(.025,length/(2*Math.tan(camera.fov*Math.PI/360))*1.4/Math.min(1,camera.aspect));controls.target.copy(center);camera.position.copy(center).add(new T.Vector3(...dir).normalize().multiplyScalar(distance));camera.near=Math.max(.0001,distance/1000);camera.far=distance*100+10;camera.updateProjectionMatrix();controls.update();request();}
 function release(){if(rig){scene.remove(rig);const geometries=new Set(),materials=new Set(),textures=new Set();rig.traverse(n=>{if(n.isMesh){geometries.add(n.geometry);for(const m of [n.material].flat()){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}}});geometries.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());textures.forEach(x=>x.dispose());}rig=model=anchors=selected=null;rest.clear();originals.forEach(m=>m.dispose());originals.clear();parts=[];}
 async function load(buffer,metadata={}){
  const id=++loadId;const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer,'');if(id!==loadId||destroyed)return;
  canvas.dataset.rendered='false';release();model=gltf.scene;rig=new T.Group();rig.add(model);scene.add(rig);model.updateMatrixWorld(true);const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());model.position.sub(center);
  if(metadata.category==='instruments'&&size.x>size.y)rig.rotation.z=Math.PI/2;
  model.traverse(n=>{rest.set(n.uuid,n.position.clone());if(n.isMesh){n.material=n.material.clone();originals.set(n.uuid,n.material.clone());}if(n!==model&&(n.isMesh||n.children.length))parts.push(n);});
  anchors=new T.Group();rig.add(anchors);const anchorInfo=metadata.anchorsMM||{};for(const [name,p]of Object.entries(anchorInfo)){if(!Array.isArray(p)||p.length!==3)continue;const sphere=new T.Mesh(new T.SphereGeometry(Math.max(size.length()*.006,.0003),12,8),new T.MeshBasicMaterial({color:/ground|case/.test(name)?0xeabf78:0x62b5ba,depthTest:false}));sphere.position.fromArray(p).multiplyScalar(.001).sub(center);sphere.name=name;anchors.add(sphere);}anchors.visible=false;
  const index=new Map(parts.map((n,i)=>[n.uuid,i]));onParts(parts.map((n,i)=>({id:i,name:n.userData.part||n.userData.sourceLabel&&n.name||n.name||'Part '+i,parent:index.get(n.parent?.uuid)??null,children:n.children.length,mesh:n.isMesh,visible:n.visible})),size.toArray().map(v=>v*1000));preset();resize();
 }
 function select(id){if(selected)selected.traverse(n=>{if(n.isMesh&&n.material.emissive)n.material.emissive.set(0);});selected=parts[id]||null;if(selected)selected.traverse(n=>{if(n.isMesh&&n.material.emissive)n.material.emissive.set('#4a3212');});request();}
 function mode(value){model?.traverse(n=>{if(!n.isMesh)return;n.material.wireframe=value==='wireframe';const old=originals.get(n.uuid);if(value==='neutral')n.material.color.set('#a9adb0');else n.material.color.copy(old.color);n.material.needsUpdate=true;});request();}
 function restore(){if(!model)return;model.traverse(n=>{n.visible=true;if(rest.has(n.uuid))n.position.copy(rest.get(n.uuid));});select(-1);preset();}
 function explode(value){if(!model)return;for(const n of parts)if(n.isMesh)n.position.copy(rest.get(n.uuid));model.updateMatrixWorld(true);const center=new T.Box3().setFromObject(model).getCenter(new T.Vector3()),offsets=[];for(const n of parts){if(!n.isMesh)continue;const offset=new T.Box3().setFromObject(n).getCenter(new T.Vector3()).sub(center).multiplyScalar(value*.8);const origin=n.parent.worldToLocal(new T.Vector3()),end=n.parent.worldToLocal(offset.clone());offsets.push([n,end.sub(origin)]);}for(const [n,offset]of offsets)n.position.add(offset);request();}
 function hide(id){const part=parts[id];if(part){part.visible=!part.visible;request();}}
 function isolate(id){const target=parts[id];if(!target)return;model.traverse(n=>{if(!n.isMesh)return;let p=n,keep=false;while(p){if(p===target)keep=true;p=p.parent;}n.visible=keep;});target.traverse(n=>n.visible=true);let p=target;while(p){p.visible=true;p=p.parent;}request();}
 canvas.addEventListener('keydown',event=>{if(event.key==='Home')preset();if(['+','-','='].includes(event.key)){camera.position.sub(controls.target).multiplyScalar(event.key==='-'?1.15:.87).add(controls.target);controls.update();request();}});
 const visibility=()=>{visible=!document.hidden;request();};document.addEventListener('visibilitychange',visibility);
 return {load,select,preset,mode,restore,hide,isolate,explode,lighting,focus:id=>preset('iso',parts[id]),anchors(show){if(anchors)anchors.visible=show;request();},thumbnail:()=>new Promise(resolve=>{draw();canvas.toBlob(resolve,'image/png');}),
 destroy(){destroyed=true;loadId++;if(drawId)cancelAnimationFrame(drawId);observer.disconnect();intersection.disconnect();document.removeEventListener('visibilitychange',visibility);controls.dispose();release();target.dispose();renderer.dispose();}};
}
