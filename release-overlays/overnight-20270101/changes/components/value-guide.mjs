import {mountValueGuide as original,electricalValue,modelURL} from '../visual/velocity/catalogue-67/guide.mjs?nf=71c1';
export * from '../visual/velocity/catalogue-67/guide.mjs?nf=71c1';
export function mountValueGuide(args){
 const guide=original(args);
 // Comparison is independent of browsing, filtering and purchase controls.
 // It receives the existing catalogue once, without a second price request.
 if(args.tools?.isConnected&&args.rows?.length>1){
  import('./compare.mjs?v=252').then(m=>{
   if(args.tools.isConnected)m.mountComparison(args,electricalValue,modelURL);
  }).catch(()=>{});
 }
 return guide;
}
