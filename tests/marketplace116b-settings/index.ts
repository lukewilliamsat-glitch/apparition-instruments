import {createHandler} from './handler.mjs';
console.info(JSON.stringify({event:'marketplace116_oauth_readiness',
  ruNameConfigured:Boolean(Deno.env.get('EBAY116_RUNAME')?.trim()),
  expectedSellerConfigured:Boolean(Deno.env.get('EBAY116_SELLER')?.trim()),
  financeSigningConfigured:Boolean(Deno.env.get('EBAY116_SIGNING_PEM')&&Deno.env.get('EBAY116_SIGNING_JWE')&&
    Date.parse(Deno.env.get('EBAY116_SIGNING_EXPIRES_AT')??'')>Date.now())}));
Deno.serve(createHandler((name: string)=>Deno.env.get(name)));
