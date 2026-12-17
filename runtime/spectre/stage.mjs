import {studio} from './studio.mjs';
import {humbucker} from './hardware.mjs';
import {field,reticle} from './field.mjs';

export async function mount(canvas,gl){
 const pickup=await humbucker();
 const rig=studio(canvas,gl);
 const {scene,camera,renderer,fill,rim}=rig;
 let compiled=true;
 renderer.debug.onShaderError=(gl,p,v,f)=>{compiled=false;console.error(gl.getProgramInfoLog(p),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f))};
 const dial=reticle();dial.scale.setScalar(.89);scene.add(dial,pickup);
 const particles=field(scene,pickup);
 let quality=1;
 function size(w,h,grade){
  const ratio=Math.min(devicePixelRatio||1,grade,1730/w);
  quality=grade < 1 ? .37 : grade < 1.5 ? .64 : 1;
  rig.size(w,h,ratio);
 }
 function render(t,progress,x,y){
  const s=progress*progress*(3-2*progress);
  const breath=Math.sin(t*.53),turn=Math.sin(t*.27);
  pickup.rotation.set(-.685+.074*breath+.62*s,.216+.06*turn-.42*s,.49+.037*Math.sin(t*.45)-.58*s,'ZXY');
  pickup.position.set(-2+s*7,breath*.91-s*12,0);
  dial.rotation.z=.024*t+s*.69;
  dial.position.x=-4-s*9;
  fill.position.set(-1.8+turn*.4+x*1.3,3+y,4);
  rim.position.set(2.1-x,3,-1+1.5*Math.sin(t*.46));
  scene.environmentRotation.y=.18*Math.sin(.4*t)+x*.35+s*.8;
  camera.position.set(x*23-22*s+turn*3,-y*17+18*s,161-57*s+breath*1.6);
  camera.lookAt(-.6+x*2.3,-.5-y*1.2-3*s,0);
  const px=canvas.height*camera.projectionMatrix.elements[5]*.5;
  particles(t,s,px,quality);
  renderer.render(scene,camera);
  if(!compiled||gl.isContextLost())throw Error('Unavailable renderer');
 }
 return {size,render,dispose:rig.dispose};
}
