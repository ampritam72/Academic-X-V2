# Admin Bootstrap & Pre-Deployment Guide (Academic X v2.0)

**Target Project**: `academic-x-f325b`  
**Named Firestore Database**: `ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316`

> **IMPORTANT**: Do NOT deploy `firestore.rules` to production until you have seeded `/admins/{uid}`, `/roleGrants/{uid}`, and `/publicProfiles/{uid}` for existing elevated accounts! The updated rules intentionally remove hardcoded email backdoors (`abirmahmudpritam001@gmail.com`, etc.) in favor of authoritative database records.

---

## 1. Pre-Deployment Firestore Bootstrap (Required)

Open Firebase Console → Firestore Database → switch the database selector from `(default)` to **`ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316`**.

### A. Seed Primary Admin Account
For each administrator UID (find UID in Firebase Authentication → Users):

1. Create document **`admins/{ADMIN_UID}`**:
   ```json
   {
     "uid": "<ADMIN_UID>",
     "studentId": "<ADMIN_STUDENT_ID>",
     "grantedBy": "bootstrap",
     "updatedAt": "<server timestamp>"
   }
   ```
2. Create document **`roleGrants/{ADMIN_UID}`**:
   ```json
   {
     "uid": "<ADMIN_UID>",
     "studentId": "<ADMIN_STUDENT_ID>",
     "fullName": "<ADMIN_FULL_NAME>",
     "roles": ["Admin"],
     "updatedBy": "bootstrap",
     "updatedAt": "<server timestamp>"
   }
   ```

### B. Seed Existing CRs & Club Leaders
For existing CRs and Club Leaders who currently only had `roles` inside `/users/{uid}` or `/userRoles/{studentId}`:
- Create **`roleGrants/{UID}`** containing `{ uid, studentId, fullName, roles }`.

### C. Directory & Section Backfill (After Sign-In as Admin)
1. Open **Admin Terminal → System Actions → Database Configuration** and trigger **Sync Directory Profiles** (runs idempotent batch backfill for `/publicProfiles/{uid}` without altering existing user data).
2. Legacy `section_notices` created without `semester`/`section` fields remain readable to Admins; add `semester` and `section` fields to any legacy notice that should be visible to a specific section under scoped rules.

---

## 2. Environment Variables Required for Full Server Functionality

Configure these in your deployment environment (never commit real secrets to `.env`):

| Variable | Required For | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | Primary AI generation (`/api/ai`) | Uses built-in Gemini primary & fallback model configuration. |
| `APP_URL` | Hosted applet URL | Standard runtime origin configuration. |

### D. Owner Academic Records (`/users/{uid}/academicRecords/{recordId}`)
- `CGPACalculator` and `AttendanceTracker` sync course-credit ledgers (`cgpa`) and attendance ledgers (`attendance`) strictly under `/users/{uid}/academicRecords/{recordId}`. Only the authenticated owner (`request.auth.uid == userId`) can read or write these records.

---

## 3. Running Rules Emulator & Unit Tests Locally

Requires **Java JDK 11+** and Firebase CLI for Emulator tests:

```bash
# 1. Lint security rules syntax & static analyzer checks
npx eslint DRAFT_firestore.rules firestore.rules

# 2. Run pure Vitest unit tests (security, academic math, routine parser)
npm test

# 3. Run Firebase Emulator Security Rules tests (requires Java JDK 11+)
npx firebase emulators:exec --only firestore --project academic-x-f325b "npx vitest run tests/firestore.rules.test.ts"
```
