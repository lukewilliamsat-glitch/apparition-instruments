// Scene units are 10 mm. Dimensions describe representative package geometry.
import * as T from 'three';

export const packages = Object.freeze({
  orangeDrop: {id:'SV-003',size:[1.78,.89,.64],radius:.04,color:0xcd4716},
  resistor: {id:'SV-004',size:[.65,.25,.25],radius:.03,color:0x8e7756},
  film: {id:'SV-005',size:[.9,.58,.31],radius:.03,color:0xa74c22},
  disc: {id:'SV-005',size:[.55,.55,.22],radius:.025,color:0xb27639},
});
export function createBleedBody(style){
  const {size,color}=packages[style];
  const [width,height,depth]=size;
  const material=new T.MeshStandardMaterial({color,roughness:.47});
  let geometry;
  if(style==='resistor'){
    geometry=new T.CylinderGeometry(height/2,height/2,width,24);
    geometry.rotateZ(Math.PI/2);
  }else if(style==='disc'){
    geometry=new T.CylinderGeometry(width/2,width/2,depth,28);
    geometry.rotateX(Math.PI/2);
  }else{
    geometry=new T.SphereGeometry(1,28,18);
    const points=geometry.attributes.position;
    for(let i=0;i<points.count;i++){
      const round=(value,scale)=>Math.sign(value)*Math.abs(value)**.43*scale/2;
      points.setXYZ(i,round(points.getX(i),width),round(points.getY(i),height),round(points.getZ(i),depth));
    }
    geometry.computeVertexNormals();
  }
  return new T.Mesh(geometry,material);
}
