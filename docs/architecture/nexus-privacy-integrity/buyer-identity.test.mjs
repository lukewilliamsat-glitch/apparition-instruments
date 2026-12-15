import assert from 'node:assert/strict';
import {buyerHashes} from './buyer-identity-candidate.mjs';
import {legacyBuyerHashes,receiverBuyerHashes,receiverValidated} from './buyer-identity-baseline.mjs';
const salt='fixture_salt_not_a_real_secret_000001';
const valid=[
 {},{username:'ExampleBuyer'},{userId:'ExampleID'},{userId:'ExampleID',username:'ExampleBuyer'},
 {userId:'ImmutableExample',username:'ImmutableExample'},{eiasToken:'SyntheticLegacyToken+/='},
 {username:'exampleBuyer',userId:'ExampleID',eiasToken:'SyntheticLegacyToken+/='},
 {username:'a'.repeat(150),userId:'b'.repeat(150),eiasToken:'c'.repeat(2048)},
 {username:'a'.repeat(151),userId:'bad\ncontrol',eiasToken:'b'.repeat(2049)},
 {username:'validName',userId:'',eiasToken:'bad\u0000token'},
 {username:123,userId:false,eiasToken:[]},
 {name:'not an identity',email:'fake@example.invalid',id:'not a typed ID'}
];
for(const buyer of valid){
 const keys=buyerHashes(salt,buyer);
 assert.deepEqual(keys,receiverBuyerHashes(salt,receiverValidated(buyer)));
 assert.deepEqual(keys.slice(0,legacyBuyerHashes(salt,buyer).length),legacyBuyerHashes(salt,buyer));
 assert(keys.every(k=>/^[a-f0-9]{64}$/.test(k)));
}
assert.deepEqual(buyerHashes(salt,{username:'EXAMPLE'}),buyerHashes(salt,{username:'example'}));
assert.notDeepEqual(buyerHashes(salt,{userId:'EXAMPLE'}),buyerHashes(salt,{userId:'example'}));
assert.notDeepEqual(buyerHashes(salt,{username:'example'}),buyerHashes(salt,{userId:'example'}));
assert.equal(buyerHashes(salt,{username:'MaybeImmutable'}).length,1);
assert.deepEqual(buyerHashes('short',{username:'Example'}),[]);
assert.deepEqual(buyerHashes('!'.repeat(40),{username:'Example'}),[]);
assert.deepEqual(buyerHashes(salt,null),[]);
assert.deepEqual(buyerHashes(salt,[]),[]);
assert.notDeepEqual(buyerHashes(salt,{userId:'Example'}),buyerHashes('another_fixture_salt_not_a_secret_0001',{userId:'Example'}));
console.log('Buyer identity parity: 12 payload fixtures + 9 namespace, salt and shape checks passed');
