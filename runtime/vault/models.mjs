// SPECTRE V geometry. Millimetres in the scene, metres in the portable GLBs.
// Keep the Workshop's shader finishes and avoid loading a second copy of SV-002.
export {humbucker} from '../spectre/hardware.mjs';
import {parallelBleed} from '../immersion/bleed.mjs';
import {bench} from '../immersion/parts.mjs';

export function premiumBleed(capacitor,resistor){
 return parallelBleed(bench().drop(capacitor),resistor);
}
