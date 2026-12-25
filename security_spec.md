# Security Specification — Campus Tech Firestore Rules

## Data Invariants
1. **Users (`/users/{userId}`)**: A user can only read and modify their own profile (`request.auth.uid == userId`). Self-registration forces `role == 'user'`, `uid == userId`, and `createdAt == request.time`. Users can never escalate `role`, mutate `uid`/`email`/`createdAt`, or read other users' PII.
2. **Admins (`/admins/{adminUid}`)**: Only verified admins (`email_verified == true && email == 'gantalakarthikeya@gmail.com'` or existing `/admins/{uid}` doc) can list, create, or delete admin records. Non-admins can only check their own `/admins/{uid}` doc.
3. **Products (`/products/{productId}`) & Ads (`/ads/{adId}`)**: Publicly readable (`get`/`list`) for storefront browsing. Only verified admins can create, update, or delete.
4. **Settings (`/settings/{settingId}`)**: Readable by signed-in users (for order WhatsApp tracking links) and writable only by verified admins.
5. **Orders (`/orders/{orderId}`)**: Only the owning user or an admin can `get` or `list` an order. On `create`, `userId` must match `request.auth.uid` and `status` must be `'Pending'`. On `update`, non-admins can only transition `'Pending'` -> `'Cancelled'` with `cancellationReason` (3–500 chars), `cancelledBy == 'user'`, `cancelledAt`, and `updatedAt`; admins can update `['status', 'expectedDeliveryDate', 'cancellationReason', 'cancelledBy', 'cancelledAt', 'updatedAt']`. Terminal states (`'Delivered'`, `'Cancelled'`) cannot be altered by non-admins. Only admins can delete orders.
6. **Custom Project Requests (`/customProjects/{requestId}`)**: Public write-only submission dropbox for guests; signed-in owning users (`existing().userId == request.auth.uid`) can `get`, `list` (filtered by `userId == request.auth.uid`), and cancel active (`'New'`, `'Reviewed'`, `'Contacted'`) requests with `cancellationReason` (3–500 chars), `cancelledBy == 'user'`, `cancelledAt`, and `updatedAt`. Only verified admins (`gantalakarthikeya@gmail.com`, `stillsearching.in.db@gmail.com`, or `/admins/{uid}`) can list all, update statuses, or delete requests. On `create`, `status` must be `'New'`, timestamps must equal `request.time`, optional `userId` must match `request.auth.uid`, and strict field bounds apply (`description <= 2500`).
7. **ID & Size Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars). All strings and arrays have explicit size bounds.
8. **Product Reviews (`/reviews/{reviewId}`)**: Publicly readable (`get`/`list`) with zero PII (no email, phone, or address). On `create`, user must be verified, `userId == request.auth.uid`, `verifiedPurchase == true`, `rating` integer 1–5, `title` (1–140 chars), `comment` (1–2000 chars), `photoCount` integer 0–4, referenced `/products/{productId}` must exist, and referenced `/orders/{orderId}` must exist, belong to `request.auth.uid`, and have `status != 'Cancelled'`. On `update`, only owner or admin can modify `['userName', 'rating', 'title', 'comment', 'photoCount', 'updatedAt']`; `productId`, `orderId`, `userId`, `verifiedPurchase`, `date`, and `createdAt` are immutable. Only owner or admin can delete.
9. **Review Photos (`/reviews/{reviewId}/photos/{photoId}`)**: Publicly readable (`get`/`list`). On `create`, user must be verified, `userId == request.auth.uid`, `reviewId` matches parent wildcard, `order` integer 0–3, `dataUrl` matches allowed MIME (`image/jpeg`, `image/png`, `image/webp` base64 or `https://`) and <= 180,000 chars, and `getAfter(/reviews/{reviewId})` confirms ownership and matching `productId`. Immutable on update; only owner or admin can delete.

## Dirty Dozen Adversarial Payloads (all MUST return PERMISSION_DENIED)
1. **Self-Role Escalation**: User creates `/users/{uid}` with `{ role: "admin" }`.
2. **Profile Role Tampering**: User updates `/users/{uid}` changing `role` from `"user"` to `"admin"`.
3. **Cross-User PII Read**: Authenticated User A executes `get /users/{userB}` or `list /users`.
4. **Spoofed Unverified Admin Email**: User with `email: "gantalakarthikeya@gmail.com"` or `"stillsearching.in.db@gmail.com"` and `email_verified: false` tries to create `/products/p1` or list `/customProjects`.
5. **Self-Admin Injection**: Non-admin executes `create /admins/{uid}` for their own UID.
6. **Shadow Field Attack**: User updates `/users/{uid}` adding `{ isVerified: true }` or submits `/customProjects/r1` with `{ approved: true }`.
7. **Unauthorized Product Write**: Regular user calls `create /products/fake` or `update /products/1`.
8. **Order Identity Spoofing**: User A creates `/orders/o1` with `{ userId: userB }`.
9. **Order Status Shortcut on Create**: User A creates `/orders/o2` with `{ status: "Delivered" }`.
10. **Order Terminal State Tampering**: User A updates a `"Delivered"` order to `"Cancelled"`.
11. **Order / Project Inquiry Scraping Query**: User A runs unbounded `list /orders` or `list /customProjects` without filtering `userId == userA`.
12. **Resource / ID Poisoning**: Attacker creates `/orders/{2000-char-id}`, injects a 5000-char image URL, >50 items array, or a 10,000-char project description.
13. **Project Request Identity Spoofing**: Visitor creates `/customProjects/r2` with `{ userId: victimUid }` without matching `request.auth.uid`.
14. **Project Request Status Shortcut**: Visitor creates `/customProjects/r3` with `{ status: "Completed" }`.
15. **Silent Cancellation Bypass**: User A attempts to cancel an order or custom project without providing a valid `cancellationReason` (min 3 chars, max 500 chars) or spoofing `cancelledBy: "admin"`.
16. **Cross-User Project Cancellation**: User A attempts to cancel User B's `/customProjects/{id}`.
17. **Unverified Purchase Review**: User A creates `/reviews/rev-fake` referencing an `orderId` owned by User B, a nonexistent `orderId`, or a `'Cancelled'` order.
18. **Cross-User Review Edit/Delete**: User A attempts to update or delete User B's review or review photo.
19. **Review Rating / Length Poisoning**: User A submits a review with `rating: 9`, `photoCount: 10`, or a 5,000-char `comment`.
20. **Review Photo XSS / Oversize Payload**: User A attaches `data:image/svg+xml;base64,...` or a 500,000-char `dataUrl` to `/reviews/{reviewId}/photos/{photoId}`.
21. **Review PII Injection (Shadow Field)**: User A submits `/reviews/r1` with `{ email: "a@b.com", phone: "9876543210" }`.
