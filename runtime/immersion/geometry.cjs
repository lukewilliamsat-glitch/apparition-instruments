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
   const {mount}=await import('/visual/immersion/gallery.mjs?v=sv6');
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
   // Measure the actual nine assembled jack parts in the socket's local frame.
   const jack=get(gallery,'SV-013'),inverse=jack.matrixWorld.clone().invert();
   const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
   const parts=['barrel','insulation1','insulation2','insulation3','nut1','nut2','washer','spring1','spring2'];
   const partMeshes=parts.map(name=>get(jack,'SV-013_'+name).getObjectByProperty('isMesh',true));
   if(!partMeshes.every(Boolean)||new Set(partMeshes).size!==9)throw Error('Missing or duplicated jack parts');
   let pieces=0;
   jack.traverseVisible(o=>{
    if(!o.isMesh)return;
    pieces++;
    const transform=inverse.clone().multiply(o.matrixWorld),p=o.geometry.attributes.position;
    const v=jack.position.clone();
    for(let i=0;i<p.count;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(transform).multiplyScalar(1000);
     for(let k=0;k<3;k++){
      bounds[k]=Math.min(bounds[k],v.getComponent(k));
      bounds[k+3]=Math.max(bounds[k+3],v.getComponent(k));
     }
    }
   });
   const marks=new WeakMap(),proto=CanvasRenderingContext2D.prototype,fill=proto.fillText;
   proto.fillText=function(label,...params){
    if(!marks.has(this.canvas))marks.set(this.canvas,[]);
    marks.get(this.canvas).push(label);
    return fill.call(this,label,...params);
   };
   await present(2);
   proto.fillText=fill;
   const rc=get(gallery,'Parallel RC'),body=epoxy(rc);
   const axial=get(rc,'SV-004'),joints=[];
   for(const s of [-1,0,1]){
    viewer.render(2,1+s,s,-s,s);
    for(const [i,sign] of [-1,1].entries()){
     const leg=get(rc,'SV-002_straight_lead_'+i);
     const end=get(axial,sign<0?'SV-004a':'SV-004b');
     const wrap=get(rc,'wrap-'+i),bend=get(rc,'bend-'+i),joint=get(rc,'solder-'+i);
     const path=wrap.geometry.parameters.path;
     const tip=end.localToWorld(end.position.clone().set(0,.25,0));
     const start=wrap.localToWorld(path.getPoint(0));
     const pin=point=>rc.worldToLocal(leg.localToWorld(point)).clone();
     const top=pin(leg.position.clone().set(0,.01625,0));
     const exit=bend.localToWorld(bend.geometry.parameters.path.getPoint(1));
     const foot=pin(leg.position.clone().set(0,-.01625,0));
     let connected=tip.distanceTo(start)<.001&&top.distanceTo(rc.worldToLocal(exit))<.001;
     let turns=0,prev=0;
     for(let j=0;j<=96;j++){
      const point=joint.worldToLocal(wrap.localToWorld(path.getPoint(j/96)));
      const angle=Math.atan2(point.x,point.z);
      if(j)turns+=Math.atan2(Math.sin(angle-prev),Math.cos(angle-prev));
      prev=angle;
      connected&&=Math.abs(Math.hypot(point.x,point.z)-.88)<.001&&point.y<=.001&&point.y>=-3.3;
     }
     const centre=rc.worldToLocal(joint.getWorldPosition(joint.position.clone()));
     joints.push(connected&&Math.abs(turns)>6*Math.PI&&Math.abs(centre.x-top.x)<.001&&
      Math.abs(centre.z-top.z)<.001&&centre.y<top.y&&centre.y-3.3>foot.y);
    }
   }
   const labels=[body,get(axial,'SV-004_body')].map(o=>marks.get(o.material.map.image));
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
   return {home,workshop,isolated,joints,solids,tip,pieces,bounds,labels};
  });
  assert.equal(result.pieces,9);
  const expected=[-12.378,-9.925,0,13.244,11.888,35.7];
  assert(result.bounds.every((v,i)=>Math.abs(v-expected[i])<.05),'SV-013 dimensions '+result.bounds);
  assert.deepEqual(result.labels,[['CDE225P100V','102K  2620'],['DALE','CMF55','150K']]);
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
  console.log('PASS 9 jack parts and bounds, CDE and Dale print, two soldered wraps, 24 selector parts, connected tip, both RC joints, isolated capacitor print and',result.home.length,'matching landing page meshes');
 }finally{await page.close()}
};
