// Optional studio render for the Interactive Tools bench. Uses only the accepted
// web specimen and material rig. This utility is never loaded by the site.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const origin='https://bench.test', modelDirectory='static/visual/mastercraft/';
const model=fs.readFileSync(modelDirectory+'sv-017-1435cdc03c48e65d/showroom.mjs','utf8');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(model),'5123ac2f27082219679891c82ee5ccb7ebdae533fbb9995ee52197f630db486f');
assert.equal(sha(fs.readFileSync(modelDirectory+'sv-017.glb')),'6ba64c74e0320230d99e54b7abff5c242a0cbc4267d5fbfa9077f5878b0f0f82');
assert.equal(sha(fs.readFileSync(modelDirectory+'woods.webp')),'67f8316c9df8d7531c1220534bf1023eb47c8c8052ed60f736fe9e7ea5214cae');
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,600))});
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET')return r.abort();
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>SV-017</title>'});
   if(u.pathname==='/studio.mjs')return r.fulfill({contentType:'text/javascript',body:model+'\nexport { Yu as studio, hd as guitar, je as Group, Di as Camera, Xn as Light, Ca as PCF };'});
   if(['/visual/mastercraft/sv-017.glb','/visual/mastercraft/woods.webp'].includes(u.pathname))return r.fulfill({path:path.resolve('static'+u.pathname)});
   return r.abort();
  });
  await page.goto(origin+'/');
  await page.evaluate(async()=>{
   const {studio,guitar,Group,Camera,Light,PCF}=await import('/studio.mjs');
   const c=document.createElement('canvas'),gl=c.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
   const rig=studio(c,gl),{scene,renderer,fill,rim}=rig;
   rig.size(2160,760,2);
   const instrument=await guitar(new Group(),new AbortController().signal);
   const pivot=new Group();pivot.add(instrument);instrument.position.x=-275;
   pivot.scale.setScalar(.1);scene.add(pivot);
   const camera=new Camera(-54,54,19,-19,1,350);
   camera.position.set(0,0,150);camera.lookAt(0,0,0);camera.updateProjectionMatrix();
   const sun=new Light(0xffebd2,1.7);
   sun.position.set(-50,80,95);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
   Object.assign(sun.shadow.camera,{left:-61,right:61,top:36,bottom:-36,near:35,far:245});
   sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.031;sun.shadow.bias=-.00005;
   scene.add(sun);renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCF;
   fill.intensity=1.05;fill.position.set(-2.5,2.4,4);rim.intensity=3.8;rim.position.set(1.4,3.8,-1.4);
   renderer.setClearColor(0,0);
   window.still=([angle,side,light,exposure])=>{
    pivot.rotation.set(angle,side,0,'ZXY');
    pivot.position.set(0,0,0);pivot.updateMatrixWorld(true);
    let lo=Infinity,hi=-Infinity,bottom=Infinity,top=-Infinity;
    instrument.traverse(obj=>{
     if(!obj.isMesh)return;
     const m=obj.matrixWorld.elements,p=obj.geometry.attributes.position;
     for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=m[0]*x+m[4]*y+m[8]*z+m[12],b=m[1]*x+m[5]*y+m[9]*z+m[13];
      lo=Math.min(a,lo);hi=Math.max(a,hi);bottom=Math.min(b,bottom);top=Math.max(b,top);
     }
    });
    if(hi-lo>=106||top-bottom>=37)throw Error('Instrument outside plate');
    pivot.position.set(-(hi+lo)/2,-(top+bottom)/2,0);
    scene.environmentRotation.y=light;scene.environmentIntensity=.62;renderer.toneMappingExposure=exposure;
    renderer.render(scene,camera);
    const out=document.createElement('canvas');out.width=2160;out.height=760;
    const ctx=out.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(c,0,0,2160,760);
    return out.toDataURL('image/webp',.955).split(',')[1];
   };
  });
  fs.mkdirSync('review/studio',{recursive:true});
  for(const [name,pose] of Object.entries({front:[-.055,.01,.48,.79],amber:[-.3,.115,.75,.76],raking:[-.43,-.11,1.8,.72]})){
   const b=Buffer.from(await page.evaluate(p=>window.still(p),pose),'base64');
   assert(b.length>10000&&b.toString('ascii',8,12)==='WEBP');
   fs.writeFileSync('review/studio/'+name+'.webp',b);console.log(name,pose,sha(b),b.length);
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
