// Owner-cleared SV-017 display copy for the Harness Collection. The cutaway
// accommodates the original homepage assembly with no scale or mesh edits.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const base='/visual/mastercraft/';
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function source(name,signal){
 const response=await fetch(base+name,{signal});
 if(!response.ok)throw Error('Guitar asset unavailable');
 return response;
}
const standard=(color,metalness=0,roughness=.35)=>new T.MeshStandardMaterial({color,metalness,roughness});
const finish=(color,roughness,clearcoat,clearcoatRoughness)=>new T.MeshPhysicalMaterial({color,roughness,clearcoat,clearcoatRoughness});
function shade(material,name,code,light=""){
 material.customProgramCacheKey=()=>name;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 wood;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwood=position;');
  shader.fragmentShader='varying vec3 wood;\n'+shader.fragmentShader.replace('#include <map_fragment>',code).replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>');
 };
 return material;
}
function detailPaint(){
 const bitmap=document.createElement('canvas');bitmap.width=bitmap.height=512;
 const c=bitmap.getContext('2d');c.translate(256,256);c.rotate(-Math.PI/2);
 c.fillStyle='#f8deae';c.fillRect(-258,-258,516,516);
 c.fillStyle='#78532b';c.textAlign='center';c.font='bold 42px Georgia,serif';
 for(const [word,sign] of [['RHYTHM',1],['TREBLE',-1]]){
  for(let i=0;i<word.length;i++){
   c.save();c.rotate((i-2.5)*.199*sign);
   c.fillText(word[i],0,13-186*sign);c.restore();
  }
 }
 const map=new T.CanvasTexture(bitmap);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
function finishes(grain){
 const maple=finish(0xffffff,.38,.52,.16),back=finish(0xffffff,.43,.27,.21);
 for(const material of [maple,back])material.map=grain;
 shade(maple,'Honey',`
  vec2 xy=wood.xy;
  vec2 cut=vec2(.50+xy.x/470.+.002*step(0.,xy.y),.531+abs(xy.y)/414.);
  vec3 curl=texture2D(map,cut).rgb;
  float side=smoothstep(-.42,.42,xy.y);
  float edge=1.-smoothstep(19.4,28.6,wood.z);
  float flash=dot(normalize(vViewPosition),vec3(.49,.21,.35));
  float figure=smoothstep(.18,.82,curl.r);
  vec3 gold=mix(vec3(.284,.094,.013),vec3(.775,.346,.063),figure);
  vec3 honey=mix(curl*vec3(.70,.87,1.),gold,.78);
  honey*=.89+.086*side+(figure-.5)*(.39*flash-.135);
  honey*=mix(vec3(1.),vec3(.51,.357,.24),edge);
  float rim=1.-smoothstep(19.30,19.65,wood.z);
  // Occlusion at the feet of the controls and raised plastics.
  float gap=min(min(length(xy-vec2(-128.58,-58.38)),length(xy-vec2(-138.58,-104.84))),
                min(length(xy-vec2(-62.18,-76.43)),length(xy-vec2(-72.18,-122.88))))-11.7;
  gap=min(gap,length(xy-vec2(164.,74.4))-15.);
  gap=min(gap,length(max(abs(xy-vec2(-67.,0.))-vec2(6.,41.),0.)));
  gap=min(gap,length(max(abs(xy-vec2(-28.,0.))-vec2(5.,36.),0.)));
  gap=min(gap,length(max(abs(xy-vec2(17.,0.))-vec2(20.,44.),0.)));
  gap=min(gap,length(max(abs(xy-vec2(118.,0.))-vec2(20.,44.),0.)));
  honey*=1.-.52*exp(-max(0.,gap)*.27);
  diffuseColor.rgb=mix(honey,vec3(.99,.695,.306),rim);
 `,`
  vec3 enamel=outgoingLight-totalDiffuse;
  float spec=pow(max(0.,dot(normalize(reflect(-geometryViewDir,normal)),normalize(vec3(-.45,.88,.24)))),23.);
  outgoingLight=totalDiffuse+enamel/(1.+enamel*2.15)+vec3(.17,.156,.139)*spec;
 `);
 shade(back,'Cherry',`
  vec2 uv=vec2(.5+wood.x/464.,.25+wood.y/757.);
  uv+=vec2(.00042,.00108)*(wood.z+29.);
  vec3 timber=texture2D(map,clamp(uv,vec2(.01,.012),vec2(.99,.487))).rgb;
  float fleck=pow(timber.r,.64);
  diffuseColor.rgb=mix(vec3(.013,.0014,.0008),vec3(.31,.039,.009),fleck);
 `,`
  float wall=smoothstep(-28.8,-26.8,wood.z);
  vec3 shine=max(vec3(0.),outgoingLight-totalDiffuse);
  outgoingLight=totalDiffuse+wall*diffuseColor.rgb*.36+shine/(1.+shine*(4.+wall*8.));
  float rail=exp(-.26*pow(abs(wood.z-9.),2.))*smoothstep(-145.,-60.,wood.x);
  outgoingLight+=wall*rail*vec3(.13,.074,.041)*smoothstep(.11,.31,abs(normal.x));
 `);
 const neck=shade(standard(0x672215,0,.25),'Neck',`
  float crown=wood.z+.315*(wood.x-600.);
  if(wood.x>599. && crown>-14.)diffuseColor.rgb=vec3(.008,.006,.005);
 `);
 const floor=standard(0xffffff,0,.74);floor.map=grain;
 shade(floor,'Route',`
  vec3 timber=texture2D(map,vec2(.5+wood.x/420.,.28+wood.y/583.)).rgb;
  vec2 q=wood.xy-vec2(-99.,-87.68);
  float light=1.-.82*smoothstep(23.,64.,length(q));
  diffuseColor.rgb=vec3(.041,.016,.007)+vec3(.19,.077,.029)*light*(.35+timber.r);
 `);
 const board=standard(0x401e10,0,.51);board.map=grain;
 shade(board,'Rosewood',`
  vec3 pores=texture2D(map,vec2(.04+(wood.x-140.)*.0019,.26+wood.y*.0019)).rgb;
  diffuseColor.rgb=vec3(.019,.006,.002)+vec3(.17,.062,.025)*pores.r;
 `);
 const pearl=standard(0xeadbbe,.22,.26);
 shade(pearl,'Pearl',`
  float p=sin(wood.x*.73+wood.y*.92+sin(wood.y*.5))+cos(wood.x*.62-wood.y*.36);
  diffuseColor.rgb+=vec3(.087,.093,.078)*p;
 `);
 const ring=standard(0xfff5d9,0,.3);ring.map=detailPaint();
 shade(ring,'Rhythm',`
  diffuseColor*=texture2D(map,(wood.xy-vec2(164.05,74.40))/32.+.5);
 `);
 const amber=finish(0xb7711c,.17,.78,.11);
 amber.metalness=.68;
 shade(amber,'Speed knob',`
  vec2 p=wood.xy;
  vec2 c=p.x < -100. ? (p.y > -81. ? vec2(-128.58,-58.38) : vec2(-138.58,-104.84))
                      : (p.y > -100. ? vec2(-62.18,-76.43) : vec2(-72.18,-122.88));
  float r=length(p-c),a=atan(p.y-c.y,p.x-c.x);
  float flute=.5+.5*cos(48.*a);
  float mark=(1.-smoothstep(.07,.19,abs(fract(a*1.75)-.5)))*smoothstep(10.,10.5,r)*(1.-smoothstep(12.1,12.9,r));
  vec3 amber=mix(vec3(.26,.068,.004),vec3(.90,.44,.045),smoothstep(7.8,11.8,r)*(.68+.32*flute));
  amber+=vec3(.46,.24,.047)*pow(.5+.5*cos(2.*a+.3),2.)*(.27+.48*smoothstep(3.,6.,r));
  amber+=vec3(.32,.136,.023)*(1.-smoothstep(2.7,4.4,r));
  amber+=vec3(.72,.38,.082)*exp(-5.*pow(abs(r-7.),2.));
  diffuseColor.rgb=mix(amber,vec3(1.,.84,.52),mark);
 `);
 back.envMapIntensity=.27;
 const binding=shade(standard(0xf6bd73,0,.4),'Binding',`
  if(wood.z<14.81) diffuseColor.rgb=vec3(.071,.024,.009);
 `);binding.envMapIntensity=.36;
 const edge=standard(0x622d18,0,.72);edge.envMapIntensity=.26;
 const metal=shade(standard(0xada797,.94,.24),'Mount',`
  // Hide the ends of CAD tailpiece studs inside the changed route.
  if(wood.z<19.1 && wood.x< -38. && wood.x> -82. && wood.y< -32.)discard;
 `);
 const cover=shade(standard(0xbba589,.85,.22),'Nickel','',`
  vec2 coord=wood.xy-vec2(wood.x<60.?17.2:118.1,0.);
  float line=coord.y*.024+coord.x*.01+.93*normalize(vViewPosition).x;
  float studio=.16+.21*smoothstep(-.75,1.,line)+.25*exp(-20.*pow(abs(line-.43),2.));
  float bevel=smoothstep(.0,2.5,min(18.6-abs(coord.x),34.4-abs(coord.y)));
  outgoingLight=mix(outgoingLight,outgoingLight*.37+vec3(1.,.84,.62)*studio,bevel);
 `);
 return {Maple:maple,Mahogany:back,Neck:neck,Tuner:standard(0xcbb89b,.92,.3),Rosewood:board,Pearl:pearl,Amber:amber,
  Fret:standard(0xaaa799,.8,.26),Chrome:metal,Pole:standard(0x999383,.86,.26),
  Bridge:standard(0xbeb7a8,.92,.24),Pickup:cover,
  Wound:standard(0xe1ddcc,.63,.34),Steel:standard(0xc5c5c1,.61,.27),
  Binding:binding,Cream:standard(0xeed6a9),Ring:ring,
  Pickguard:finish(0xffdaa2,.30,.34,.21),Switch:finish(0xe79e4c,.23,.6,.11),
  Bore:standard(0x150a06,0,.72),Black:standard(0x15100d,.18,.34),Lip:edge,Floor:floor};
}

export async function instrument(assembly,signal){
 const [data,file]=await Promise.all([
  source('sv-017.glb',signal).then(r=>r.arrayBuffer()),
  source('woods.webp',signal).then(r=>r.blob())
 ]);
 const {scene}=await loader.parseAsync(data,'');
 if(signal.aborted)throw signal.reason;
 const bitmap=await createImageBitmap(file,{imageOrientation:'flipY'});
 if(signal.aborted){bitmap.close();throw signal.reason}
 const grain=new T.Texture(bitmap);grain.colorSpace=T.SRGBColorSpace;
 grain.anisotropy=4;grain.needsUpdate=true;
 grain.addEventListener('dispose',()=>bitmap.close());
 const frame=new T.Group(),materials=finishes(grain);
 scene.updateMatrixWorld(true);
 // Undo gltfpack's position quantisation in the common millimetre frame.
 scene.traverse(o=>{
  if(!o.isMesh)return;
  const part=o.material.name,mat=materials[part];
  if(!mat)throw Error('Unknown SV-017 finish');
  const geo=o.geometry,renderable=new T.BufferGeometry();
  for(const key of ['position','normal']){
   const a=geo.attributes[key],b=new T.BufferAttribute(new Float32Array(a.count*3),3);
   for(let i=0;i<a.count;i++)b.setXYZ(i,a.getX(i),a.getY(i),a.getZ(i));
   renderable.setAttribute(key,b);
  }
  renderable.setIndex(geo.index);renderable.applyMatrix4(o.matrixWorld);
  const mesh=new T.Mesh(renderable,mat);mesh.name=part;
  mesh.receiveShadow=true;
  mesh.castShadow=!['Steel','Wound','Maple','Binding','Mahogany','Lip','Floor'].includes(part);
  frame.add(mesh);geo.dispose();o.material.dispose();
 });
 if(!frame.getObjectByName('Maple')||!frame.getObjectByName('Mahogany'))throw Error('Incomplete guitar');
 const socket=new T.Group();socket.position.set(-99,-87.68,2.5);
 socket.rotation.order='YXZ';socket.rotation.y=Math.PI;socket.rotation.z=.36;
 assembly.traverse(o=>{if(o.isMesh)o.castShadow=true});
 socket.add(assembly);frame.add(socket);
 return frame;
}
