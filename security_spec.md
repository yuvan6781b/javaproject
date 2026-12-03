# Firestore Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A complaint document cannot be created without a verified Google account (`request.auth.token.email_verified == true`) and `studentUid == request.auth.uid`.
2. Document `id` must match the `{complaintId}` path parameter and satisfy `^[a-zA-Z0-9_\-]+$` with length `1..64`.
3. `status` on creation must start at `'Open'`; only faculty/admin (`yuvanshankar6781@gmail.com`) can change `status` (`Open`, `In Review`, `Resolved`), `facultyRemarks`, or `assignedTo`.
4. Students may read only their own complaints (`resource.data.studentUid == request.auth.uid`); faculty/admin may list and inspect all complaints.
5. `createdAt` and `studentUid` are immutable after creation; `updatedAt` must equal `request.time`.
6. Once `status == 'Resolved'`, students cannot edit or delete the complaint (only faculty/admin can override).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated create**: `auth = null`, valid Complaint JSON.
2. **Unverified email create**: `auth.token.email_verified = false`, valid Complaint JSON.
3. **UID spoofing on create**: `studentUid = "other-user-uid"` != `request.auth.uid`.
4. **Status shortcutting on create**: Student creates complaint with `status = "Resolved"`.
5. **Shadow field injection on create**: Student includes ghost key `isAdminApproved: true`.
6. **Oversized message / DoW payload**: `message` length > 1500 characters.
7. **Invalid document ID poisoning**: `{complaintId}` = `"../../etc/passwd"` or length > 64.
8. **Timestamp forgery**: `createdAt` set to client-supplied past Date instead of `request.time`.
9. **Blanket student read/list scraping**: Non-admin student queries `/complaints` without `where("studentUid", "==", uid)`.
10. **Student updating facultyRemarks**: Student sends `update` touching `facultyRemarks` or `status`.
11. **Terminal state bypass**: Student updates `message` after `existing().status == "Resolved"`.
12. **Immutable field tampering**: Update attempts to change `studentUid` or `createdAt`.
