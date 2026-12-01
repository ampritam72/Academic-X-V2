# Security Specification for Academic X v2.0

## 1. Authoritative Trust & Data Invariants
- **Single Trusted Role Authority**: Administrative, CR, and Club Leader privileges are derived exclusively from admin/server-managed Firestore records (`/admins/{uid}`, `/roleGrants/{uid}`) or Firebase custom claims (`request.auth.token.admin == true`), never from user-editable fields on `/users/{uid}` or hardcoded email lists in client UI code.
- **PII Isolation**: `/users/{uid}` contains private account fields (`email`, `cgpa`, `points`, `streakDays`, `myClubs`) and is readable only by its owner (`request.auth.uid == uid`) or an authorized Admin. Non-PII student directory fields (`uid`, `fullName`, `studentId`, `avatarUrl`, `batch`, `section`, `semester`, `roles`) live in `/publicProfiles/{uid}` for signed-in peer discovery and chat participant rendering.
- **Student ID Uniqueness**: `/studentIds/{studentId}` is an atomic primary-key reservation document (`!exists(...)` on `create`). Two concurrent registrations or Google profile edits cannot claim the same `studentId`.
- **Per-User Assignment Completion**: Ordinary students can toggle only their own completion document under `/assignments/{assignmentId}/completions/{uid}` (`uid == request.auth.uid`), never modifying assignment metadata or other students' completion records.
- **Section Notice Isolation**: `section_notices` carry explicit academic scope (`semester`, `section`, optional `batch`, `authorId`). Only authorized CRs/Admins may publish, and non-Admin CRs are restricted to their own semester and section.
- **Chat Membership Gate**: Private conversations and role/section group chats require participant membership for all reads and message writes. Users cannot self-enroll into `group_all_crs`, `group_all_club_leaders`, or another section's group chat.
- **Clubs & Event Integrity**: Only Admins can create/delete clubs or change `leaderUid`. Assigned Club Leaders can edit only descriptive metadata of their own club and manage events inside that existing club. Any signed-in student can toggle only their own UID in `interestedUids`.
- **Immutable System Fields**: `points`, `streakDays`, `savedNotesCount`, `roles`, and `email` cannot be altered by ordinary users via client updates.

## 2. The Dirty Dozen + Academic X Adversarial Payloads
1. **Unauthenticated PII Read**: Anonymous caller attempts `get(/users/{uid})` or `list(/users)`.
2. **Self-Privilege Escalation (Create)**: Newly registered student includes `roles: ['Admin']` or `roles: ['CR']` on `/users/{uid}` create.
3. **Self-Privilege Escalation (Update)**: Authenticated student attempts `update(/users/{uid}, { roles: ['Admin'] })` or creates `/roleGrants/{uid}` or `/admins/{uid}`.
4. **Ghost Field / Counter Tampering**: Student updates `/users/{uid}` with `{ points: 999999, streakDays: 500, isVerified: true }`.
5. **Identity Spoofing**: User attempts to create `/users/{otherUid}` or post a chat message with `senderId: otherUid`.
6. **Duplicate Student ID Race / Hijack**: Second user attempts to create `/studentIds/{existingStudentId}` or change an already-assigned `studentId` on `/users/{uid}`.
7. **Assignment Metadata / Other-User Tampering**: Student updates `/assignments/{id}` (`title`, `deadline`, `completedBy`) or writes `/assignments/{id}/completions/{otherUid}`.
8. **Unauthorized Section Notice / Cross-Section Post**: Ordinary student posts to `section_notices`, or Section A CR tries to post/delete a notice scoped to Section B.
9. **Unauthorized Chat Read / Write**: Non-participant attempts to `get` or `list` messages under `/chats/{privateChatId}/messages`.
10. **Restricted Group Infiltration**: Ordinary student tries to `update(/chats/group_all_crs, { participants: arrayUnion(uid) })` or join another section's group.
11. **Club Ownership Hijack & RSVP Overwrite**: Club leader tries to rewrite `leaderUid` on `/clubs/{clubId}` or edit an unrelated club; student tries to overwrite `interestedUids` with `[otherUid]`.
12. **Resource Exhaustion (Denial of Wallet)**: Malicious payload injects a 1MB string into `studentId`, `fullName`, or document ID path variables.

## 3. Emulator & Unit Verification Plan
- `tests/firestore.rules.test.ts`: Uses `@firebase/rules-unit-testing` against Firestore Emulator to verify all 12+ adversarial payloads return `PERMISSION_DENIED` and legitimate Student, CR, Club Leader, and Admin flows succeed. (Requires Java runtime + Firebase Emulator Suite to execute.)
- `tests/securityAndServer.test.ts`: Runs under `vitest` without external binaries to verify server auth/validation/rate-limit/SSRF guards and XSS-safe Markdown rendering.
