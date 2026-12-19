const {launch,viewer}=require('./fixture.cjs'),fs=require('fs'),assert=require('assert/strict');
// Read back the sealed Workshop model and the model used in each view.
const glb=fs.readFileSync('static/visual/mastercraft/sv-017.glb');
assert(glb.length<750000 && glb.readUInt32LE(8)===glb.length);
const mesh=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
assert(mesh.extensionsRequired.includes('EXT_meshopt_compression'));
assert(!/"(?:uri|extras)"\s*:/.test(JSON.stringify(mesh)));
assert(mesh.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+mesh.accessors[p.indices].count/3,0)<110000);
assert(fs.statSync('static/visual/mastercraft/woods.webp').size<250000);
(async()=>{
 const b=await launch();
 try{
 const p=await b.newPage();
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='https://fixture.test')return r.abort();
  if(u.pathname==='/')return r.fulfill({body:'<canvas></canvas>',contentType:'text/html'});
  const f='static'+u.pathname;
  if(!f.endsWith('mjs'))return r.fulfill({path:f});
  const body=fs.readFileSync(f,'utf8').replace(/return (\w+).name="Landing page harness"/,'return window.samples.push($1),$1.name="Landing page harness"');
  return r.fulfill({body,contentType:'text/javascript'});
 });
 await p.goto('https://fixture.test');
 const report=await p.evaluate(async viewer=>{
  const c=document.querySelector('canvas'),gl=c.getContext('webgl2',{alpha:true,antialias:true});window.samples=[];
  const current=(await import('/visual/immersion/gallery.mjs')).mount;
  const update=(await import(viewer+'showroom.mjs')).mount;
  const prior=await current(c,gl);prior.size(320,210,1);await prior.prepare(3);prior.render(3,1,0,0,0);
  const hash=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a))).join(',');
  const snap=async root=>{
   const meshes=[];
   root.updateMatrixWorld(true);
   const base=root.matrixWorld.clone().invert();
   root.traverseVisible(o=>{
    if(!o.isMesh)return;
    const p=o.geometry.attributes.position;
    const pose=base.clone().multiply(o.matrixWorld).elements.map(v=>Math.round(v*1e7));
    meshes.push(Promise.all([pose,hash(p.isInterleavedBufferAttribute?p.data.array:p.array),o.geometry.index?hash(o.geometry.index.array):null]));
   });
   return Promise.all(meshes);
  };
  const original=await snap(samples[0]);prior.dispose();
  const v=update(c,gl);v.size(320,210,1);await v.prepare('hero');
  v.render('hero',{amount:0});
  const equal=async target=>JSON.stringify(original)===JSON.stringify(await snap(target));
  const start=await equal(samples[1]);
  const pins=v.render('hero',{amount:1}),opened=!(await equal(samples[1]));
  v.render('hero',{amount:0});const reset=await equal(samples[1]);
  await v.prepare('lp');v.render('lp',{amount:1});const inside=await equal(samples[2]);
  v.dispose();
  return {count:original.length,start,opened,reset,inside,pins};
 },viewer);
 assert.equal(report.count,76);assert(report.start&&report.opened&&report.reset&&report.inside&&report.pins.length===4);
 console.log('PASS SV-017 web copy and all 76 homepage harness meshes before and after separation and inside the guitar');
 }finally{await b.close()}
})();
