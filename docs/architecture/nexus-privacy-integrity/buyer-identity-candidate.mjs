// Review-only replacement for buyerHashes in Marketplace and jobs deletion.mjs.
// Existing id/username namespace and byte encoding preserved. Never infer ID namespace
// from username, name, address, or a guessed provider payload. EIAS only if explicit.
import {createHmac} from 'node:crypto';
const validIdentity=x=>typeof x==='string'&&x.length>=1&&x.length<=150&&!/\p{Cc}/u.test(x);
const validLegacy=x=>typeof x==='string'&&x.length>=1&&x.length<=2048&&!/\p{Cc}/u.test(x);
export function buyerHashes(secret,buyer){
 if(typeof secret!=='string'||!/^[-\w]{32,128}$/.test(secret)||!buyer||typeof buyer!=='object'||Array.isArray(buyer))return [];
 const {userId,username,eiasToken}=buyer;
 return [['id',userId,validIdentity],['username',username,validIdentity],['eias',eiasToken,validLegacy]]
  .filter(([,value,valid])=>valid(value))
  .map(([kind,value])=>createHmac('sha256',secret).update(kind+'\0'+(kind==='username'?value.toLowerCase():value)).digest('hex'));
}
