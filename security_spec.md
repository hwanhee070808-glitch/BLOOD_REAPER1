# BLOOD REAPER — Firestore Security Specification

## Collections
- `/users/{userId}`: Private player save document. Each user owns strictly one document keyed by their Firebase Auth `uid`.

## Access Control Matrix
| Path | get | list | create | update | delete |
| --- | --- | --- | --- | --- | --- |
| `/users/{userId}` | Owner only (`auth.uid == userId`) | Denied | Owner only + schema valid + `ownerId == auth.uid` + `createdAt == request.time` | Owner only + schema valid + `ownerId` immutable + `createdAt` immutable + `updatedAt == request.time` | Owner only |
| `/{document=**}` | Denied | Denied | Denied | Denied | Denied |

## Invariants & Bounds
1. Strict PII & save isolation: no user can read, list, create, update, or delete another user's save document.
2. Unauthenticated clients (including guests) never access Firestore; guest progress stays in browser `localStorage`.
3. Every string, numeric, list, and map field is bounded in size/range on both `create` and `update`:
   - `displayName` <= 60 chars
   - `souls` in `[0, 99999999]`
   - `bestLevel` / `accountLevel` in `[1, 999]`
   - `highestStage` in `[1, 3]`
   - `ownedCostumes` is a list of `<= 10` items
   - `equippedCostume` is one of the 6 valid costume IDs
   - `inventory` is a list of `<= 60` items
   - `transactions` is a list of `<= 40` items
4. `ownerId` and `createdAt` are immutable once written.
5. `schemaVersion` must equal `1`.
6. Note: Because newly registered Email/Password users start with `emailVerified == false`, `/users/{userId}` allows writes for authenticated owners (`request.auth.uid == userId`) so new accounts can immediately save progress. Harden further (e.g. App Check, email verification gating, or server-side Cloud Functions for economy validation) before wide public launch.
