// REVIEW ONLY: pure recommendation classifier; never authorises closure or commercial activation.
// Input must be assembled by a trusted, separately verified server adapter. Caller claims are not evidence.
export function classifyPrivacyEvidence(e) {
  const result=(classification,reason)=>({classification,reason,mayClose:false,mayActivate:false});
  if(!e||typeof e!=="object"||Array.isArray(e))return result("hold","malformed-evidence");
  if(e.signedIntakeVerified!==true)return result("hold","intake-unverified");
  if(!Number.isSafeInteger(e.recordedMatches)||e.recordedMatches<0||!Number.isSafeInteger(e.currentMatches)||e.currentMatches<0)return result("hold","match-count-unverified");
  if(e.recordedMatches>0||e.currentMatches>0)return result("matched-review","local-match");
  if(e.conflictingEvidence!==false)return result("hold","conflict-unresolved");
  if(e.verifiedProviderTest===true)return result("provider-test-review","explicit-test-evidence");
  if(e.verifiedProviderTest!==false)return result("hold","test-status-unverified");
  if(e.legalRetentionHold!==false)return result("hold","retention-unresolved");
  if(e.sellerScopeVerified!==true||e.typedIdentityComparable!==true||e.saltContinuityVerified!==true)return result("hold","identity-coverage-unverified");
  const stores=["orders","archivedOrders","contacts","fulfilment","emails","imports","otherStores","backupRestore"];
  if(!e.coverage||stores.some(s=>e.coverage[s]!=="verified"))return result("hold","store-coverage-incomplete");
  if(typeof e.snapshotRevision!=="string"||!e.snapshotRevision||e.snapshotRevision!==e.currentRevision)return result("hold","snapshot-stale");
  if(e.concurrentWriteProtectionVerified!==true||e.reimportProtectionVerified!==true)return result("hold","replay-or-concurrency-unverified");
  if(e.dispositionPolicyApproved!==true)return result("hold","disposition-policy-unapproved");
  return result("no-local-data-review","complete-evidence-requires-authorised-disposition");
}
