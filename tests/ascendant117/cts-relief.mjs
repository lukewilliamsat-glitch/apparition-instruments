import * as THREE from 'three';

// Convert the approved normal texture's positive and negative slopes to a
// single contrast mask before filtering. Opposite slopes otherwise cancel
// at harness scale. The stamp keeps the original texture's handedness and UVs.
function stampMask(normalMap) {
  const {image}=normalMap;
  const {width,height}=image;
  const canvas=document.createElement('canvas');
  Object.assign(canvas,{width,height});
  const context=canvas.getContext('2d');
  context.drawImage(image,0,0);
  const source=context.getImageData(0,0,width,height).data;
  const strengths=new Uint8Array(width*height);
  for(let i=0;i<strengths.length;i++){
    const x=source[i*4]-128,y=source[i*4+1]-128;
    strengths[i]=Math.min(255,Math.max(0,(Math.hypot(x,y)-4)*16));
  }
  const data=new Uint8Array(width*height);
  for(let i=0;i<data.length;i++){
    const x=i%width,y=Math.floor(i/width);
    data[i]=Math.max(strengths[i],x>1?strengths[i-2]:0,x<width-2?strengths[i+2]:0,
      y>1?strengths[i-width*2]:0,y<height-2?strengths[i+width*2]:0);
  }
  const mask=new THREE.DataTexture(data,width,height,THREE.RedFormat);
  mask.flipY=normalMap.flipY;
  mask.wrapS=normalMap.wrapS;
  mask.wrapT=normalMap.wrapT;
  mask.magFilter=THREE.LinearFilter;
  mask.minFilter=THREE.LinearMipmapLinearFilter;
  mask.generateMipmaps=true;
  mask.needsUpdate=true;
  return mask;
}

export function preserveCaseStamp(objects) {
  const cases=new Map();
  const stamps=[];
  for(const [id,part] of Object.entries(objects)){
    if(!/^pot[0-3]$/.test(id)) continue;
    part.traverse(mesh=>{
      const material=mesh.material;
      if(!mesh.isMesh||!material?.name?.includes('recessed')||!material.normalMap) return;
      stamps.push(mesh);
      if(cases.has(material)) return;
      const mask=stampMask(material.normalMap);
      cases.set(material,mask);
      const compile=material.onBeforeCompile;
      const cacheKey=material.customProgramCacheKey;
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);
        shader.uniforms.caseStampMask={value:mask};
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
          '#include <common>\nuniform sampler2D caseStampMask;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float stampContrast=texture2D(caseStampMask,vNormalMapUv).r;
          outgoingLight *= 1.0 - 0.78 * stampContrast;
          #include <opaque_fragment>
        `);
      };
      material.customProgramCacheKey=function(){return cacheKey.call(this)+'-ascendant-cts-relief';};
    });
  }
  return stamps;
}
