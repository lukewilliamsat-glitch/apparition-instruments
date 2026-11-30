import * as T from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

// Reflections from the distant sweep establish the silver midtones. The two
// finite emitters below give a planar face a position-dependent reflection.
function photographicSweep(renderer) {
  const studio = new T.Scene();
  studio.background = new T.Color(.085, .092, .102);
  const resources = [];
  function panel(w, h, position, radiance, tint, warmEdge = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    const strip = ctx.createLinearGradient(0, 0, 256, 0);
    const stops = warmEdge ? ['#343434', '#c5c5c5', '#fafafa', '#787878']
                           : ['#454545', '#bcbcbc', '#ffffff', '#777777'];
    [0, .22, .74, 1].forEach((t, i) => strip.addColorStop(t, stops[i]));
    ctx.fillStyle = strip;
    ctx.fillRect(0, 0, 256, 8);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshBasicMaterial({map, color:tint, side:T.DoubleSide});
    mat.color.multiplyScalar(radiance);
    const card = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    card.position.fromArray(position);
    card.lookAt(0, 0, 0);
    studio.add(card);
    resources.push(map, mat, card.geometry);
  }
  panel(17, 12, [-5, 7, -9], 2.15, 0xf8faff);
  panel(4, 15, [8, 3, 2], 1.9, 0xf7faff);
  panel(12, 5, [0, -6, 7], .68, 0xcdd5db);
  panel(2, 10, [-8, 1, 3], 1.15, 0xffe5c4, true);
  const generator = new T.PMREMGenerator(renderer);
  const target = generator.fromScene(studio, .018);
  generator.dispose();
  for (const resource of resources) resource.dispose();
  return target;
}

// A planar metal back must not mirror a hard studio-card edge as a wedge.
// This direction-based field is continuous across the longitude seam and poles.
function continuousRearReflection(renderer) {
  const width=512,height=256,pixels=new Float32Array(width*height*4);
  const lobes=[
    {axis:new T.Vector3(-.45,.7,-.55).normalize(),focus:9,gain:1.9,tint:[1,.99,.97]},
    {axis:new T.Vector3(.75,.35,.56).normalize(),focus:15,gain:1.15,tint:[.93,.97,1]},
    {axis:new T.Vector3(-.65,-.25,.72).normalize(),focus:12,gain:.55,tint:[1,.91,.78]}
  ];
  for(let y=0;y<height;y++){
    const theta=(y+.5)/height*Math.PI,sin=Math.sin(theta),dy=Math.cos(theta);
    for(let x=0;x<width;x++){
      const phi=((x+.5)/width-.5)*2*Math.PI;
      const direction=new T.Vector3(-Math.cos(phi)*sin,dy,Math.sin(phi)*sin);
      const color=[.13,.14,.15];
      for(const {axis,focus,gain,tint} of lobes){
        const radiance=gain*Math.exp((direction.dot(axis)-1)*focus);
        for(let c=0;c<3;c++)color[c]+=radiance*tint[c];
      }
      const offset=(y*width+x)*4;
      pixels.set([...color,1],offset);
    }
  }
  const field=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.FloatType);
  field.mapping=T.EquirectangularReflectionMapping;
  field.colorSpace=T.LinearSRGBColorSpace;
  field.needsUpdate=true;
  const generator=new T.PMREMGenerator(renderer);
  const target=generator.fromEquirectangular(field);
  generator.dispose();field.dispose();
  return target;
}

function lightBank(scene, position, aim, width, height, color, luminance) {
  const lamp = new T.RectAreaLight(color, luminance, width, height);
  lamp.position.fromArray(position);
  lamp.lookAt(...aim);
  scene.add(lamp);
}

// One linear data image. Red/blue encode signed tangent slopes and green
// modulates roughness. Frequency content is periodic for cylindrical seams.
function pressFinish() {
  const size = 256, bytes = new Uint8Array(size * size * 4);
  let seed = 108;
  const rand = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  const waves = [[1,1,.019],[2,-1,.014],[-1,3,.010],[3,2,.009],[5,-3,.005],[7,6,.003]];
  const modes = waves.map(([a,b,s]) => ({a,b,s,phase:rand()*2*Math.PI}));
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    let dx=0, dy=0, cloud=0;
    for (const {a,b,s,phase} of modes) {
      const t=2*Math.PI*(a*x+b*y)/size+phase;
      const slope=s*Math.cos(t)/Math.hypot(a,b);
      dx+=a*slope; dy+=b*slope; cloud+=s*Math.sin(t);
    }
    const i=(y*size+x)*4;
    bytes[i]=128+Math.round(1750*dx);
    bytes[i+1]=Math.round(215+cloud*380+(rand()-.5)*12);
    bytes[i+2]=128+Math.round(1750*dy);
    bytes[i+3]=255;
  }
  const map=new T.DataTexture(bytes,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

const finishes = [
  [/recessed/, [.79,.81,.83], .285, 1.65, .080],
  [/casing/, [.79,.81,.83], .285, .6, .042],
  [/bushing/, [.70,.665,.56], .33, .7, .018],
  [/shaft/, [.81,.79,.70], .29, .75, .012],
  [/terminals/, [.72,.75,.76], .39, .6, .025],
  [/plate/, [.68,.70,.69], .345, .65, .032]
];

export function dressTrinity(rig, scene, renderer) {
  RectAreaLightUniformsLib.init();
  lightBank(scene, [1.2,5.4,-7.9], [2,0,1], 9.6,3.6,0xfffcf7,4.8);
  lightBank(scene, [-5.8,5.2,3.2], [1,1,0], 2.2,7.0,0xeaf2ff,2.3);
  const flatNormal=new T.DataTexture(new Uint8Array([128,128,255,255]),1,1);flatNormal.needsUpdate=true;
  const sweep=photographicSweep(renderer),rearSweep=continuousRearReflection(renderer), detail=pressFinish(), cache=new Map();
  rig.traverse(node => {
    if (!node.isMesh) return;
    const old=node.material;
    if (!old.name.startsWith('TRINITY')) return;
    const finish=finishes.find(([pattern])=>pattern.test(old.name));
    if (!finish) return; // keep the original resin
    // The CAD rear is one planar surface with a consistent tangent basis.
    // Avoid low-resolution directional shadow comparisons splitting that plane.
    const rear=old.name.includes('recessed');
    if(rear)node.receiveShadow=false;
    if (!cache.has(old.name)) {
      const [,rgb,roughness,stampDepth,pressSlope]=finish;
      const uv=old.normalMap||flatNormal;
      const mapped=detail.clone();
      // Meshopt quantises UVs per primitive. Restore the glTF transform on each
      // material view of the shared texture, including mirrored axis signs.
      mapped.offset.copy(uv.offset);
      mapped.repeat.copy(uv.repeat);
      mapped.rotation=uv.rotation;
      mapped.channel=uv.channel;
      const material=new T.MeshStandardMaterial({
        name:'ALCHEMY · '+old.name, color:new T.Color(...rgb), metalness:1,
        roughness, roughnessMap:mapped, normalMap:uv, envMap:rear?rearSweep.texture:sweep.texture,
        envMapIntensity:.97
      });
      material.normalScale.set(stampDepth,stampDepth);
      // Combine the embedded identification and subtle sheet-forming relief
      // in the exported tangent basis before transforming to view space.
      material.onBeforeCompile=shader=>{
        const chunk=T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;',
          'mapN.xy *= normalScale;\nmapN.xy += (texture2D(roughnessMap, vRoughnessMapUv).rb - vec2(0.50196)) * '+pressSlope.toFixed(4)+';');
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',chunk);
        if(rear){
          // The rear uses only its continuous reflection field for studio specular.
          // Keep other manufactured parts on the accepted finite-light setup.
          const lighting=T.ShaderChunk.lights_fragment_begin.replace(
            'rectAreaLight = rectAreaLights[ i ];',
            'rectAreaLight = rectAreaLights[ i ];\nrectAreaLight.color *= 0.0;'
          );
          shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',lighting);
        }
      };
      material.customProgramCacheKey=()=>String(pressSlope)+(rear?'shadebreak112-rear':'');
      cache.set(old.name,material);
    }
    node.material=cache.get(old.name);
  });
}
