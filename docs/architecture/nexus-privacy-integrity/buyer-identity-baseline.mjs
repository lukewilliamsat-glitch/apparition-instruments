// Live-extracted helper functions only; no production identity, secrets or customer records.
import {createHmac} from 'node:crypto';
const validIdentity=x=>typeof x==='string'&&x.length>=1&&x.length<=150&&!/\p{Cc}/u.test(x);
const validLegacy=x=>typeof x==='string'&&x.length>=1&&x.length<=2048&&!/\p{Cc}/u.test(x);
export function legacyBuyerHashes(secret,{userId,username}){
 if(!secret||secret.length<32)return [];
 return [['id',userId],['username',username]].filter(([,value])=>validIdentity(value))
  .map(([kind,value])=>createHmac('sha256',secret).update(kind+'\0'+(kind==='username'?value.toLowerCase():value)).digest('hex'));
}
export function receiverBuyerHashes(secret,{userId,username,eiasToken}){
 return [['id',userId],['username',username],['eias',eiasToken]].filter(([,value])=>value!==undefined)
  .map(([kind,value])=>createHmac('sha256',secret).update(kind+'\0'+(kind==='username'?value.toLowerCase():value)).digest('hex'));
}
export function receiverValidated(buyer){
 const keys={};
 if(validIdentity(buyer?.userId))keys.userId=buyer.userId;
 if(validIdentity(buyer?.username))keys.username=buyer.username;
 if(validLegacy(buyer?.eiasToken))keys.eiasToken=buyer.eiasToken;
 return keys;
}
