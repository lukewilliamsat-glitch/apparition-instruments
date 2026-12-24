// Preserve the exact damaged release. Derive separate review thumbnails only
// from the corresponding public models in the same authenticated archive.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {chromium} = require('playwright');
const digest = b => createHash('sha256').update(b).digest('hex');
const cases = [
  ['sv-001','phantasm-home109','9ecfa6bc391963d5a9d711706306a6b8e8e3ab49427bd91f06d0434ab26b47d8','09c9943f0724aeec3a9f28d07be48b25bf1ba3372c63679da4f8c7632c9bde76'],
  ['sv-007','trinity115a','5bb57beb303f275d41b0a10f4436d65d69c41d69919ed17358d3ed90f025e94e','14e98ff52507ce447ee708c1b25ae98bee84ea77cf99aa138b0f127f12e0f04f'],
  ['sv-009','trinity115a','fa086912c308962585999a2465f12188cad274caf4b8921e464952933c91f11a','4e24c44d072f24f5ac1d51e0f5b3d52682a6e098729c1f965c3b6c2970ee15d0']
].map(([id,dir,imageDigest,modelDigest])=>({
  id,imageDigest,modelDigest,image:'assets/evolution115c/'+id+'.png',model:'assets/'+dir+'/'+id+'.glb'
}));
const viewer = 'specimen-vault/viewer.bundle.mjs';
const knownFailures = cases.map(r=>r.image);
function pin() {
  assert.equal(digest(fs.readFileSync('static/'+viewer)),'adad123c9cd297d1fb5d9acd559cc7df158d1d28d44545c250191d516af2be72');
  for (const r of cases) {
    const bytes = fs.readFileSync('static/'+r.image);
    assert.equal(digest(bytes),r.imageDigest);
    assert.match(bytes.toString('base64'),/^Warningtruncatedoutputoriginaltokencount\d+Totaloutputlines1iVBOR/);
    assert.equal(digest(fs.readFileSync('static/'+r.model)),r.modelDigest);
  }
}

async function rebuild() {
  pin();
  const start = performance.now();
  fs.mkdirSync('recovered-media');
  const browser = await chromium.launch({executablePath:process.env.CHROME||process.env.CHROME_BIN,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',
      '--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const copies=[], errors=[];
  try {
    const origin='https://restore.invalid';
    const page=await browser.newPage({viewport:{width:980,height:980},deviceScaleFactor:1,serviceWorkers:'block'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const request=route.request(), url=new URL(request.url()), name=url.pathname.slice(1);
      if(url.origin===origin && request.method()==='GET'){
        if (!name) return route.fulfill({contentType:'text/html',body:
          '<!doctype html><title>Local renderer</title><div style="width:900px;height:900px"><canvas></canvas></div>'});
        if(name===viewer || cases.some(c=>c.model===name))
          return route.fulfill({path:'static/'+name,contentType:name===viewer?'text/javascript':'model/gltf-binary'});
        if(cases.some(c=>name==='recovered-media/'+c.id+'.png'))
          return route.fulfill({path:name,contentType:'image/png'});
      }
      errors.push('Unexpected renderer request'); return route.abort();
    });
    await page.goto(origin+'/');
    await page.evaluate(async file=>{
      const {createInspector}=await import('/'+file);
      window.rig=createInspector(document.querySelector('canvas'),parts=>{
        window.meshCount=parts.filter(p=>p.mesh).length;
      });
      window.rig.lighting('studio');
    },viewer);
    for(const c of cases) {
      const view=await page.evaluate(async source=>{
        const response=await fetch('/'+source);
        if(!response.ok)throw Error('Missing original model');
        await window.rig.load(await response.arrayBuffer(),{category:'potentiometers'});
        window.rig.preset('iso');
        const canvas=document.querySelector('canvas');
        const output=document.createElement('canvas');
        output.width=output.height=512;
        const ctx=output.getContext('2d',{alpha:false,willReadFrequently:true});
        ctx.imageSmoothingQuality='high';
        // The isometric projection can be wider than a single model axis.
        // Move the real viewer camera back instead of padding a clipped still.
        for(let zoom=0;zoom<=5;zoom++) {
          if(zoom)canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'-'}));
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const still=await window.rig.thumbnail();
          if(!still || !window.meshCount)throw Error('Empty specimen');
          const input=await createImageBitmap(still);
          ctx.drawImage(input,0,0,512,512);
          input.close();
          const pixels=ctx.getImageData(0,0,512,512).data;
          let foreground=0,edge=0,margin=512;
          for(let i=0;i<512*512;i++) {
            const j=i*4;
            if(Math.max(Math.abs(pixels[j]-pixels[0]),Math.abs(pixels[j+1]-pixels[1]),
                        Math.abs(pixels[j+2]-pixels[2]))>12) {
              const x=i%512,y=Math.floor(i/512);
              foreground++;
              if(x===0 || x===511 || y===0 || y===511)edge++;
              margin=Math.min(margin,x,y,511-x,511-y);
            }
          }
          if(!edge && margin>=16)return {foreground,edge,margin,zoom,meshes:window.meshCount,
            encoded:output.toDataURL('image/png').split(',')[1]};
        }
        throw Error('Specimen cannot be framed with a clear margin');
      },c.model);
      assert(view.foreground>3000 && view.foreground<512*512*.9 && view.edge===0 && view.margin>=16,
        'Blank or clipped '+c.id+' pixels '+view.foreground+' border '+view.edge);
      const bytes=Buffer.from(view.encoded,'base64'), name='recovered-media/'+c.id+'.png';
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      fs.writeFileSync(name,bytes,{flag:'wx'});
      const size=await page.evaluate(async path=>{
        const image=new Image();image.src='/'+path;await image.decode();
        return [image.naturalWidth,image.naturalHeight];
      },name);
      assert.deepEqual(size,[512,512]);
      copies.push({id:c.id,original_hash:c.imageDigest,source:c.model,model_hash:c.modelDigest,
        derived_hash:digest(bytes),meshes:view.meshes,rendered_pixels:view.foreground,clearance_px:view.margin,zoom_steps:view.zoom});
      console.log('PASS review-only thumbnail',c.id,view.meshes,'meshes',view.foreground,'visible pixels',view.margin,'pixels clear');
    }
    await page.evaluate(()=>window.rig.destroy());
    assert.equal(new Set(copies.map(c=>c.derived_hash)).size,3);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
  return {media_state:'degraded',review_only_replacements:copies,
    render_ms:Math.round(performance.now()-start),site_modified:false};
}
module.exports={knownFailures,rebuild,pin};
