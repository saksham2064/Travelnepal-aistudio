# Firestore Security Specification — Nepal AI Travel Companion

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every path not explicitly allowed is denied (`match /{document=**} { allow read, write: if false; }`).
2. **PII Isolation**: `/users/{userId}` contains private email and profile details; only the owning user (`request.auth.uid == userId`) or a verified Admin may read or mutate it.
3. **No Self-Privilege Escalation**: Users may only create `/users/{userId}` with `accountType` in `['tourist', 'business']`. Admin privileges come strictly from a verified bootstrapped admin email (`email_verified == true`) or an existing `/admins/{uid}` marker.
4. **Business Verification Integrity**: Business owners may create `/businesses/{businessId}` ONLY with `verificationStatus == 'pending'` and `isVerified == false`, and may NEVER modify `verificationStatus` or `isVerified` on update; only verified Admins can approve or reject listings.
5. **Trip & Bookmark Ownership**: `/trips/{tripId}` and `/savedDestinations/{savedId}` are readable and writable exclusively by their `ownerId` / `userId` (or Admin); `ownerId` and `createdAt` are immutable after creation.
6. **Review & Response Separation**: Authors can edit/delete only their own reviews without altering `moderationStatus` or `businessResponse`. Business owners may only update `businessResponse` and `updatedAt` on reviews targeting their own business.
7. **Report Verification Gate**: Tourists can submit reports ONLY with `status == 'open'` and `confidence == 'unverified'`. Only verified Admins can mark a report `verified`, `resolved`, or `dismissed`.
8. **Immutable Audit Logs**: `/auditLogs/{logId}` can only be read and created by verified Admins; updates and deletes are unconditionally blocked.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Admin Spoof via Unverified Email**: Authenticated token has `email: "sakshampaudel58@gmail.com"` with `email_verified: false` attempting to approve a business -> `PERMISSION_DENIED`.
2. **Self-Approved Business Creation**: Business owner creates `/businesses/b1` with `isVerified: true, verificationStatus: "verified"` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Business Update**: Business owner updates `/businesses/b1` adding ghost key `isFeaturedPaid: true` or toggling `isVerified: true` -> `PERMISSION_DENIED`.
4. **PII Blanket Read**: User B attempts `get(/users/userA)` or `list(/users)` -> `PERMISSION_DENIED`.
5. **Cross-Tenant Trip Hijack**: User B attempts to read or update `/trips/tripA` owned by User A -> `PERMISSION_DENIED`.
6. **Trip Owner Reassignment**: User A attempts to update `/trips/tripA` changing `ownerId` to `userB` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Attacker creates `/trips/` with a 200-char ID or invalid characters `../../admin` -> `PERMISSION_DENIED`.
8. **Denial-of-Wallet Oversized String**: Attacker submits a 20KB string in `review.body` or 50 interests in `user.interests` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Attacker creates `/reports/r1` with backdated `createdAt` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
10. **Fake Verified Road Report**: Tourist submits `/reports/r2` with `status: "verified", confidence: "verified_official"` -> `PERMISSION_DENIED`.
11. **Review Author Tampering by Business**: Business owner attempts to modify `rating: 5` on a tourist's review while replying -> `PERMISSION_DENIED`.
12. **Audit Log Deletion**: Even an Admin attempts to update or delete `/auditLogs/log1` -> `PERMISSION_DENIED`.
