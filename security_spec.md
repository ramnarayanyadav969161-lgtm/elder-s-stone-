# Security Specification — Alder & Stone Realty

## 1. Data Invariants
1. **Verified Admin Gate**: Only a Google-authenticated user with verified email `ramnarayanyadav969161@gmail.com` (`email_verified == true`) or a trusted `/admins/{uid}` record may create, update, or delete `/properties/{propertyId}`, or read, update, or delete `/inquiries/{inquiryId}`.
2. **PII Isolation**: `/inquiries/{inquiryId}` stores customer names, emails, phones, and notes. Public visitors can only `create` new inquiries with `status == 'pending'` and `adminNotes == ''`. Neither unauthenticated users nor non-admin signed-in users may `get`, `list`, `update`, or `delete` inquiries.
3. **Strict Property Schema**: Every property create/update passes `isValidProperty()` verifying exact key sets, types, bounds (price, beds, baths, sqft, yearBuilt, hoaMonthly), bounded `images` (`<= 10`) and `highlights` (`<= 12`) arrays, and server timestamps.
4. **Immutable Creation Timestamps**: `createdAt` must equal `request.time` on `create` and must remain unchanged (`incoming().createdAt == existing().createdAt`) on `update`.
5. **No Client Role Escalation**: `/admins/{adminId}` is strictly read-only for own record (`allow write: if false`).

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated `create` on `/properties/fake-1` -> DENIED
2. Non-admin signed-in user `create` on `/properties/fake-2` -> DENIED
3. Spoofed admin email with `email_verified: false` `delete` on `/properties/p1` -> DENIED
4. Admin `create` on `/properties/p2` with shadow field `isVerified: true` -> DENIED
5. Admin `create` on `/properties/p3` with negative price `-50000` -> DENIED
6. Admin `create` on `/properties/p4` with invalid area `'Mars'` -> DENIED
7. Admin `create` on `/properties/p5` with oversized `images` array (15 items) -> DENIED
8. Admin `create` with invalid document ID containing spaces/symbols (`'bad id!'`) -> DENIED
9. Public visitor `create` on `/inquiries/inq-1` pre-setting `status: 'confirmed'` -> DENIED
10. Public visitor `create` on `/inquiries/inq-2` pre-setting `adminNotes: 'approved'` -> DENIED
11. Non-admin signed-in user `list` or `get` on `/inquiries` -> DENIED
12. Any user `create` or `update` on `/admins/{uid}` -> DENIED
