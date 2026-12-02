# Entity-Relationship Diagram & Data Model

The application persists structured records across 9 Cloud Firestore collections defined in `/firebase-blueprint.json` and governed by `/firestore.rules`.

## Entity-Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ TRIPS : owns
  USERS ||--o{ SAVED_DESTINATIONS : bookmarks
  USERS ||--o{ REVIEWS : writes
  USERS ||--o{ REPORTS : submits
  USERS ||--o{ BUSINESSES : manages
  ADMINS ||--o{ AUDIT_LOGS : generates
  DESTINATIONS ||--o{ BUSINESSES : hosts
  DESTINATIONS ||--o{ REVIEWS : receives
  DESTINATIONS ||--o{ REPORTS : referenced_by
  BUSINESSES ||--o{ REVIEWS : receives

  USERS {
    string uid PK
    string email
    string displayName
    string accountType "tourist | business"
    string country
    string visitorType "international | domestic"
    string budgetTier "budget | mid-range | luxury"
    number travelersCount
    number tripDurationDays
    string[] interests
    boolean onboardingCompleted
  }

  ADMINS {
    string uid PK
    string email
    string grantedAt
  }

  DESTINATIONS {
    string slug PK
    string name
    string region
    string category
    number lat
    number lng
    number elevationM
    string climate
    string budgetTier
    number minDailyNpr
    number maxDailyNpr
    number recommendedDays
    string[] bestMonths
    string[] tags
    boolean featured
    number entryFeeNprForeign
    string lastVerifiedAt
  }

  BUSINESSES {
    string id PK
    string ownerId FK
    string destinationSlug FK
    string name
    string category
    string region
    string priceRange "budget | mid-range | premium"
    number minPriceNpr
    number maxPriceNpr
    string contactPhone
    string whatsapp
    string bookingUrl
    string verificationStatus "pending | verified | rejected"
    boolean isVerified
    number rating
  }

  TRIPS {
    string id PK
    string ownerId FK
    string title
    string startLocation
    string[] destinationSlugs
    string startDate
    string endDate
    number travelers
    string budgetTier
    string currency
    number estimatedTotalNpr
    json days
    string status "draft | planned | completed"
  }

  SAVED_DESTINATIONS {
    string id PK
    string ownerId FK
    string destinationSlug FK
    string savedAtIso
  }

  REVIEWS {
    string id PK
    string authorId FK
    string targetType "destination | business"
    string targetId
    string businessOwnerId FK
    number rating "1..5"
    string title
    string body
    string moderationStatus "approved | flagged | removed"
    string businessResponse
  }

  REPORTS {
    string id PK
    string reporterId FK
    string category
    string targetSlug FK
    string locationName
    string description
    string status "open | verified | resolved | dismissed"
    string confidence "unverified | community | verified_official"
    string expiresAt
  }

  AUDIT_LOGS {
    string id PK
    string actorUid FK
    string actorEmail
    string action
    string targetType
    string targetId
    string details
    string createdAtIso
  }
```

## Access Control Summary (Enforced in `firestore.rules`)

| Collection | Read Access | Write Access |
|---|---|---|
| `users` | Self or Admin | Self (own profile, cannot escalate admin privileges) or Admin |
| `admins` | Self or Admin | Admin only |
| `destinations` | Public read | Admin only |
| `businesses` | Public read | Authenticated owner (forced `verificationStatus: 'pending'`, `isVerified: false` on create/edit) or Admin (approval/verification) |
| `trips` | Owner or Admin | Owner only (ownership & schema validated) |
| `savedDestinations` | Owner or Admin | Owner only |
| `reviews` | Public read (non-removed) or Author/Admin | Author creates/edits own review; Business owner may update `businessResponse` only; Admin moderates |
| `reports` | Public read | Authenticated user creates (`status: 'open'`, `confidence: 'unverified'`); Admin verifies/resolves/dismisses |
| `auditLogs` | Admin only | Admin create-only (immutable: update & delete denied) |
