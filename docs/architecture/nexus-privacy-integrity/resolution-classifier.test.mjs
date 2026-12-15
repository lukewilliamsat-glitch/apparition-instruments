import assert from 'node:assert/strict';
import {classifyPrivacyEvidence} from './resolution-classifier.mjs';
const cases = [
  [
    "complete synthetic evidence",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "no-local-data-review"
  ],
  [
    "missing input",
    null,
    "hold"
  ],
  [
    "unsigned",
    {
      "signedIntakeVerified": false,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "negative count",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": -1,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "unknown count",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": null,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "recorded match",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 1,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "matched-review"
  ],
  [
    "late match",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 1,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "matched-review"
  ],
  [
    "conflicting evidence",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": true,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "explicit test",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": true,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "provider-test-review"
  ],
  [
    "test with match",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 1,
      "conflictingEvidence": false,
      "verifiedProviderTest": true,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "matched-review"
  ],
  [
    "unverified test status",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "legal hold",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": true,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "unverified seller",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": false,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "ambiguous username namespace",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": false,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "unknown salt",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": false,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "historical gap",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "incomplete",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "archive gap",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "unknown",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "email gap",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "unknown",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "backup gap",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "unknown"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "stale revision",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r2",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "concurrent import",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": false,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "reimport risk",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": false,
      "dispositionPolicyApproved": true
    },
    "hold"
  ],
  [
    "unapproved policy",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0,
      "conflictingEvidence": false,
      "verifiedProviderTest": false,
      "legalRetentionHold": false,
      "sellerScopeVerified": true,
      "typedIdentityComparable": true,
      "saltContinuityVerified": true,
      "coverage": {
        "orders": "verified",
        "archivedOrders": "verified",
        "contacts": "verified",
        "fulfilment": "verified",
        "emails": "verified",
        "imports": "verified",
        "otherStores": "verified",
        "backupRestore": "verified"
      },
      "snapshotRevision": "r1",
      "currentRevision": "r1",
      "concurrentWriteProtectionVerified": true,
      "reimportProtectionVerified": true,
      "dispositionPolicyApproved": false
    },
    "hold"
  ],
  [
    "all missing except counts",
    {
      "signedIntakeVerified": true,
      "recordedMatches": 0,
      "currentMatches": 0
    },
    "hold"
  ]
];
for (const [label,input,want] of cases) {
 const actual=classifyPrivacyEvidence(input);
 assert.equal(actual.classification,want,label);
 assert.equal(actual.mayClose,false,label);
 assert.equal(actual.mayActivate,false,label);
}
console.log(`${cases.length} synthetic classification cases passed`);
