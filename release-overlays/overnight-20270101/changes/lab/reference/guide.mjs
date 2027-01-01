
import {pickupConventions,resolveConvention} from '../../wiring-generator/colours.mjs';
import {faults,findings} from '../lessons.mjs';
export const collection=[
 ['Volume potentiometer','Pots','pot','The outside lugs span the resistive track. The wiper selects a fraction of the signal. A lower track value places a heavier load on a passive pickup.','Read the loose pot across its outside lugs, then plot the wiper reading as it turns. Confirm thread length and knob spline before ordering.','audio-vs-linear-taper-pots','/lab/taper/','Trace a taper'],
 ['Tone control','Pots','pot','A variable resistance and capacitor form a frequency-dependent path to the return. The position of that branch changes how volume and tone interact.','Identify the active lug and wiper from the drawing. Trace where the branch meets the volume control.','how-a-guitar-tone-control-works','/lab/reference/#wiring','Compare layouts'],
 ['Film capacitor','Capacitors','cap','0.022 µF, 22 nF and 22,000 pF describe the same capacitance. The three-digit marking 223 means 22 followed by three zeros in pF.','Compare measured values at the same tone setting. Confirm the exact series, body dimensions, tolerance and lead spacing.','022-vs-047-tone-capacitors','/lab/response/','Try a value'],
 ['Treble bleed','Networks','bleed','A small capacitor across the volume input and wiper passes more high-frequency signal as the control comes down. A parallel resistor also changes the taper.','Compare capacitor-only and parallel networks at the same reduced volume. At full volume both ends of the bypass meet.','capacitors-treble-bleeds','/lab/signal/','Compare networks'],
 ['Passive pickup','Pickups','path','The coil behaves as a source with resistance, inductance and capacitance. A DC reading alone cannot rank the output of two different designs.','Identify the conductor functions and compare the same switch position. Separate manufacturer values from model assumptions.','pickup-dc-resistance-output','/lab/reference/#specs','Find a profile'],
 ['Four-conductor humbucker','Pickups','path','The two coils have separate leads. Series, parallel and split modes change the connection between them. The bare shield is a separate function.','Confirm the actual model and year. Insulate a joined series pair. Verify switching with the exact diagram before changing a connection.','coil-splitting-explained','/lab/reference/#colours','Translate colours'],
 ['Output jack','Connections','path','A mono plug has tip and sleeve connections. A switched or stereo socket may also switch a battery, so the same lug pattern cannot be assumed.','With the guitar disconnected, identify the tip and sleeve on a loose plug. Compare the jack with its contact drawing.','output-jack-faults','/lab/reference/#diagnose','Trace a fault'],
 ['Selector switch','Connections','path','A selector routes one or more pickup signals towards the controls. Blade switches may have multiple electrically separate poles.','Draw a grid of switch positions and trace each common terminal on the disconnected switch. Mark unused contacts separately.','guitar-three-way-toggle-switch-wiring','/wiring-generator/','Open wiring generator'],
 ['Cable capacitance','Loading','cap','The total capacitance before the first buffer interacts with the inductance of the pickup. More capacitance usually moves the loaded resonance down.','Add the leads in the passive path, using each cable’s pF per metre. Compare the same pickup and controls with a shorter lead.','cable-capacitance','/lab/response/','Calculate loading'],
 ['Ground return','Connections','path','The return path completes the circuit. A broken contact can mimic a bad pickup. A shield has a different job from a signal conductor.','For a disconnected passive instrument, compare the sleeve and the documented return points. Leave powered equipment closed.','guitar-grounding-common-problems','/lab/audio/','Measure noise']
];
export const sources=[
 ['CTS · 450G','Guitar pot','Match the order code to taper, resistance, shaft trim and bushing. A series name alone cannot establish mechanical fit.','https://www.ctscorp.com/Files/DataSheets/Potentiometers/Potentiometer-450G-datasheet.pdf'],
 ['CDE · 225P','Polyester film / foil','Look up the full code, voltage, lead spacing and body size. Compare the measured capacitance separately.','https://www.cde.com/resources/catalogs/225p.pdf'],
 ['CDE · 715P','Polypropylene film / foil','Check the exact drawing for the value and voltage on your part. Allow for the leads as well as the body.','https://www.cde.com/resources/catalogs/715p.pdf'],
 ['PRS · SE Custom 24','Control diagram','Match the year, pickup positions and selector. The neck and bridge lead functions can differ.','https://support.prsguitars.com/hc/en-us/articles/26568291016475-SE-Custom-24-incl-Floyd-SE-Standard-24-Wiring-Diagram'],
 ['DiMarzio · four conductor','Series connection','Check the paired leads and keep the bare shield identified.','https://www.dimarzio.com/node/1751'],
 ['Tonerider · colour codes','Coil functions','Read the functions for your exact model before converting a wiring diagram.','https://tonerider.com/pages/pickup-wiring-colour-codes'],
 ['Warman · standard code','Four-wire humbuckers','Use only where the maker specifies the standard four-wire code.','https://www.warmanguitars.co.uk/2020/05/11/basic-guide-to-warman-wire-colours-on-4-wire-humbuckers/']
];
export const leads=Object.fromEntries(Object.entries(pickupConventions).map(([id,r])=>[id,r.label]));
export function translate(from,to){
 if(![from,to].every(k=>Object.hasOwn(pickupConventions,k)))throw Error('Choose listed conventions.');
 const [a,b]=[from,to].map(k=>resolveConvention(k));
 if(!a.verified||!b.verified)return null;
 return Object.entries({hot:'Signal out',linkA:'Series link 1',linkB:'Series link 2',ground:'Signal return',shield:'Shield'}).map(([key,name])=>[name,a.wires[key],b.wires[key]])
}
export const routes={
 silence:'No output',noise:'Noise or hum',balance:'Uneven level',dull:'Treble loss',
 intermittent:'Intermittent signal',thin:'Thin middle position',sweep:'Tone problem'
};
const extra={
 intermittent:['Intermittent','Does it happen only when moving the guitar cable or plug?','jack','volume'],
 thin:['Middle position','Do both pickups sound full when selected separately?','phase','switch'],
 sweep:['Tone control','Does turning the tone knob have no effect at any position?','openTone','dull']
};
const outcomes={
 phase:['Check relative phase','Record each pickup and the combination with identical settings. A hollow combined sound may indicate cancellation. Verify pickup polarity and lead functions against the exact drawings. Keep the shield separate.'],
 openTone:['Trace the tone branch','With the passive instrument disconnected, identify the branch, capacitor and return. Verify the control sweep and the joints before changing values.']
};
export function recognise(start,answers){
 if(!Object.hasOwn(routes,start)||!Array.isArray(answers)||answers.length>8)throw Error('Select a symptom.');
 const path=[],tree={...faults,...extra};
 let id=start;
 for(const a of answers){
  if(!tree[id]||typeof a!=='boolean')throw Error('Invalid diagnostic route.');
  path.push([tree[id][1],a?'Yes':'No']);id=tree[id][a?2:3]
 }
 return {path,id,question:tree[id],result:outcomes[id]||findings[id]}
}
export const follow={
 height:['/lab/audio/','Compare takes'],phase:['/lab/reference/#colours','Check leads'],
 loading:['/lab/response/','Model the cable'],bleed:['/lab/response/','Compare circuits'],
 track:['/lab/taper/','Check a pot'],interference:['/lab/audio/','Inspect hum'],
 pickup:['/lab/response/','Compare coil modes'],tone:['/lab/reference/#wiring','Trace the tone path'],
 openTone:['/lab/reference/#wiring','Trace the tone path'],socket:['/luthier-hub/output-jack-faults/','Read about output jacks']
};
