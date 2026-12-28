# Smart FoodPlan Security Specification (Phase 0)

## 1. Data Invariants
1. Every document across `/users`, `/menus`, `/inventory`, `/dailyLogs`, `/aiForecasts`, and `/chatMessages` belongs to exactly one authenticated, email-verified user (`ownerId == request.auth.uid`).
2. PII (`email`, `phone`, `shopName`, `locationCity`) inside `/users/{userId}` is readable and writable strictly by `userId == request.auth.uid`.
3. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal server `request.time`.
4. All `list` rules explicitly enforce `resource.data.ownerId == request.auth.uid` (never delegating filtering to the client).
5. `ingredients` on `/menus` is bounded (`size() <= 25`); `recommendations` on `/aiForecasts` is bounded (`size() <= 15`).
6. Every document ID validated on single-document ops (`get`, `create`, `update`, `delete`) matches `^[a-zA-Z0-9_\-]+$` and `size() <= 128`.
7. Creating a `/dailyLogs/{logId}` entry verifies the referenced `/menus/{menuId}` exists and is owned by `request.auth.uid`.
8. Numeric boundaries prevent negative stock quantities, negative prices, or nonsensical waste > cooked values (`soldQty + wasteQty <= cookedQty`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read on `/menus/m1` -> `PERMISSION_DENIED`.
2. Authenticated user with `email_verified: false` writing `/users/{uid}` -> `PERMISSION_DENIED`.
3. User A creating `/menus/m1` with `ownerId: userB` (Identity Spoofing) -> `PERMISSION_DENIED`.
4. User A reading User B's `/users/{userB}` PII -> `PERMISSION_DENIED`.
5. Blanket list query on `/inventory` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
6. Shadow update adding `isAdmin: true` or `verified: true` to `/users/{uid}` -> `PERMISSION_DENIED`.
7. Value poisoning: updating `sellingPrice` to a string or negative number `-5` -> `PERMISSION_DENIED`.
8. Resource poisoning: creating `/inventory/` with a 1500-char document ID -> `PERMISSION_DENIED`.
9. Client timestamp tampering: setting `createdAt` to a past timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
10. Mutating immutable `ownerId` or `createdAt` during an update on `/menus/{menuId}` -> `PERMISSION_DENIED`.
11. Unbounded array attack: pushing 26 items into `menus/{menuId}.ingredients` -> `PERMISSION_DENIED`.
12. Orphaned log / cross-tenant menu reference: creating `/dailyLogs/l1` pointing to User B's `menuId` -> `PERMISSION_DENIED`.
