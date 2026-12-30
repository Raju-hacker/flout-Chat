# Flout Security Specification

## Data Invariants
1. `/users/{userId}` holds private account PII (`email`) and may only be read, created, updated, or deleted by the verified owning user (`request.auth.uid == userId && request.auth.token.email_verified == true`). Listing `/users` is denied.
2. `uid`, `email`, and `createdAt` on `/users/{userId}` are immutable after creation; `updatedAt` and `lastLoginAt` must equal `request.time`.
3. `/publicProfiles/{userId}` contains zero PII (`uid`, `displayName`, optional `photoURL`, `updatedAt`) and may only be written by the owning verified user.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `1..128`.
5. No shadow/unknown fields are allowed on create or update (`hasOnly(...)` + `affectedKeys().hasOnly(...)`).

## Dirty Dozen Adversarial Payloads (all must fail with `PERMISSION_DENIED`)
1. Unauthenticated read on `/users/uid123`.
2. Authenticated user `uidA` attempting `get` on `/users/uidB` (PII leak).
3. Authenticated user attempting `list` on `/users` (email scraping).
4. Unverified email user attempting `create` on `/users/uidA`.
5. User `uidA` creating `/users/uidA` with mismatched `uid: "uidB"` (identity spoofing).
6. User `uidA` creating `/users/uidA` with mismatched `email: "victim@example.com"`.
7. User `uidA` creating `/users/uidA` with shadow field `role: "admin"`.
8. User `uidA` creating `/users/uidA` with client-forged `createdAt` != `request.time`.
9. User `uidA` updating `/users/uidA` to change `email` or `createdAt` (immutable field tampering).
10. User `uidA` injecting a 200-char displayName into `/publicProfiles/uidA` (boundary overflow).
11. User `uidA` writing `email` field into `/publicProfiles/uidA` (PII leak into public collection).
12. User `uidA` listing `/publicProfiles` without constraining `uid == request.auth.uid`.
