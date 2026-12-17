// Loaded on the first hardware plate only. Sources are the existing public
// specimen files. Decode each GLB once per renderer.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import * as T from 'three';

import {preserveCaseStamp} from './home/cts-relief.mjs';

const paths={
 1:'/assets/phantasm-home109/sv-001.glb',
 2:'/assets/phantasm-home109/sv-002.glb',
 4:'/assets/bleed115d/sv-004.glb',
 12:'/visual/immersion/sv-012.glb'
};
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function resistorBands(body){
 const c=document.createElement('canvas');c.width=1024;c.height=4;
 const ctx=c.getContext('2d');
 ctx.fillStyle='#bf985c';ctx.fillRect(0,0,1024,4);
 // Brown, green, yellow = 15 × 10^4 ohms. Keep the tolerance band separate.
 for(const [x,col] of [[107,'#602807'],[316,'#045132'],[516,'#ffab05'],[851,'#9d7529']]){
  ctx.fillStyle=col;ctx.fillRect(x,0,83,4);
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const m=body.material;m.map=tex;m.color.set(0xffffff);m.roughness=.39;
 const p=body.geometry.attributes.position;
 const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
 for(let i=0;i<p.count;i++)uv.setXY(i,.5+p.getX(i)/.65,.5);
 body.geometry.setAttribute('uv',uv);
}
// Keep both the source tin normal and the stamped normal. The original
// quantised mesh has a non-unit local scale. Resolve it once on the CPU.
function caseFinish(mesh){
 const m=mesh.material;
 const local=mesh.matrixWorld.clone();
 m.customProgramCacheKey=()=> 'sv-001-brush';
 m.onBeforeCompile=shader=>{
  shader.uniforms.casePosition={value:local};
  shader.vertexShader='uniform mat4 casePosition; varying vec3 blank;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nblank=(casePosition*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 blank;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 panel=blank.xz;
   float radius=length(panel);
   float azimuth=atan(panel.y,panel.x);
   float eye=normalize(vViewPosition).x*2.9+normalize(vViewPosition).y*1.4;
   float stripe=pow(.5+.5*cos(2.*azimuth+eye+1.2),4.);
   float sky=.5+.5*sin(3.*azimuth+eye+.6);
   float brush=sin(34.*radius)*.023/(1.+fwidth(radius)*12.);
   float grain=fract(52.982*fract(dot(floor(24.*panel),vec2(.06711,.00584))));
   float edge=smoothstep(10.45,11.65,radius);
   float lift=.038+.27*stripe+.035*sky+brush+.039*grain;
   lift=lift*(1.-.27*edge)+.20*pow(edge,5.);
   lift*=1.-.14*smoothstep(8.3,10.6,radius);
   float wall=(.028+.37*pow(sky,4.)+.13*pow(.5+.5*sin(8.*azimuth),4.));
   wall*=1.-.78*smoothstep(3.,8.,blank.y);
   wall+=.33*exp(-2.1*abs(blank.y-.72));
   float face=1.-smoothstep(.03,.37,abs(blank.y));
   vec3 keep=outgoingLight/(1.+.34*outgoingLight);
   float relief=clamp(length(texture2D(normalMap,vNormalMapUv).xy-.5)*3.,0.,1.);
   outgoingLight=(keep*.085+vec3(.98,.936,.859)*mix(wall,lift,face))*(1.-.84*relief*face);
   #include <opaque_fragment>`);
 };
}
export async function specimen(index,signal){
 const url=paths[index];
 const response=await fetch(url,{signal});
 if(!response.ok)throw Error('Specimen unavailable');
 const {scene}=await loader.parseAsync(await response.arrayBuffer(),'');
 scene.scale.setScalar(1000);scene.updateMatrixWorld(true); // metres to millimetres
 const seen=new Set();let solid=false;
 scene.traverse(o=>{
  if(!o.isMesh)return;
  const m=o.material;
  if(seen.has(m))return;
  seen.add(m);
  if(index===12){
   if(!m.name.startsWith('SV-012 '))throw Error('Unexpected selector finish');
   if(m.metalness>.8)m.color.multiplyScalar(.52);
   if(m.name.endsWith('insulator')){m.roughness=.30;m.side=T.DoubleSide;solid=true}
   return;
  }
  if(index===1){
   if(m.name.includes('recessed')||m.name.includes('satin tin'))caseFinish(o);
   else if(m.name.includes('phenolic resin'))m.color.set(0xa65428);
   else if(m.metalness>.8){
    m.color.multiplyScalar(m.name.includes('bushing')?.75:.5);
    m.roughness=Math.max(.25,m.roughness);
    if(m.name.includes('terminals'))m.color.multiplyScalar(.58);
   }
  }
  if(index===1&&m.name.includes('recessed')){
   if(!m.normalMap)throw Error('Missing case stamp');
   m.normalScale.multiplyScalar(1.55);solid=true;
  }
  if(index===2&&m.name.includes('epoxy')){
   if(!m.map)throw Error('Missing 715P print');
   m.map.anisotropy=4;solid=true;
  }
  if(index===2&&m.map){
   m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float printed=smoothstep(.39,.684,diffuseColor.r);
     outgoingLight*=vec3(.79,.79,.62)*(.16+.84*printed);
     outgoingLight+=vec3(.19,.017,.002)*printed;
     #include <opaque_fragment>`);
   };
   m.customProgramCacheKey=()=> 'sv-002-resin';
  }else if(index>=2){
   m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
     'outgoingLight *= '+(index===2?'.32':'.46')+';\n#include <opaque_fragment>');
   };
   m.customProgramCacheKey=()=> 'sv-'+index;
  }
  if(index===4&&o.name==='SV-004_body'){
   resistorBands(o);solid=true;
   m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 part;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n part=position;');
    const finish=`
     float side=part.y-.17*part.z;
     float glint=exp(-2900.*pow(abs(side-.052),2.));
     float lip=smoothstep(.27,.32,abs(part.x));
     outgoingLight*=.10+.5*smoothstep(-.125,.024,side);
     outgoingLight+=.15*glint+.067*lip;
    `;
    shader.fragmentShader='varying vec3 part;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>');
   };
   m.customProgramCacheKey=()=> 'sv-body-'+index;
  }
 });
 if(!solid)throw Error('Incomplete specimen');
 if(index===1)preserveCaseStamp({pot0:scene});
 scene.name='SV-'+String(index).padStart(3,'0');
 return scene;
}
