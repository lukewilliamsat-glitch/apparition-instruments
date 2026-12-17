import * as T from 'three';

// Original Architect dot matrix alphabet, restricted to the workshop marking.
const glyphs={
 "C":["01111","10000","10000","10000","10000","10000","01111"],
 "D":["11110","10001","00001","10001","10001","10001","11110"],
 "E":["11111","10000","10000","11110","10000","10000","11111"],
 "1":["00100","01100","00100","00100","00100","00100","01110"],
 "0":["00110","00001","10011","10101","11001","10001","01110"],
 "2":["01110","10001","00001","00010","00100","01000","11111"],
 "n":["00000","00000","10110","11001","10001","10001","10001"],
 "F":["11111","10000","10000","11110","10000","10000","10000"],
 " ":["00000","00000","00000","00000","00000","00000","00000"]
};
// Change the print on this instance only. Keep the dipped body, surface maps
// and UV transforms. Neither the trace nor the harness should inherit "102".
function marking(mesh){
 const original=mesh.material,source=original.map;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d');
 ctx.drawImage(source.image,0,0,1024,1024);
 ctx.drawImage(source.image,125,240,810,152,125,425,810,152);
 ctx.fillStyle='#17140f';
 for(const [row,line] of ['CDE','102   1 nF'].entries()){
  for(const [i,ch] of [...line].entries()){
   glyphs[ch].forEach((mask,y)=>{
    for(let x=0;x<5;x++)if(mask[x]==='1'){
     ctx.beginPath();ctx.ellipse(150+i*73+x*11,437+row*79+y*7.5,4.5,3.6,0,0,Math.PI*2);ctx.fill();
    }
   });
  }
 }
 const texture=new T.CanvasTexture(canvas);
 for(const key of ['offset','repeat','center'])texture[key].copy(source[key]);
 for(const key of ['rotation','channel','flipY','wrapS','wrapT','anisotropy','colorSpace'])texture[key]=source[key];
 mesh.material=original.clone();
 mesh.material.map=texture;
 mesh.material.onBeforeCompile=original.onBeforeCompile;
 mesh.material.customProgramCacheKey=original.customProgramCacheKey;
}

export function parallelBleed(cap,resistor){
 const network=new T.Group();
 network.name='Parallel RC';
 const body=cap.getObjectByName('SV-002_epoxy_body').getObjectByProperty('isMesh',true);
 marking(body);
 const axial=resistor.clone();
 axial.position.y=-11;
 network.add(cap,axial);
 // Both ends terminate on the actual Orange Drop lead centres. The complete
 // network is rigid. Rotating it cannot pull the joints off either leg.
 const tin=new T.MeshStandardMaterial({color:0x9a9d9c,roughness:.24,metalness:.87});
 for(const [i,sign] of [-1,1].entries()){
  const leg=cap.getObjectByName('SV-002_straight_lead_'+i);
  const x=leg.position.x*1000;
  const lead=axial.getObjectByName(sign===-1?'SV-004a':'SV-004b');
  const inner=3.25,span=Math.abs(x)-inner;
  lead.scale.y=span/5;
  lead.position.x=sign*(inner+span/2)/10;
  const fillet=new T.Mesh(new T.SphereGeometry(1,24,16),tin);
  fillet.scale.set(.79,.91,.67);
  fillet.position.set(x,axial.position.y,0);
  network.add(fillet);
 }
 return network;
}
