import {Vector3} from 'three';

// Room for the lead to clear the neighbouring wiper and the folded casing rim.
// Work in the actual terminal's radial plane, so the rotated tone pots cannot
// inherit a left-hand pot's world-space offsets.
export function toneCaseReturn(pot,terminal) {
  const eyelet=new Vector3(...terminal);
  const casingCenter=new Vector3(...pot.p);
  const out=eyelet.clone().sub(casingCenter).setY(0).normalize();
  const joint=casingCenter.clone().addScaledVector(out,.86).setY(.002);
  const lift=eyelet.clone().addScaledVector(out,-.03).setY(.26);
  const elbow=casingCenter.clone().addScaledVector(out,1.22).setY(.30);
  const end=joint.clone().setY(.035);
  return {points:[eyelet,lift,elbow,end].map(v=>v.toArray()),joint:joint.toArray()};
}
