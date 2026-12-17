import * as T from 'three';

// Illustrative field only. No simulated values pass to or from Signal Lab.
// Each particle's seed is uploaded once. Its position, focus and radiance are
// functions of scene time in the vertex shader. Lower tiers draw a prefix.
const vertex=`
attribute vec4 seed;
uniform float time, scalePx, density, travel;
varying vec3 radiance;
varying float blur;
const float tau=6.2831853;
void main(){
 float a=seed.x, b=seed.y, c=seed.z, d=seed.w;
 float t=time;
 vec3 pos;
 float size, power;
 vec3 gold=mix(vec3(1.,.38,.085),vec3(1.,.76,.39),c);
 #ifdef BLOOM
  // A broad, low-energy glow hugs the travelling crest behind the body.
  float x=(a-.5)*156.;
  float v=x*.158-t*.91-travel*3.4;
  float m=6.+18.*exp(-.0017*pow(abs(x-45.),2.))+9.*exp(-.003*pow(abs(x+52.),2.));
  float y=-6.+12.*smoothstep(-46.,48.,x)+sin(v+.45*(c-.5))*m;
  pos=vec3(x,y+7.*(b-.5),-15.+d*4.);
  size=2.1+2.85*d;
  power=.013*(1.-smoothstep(50.,85.,abs(x)));
  gold=vec3(1.,.45,.075);
 #elif defined(AURORA)
  // Twisting sheet of particles passing from the back to the front of the pickup.
  // The projection and depth buffer give the two crossings real occlusion.
  float u=fract(a+t*(.022+.012*d)+travel*.21);
  float th=tau*u,spin=t*.48+travel*1.9;
  float r=2.*b-1.;
  float w=th*3.+spin;
  float width=3.+5.*pow(.5+.5*sin(w),2.);
  float loft=sin(3.14159*r+.85*cos(w))*(width*.54);
  float x=cos(th)*(50.+r*width+2.8*sin(2.*th+spin));
  float y=sin(th)*(25.+2.5*sin(spin+1.3)+r*width)+x*.19+loft;
  float z=-sin(th)*28.+cos(th)*10.+8.*sin(w+r*1.6)-6.;
  pos=vec3(x,y,z)+(vec3(c,d,fract(c*12.1))-.5)*pow(d,7.)*16.;
  float energy=.5+.5*cos(4.*th-t*.63+2.*r);
  float stream=pow(.5+.5*cos(17.*r),11.);
  float spark=pow(c,38.);
  size=.16+.155*energy+.28*spark+.38*pow(d,10.);
  power=(.135+.40*stream+.75*spark)*(.32+energy)*(.4+.6*(1.-abs(r)));
  gold=mix(vec3(1.,.31,.042),vec3(1.,.79,.4),energy*.76+.24*stream);
 #elif defined(WAVE)
  float u=fract(a+t*(.025+.012*d)+travel*.15);
  float x=(u-.5)*213.;
  float ph=b*tau+.35*sin(t*.32);
  float side=smoothstep(-46.,48.,x);
  float magnitude=6.+18.*exp(-.0017*pow(abs(x-45.),2.))+9.*exp(-.003*pow(abs(x+52.),2.));
  float wave=x*.158-t*.91-travel*3.4;
  float bundle=sin(wave+.53*sin(ph))*magnitude;
  float loose=pow(d,8.);
  float ribbon=7.*sin(ph+wave*.7)+2.8*sin(ph*2.-wave);
  float y=-6.+12.*side+bundle+ribbon*(.6+.47*cos(.079*x+t*.19))+(c-.5)*loose*20.;
  float z=-16.+cos(ph+wave*.7)*8.+(d-.5)*7.+4.*sin(.1*x+t*.45);
  pos=vec3(x,y,z);
  size=(.15+.205*c+.46*loose);
  power=(.51+.54*pow(c,6.))*(1.-.65*loose)*(.62+.38*sin(2.1*wave+ph));
  power*=1.-smoothstep(61.,94.,abs(x));
  #ifdef THREAD
    float strand=floor(b*9.)/9.;
    float f=strand*tau+.35*sin(t*.32);
    float v=x*.158-t*.91-travel*3.4;
    pos.y=-6.+12.*side+sin(v+.53*sin(f))*magnitude+(7.*sin(f+v*.7)+2.8*sin(f*2.-v))*(.6+.47*cos(.079*x+t*.19));
    pos.z=-16.+cos(f+v*.7)*8.+4.*sin(.1*x+t*.45);
    size=.235;
    power=.52+.33*pow(.5+.5*cos(v-5.*strand),6.);
    gold=vec3(1.,.72,.32);
  #endif
 #elif defined(FLUX)
  float pole=floor(b*6.);
  float signY=c>.5?1.:-1.;
  float u=fract(a+t*(.047+.021*d)+travel*.2);
  float theta=u*3.141593;
  float radius=10.+22.*d;
  float x=(pole-2.5)*10.04;
  pos=vec3(x+sin(theta)*(x*.34+sin(5.*b+t*.41)*2.),
       signY*(8.96+sin(theta)*radius),
       8.1+radius*.55*sin(theta*2.)-17.*u);
  pos.z+=sin(t*.29+pole)*2.*sin(theta);
  power=(.25+.45*pow(d,8.))*(.28+.72*pow(.5+.5*sin(theta*12.-t*2.7+pole),4.))*smoothstep(.02,.22,u)*(1.-smoothstep(.7,1.,u));
  size=.155+.22*fract(c*16.);
 #else
  float rate=.008+.005*d;
  float h=fract(a+t*rate+travel*.09);
  float x=(h-.5)*167.;
  float z=(c-.5)*103.;
  float y=(b-.5)*108.+4.*sin(6.*c+x*.06+t*.35);
  pos=vec3(x,y,z);
  float glint=pow(.5+.5*cos(d*437.+t*(.8+c*1.6)+h*7.),6.);
  float fog=pow(smoothstep(15.,54.,abs(z)),2.);
  size=(.134+.37*d+.29*glint+fog*pow(d,4.)*1.38);
  power=(.24+1.25*glint)*(.25+.88*pow(d,4.))*(1.-.88*fog);
  power*=1.-smoothstep(51.,80.,abs(x));
 #endif
 vec4 view=modelViewMatrix*vec4(pos,1.);
 float px=scalePx*size/(-view.z);
 blur=smoothstep(2.,10.,px);
 gl_PointSize=clamp(px,1.45,29.);
 gl_Position=projectionMatrix*view;
 float edge=1.-smoothstep(.69,.96,abs(gl_Position.y/gl_Position.w));
 radiance=gold*power*edge*density*min(1.,px*.7)*(1.-smoothstep(.84,1.,abs(gl_Position.x/gl_Position.w)));
}`;
const fragment=`
varying vec3 radiance;
varying float blur;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float r=dot(p,p);
 float glow=mix(exp(-4.5*r),exp(-2.*r)*(1.-smoothstep(.45,1.,r)),blur);
 vec3 rgb=radiance*glow;gl_FragColor=vec4(rgb,max(max(rgb.r,rgb.g),rgb.b));
}`;

export function field(scene,body){
 const time={value:0},scalePx={value:1200},travel={value:0};
 const clouds=[];
 let random=38704;
 const seed=()=> (random=16807*random%2147483647)/2147483647;
 function cloud(tag,count,parent){
  const geometry=new T.BufferGeometry();
  const values=new Float32Array(count*4);
  for(let i=0;i<values.length;i++)values[i]=seed();
  // WebGLRenderer uses position.count as its draw bound. Share the seed buffer.
  const interleaved=new T.InterleavedBuffer(values,4);
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0));
  geometry.setAttribute('seed',new T.InterleavedBufferAttribute(interleaved,4,0));
  const material=new T.ShaderMaterial({defines:tag==='THREAD'?{WAVE:1,THREAD:1}:{[tag]:1},
   uniforms:{time,scalePx,travel,density:{value:1}},vertexShader:vertex,fragmentShader:fragment,
   transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,toneMapped:false});
  const dots=new T.Points(geometry,material);dots.frustumCulled=false;dots.renderOrder=2;
  parent.add(dots);clouds.push({geometry,material,count});
 }
 cloud('AURORA',43900,scene);cloud('WAVE',52500,scene);cloud('THREAD',29000,scene);
 cloud('BLOOM',2450,scene);cloud('FLUX',19400,body);cloud('DUST',3350,scene);
 return (t,s,px,quality)=>{
  time.value=t;travel.value=s;scalePx.value=px;
  for(const {count,geometry,material} of clouds){
   geometry.setDrawRange(0,Math.round(count*quality));
   material.uniforms.density.value=(1/quality)**.65*Math.min(2.1,Math.max(.8,1480/px)**.78);
  }
 };
}

// Fine, etched registration marks behind the hardware.
export function reticle(){
 const art=new T.Group(),lines=[];
 for(let i=0;i<360;i++){
  const a=i*Math.PI/180;
  for(const r of [45.7,i%30===0?48.3:i%5===0?47.1:46.25])lines.push(Math.cos(a)*r,Math.sin(a)*r,0);
 }
 for(const [r,opacity] of [[43,.22],[45,.36],[49,.22],[57,.08]]){
  const ring=new T.RingGeometry(r,r+.104,256);
  art.add(new T.Mesh(ring,new T.MeshBasicMaterial({color:0xcb9252,opacity,transparent:true,depthWrite:false})));
 }
 const ticks=new T.BufferGeometry();
 ticks.setAttribute('position',new T.Float32BufferAttribute(lines,3));
 art.add(new T.LineSegments(ticks,new T.LineBasicMaterial({color:0xffcc80,opacity:.32,transparent:true,depthWrite:false})));
 art.position.z=-38;
 return art;
}
