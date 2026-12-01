import {createBleedBody,packages} from './bleed-model.mjs';
import * as T from 'three';
// Rear view, shafts away. Normalised from the genuine Apparition harness photograph,
// not the former 4 × 3.6 unit rectangular layout. Unit = 10 mm.
export const layout=[{id:'pot0',role:'neck volume',p:[-3.05,0,-2.35],heading:Math.PI/2+.095},{id:'pot1',role:'neck tone',p:[3.80,0,-1.70],heading:-Math.PI/2+.095},{id:'pot2',role:'bridge volume',p:[-3.75,0,2.35],heading:Math.PI/2+.095},{id:'pot3',role:'bridge tone',p:[3.10,0,3.00],heading:-Math.PI/2+.095}];
// Numbering: rear view, lugs facing away -> 1 ground / 2 wiper / 3 input.
// Photo's older illustration calls input 'lug 1'; roles, not mirrored numerals, govern this contract.
const terminals=[[-.587998,.158056,1.76405],[-.00002,.109,1.8372],[.605802,.158056,1.76405]];
export function terminal(pot,lug,geometry){const [x,y,z]=geometry?geometry.anchorsMM['lug'+lug].map(v=>v/10):terminals[lug-1],h=pot.heading;return [pot.p[0]+x*Math.cos(h)+z*Math.sin(h),-y,pot.p[2]+x*Math.sin(h)-z*Math.cos(h)];}
// In the photographed rear-facing inward banks, the volume pickup-input eyelet
// is the outer eyelet towards the lower edge, the centre is the output wiper.
// The opposite outer eyelet returns to case. Tone uses its centre eyelet.

const circuitPotIds=['neckVolume','neckTone','bridgeVolume','bridgeTone'];
function lugNumber(ref){const match=/\.lug([123])$/.exec(ref);if(!match)throw Error('A physical lug anchor is required.');return Number(match[1]);}
function groundLug(topology,id){
 const edge=topology.groundEdges.find(edge=>edge.from===id+'.case'&&edge.to.startsWith(id+'.lug')||edge.to===id+'.case'&&edge.from.startsWith(id+'.lug'));
 if(!edge)throw Error('Missing ground anchor for '+id);
 return lugNumber(edge.from.endsWith('.case')?edge.to:edge.from);
}
function terminalNormal(pot,geometry){const [x,y,z]=geometry?.terminalNormal||[0,.3420201,.9396926],h=pot.heading;return new T.Vector3(x*Math.cos(h)+z*Math.sin(h),-y,x*Math.sin(h)-z*Math.cos(h));}
function casePoint(p,anchor,geometry){if(!geometry)return null;const [x,y,z]=geometry.anchorsMM[anchor].map(v=>v/10),h=p.heading;return [p.p[0]+x*Math.cos(h)+z*Math.sin(h),-y,p.p[2]+x*Math.sin(h)-z*Math.cos(h)];}

export function createAssembly(lib,topology,geometry){const rig=new T.Group(),parts=[],wires=[],anchors=[],objects={};
 const part=(id,obj,end,rotation,lo,hi)=>{obj.traverse(o=>{if(o.isMesh)o.material=o.material.clone();});rig.add(obj);objects[id]=obj;parts.push({id,obj,end:new T.Vector3(...end),start:new T.Vector3(end[0]*1.55,end[1]+3+(parts.length%3),end[2]*1.45),rotation:new T.Euler(...rotation),lo,hi});};
 const wire=(points,r=.04,mat=lib.materials.edge,role='lead')=>{const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'centripetal');const geo=new T.TubeGeometry(curve,144,r,12,false),mesh=new T.Mesh(geo,mat);mesh.castShadow=mesh.receiveShadow=true;rig.add(mesh);wires.push({mesh,curve,count:geo.index.count,role});return mesh;};
 const solder=(p,scale=1,normal=null)=>{const o=lib.solder();o.position.set(...p);if(normal){o.position.addScaledVector(normal,-.025);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),normal);}o.scale.multiplyScalar(scale);o.userData.restScale=o.scale.clone();o.castShadow=o.receiveShadow=true;rig.add(o);anchors.push(o);};
 for(const p of layout){part(p.id,lib.pot(),p.p,[Math.PI,p.heading,0],.2,.4);objects[p.id].userData.role=p.role;
 // Ground end of each track is connected to its own case; other unused tone lug stays open.
 const t=terminal(p,groundLug(topology,circuitPotIds[layout.indexOf(p)]),geometry);
 // Route inward from the actual eyelet to the adjacent case edge in the same radial lane.
 // The case bus occupies a separate lane; this short jumper never traverses the case centre.
 const radial=new T.Vector3(t[0]-p.p[0],0,t[2]-p.p[2]).normalize();
 const radius=geometry?.id==='SV-007'?.79:1.02;
 const ground=[p.p[0]+radial.x*radius,.04,p.p[2]+radial.z*radius];
 const exit=new T.Vector3(...t).addScaledVector(terminalNormal(p,geometry),.09).toArray();
 const approach=[ground[0]+radial.x*.08,.13,ground[2]+radial.z*.08];
 wire([t,exit,approach,ground],.04,lib.materials.edge,'lug-ground');
 solder(t,.65,terminalNormal(p,geometry));solder([ground[0],.002,ground[2]],.72);}

 for(let row=0;row<2;row++){const v=layout[row*2],t=layout[row*2+1],vin=terminal(v,lugNumber(topology.capLeads[row].ends[0].terminal),geometry),tw=terminal(t,lugNumber(topology.capLeads[row].ends[1].terminal),geometry),center=[(vin[0]+tw[0])/2,.98,(vin[2]+tw[2])/2-.22];
 part('cap'+row,lib.capacitor(true),center,[-.60,.20,0],.4,.6);
 const capObject=objects['cap'+row],specimenScale=.94;
 // Scene specimen adjustment only: sealed GLB unchanged. Do not thin the silver leads.
 capObject.traverse(o=>{if(o.name==='SV-002_epoxy_body')o.scale.multiplyScalar(specimenScale);if(o.name.startsWith('SV-002_straight_lead_')){o.position.x*=specimenScale;o.position.y+=.00675*(1-specimenScale);o.userData.straightLead=true;o.visible=false;o.userData.fullScaleY=o.scale.y;o.userData.fullY=o.position.y;}});
 const pose=new T.Matrix4().makeRotationFromEuler(parts.at(-1).rotation);pose.setPosition(...center);const inverse=pose.clone().invert();
 const exits=capObject.userData.exits.map(a=>new T.Vector3(...a).multiplyScalar(specimenScale).applyMatrix4(pose).toArray());
 parts.at(-1).openingRotation=new T.Euler(0,-.35,0);
 capObject.userData.installedPose=pose.toArray();
 for(const [i,end] of [[0,vin],[1,tw]]){const a=exits[i],b=[a[0]+(i? .12:-.12),a[1]-.13,a[2]+.025],c=new T.Vector3(...end).addScaledVector(terminalNormal(i?t:v,geometry),.20).toArray();const points=[a,b,c,end];const lead=wire(points,.04,lib.leadMaterial,'capacitor-lead');const record=wires.at(-1);record.persistent=true;lead.userData.capLead=true;lead.geometry.applyMatrix4(inverse);lead.userData.formedLead=true;lead.userData.leadMorph=true;capObject.add(lead);
 // Woven yellow insulating sleeve follows the same centreline, leaving ends exposed.
 const curve=wires.at(-1).curve;const pts=[.24,.36,.48,.60,.72].map(u=>curve.getPoint(u).toArray());const sleeve=wire(pts,.073,lib.materials.yellow,'sleeve');wires.at(-1).persistent=true;sleeve.geometry.applyMatrix4(inverse);sleeve.userData.formedLead=true;sleeve.material=sleeve.material.clone();sleeve.material.transparent=true;sleeve.userData.sleeve=true;capObject.add(sleeve);
 const localExit=new T.Vector3(...a).applyMatrix4(inverse),straightCurve=new T.LineCurve3(localExit,localExit.clone().add(new T.Vector3(0,-3.21,0)));
 for(const [mesh,lo,hi] of [[lead,0,1],[sleeve,.24,.72]]){const curve=new T.CatmullRomCurve3([0,.25,.5,.75,1].map(u=>straightCurve.getPoint(lo+(hi-lo)*u)));const g=new T.TubeGeometry(curve,144,mesh===lead?.04:.073,12,false);mesh.userData.startPositions=g.attributes.position.array.slice();mesh.userData.endPositions=mesh.geometry.attributes.position.array.slice();mesh.userData.startNormals=g.attributes.normal.array.slice();mesh.userData.endNormals=mesh.geometry.attributes.normal.array.slice();g.dispose();}
 solder(end,.72,terminalNormal(i?t:v,geometry));}
 }
 // Continuous U-shaped common ground on the outside of the harness, as photographed.
 // Three spans connect all four cases; no invented signal-return paths through a capacitor.
 const grounds=layout.map((p,i)=>casePoint(p,'case',geometry)||[p.p[0]+(i===2?-.22:i===3?.22:0),.065,p.p[2]+(i>=2?.82:-.78)]);
 const solderedCases=new Set();
 const spans=topology.groundEdges.filter(edge=>edge.from.endsWith('.case')&&edge.to.endsWith('.case')).map(edge=>{
  let ai=circuitPotIds.indexOf(edge.from.split('.')[0]),bi=circuitPotIds.indexOf(edge.to.split('.')[0]);
  if(ai===2&&bi===3)[ai,bi]=[bi,ai];
  return [ai,bi,ai===0?-1:1];
 });
 for(const [ai,bi,bend] of spans){const a=grounds[ai],b=grounds[bi];const across=ai===0||ai===3;const direction=Math.sign(b[0]-a[0]);const outside=Math.max(layout[2].p[2],layout[3].p[2])+1.55;
 const pts=ai===3?[a,[a[0]-.25,.12,outside-.25],[(a[0]+b[0])/2,.16,outside],[b[0]+.35,.12,outside-.25],b]:across?[a,[a[0]+direction*.35,.19,a[2]+bend*.5],[(a[0]+b[0])/2,.23,(a[2]+b[2])/2+bend*.6],[b[0]-direction*.35,.18,b[2]+bend*.45],b]:[a,[a[0]+1.40,.16,a[2]+.6],[b[0]+1.40,.18,b[2]-.2],b];
 const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),false,'centripetal');wire([0,.02,.05,.1,.2,.4,.6,.8,.9,.95,.98,1].map(u=>path.getPoint(u).toArray()),.036,lib.materials.edge,'ground-conductor');wire([.045,.12,.24,.4,.6,.76,.88,.955].map(u=>path.getPoint(u).toArray()),.09,lib.materials.cloth,'ground-cloth');for(const i of [ai,bi])if(!solderedCases.has(i)){solderedCases.add(i);const g=grounds[i];solder([g[0],.002,g[2]]);}}
 for(const bleed of topology.bleeds||[]){
  const pot=layout[bleed.channel==='neck'?0:2];
  const ends=bleed.lugs.map(lug=>new T.Vector3(...terminal(pot,lug,geometry)));
  const midpoint=ends[0].clone().lerp(ends[1],.5);
  const forward=terminalNormal(pot,geometry).setY(0).normalize();
  const across=ends[1].clone().sub(ends[0]).setY(0).normalize();
  const capacitor=createBleedBody(bleed.style);
  capacitor.name=bleed.cap;
  const center=midpoint.clone().addScaledVector(forward,.55);center.y=.64;
  capacitor.position.copy(center);capacitor.rotation.y=-Math.atan2(across.z,across.x);
  rig.add(capacitor);
  const nodes=ends.map((end,index)=>{
    const side=index?1:-1;
    const exit=center.clone().addScaledVector(across,side*packages[bleed.style].size[0]*.26);
    exit.y-=packages[bleed.style].size[1]*.38;
    const junction=exit.clone();junction.y=.27;
    const lead=wire([exit.toArray(),junction.toArray(),end.clone().lerp(junction,.3).toArray(),end.toArray()],packages[bleed.style].radius,lib.materials.edge,'bleed-capacitor');
    lead.name=bleed.cap+'.'+(index?'b':'a');
    solder(end.toArray(),.55,terminalNormal(pot,geometry));
    return junction;
  });
  if(bleed.parallel){
    const resistor=createBleedBody('resistor');
    resistor.name=bleed.resistor;
    const pos=center.clone().addScaledVector(forward,.46);pos.y=.34;
    resistor.position.copy(pos);resistor.rotation.y=capacitor.rotation.y;rig.add(resistor);
    for(const [index,junction] of nodes.entries()){
      const exit=pos.clone().addScaledVector(across,(index?1:-1)*packages.resistor.size[0]/2);
      const elbow=exit.clone().addScaledVector(across,(index?1:-1)*.10);
      const lead=wire([exit.toArray(),elbow.toArray(),junction.toArray()],packages.resistor.radius,lib.materials.edge,'bleed-resistor');
      lead.name=bleed.resistor+'.'+(index?'b':'a');
      solder(junction.toArray(),.30);
    }
  }
 }
 return {rig,parts,wires,anchors,objects,connections:topology,geometryId:geometry?.id||'SV-001'};}
