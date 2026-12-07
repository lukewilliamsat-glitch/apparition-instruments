import {deletionHandler,endpoint} from './deletion.mjs';
import {withRuntimeDiagnostics} from './runtime-diagnostic.mjs';

const get=(name:string)=>Deno.env.get(name);
Deno.serve(withRuntimeDiagnostics(deletionHandler(get),{get,endpoint}));
