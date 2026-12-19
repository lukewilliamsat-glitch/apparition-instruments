import * as T from 'three';
import {studio} from '../spectre/studio.mjs';
import {reticle,field} from '../spectre/field.mjs';
import {specimen} from '../immersion/specimens.mjs';
import {harness} from '../immersion/harness.mjs';
import {bench} from '../immersion/parts.mjs';
import {premiumBleed} from '../vault/models.mjs';
import {instrument} from './instruments.mjs';

const {sin,cos,PI}=Math;
// Explode rigid subassemblies without changing a vertex, tube or joint.
// Formed leads stay with the capacitors. The continuous return lifts off whole.
function separate(rig){
 const pots=rig.children.filter(o=>o.userData.role);
 const offsets=rig.children.map(o=>{
  const home=o.position.clone();
  if(o.userData.exits)return [o,home,new T.Vector3(0,2.5,Math.sign(home.z)*.97)];
  const p=o.geometry?.parameters?.path?.getPoint(0)||home;
  if(o.geometry?.parameters?.path?.getLength()>4)return [o,home,new T.Vector3(0,-2.4,0)];
  const near=pots.reduce((a,b)=>a.position.distanceToSquared(p)<b.position.distanceToSquared(p)?a:b);
  return [o,home,new T.Vector3(Math.sign(near.position.x)*1.68,0,Math.sign(near.position.z)*.63)];
 });
 return amount=>{for(const [o,start,delta] of offsets)o.position.copy(start).addScaledVector(delta,amount)};
}
function halo(){
 const g=new T.Group(),art=reticle();
 art.scale.setScalar(1.17);art.rotation.x=-.28;g.add(art);
 return g;
}
export function mount(canvas,gl){
 const rig=studio(canvas,gl),{scene,camera,renderer,rim,fill}=rig;
 let failed=false,dead=false,pins;
 const projected=new T.Vector3();
 renderer.debug.onShaderError=()=>{failed=true};
 const controller=new AbortController(),cache=new Map(),views=new Map(),hardware=bench();
 function part(i){
  if(!cache.has(i))cache.set(i,specimen(i,controller.signal));
  return cache.get(i);
 }
 const key=new T.DirectionalLight(0xffefd6,1.35);
 key.position.set(-75,105,100);
 key.castShadow=true;key.shadow.mapSize.set(768,768);
 Object.assign(key.shadow.camera,{left:-66,right:66,top:65,bottom:-65,near:45,far:260});
 key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.065;key.shadow.bias=-.00018;
 scene.add(key);renderer.shadowMap.type=T.PCFSoftShadowMap;
 async function prepare(id){
  if(views.has(id))return;
  const [pot,cap,resistor]=await Promise.all([
   ['hero','lp','pot'].includes(id)?part(1):null,
   ['hero','lp','cap','bleed'].includes(id)?part(2):null,id==='bleed'?part(4):null]);
  if(dead||views.has(id))return;
  const root=new T.Group(),stage=new T.Group();
  root.add(stage);root.visible=false;scene.add(root);
  let pose;
  if(id==='hero'){
   const model=harness(pot,cap),spread=separate(model);
   stage.add(model);
   pins=model.children.filter(o=>o.userData.role);
   const dial=halo();root.add(dial);
   const mist=new T.Group();mist.position.z=-34;root.add(mist);
   const stream=field(mist,mist);
   pose=({t,s,x,y,amount,q})=>{
    spread(amount);
    stage.rotation.set(-.72+.09*y-.08*s+.045*cos(t*.66),.12+.10*x+.10*sin(t*.37),.265+.09*s+.047*sin(t*.45),'ZXY');
    stage.position.set(0,4+.65*sin(t*.77),0);
    dial.rotation.z=.021*t+s*.31;
    mist.scale.set(1.12,1.28,1);
    camera.position.set(6*x,-5*y,182+39*amount-5*s);camera.lookAt(0,0,0);
    stream(t,s,canvas.height*camera.projectionMatrix.elements[5]*.5,q*.6);
   };
  }else if(['lp','sg','dc','st'].includes(id)){
   const interior=id==='lp'?harness(pot,cap):null;
   const guitar=instrument(id,interior);
   const pivot=new T.Group();pivot.add(guitar);stage.add(pivot);
   guitar.scale.setScalar(.21);
   pose=({t,x,y,amount})=>{
    const back=id==='lp'?amount:0;
    stage.rotation.set(-.41+y*.08+.026*sin(t*.53),.16+x*.15+.055*sin(t*.42),.27-.41*back,'ZXY');
    if(interior)interior.visible=back>.28;
    pivot.rotation.y=PI*back;
    pivot.position.x=(id==='lp'?11:15)*(2*back-1);
    pivot.position.y=1.5+back*2.5;
    camera.position.set(0,0,(id==='lp'?161:162)+sin(PI*back)*21);
    camera.lookAt(0,0,0);
   };
  }else{
   const obj=id==='pot'?hardware.pot(pot):id==='cap'?hardware.drop(cap,12):premiumBleed(cap,resistor);
   stage.add(obj);
   obj.position.y=id==='pot'?0:id==='cap'?5.8:6.4;
   pose=({t,x,y,amount})=>{
    const phase=.043*sin(t*.8);
    if(id==='pot')stage.rotation.set(-.94+.14*y,.22+.25*x+phase,-.54,'ZXY');
    else stage.rotation.set(-.28+.15*y+phase,-.26+.29*x+.07*sin(t*.55),.35+.08*x,'ZXY');
    camera.position.set(0,0,(id==='pot'?78:65)-amount*3);
    camera.lookAt(0,0,0);
   };
  }
  views.set(id,{root,pose});
 }
 function render(id,{t=0,s=0,x=0,y=0,amount=0,q=1}={}){
  for(const [k,v] of views)v.root.visible=k===id;
  const body=['lp','sg','dc','st'].includes(id);
  key.visible=renderer.shadowMap.enabled=body;
  fill.intensity=body?1.13:2.21;rim.intensity=body?3.1:4.85;
  fill.position.set(-2+x,3.4+y,4);rim.position.set(2.2-x,3.5,-1+.73*cos(t*.76));
  scene.environmentRotation.y=(body?.54:.11)+.23*sin(t*.46)+x*.38+s*.51;
  scene.environmentIntensity=body?.67:.91;
  renderer.toneMappingExposure=body?.81:id==='hero'?.92:.86;
  views.get(id).pose({t,s,x,y,amount,q});
  renderer.render(scene,camera);
  if(failed||gl.isContextLost())throw Error('WebGL unavailable');
  if(id==='hero'&&amount>.7)return pins.map(node=>{
   node.getWorldPosition(projected).project(camera);
   return [Math.round((projected.x+1)*450),Math.round((1-projected.y)*300)];
  });
 }
 function dispose(){
  dead=true;controller.abort();key.shadow.dispose();
  for(const promise of cache.values())promise.then(o=>o.traverse(child=>{
   child.geometry?.dispose();child.material?.map?.dispose();child.material?.dispose();
  })).catch(()=>{});
  rig.dispose();cache.clear();views.clear();
 }
 return {size:rig.size,prepare,render,dispose};
}
