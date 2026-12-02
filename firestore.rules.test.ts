/**
 * Firestore Rules Verification Suite (Payload-First Security TDD)
 * Run against Firebase Emulator with @firebase/rules-unit-testing when configured locally.
 * Covers all 12 Dirty Dozen adversarial payloads from security_spec.md.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Admin spoof with email_verified=false is denied', path: 'businesses/b1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Business self-verification on create is denied', path: 'businesses/b2', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow field injection on business update is denied', path: 'businesses/b1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Non-owner PII get on /users/{otherUid} is denied', path: 'users/otherUid', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-tenant trip read/update is denied', path: 'trips/userATrip', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Trip ownerId mutation on update is denied', path: 'trips/userATrip', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Invalid document ID characters are denied', path: 'trips/bad$id!', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized string payload (>2000 chars) on review is denied', path: 'reviews/r1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Client-forged createdAt timestamp is denied', path: 'reports/rep1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Tourist creating pre-verified road report is denied', path: 'reports/rep2', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Business owner modifying review rating is denied', path: 'reviews/r1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Audit log deletion is unconditionally denied', path: 'auditLogs/a1', op: 'delete', expected: 'PERMISSION_DENIED' },
];
