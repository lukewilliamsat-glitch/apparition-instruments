// Display geometry only. Never used by the wiring engine or the catalogue.
import * as T from 'three';

const pi=Math.PI;
export function bench(){
 function output(model){
  // The sleeve opens at Z = 0. Orient the real socket towards the camera.
  const g=mount(model),jack=g.children[0];
  jack.rotation.set(Math.PI,0,-.85,'ZXY');
  jack.position.z=15;
  return g;
 }
 function toggle(model){
  const g=mount(model);
  // SV-012's local Z axis runs up the lever. Centre on the mounting axis.
  g.children[0].position.set(-10.015,3.953,-24);
  const pivot=new T.Group();pivot.add(g);g.rotation.z=-1.41;
  return pivot;
 }
 // Millimetre-scale mounts. Clone the object transforms only. The original
 // materials, textures and buffers stay shared, including all four CTS pots.
 function mount(model){
  const g=new T.Group();g.add(model.clone());return g;
 }
 function pot(model){
  const g=mount(model),body=g.children[0];
  body.rotation.x=pi/2;body.position.z=-5.15;
  return g;
 }
 function drop(model,length=9){
  const g=mount(model);
  // Trim only the straight sections, leaving their epoxy exit points fixed.
  for(let n=0;n<2;n++){
   const lead=g.getObjectByName('SV-002_straight_lead_'+n);
   lead.scale.y=length/32.5;
   lead.position.y=-(6.55+length/2)/1000;
  }
  return g;
 }
 return {pot,drop,output,toggle};
}
