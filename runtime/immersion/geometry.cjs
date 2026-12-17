// Run against the two actual bundles. The scene references exist only in the
// intercepted local test responses. No diagnostic API ships to the store.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
module.exports=async function verifyGeometry(browser){
 const page=await browser.newPage({viewport:{width:612,height:412}});
 try{
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='https://fixture.test')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<style>div{width:300px;height:200px}</style><div><canvas id="home"></canvas></div><canvas id="work"></canvas>'});
   const file=path.resolve('static'+u.pathname);
   if(!file.startsWith(path.resolve('static')+path.sep)||!fs.existsSync(file))return route.abort();
   if(!file.endsWith('.mjs'))return route.fulfill({path:file});
   let body=fs.readFileSync(file,'utf8');
   if(u.pathname==='/assets/bleed115d/scene.bundle.mjs')
    body=body.replace(/return\{rig:(\w+),parts:/,'globalThis.landing=$1;$&');
   if(u.pathname==='/visual/immersion/gallery.mjs')
    body=body.replace(/(\w+)\.render\((\w+),(\w+)\),!(\w+)\|\|/,'$1.render(globalThis.gallery=$2,$3),!$4||');
   return route.fulfill({body,contentType:'application/javascript'});
  });
  await page.goto('https://fixture.test/');
  await page.evaluate(async()=>{
   const home=await import('/assets/bleed115d/scene.bundle.mjs?v=118');
   await home.preloadSpecimen();
   const live=home.createScene(document.querySelector('#home'),{onReady(){},onError(e){throw e}});
   live.setPaused(true,true);live.setProgress(3);
  });
  await page.waitForFunction(()=>document.querySelector('#home').dataset.progress==='1.0000');
  const result=await page.evaluate(async()=>{
   const {mount}=await import('/visual/immersion/gallery.mjs?v=sv4');
   const canvas=document.querySelector('#work');
   const viewer=await mount(canvas,canvas.getContext('webgl2',{alpha:true,antialias:true}));
   viewer.size(450,300,1);
   const present=async i=>{await viewer.prepare(i);viewer.render(i,1.2,0,0,0)};
   const get=(o,name)=>{
    const child=o.getObjectByName(name);if(!child)throw Error('Missing '+name);return child;
   };
   const epoxy=o=>get(o,'SV-002_epoxy_body').getObjectByProperty('isMesh',true);
   await present(1);
   const original=epoxy(gallery),print=original.material.map;
   const selector=get(gallery,'SV-012');
   let solids=0,tip=false;
   selector.traverseVisible(o=>{
    if(!o.isMesh)return;
    solids++;
    if(o.material.name!=='SV-012 insulator')return;
    // A missing conical face can leave the top of the knob floating.
    const {index,attributes}=o.geometry;
    const level=(.042-o.position.z)/o.scale.z;
    for(let i=0;i<index.count;i+=3){
     const z=[0,1,2].map(j=>attributes.position.getZ(index.getX(i+j)));
     if(Math.max(...z)>level&&Math.min(...z)<level){tip=true;break}
    }
   });
   await present(2);
   const rc=get(gallery,'Parallel RC'),body=epoxy(rc);
   const axial=get(rc,'SV-004'),joints=[];
   for(const s of [-1,0,1]){
    viewer.render(2,1+s,s,-s,s);
    for(const [i,sign] of [-1,1].entries()){
     const leg=get(rc,'SV-002_straight_lead_'+i);
     const end=get(axial,sign<0?'SV-004a':'SV-004b');
     const point=end.localToWorld(end.position.clone().set(0,.25,0));
     const local=leg.worldToLocal(point.clone());
     const joint=rc.children[2+i];
     joints.push(Math.hypot(local.x,local.z)<1e-6&&Math.abs(local.y)<.01625&&
      joint.getWorldPosition(point.clone()).distanceTo(point)<.001);
    }
   }
   await present(3);
   const kit=get(gallery,'Landing page harness');
   const isolated=body.geometry===original.geometry&&body.material.map!==print&&
     original.material.map===print&&epoxy(kit).material.map===print;
   // Ignore only the camera, outer stage transform, lighting and atmosphere.
   // Compare local transforms, indexed triangles and positions for every
   // installed mesh, including the formed leads, solder and wire sleeves.
   async function signature(rig){
    const rows=[],cache=new Map();
    const digest=async array=>{
     if(!cache.has(array))cache.set(array,crypto.subtle.digest('SHA-256',array).then(buffer=>
      Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('')));
     return cache.get(array);
    };
    rig.updateMatrixWorld(true);
    const inverse=rig.matrixWorld.clone().invert();
    rig.traverseVisible(o=>{
     if(!o.isMesh||o.parent===rig&&o.geometry.type==='SphereGeometry')return;
     const geo=o.geometry;
     const pose=inverse.clone().multiply(o.matrixWorld).elements;
     const position=geo.attributes.position;
     const count=Math.min(geo.drawRange.count,geo.index?.count??position.count);
     const vertices=position.isInterleavedBufferAttribute?position.data.array:position.array;
     rows.push(Promise.all([pose,count,digest(vertices),geo.index?digest(geo.index.array):null]));
    });
    return Promise.all(rows);
   }
   const home=await signature(landing),workshop=await signature(kit);
   viewer.dispose();
   return {home,workshop,isolated,joints,solids,tip};
  });
  assert.equal(result.solids,24);assert(result.tip,'SV-012 tip surface');
  assert(result.isolated,'SV-002 must share geometry and isolate the 1 nF print');
  assert.deepEqual(result.joints,Array(6).fill(true),'Parallel joints at both leads throughout motion');
  assert(result.home.length>40);
  assert.equal(result.workshop.length,result.home.length);
  result.home.forEach(([pose,...geometry],i)=>{
   const [matrix,...actual]=result.workshop[i];
   assert(pose.every((value,j)=>Math.abs(value-matrix[j])<1e-10),'Landing page transform '+i);
   assert.deepEqual(actual,geometry,'Landing page mesh '+i);
  });
  console.log('PASS 24 selector parts, connected tip, both RC joints, isolated capacitor print and',result.home.length,'matching landing page meshes');
 }finally{await page.close()}
};
