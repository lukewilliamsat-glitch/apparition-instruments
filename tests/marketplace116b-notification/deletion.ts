import {deletionHandler} from './deletion.mjs';

Deno.serve(deletionHandler(name=>Deno.env.get(name)));
