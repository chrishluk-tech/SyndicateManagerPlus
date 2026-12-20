# Security Specification: Syndicate Pro

## 1. Data Invariants
- A `Period` must have a valid name, start date, and end date.
- `memberIds` in a `Period` must not exceed 50 members (scalability guard).
- A `Payment` must reference a valid `memberId` and `periodId`.
- A `Draw` must reference a valid `periodId`.
- Only the master admin (`chrishluk@gmail.com`) can perform write operations.
- All users must be email-verified to access data.

## 2. The "Dirty Dozen" Payloads

1. **Identity Spoofing**: Attempting to create a member as a non-admin.
2. **Identity Spoofing**: Attempting to update a payment amount as a non-admin.
3. **Identity Integrity**: Attempting to set an invalid `memberId` (too long).
4. **State Shortcutting**: Attempting to set `payoutStatus` to 'paid' when it's still 'pending' through an unauthorized field update.
5. **Resource Poisoning**: Injecting 1MB of garbage into the `name` field of a member.
6. **Orphaned Write**: Creating a `Draw` for a non-existent `periodId`.
7. **Privilege Escalation**: Attempting to update the `isAdmin` flag in a user profile (if we had one, but here we check against a hardcoded list).
8. **Shadow Field**: Adding `isVerified: true` to a member document via a write.
9. **Unverified Access**: Reading documents with an unverified email.
10. **ID Poisoning**: Using a document ID with special characters like `/` or `..`.
11. **Massive Array**: Creating a `Period` with 10,000 `memberIds`.
12. **Timestamp Spoofing**: Setting `joinedAt` to a future date manually instead of using server time (though app uses ISO string, we should prefer server time or at least validate).

## 3. Red Team Audit
I will verify these invariants in the `firestore.rules` and run the linter.
