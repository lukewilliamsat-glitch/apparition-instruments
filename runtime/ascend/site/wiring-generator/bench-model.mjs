// The same pinned Three.js runtime and web models used by the Signal Workshop.
// Imported only on a request for 3D. No permanent render loop or network service.
import {
  Qa as WebGLRenderer, X as Scene, La as Camera, W as Group, H as Box, E as Vector,
  Ma as Light, aa as Texture, h as Reflection, g as Filmic, T as Mesh,
  za as Surface, O as Flat, wa as Ball, la as Cylinder, R as Attribute, S as Geometry,
  na as Curve, ya as Tube
} from '../visual/immersion/chunk-AAIR5T54.mjs';
import {specimen,benchPart} from '../visual/immersion/specimens-JQFCDCL5.mjs?v=asc-bench1';
import {harness} from '../visual/immersion/harness-7MC2OXHS.mjs';
import {specimens} from '../architect113/specimens.mjs';

function field() {
  // Soft strip lights for the plated surfaces.
  const w=256,h=128,data=new Uint8Array(w*h*4);
  for (let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const u=x/w,v=y/h;
    const energy=22+60*(1-v)+165*Math.exp(-Math.pow((u-.68)*18,2))+
      145*Math.exp(-Math.pow((u-.12)*32,2))+112*Math.exp(-Math.pow((v-.24)*19,2));
    data.set([Math.min(255,energy),Math.min(255,energy*.95),Math.min(255,energy*.85),255],(x+y*w)*4);
  }
  const texture=new Texture(data,w,h);
  texture.mapping=Reflection;texture.needsUpdate=true;
  return texture;
}
function block(x,y,z) {
  const g = new Geometry(), vertices = [];
  for(let n=0;n<8;n++) vertices.push((n&1?x:-x)/2,(n&2?y:-y)/2,(n&4?z:-z)/2);
  g.setAttribute('position',new Attribute(vertices,3));
  g.setIndex([0,2,1,2,3,1,4,5,6,6,5,7,0,4,2,2,4,6,1,3,5,5,3,7,2,6,3,3,6,7,0,1,4,4,1,5]);
  const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();return flat;
}
// The library has no calibrated blade or single-coil geometry. These simple
// identification models deliberately omit pins. Never infer contacts from them.
function illustration(type) {
  const root=new Group();
  const metal=new Surface({color:0xdacbad,metalness:.78,roughness:.33});
  const shell=new Surface({color:0x312820,roughness:.45});
  const add=(g,m,x,y,z)=>{const mesh=new Mesh(g,m);mesh.position.set(x,y,z);root.add(mesh);return mesh;};
  if (type==='singlecoil' || type==='p90') {
    const cream=new Surface({color:0xe1d5b4,roughness:.42});
    add(block(54,18,12),cream,0,0,0);
    for(const sign of [-1,1])add(new Cylinder(9,9,12,36),cream,27*sign,0,0).rotation.x=Math.PI/2;
    add(block(78,13,2),shell,0,0,-7);
    for(let i=0;i<6;i++)add(new Cylinder(2.65,2.65,3,32),metal,10*i-25,0,6).rotation.x=Math.PI/2;
  } else if(type==='ground'){
    const lead=(points,r,m)=>add(new Tube(new Curve(points.map(p=>new Vector(...p))),32,r,14,false),m,0,0,0);
    lead([[-18,-4,0],[-6,3,1],[2,3,0],[9,0,0]],1.45,shell);
    lead([[9,0,0],[14,-1,0],[17,-1,0]],.82,metal);
  } else {
    add(block(46,3,14),metal,0,0,0);
    add(new Cylinder(17,17,5,48),shell,0,-9,0).rotation.x=Math.PI/2;
    add(block(3,30,3),metal,0,11,0);
    add(block(6,11,6),shell,0,23,0);
    for(const x of [-19,19])add(new Cylinder(2,2,5,20),metal,x,1,0);
  }
  return root;
}

export function modelKey(part) {
  if (part.id==='harness') return 'harness';
  if (part.type==='dpdt'||part.physicalControl==='push-pull') return 8;
  return {pot:1,capacitor:2,resistor:4,toggle:12,jack:13,humbucker:20}[part.type]||part.type;
}

const angles = {
  harness:[-.48,.14,.21],2:[-.24,.18,.42],4:[-.25,-.24,.26],
  8:[-.45,.33,-.28],12:[-.99,.45,-1.13],13:[-.86,.43,-1.1],20:[-.45,.24,.27],
  singlecoil:[-.38,.17,.29],ground:[-.23,.12,.3]
};
function mounted(asset,key,terminals,marker) {
  const pivot=new Group(),frame=new Group(),part=asset.clone();
  frame.add(part);
  // The standard CTS case and Alpha pot lug coordinates come from their own
  // published geometry. DPDT terminals and toggle contacts have no such map.
  const anchors=key===1 ? JSON.parse(asset.userData.SV001_metadata||'{}').anchors_mm :
    key===8 ? specimens['SV-008'].anchorsMM : null;
  let marked=false;
  if(anchors) for(const pin of terminals) {
    if(!['lug1','lug2','lug3','case'].includes(pin)) continue;
    const point=anchors[key===1 && pin==='case' ? 'case_ground' : pin];
    if(!point || (key===8 && pin==='case')) continue;
    const dot=marker.clone();dot.position.set(...point);dot.renderOrder=10;
    frame.add(dot);marked=true;
  }
  pivot.add(frame);
  // Local Y is the shaft axis. Lay the lugs down and put the rear case
  // toward the camera, with 3, 2, 1 running left to right on the CTS pot.
  if(key===1) pivot.rotation.set(-Math.PI/2+.43,Math.PI,.15,'ZXY');
  else pivot.rotation.set(...(angles[key]||[-.26,.3,.21]),'ZXY');
  // Offset using the projected bounds so the terminal bank remains visible
  // on asymmetric parts, especially a pot seen from the rear.
  const bounds=new Box().setFromObject(pivot,true);
  frame.position.copy(pivot.worldToLocal(bounds.getCenter(new Vector()))).negate();
  const size=bounds.getSize(new Vector());
  const scale=1/Math.max(size.x,size.y,size.z*.85);
  pivot.scale.setScalar(scale);
  return {pivot,marked,w:size.x*scale,h:size.y*scale};
}
function release(node) {
  const dispose=new Set();
  node.traverse(o=>{
    if(o.geometry)dispose.add(o.geometry);
    if(o.material)for(const m of [o.material].flat()){
      dispose.add(m);for(const v of Object.values(m))if(v?.isTexture)dispose.add(v);
    }
  });
  for(const thing of dispose)thing.dispose();
}

export function createBench(canvas,onFail) {
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'});
  if(!context)throw Error('No WebGL2 context');
  const renderer=new WebGLRenderer({canvas,context,antialias:true,alpha:true});
  renderer.toneMapping=Filmic;renderer.toneMappingExposure=.94;
  const scene=new Scene(),camera=new Camera(-1,1,1,-1,.01,25),root=new Group();
  camera.position.z=7;
  scene.environment=field();
  scene.environmentIntensity=.96;
  for(const [colour,power,x,y,z] of [[0xfff1dd,2.9,-3,4,5],[0xffdeac,3.5,2,1,-2],[0xe8f6ff,1.4,4,-2,2]]) {
    const light=new Light(colour,power);light.position.set(x,y,z);scene.add(light);
  }
  const marker=new Mesh(new Ball(1.33,20,12),new Flat({color:0x00ced1,depthTest:false,toneMapped:false}));
  scene.add(root);
  const cache=new Map(),controller=new AbortController(),{signal}=controller;
  function obtain(id) {
    if(!cache.has(id)) {
      const pending=id==='harness' ? Promise.all([obtain(1),obtain(2)]).then(([pot,cap])=>harness(pot,cap)) :
        [20,8].includes(id) ? benchPart(id,signal) : typeof id==='number' ? specimen(id,signal) : Promise.resolve(illustration(id));
      cache.set(id,pending);
    }
    return cache.get(id);
  }
  let seq=0,frame=0,drag=null,zoom=1,lost=false,span=1,height=1;
  function fail() {if(!lost&&!signal.aborted){lost=true;onFail();}}
  renderer.debug.onShaderError=fail;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail();},{signal});
  function paint() {
    frame=0;
    if(signal.aborted || lost || !canvas.isConnected || !canvas.clientWidth)return;
    try{
      const w=canvas.clientWidth,h=canvas.clientHeight,aspect=w/h;
      const dpr=Math.min(1.65,devicePixelRatio||1,1440/w);
      if(canvas.width!==Math.floor(w*dpr) || canvas.height!==Math.floor(h*dpr)){
        renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
      }
      const radius=Math.max(height,span/aspect)*.59/zoom;
      camera.top=radius;camera.bottom=-radius;camera.left=-radius*aspect;camera.right=-camera.left;
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
      if(context.isContextLost())fail();
      else canvas.dataset.drawn=String(seq);
    }catch{fail();}
  }
  const schedule=()=>{if(!frame&&!signal.aborted)frame=requestAnimationFrame(paint);};
  const observer=new ResizeObserver(schedule);observer.observe(canvas);
  function control(action) {
    if(action==='reset'){root.rotation.set(0,0,0);zoom=1;}
    if(action==='left'||action==='right')root.rotation.y+=action==='left'?-.36:.36;
    if(action==='up'||action==='down')root.rotation.x+=action==='up'?-.36:.36;
    if(action==='in'||action==='out')zoom=Math.min(2.35,Math.max(.65,zoom*(action==='in'?1.22:1/1.22)));
    schedule();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    root.rotation.y+=(e.clientX-drag.x)*.015;root.rotation.x+=(e.clientY-drag.y)*.015;
    drag.x=e.clientX;drag.y=e.clientY;schedule();
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  canvas.addEventListener('keydown',e=>{
    const action={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Home:'reset','+':'in','=':'in','-':'out'}[e.key];
    if(action){e.preventDefault();control(action);}
  },{signal});
  return {
    async show(references) {
      const ticket=++seq,keys=references.map(({part})=>modelKey(part));
      const models=await Promise.all(keys.map(obtain));
      if(ticket!==seq || signal.aborted)return;
      root.clear();
      const items=models.map((m,i)=>mounted(m,keys[i],references[i].terminals,marker));
      span=items.reduce((s,i)=>s+i.w,0)+.2*(items.length-1);
      height=Math.max(...items.map(i=>i.h),.66);
      let x=-span/2;
      for(const item of items) {
        item.pivot.position.x=x+item.w/2;x+=item.w+.2;root.add(item.pivot);
      }
      canvas.dataset.models=keys.join(' ');
      control('reset');
      return {marked:items.some(i=>i.marked),illustrated:keys.some(key=>typeof key==='string'&&key!=='harness')};
    },
    control,
    destroy() {
      controller.abort();observer.disconnect();cancelAnimationFrame(frame);
      for(const value of cache.values())value.then(release,()=>{});
      release(marker);scene.environment.dispose();renderer.dispose();cache.clear();
    }
  };
}
