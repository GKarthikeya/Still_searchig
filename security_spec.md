# Security Specification — Campus Tech Firestore Rules

## Data Invariants
1. **Users (`/users/{userId}`)**: A user can only read and modify their own profile (`request.auth.uid == userId`). Self-registration forces `role == 'user'`, `uid == userId`, and `createdAt == request.time`. Users can never escalate `role`, mutate `uid`/`email`/`createdAt`, or read other users' PII.
2. **Admins (`/admins/{adminUid}`)**: Only verified admins (`email_verified == true && email == 'gantalakarthikeya@gmail.com'` or existing `/admins/{uid}` doc) can list, create, or delete admin records. Non-admins can only check their own `/admins/{uid}` doc.
3. **Products (`/products/{productId}`) & Ads (`/ads/{adId}`)**: Publicly readable (`get`/`list`) for storefront browsing. Only verified admins can create, update, or delete.
4. **Settings (`/settings/{settingId}`)**: Readable by signed-in users (for order WhatsApp tracking links) and writable only by verified admins.
5. **Orders (`/orders/{orderId}`)**: Only the owning user or an admin can `get` or `list` an order. On `create`, `userId` must match `request.auth.uid` and `status` must be `'Pending'`. On `update`, non-admins can only transition `'Pending'` -> `'Cancelled'` affecting only `['status', 'updatedAt']`; admins can update `['status', 'expectedDeliveryDate', 'updatedAt']`. Terminal states (`'Delivered'`, `'Cancelled'`) cannot be altered by non-admins. Only admins can delete orders.
6. **Custom Project Requests (`/customProjects/{requestId}`)**: Public write-only submission dropbox so prospective students can share their custom project idea without exposing any student PII. Only verified admins (`gantalakarthikeya@gmail.com`, `stillsearching.in.db@gmail.com`, or `/admins/{uid}`) can `list`, `update`, or `delete` requests (`get` allowed for admin or matching signed-in `userId`). On `create`, `status` must be `'New'`, timestamps must equal `request.time`, optional `userId` must match `request.auth.uid`, and strict field bounds apply (`description <= 2500`).
7. **ID & Size Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars). All strings and arrays have explicit size bounds.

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
11. **Order / Project Inquiry Scraping Query**: User A runs unbounded `list /orders` without filtering `userId == userA`, or any non-admin runs `list /customProjects`.
12. **Resource / ID Poisoning**: Attacker creates `/orders/{2000-char-id}`, injects a 5000-char image URL, >50 items array, or a 10,000-char project description.
13. **Project Request Identity Spoofing**: Visitor creates `/customProjects/r2` with `{ userId: victimUid }` without matching `request.auth.uid`.
14. **Project Request Status Shortcut**: Visitor creates `/customProjects/r3` with `{ status: "Completed" }`.
