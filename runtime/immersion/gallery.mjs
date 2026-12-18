import * as T from 'three';
import {studio} from '../spectre/studio.mjs';
import {field,reticle} from '../spectre/field.mjs';
import {humbucker} from '../spectre/hardware.mjs';
import {parallelBleed} from './bleed.mjs';
import {bench} from './parts.mjs';
const {sin,cos,PI}=Math;

// A continuous, tapered ribbon, evaluated in hardware space. Its motion is decorative.
function current(root,kind){
 const n=kind===1?18500:48500,data=new Float32Array(n*3);let state=18132;
 for(let i=0;i<data.length;i++)data[i]=(state=state*16807%2147483647)/2147483647;
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data,3));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,
  blending:kind===1?T.NormalBlending:T.AdditiveBlending,
  uniforms:{t:{value:0},s:{value:0},k:{value:1}},defines:{SCENE:kind},
  vertexShader:`
   uniform float t,s,k;
   varying float luminosity;
   void main(){
    float u=fract(position.x+.046*t+.14*s);
    float b=position.y,c=position.z;
    float x=172.*(u-.5);
    float a=b*6.283185+u*13.+t*.62;
    float tail=pow(c,11.);
    float z=-17.+4.*cos(a*2.8)+tail*24.;
    float y=0.;
    #if SCENE == 1
      y=11.*sin(u*14.-2.+s*.7)+5.*cos(u*20.+2.)+2.4*cos(a)+12.*(b-.5)*tail;
    #elif SCENE == 2
      float width=2.4+11.*smoothstep(.03,.38,abs(.5-u));
      y=10.*sin(u*17.+s*1.75+t*.24)+width*sin(a)+5.*sin(a*2.+u*13.)+x*.16;
      z=min(z+9.*sin(u*13.+b),-20.);
    #else
      float r=4.*sin(a)+cos(4.*a)+tail*13.;
      float angle=u*6.283185;
      x=(58.+r)*cos(angle);
      y=(35.+r)*sin(angle)+.15*x+4.*sin(3.*angle+t*.44);
      z+=12.*cos(angle*2.+s);
    #endif
    y+=tail*23.*sin(114.*b);
    vec4 mv=modelViewMatrix*vec4(x,y,z,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(k*(.124+c*.123+.29*tail+pow(c,117.)*.55)/-mv.z,1.,10.);
    luminosity=(.55+1.28*pow(.5+.5*sin(a*3.+t),4.))*(1.-smoothstep(49.,83.,abs(x)));
   }`,
  fragmentShader:`
   varying float luminosity;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float alpha=exp(-4.*dot(p,p))*luminosity;
    #if SCENE == 1
      gl_FragColor=vec4(.62,.34,.07,alpha*.72);
    #else
      gl_FragColor=vec4(1.,.65,.28,alpha);
    #endif
   }`});
 const points=new T.Points(g,m);points.frustumCulled=false;root.add(points);
 return (time,scroll,px,q)=>{
  m.uniforms.t.value=time;m.uniforms.s.value=scroll;m.uniforms.k.value=px;
  g.setDrawRange(0,Math.round(n*q));
 }
}
function place(group,item,scale,xyz,rotation){
 item.position.set(...xyz);item.scale.setScalar(scale);item.rotation.set(...rotation,'ZXY');
 group.add(item);return item;
}
function shade(parent,x,y,w,h,angle){
 const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({
  transparent:true,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.13,.065,.015,.32*max(0.,exp(-3.75*dot(v,v))-.025));}'}));
 plane.renderOrder=-2;place(parent,plane,1,[x,y,-21],[0,0,angle]);
}
export async function mount(canvas,gl){
 const pickup=await humbucker(),rig=studio(canvas,gl);
 const {scene,camera,renderer,rim,fill}=rig;
 let ready=true;
 renderer.debug.onShaderError=()=>{ready=false;console.error('SPECTRE shader error')};
 const parts=bench(),roots=[],updates=[];
 const sources=new Map(),abort=new AbortController();
 let vault;
 async function prepare(id){
  if(id===0||roots[id])return;
  vault??=import('./specimens.mjs');
  const {specimen}=await vault;
  const needed=id===1?[1,2,12,13]:id===2?[2,4]:[1,2];
  const models=await Promise.all(needed.map(n=>{
   if(!sources.has(n))sources.set(n,specimen(n,abort.signal));
   return sources.get(n);
  }));
  if(abort.signal.aborted||roots[id])return;
  const assembly=id===3?(await import('./harness.mjs')).harness(...models):null;
  if(!abort.signal.aborted&&!roots[id])chapter(id,models,assembly);
 }
 function dispose(){
  abort.abort();
  rig.dispose();
  sources.clear();
 }
 function chapter(id,models,assembly){
  const root=new T.Group();scene.add(root);roots[id]=root;
  if(id===0){
   root.add(pickup);
   const dial=reticle();dial.scale.setScalar(.89);root.add(dial);
   const clouds=field(root,pickup);
   updates[id]=(t,s,x,y,px,q)=>{
    const breath=sin(t*.53),turn=sin(t*.27);
    pickup.rotation.set(-.685+.074*breath+.62*s+.03*y,.216+.06*turn-.42*s+.035*x,.49+.037*sin(t*.45)-.58*s,'ZXY');
    pickup.position.set(-2+s*7,breath*.91-s*12,0);
    dial.rotation.z=.021*t+s*.69;dial.position.x=-4-s*9;
    fill.position.set(-1.8+turn*.4+x*1.3,3+y,4);
    rim.position.set(2.1-x,3,-1+1.5*sin(t*.46));
    scene.environmentRotation.y=.18*sin(.4*t)+x*.35+s*.8;
    camera.position.set(x*23-22*s+turn*3,-y*17+18*s,161-57*s+breath*1.6);
    camera.lookAt(-.6+x*2.3,-.5-y*1.2-3*s,0);
    clouds(t,s,px,q);
   };return;
  }
  const stage=new T.Group();root.add(stage);
  const stream=current(root,id);
  const dial=reticle();root.add(dial);dial.scale.setScalar(1.02);
  const [first,second,selector,jack]=models;
  let animate;
  if(id===1){
   const body=pickup.clone();
   // Share only the housing and metalwork. The hero's field stays at the top.
   for(const c of [...body.children])if(!c.isMesh)body.remove(c);
   const a=place(stage,body,.79,[-29,11,2],[-.46,.16,.39]);
   const b=place(stage,parts.pot(first),1.05,[3,-10,9],[-.91,.28,-.08]);
   const c=place(stage,parts.toggle(selector),.895,[40,19,-6],[-1.0,.5,.10]);
   const d=place(stage,parts.output(jack),.945,[41,-24,1],[-.37,.75,-.97]);
   const e=place(stage,parts.drop(second),.79,[-24,-20,8],[.18,.01,.68]);
   e.rotation.z=1.13;
   shade(stage,-25,6,104,47,.41);shade(stage,12,-10,58,53,-.45);
   shade(stage,42,-19,39,35,0);shade(stage,39,16,35,41,0);shade(stage,-22,-26,29,21,1.13);
   dial.position.set(5,3,-22);dial.scale.setScalar(.94);
   const group=[a,b,c,d];
   animate=(t,s,x,y,f)=>{
    a.rotation.y=.12+.21*s+x*.12;b.rotation.y=.16+.13*cos(t*.44)+s*.19;
    c.rotation.x=-1.04+.06*sin(t*.6);c.rotation.y=.408+.086*s+.05*x;d.rotation.y=.777+.13*s-.05*x;
    e.rotation.z=1.13+.14*s;
    for(let i=0;i<group.length;i++)group[i].position.z=[2,9,-6,1][i]+sin(t*.74+1.8*i)*.79+f[i]*7;
    stage.rotation.z=-.03+.055*s;
   };
  }else if(id===2){
   const network=parallelBleed(parts.drop(first),second);
   network.position.y=6.4;stage.add(network);
   stage.scale.setScalar(2.60);
   dial.rotation.x=.44;
   animate=(t,s,x,y)=>{
    stage.rotation.set(-.19+.15*s+.06*cos(t*.77),-.21+.16*x-.24*s,.26+.09*s,'ZXY');
    stage.position.set(.5,-1.5+.66*sin(t*.69),-2);
   };
  }else{
   stage.add(assembly);
   stage.scale.setScalar(.935);
   animate=(t,s,x,y)=>{
    stage.rotation.set(-.64-s*.15+y*.06,.16+x*.055,.245+.085*s,'ZXY');
    stage.position.set(0,4+.65*sin(.73*t),1+3*s);
   };
  }
  updates[id]=(t,s,x,y,px,q,f)=>{
   dial.rotation.z=t*.043+s*.38;
   fill.position.set(-2+x,3.4+y,4);rim.position.set(2.2-x,3.5,-1+.73*cos(t*.76));
   scene.environmentRotation.y=.29*sin(t*.49)+x*.45+s*.65;
   camera.position.set(18*x+13*s,-13*y+6*s,(id===1?162:id===2?154:181)-9*s);
   camera.lookAt(x*2,-1-y,0);animate(t,s,x,y,f);stream(t,s,px,q);
  };
 }
 let q=1;
 function size(w,h,grade){
  const ratio=Math.min(devicePixelRatio||1,grade,1730/w);
  q=grade<1?.37:grade<1.5?.64:1;rig.size(w,h,ratio);
 }
 function render(id,t,s,x,y,focus=[0,0,0,0]){
  if(!roots[id])chapter(id);
  roots.forEach((root,i)=>{root.visible=id===i});
  renderer.toneMappingExposure=id===1?.99:id===0?1.06:id===2?.84:.85;
  scene.environmentIntensity=id===0?.72:.85;
  updates[id](t,s,x,y,canvas.height*camera.projectionMatrix.elements[5]*.5,q,focus);
  renderer.render(scene,camera);
  if(!ready||gl.isContextLost())throw Error('Unavailable renderer');
 }
 return {size,render,prepare,dispose};
}
