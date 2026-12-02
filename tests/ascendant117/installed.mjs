import * as T from 'three';
import {layout} from './assembly.mjs';

function roundedOutline(left, right, front, back, radius, path = new T.Shape()) {
  path.moveTo(left+radius,front);
  path.lineTo(right-radius,front);
  path.quadraticCurveTo(right,front,right,front+radius);
  path.lineTo(right,back-radius);
  path.quadraticCurveTo(right,back,right-radius,back);
  path.lineTo(left+radius,back);
  path.quadraticCurveTo(left,back,left,back-radius);
  path.lineTo(left,front+radius);
  path.quadraticCurveTo(left,front,left+radius,front);
  return path;
}

// The cutaway is an illustration around the existing harness. The y axis
// runs from the control cavity toward the outside face and the exposed shafts.
export function createInstalledContext() {
  const root=new T.Group();
  root.name='Illustrative instrument control cavity';
  const bodyShape=roundedOutline(-7.7,7.9,-6.6,6.7,2.4);
  for(const {p:[x,,z]} of layout){
    const bore=new T.Path();
    bore.absarc(x,-z,.51,0,Math.PI*2,true);
    bodyShape.holes.push(bore);
  }
  const cavity=roundedOutline(-5.4,5.45,-4.65,4.35,1.35);
  const rimShape=roundedOutline(-7.7,7.9,-6.6,6.7,2.4);
  const opening=new T.Path(cavity.getPoints(8));
  opening.closePath();
  rimShape.holes.push(opening);
  const mounted=new T.MeshStandardMaterial({color:0x67402c,roughness:.85,side:T.DoubleSide});
  const clear=new T.MeshStandardMaterial({color:0xa2794d,opacity:.20,transparent:true,depthWrite:false,roughness:.8,side:T.DoubleSide});
  function section(shape,depth){
    const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:20}),mounted);
    mesh.rotation.x=-Math.PI/2;
    root.add(mesh);
    return mesh;
  }
  const mountingFace=section(bodyShape,.38);
  const rim=section(rimShape,2.65);
  const innerEdge=new T.LineLoop(new T.BufferGeometry().setFromPoints(cavity.getPoints(10).map(({x,y})=>new T.Vector3(x,0,-y))),
    new T.LineBasicMaterial({color:0xc29a61,transparent:true,opacity:.7}));
  root.add(innerEdge);
  const marker=new T.MeshBasicMaterial({color:0xd9b87d,side:T.DoubleSide,transparent:true,opacity:.84});
  const markers=[];
  for(const [name,x,z] of [['Selector location',-6.35,-4.55],['Output jack location',6.45,4.5]]){
    const dot=new T.Mesh(new T.RingGeometry(name.startsWith('Selector')?.20:.28,.35,32),marker);
    dot.rotation.x=-Math.PI/2;dot.position.set(x,0,z);dot.name=name;root.add(dot);markers.push(dot);
  }
  function setView(view,assetId){
    const wallStart=assetId==='SV-007'?-.70:-1.12;
    mountingFace.position.y=wallStart-.38;
    rim.position.y=wallStart;
    innerEdge.position.y=wallStart+2.66;
    markers.forEach(dot=>{dot.position.y=innerEdge.position.y+.01;});
    rim.material=mountingFace.material=view==='xray'?clear:mounted;
    root.visible=view!=='harness';
  }
  root.visible=false;
  return {root,setView};
}
