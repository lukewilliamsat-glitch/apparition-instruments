import * as T from 'three';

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
  for(let k=0;k<3;k++)pixels[index+k]=T.DataUtils.toHalfFloat(color[k]);
  pixels[index+3]=T.DataUtils.toHalfFloat(1);
 }
 const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
 tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true;return tex;
}
export function studio(canvas,gl){
 // A second mount can reuse the context after a motion preference change.
 // Leave both unpack flags clear for the renderer's initial 3D textures.
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.06;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1.5,1,420);
 scene.environment=studioLight();
 scene.environmentIntensity=.72;
 function key(colour,strength,x,y,z){
  const lamp=new T.DirectionalLight(colour,strength);lamp.position.set(x,y,z);
  scene.add(lamp);return lamp;
 }
 const fill=key(0xddeaff,2.5,-2,3,4),rim=key(0xffc476,5.0,2,3,-1);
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
