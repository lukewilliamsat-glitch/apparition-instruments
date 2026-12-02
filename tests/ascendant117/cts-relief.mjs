// Use the existing casing normal texture to keep the press marks readable
// as the rear face leaves the studio's key reflection. UVs and lettering stay
// with the sealed specimen. Only the recessed stamped face receives contrast.
export function preserveCaseStamp(objects) {
  const cases=new Set();
  for(const [id,part] of Object.entries(objects)){
    if(!/^pot[0-3]$/.test(id)) continue;
    part.traverse(mesh=>{
      const material=mesh.material;
      if(!mesh.isMesh||!material?.name?.includes('recessed')||!material.normalMap) return;
      mesh.userData.caseStamp=true;
      if(cases.has(material)) return;
      cases.add(material);
      const compile=material.onBeforeCompile;
      const cacheKey=material.customProgramCacheKey;
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          #ifdef USE_NORMALMAP
            vec2 stampSlope = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
            float stampContrast = smoothstep(0.045, 0.36, length(stampSlope));
            diffuseColor.rgb *= 1.0 - 0.38 * stampContrast;
          #endif
        `);
      };
      material.customProgramCacheKey=function(){return cacheKey.call(this)+'-ascendant-cts-relief';};
    });
  }
}
