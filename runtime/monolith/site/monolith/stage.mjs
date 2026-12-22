// Named bindings from the sealed Three.js 0.180.0 module shared with the Workshop.
import {Qa as WebGLRenderer,X as Scene,V as PerspectiveCamera,W as Group,E as Vector3,H as Box3,Ma as DirectionalLight,P as DataUtils,aa as DataTexture,s as RGBAFormat,r as HalfFloatType,h as EquirectangularReflectionMapping,g as ACESFilmicToneMapping} from '/visual/immersion/chunk-AAIR5T54.mjs';
import {specimen} from '/visual/immersion/specimens-JQFCDCL5.mjs';
import {harness} from '/visual/immersion/harness-7MC2OXHS.mjs';


// Procedural studio environment. The renderer filters this once for the
// material roughness levels, without fetching an external HDR panorama.
function studioLight(){
 const w=256,h=128,pixels=new Uint16Array(w*h*4);
 const cards=[
  [.85,.92,.066,.064,3.4,3.5,3.9],
  [.18,.81,.19,.04,3.,3.,3.],
  [.63,.965,.19,.017,5.,4.6,4.],
  [.26,.37,.03,.10,7.,7.,7.],
  [.33,.18,.13,.080,6.,7.,8.2],
  [.19,.50,.02,.22,4.,4.4,4.9],
  [.62,.53,.012,.38,6.,4.1,2.],
  [.87,.39,.069,.11,2.7,2.2,1.8],
  [.47,.72,.16,.012,3.,2.8,2.6],
  [.75,.25,.064,.11,4.,4.,4.5]];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const index=4*(j*w+i),x=i/w,y=j/h;
  const color=[.07,.067,.06];
  for(const [u,v,a,b,r,g,blue] of cards){
   const strength=1/(1+((x-u)/a)**8+((y-v)/b)**8);
   color[0]+=r*strength;color[1]+=g*strength;color[2]+=blue*strength;
  }
  for(let k=0;k<3;k++)pixels[index+k]=DataUtils.toHalfFloat(color[k]);
  pixels[index+3]=DataUtils.toHalfFloat(1);
 }
 const tex=new DataTexture(pixels,w,h,RGBAFormat,HalfFloatType);
 tex.mapping=EquirectangularReflectionMapping;tex.needsUpdate=true;return tex;
}
function studio(canvas,gl){
 // A second mount can reuse the context after a motion preference change.
 // Leave both unpack flags clear for the renderer's initial 3D textures.
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
 renderer.toneMapping=ACESFilmicToneMapping;
 renderer.toneMappingExposure=.82;
 const scene=new Scene(),camera=new PerspectiveCamera(33,1.5,1,420);
 scene.environment=studioLight();
 scene.environmentIntensity=.79;
 function key(colour,strength,x,y,z){
  const lamp=new DirectionalLight(colour,strength);lamp.position.set(x,y,z);
  scene.add(lamp);return lamp;
 }
 const fill=key(0xe7eeff,2.25,-2,3,4),rim=key(0xffbd70,5.8,2,3,-1);
 key(0xffd8a7,.48,-1,-4,1);
 function size(w,h,ratio){
  renderer.setSize(Math.max(2,Math.round(w*ratio)),Math.max(2,Math.round(h*ratio)),false);
  camera.aspect=w/h;camera.updateProjectionMatrix();
 }
 function dispose(){
  const maps=new Set();
  scene.traverse(o=>{
   o.geometry?.dispose();
   if(o.material){
    for(const p of Object.values(o.material))if(p?.isTexture)maps.add(p);
    o.material.dispose();
   }
  });
  maps.forEach(p=>p.dispose());scene.environment.dispose();renderer.dispose();
 }
 return {scene,camera,renderer,fill,rim,dispose,size};
}

const ease = t => (t=Math.max(0,Math.min(t,1)),t*t*(3-2*t));

// One context and a single pair of decodes. The bench and installed models
// share geometry and finishes. Only transforms, wire draw ranges and joint
// scale change. All dimensions are in the original assembly's coordinate frame.
export async function createStage(canvas,signal){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
 if(!gl)throw Error('3D unavailable');
 const [pot,cap]=await Promise.all([specimen(1,signal),specimen(2,signal)]);
 signal.throwIfAborted();
 const ctx=studio(canvas,gl);
 const {scene,camera,renderer,fill,rim}=ctx;
 let failed=false;
 renderer.debug.onShaderError=()=>{failed=true};
 const pivot=new Group(), installed=harness(pot,cap);
 const pots=[],caps=[],wires=[],joints=[];
 for(const mesh of installed.children){
  const entry={mesh,home:mesh.position.clone()};
  if(mesh.userData.role)pots.push(entry);
  else if(mesh.userData.installedPose)caps.push(entry);
  else if(mesh.userData.restScale)joints.push(mesh);
  else if(mesh.geometry?.type==='TubeGeometry')wires.push(mesh);
 }
 if(pots.length!==4||caps.length!==2||wires.length!==10||joints.length!==16)throw Error('Assembly changed');
 const control=new Group(), drop=new Group();
 control.add(pot); pot.rotation.x=Math.PI/2;pot.position.z=-5.15;
 drop.add(cap);
 for(let i=0;i<2;i++){
  const lead=cap.getObjectByName('SV-002_straight_lead_'+i);
  lead.scale.y=11/32.5;lead.position.y=-(6.55+11/2)/1000;
 }
 cap.position.y=4.6;
 pivot.add(installed,control,drop);scene.add(pivot);
 let meshCount=0;
 installed.traverseVisible(o=>{if(o.isMesh)meshCount++});
 function draw({part='full',spread=0,advance=0,yaw=0,pitch=0,roll=0,zoom=1,x=0,y=0}={}){
  const amount=ease(spread), wide=part==='full';
  installed.visible=wide;control.visible=part==='pot';drop.visible=part==='cap';
  if(wide){
   const lift=ease((amount-.23)/.77);
   pots.forEach(({mesh,home},n)=>{
    mesh.position.copy(home);
    mesh.position.x+=(n%2?1:-1)*.76*lift;
    mesh.position.z+=(n<2?-1:1)*.50*lift;
   });
   caps.forEach(({mesh,home},n)=>{
    mesh.position.copy(home);
    mesh.position.y+=lift*(n?2.45:2.85);
    mesh.position.z+=lift*(n?1.25:-.24);
    mesh.rotation.set(-.6-lift*.52,.20-.20*lift,0);
   });
   wires.forEach((w,i)=>{
    const v=1-ease((amount-.032*(i<4?0:1+Math.floor((i-4)/2)))/.13);
    w.visible=v>0;
    w.geometry.setDrawRange(0,3*Math.floor(w.geometry.index.count*v/3));
   });
   for(const j of joints){
    const v=1-ease(amount/.14);
    j.visible=v>0;j.scale.copy(j.userData.restScale).multiplyScalar(v);
   }
   pivot.rotation.set(-.71+.27*amount+.26*advance+pitch,.21-.34*advance+yaw,.36-.38*amount-.57*advance+roll,'ZXY');
   pivot.position.set(-4+6*advance+x,10-8*amount-3*advance+y,0);
  }else{
   const ctl=part==='pot';
   pivot.rotation.set((ctl?-1.02:-.18)+pitch,(ctl?.47:-.12)+yaw,(ctl?-.43:.34)+roll,'ZXY');
   pivot.position.set(x,(ctl?-3.1:-2.7)+y,0);
  }
  fill.position.set(-2.3+.5*yaw,3.3,3.6);rim.position.set(1.85,3.3,-1+.6*amount);
  const travel=wide?154+34*amount+8*advance:part==='pot'?84:51;
  camera.position.set(0,0,travel/zoom);
  camera.lookAt(0,0,0);renderer.render(scene,camera);
  if(failed||gl.isContextLost())throw Error('Render unavailable');
 }
 return {draw,meshCount,resize:ctx.size,dispose:ctx.dispose};
}
