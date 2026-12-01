# Academic X v2.0 — Engineering & Architecture Documentation

**Firebase Project ID:** `academic-x-f325b`  
**Named Firestore Database:** `ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316`  
**Tech Stack:** React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Express (`server.ts`) + Firebase Auth/Firestore + `@google/genai` + `pdfjs-dist` + `jspdf` + `vite-plugin-pwa`

> **Status Legend Used Throughout This Document**
> - **Implemented:** Code exists and executes in the active codebase.
> - **Tested:** Covered by passing automated tests in this repository (`npm test` / `npm run lint` / `npm run build` / `eslint`).
> - **Partially Implemented:** Implemented for standard workflows with bounded scope or manual prerequisites.
> - **Blocked by Configuration:** Requires runtime credentials or environment dependencies (e.g., `GEMINI_API_KEY`, Java JDK 11+ for Emulator Suite).
> - **Not Implemented:** Explicitly disabled or out of scope (e.g., WebRTC live audio/video calling server).

---

## 1. Product Requirements Document (PRD) — Status Matrix

| Feature Area | Functional Requirement | Status |
| --- | --- | --- |
| Identity & Auth | Email/Password + Google OAuth registration/login with atomic `/studentIds/{studentId}` uniqueness | **Implemented** |
| Student ID Login | Server-side Student ID password lookup via `/api/auth/student-login` | **Not Implemented / Disabled** (Email & Google auth active; custom service-account secrets removed) |
| Role-Based Access Control (RBAC) | Authoritative `/admins/{uid}` + `/roleGrants/{uid}` (legacy `/userRoles/{studentId}` compatibility) & Admin Terminal role management | **Implemented** (Rules linted cleanly; live production rules require manual CLI/Console deploy after seeding admin docs) |
| Student Dashboard & Digital Pass | Live next-class countdown (Asia/Dhaka timezone), academic quick tools, QR digital pass without fabricated CGPA/verification badges | **Implemented & Tested** (`academicUtils`, `NextClassCountdown` parser) |
| Credit-Weighted CGPA & Simulator | UGC 4.00 provisional scale, course credits, retake policy selector, Target CGPA Simulator, Firestore sync, legacy read-only archive | **Implemented & Tested** (`tests/academicMath.test.ts`) |
| Attendance Tracker | Integer algebra 75% safe-absence budget & recovery class calculator, input sanitization, Firestore cloud sync | **Implemented & Tested** (`tests/academicMath.test.ts`) |
| Routine Sync & Offline Cache | Real Google Sheets Gviz fetch via `/api/routine`, IndexedDB offline persistence, `lastSyncedAt` tracking | **Implemented & Tested** (`tests/routineParser.test.ts`) |
| AI Study Suite & Assistant | `pdfjs-dist` page text extraction, slide analyzer, quiz JSON schema validation, viva practice mode, static code review, real browser SpeechRecognition & video keyframe extraction | **Blocked by Configuration** (AI endpoint requires `GEMINI_API_KEY` or `GROQ_API_KEY` at runtime) |
| PDF Generation | Lab Cover & multi-page paginated Lab Index (`LRCoverMaker`), paginated ATS Resume (`ResumeBuilder`), Study Notes Markdown-to-PDF (`pdfGenerator`) | **Implemented** |
| Real-Time Chat & Campus Community | Personal/Group section chats, image compression + document attachments, audio clips, CR notices, Club events | **Implemented** |
| Voice/Video Calling | Real-time P2P audio/video calling inside ChatScreen | **Not Implemented** (honest unavailability notice shown; no WebRTC signaling server) |
| Admin Infrastructure Console | Live `sectionConfigs` initialization, `/publicProfiles` backfill, DB config & security posture view, immutable `/auditLogs` viewer | **Implemented** |

---

## 2. Software Requirements Specification (SRD) Summary

- **SRD-AUTH-01:** Never resolve or expose user email addresses inside public unauthenticated lookups. Student ID login verifies identity server-side (`POST /api/auth/student-login`).
- **SRD-AUTH-02:** All academic identifiers (`semester` -> ordinal `1st`–`9th`, `section` -> uppercase `A`–`F`, `studentId` -> trimmed `[a-zA-Z0-9_-]{3,24}`) are normalized in `AuthContext`, `RoutineScreen`, and `chatService`.
- **SRD-DATA-01:** Zero fabricated default values (`3.83` CGPA, `90%` attendance, mock courses, mock voice queries, or fake slide names). Missing states render honest `0`, `N/A`, or empty states.
- **SRD-SEC-01:** No hardcoded administrator email bypasses in `firestore.rules` or `DRAFT_firestore.rules`. No client-callable AI keys. PWA Service Worker only caches non-sensitive `/api/routine*` responses and Google Fonts.
- **SRD-PERF-01:** Multi-file PDF extraction uses local `pdfjs-dist` worker bundling; chat/study image uploads compress client-side via `<canvas>` to protect Firestore document size limits.

---

## 3. System Architecture & Runtime Components

```
[ Browser SPA (React 19 + Vite 6 + PWA Workbox) ]
   ├── Auth & RBAC Context ──────────► Firebase Auth SDK
   ├── Real-time Domain Data ────────► Cloud Firestore (named DB: ai-studio-...)
   ├── Local Offline Storage ────────► IndexedDB (AcademicXCacheDb) + namespaced localStorage
   ├── PDF & Media Pipeline ─────────► pdfjs-dist worker + jspdf + Web SpeechRecognition + Canvas
   └── Server API Calls ─────────────► Express Backend (server.ts, Port 3000)
                                          ├── POST /api/ai         (Rate-limited Gemini / Groq proxy)
                                          ├── POST /api/auth/student-login (Firebase Admin custom token)
                                          ├── GET  /api/routine    (Allowlisted Google Sheets Gviz proxy)
                                          └── GET  /api/health     (Runtime readiness status)
```

---

## 4. Database Schema (Cloud Firestore NoSQL)

> **Important Architectural Note:** Academic X uses **Cloud Firestore** (a document-oriented NoSQL database), **not** a relational SQL database. Collections such as `userRoles`, `roleGrants`, `users`, and `studentIds` are Firestore collections of JSON-like documents.

| Firestore Collection Path | Purpose | Key Fields & Constraints |
| --- | --- | --- |
| `/users/{userId}` | Private user account profile | `uid`, `studentId`, `fullName`, `email`, `roles[]`, `batch`, `section`, `semester`, `department`, `cgpa`, `points`, `streakDays`, `myClubs[]`, timestamps |
| `/publicProfiles/{userId}` | Non-PII public student directory (no email) | `uid`, `fullName`, `studentId`, `avatarUrl`, `batch`, `section`, `semester`, `roles[]`, `updatedAt` |
| `/studentIds/{studentId}` | Atomic Student ID uniqueness lock | `uid`, `studentId`, `createdAt` (immutable once created; prevents duplicate registration) |
| `/admins/{userId}` | Authoritative UID-keyed admin membership | `uid`, `studentId`, `grantedBy`, `updatedAt` |
| `/roleGrants/{userId}` | Authoritative UID-keyed RBAC grant | `uid`, `studentId`, `fullName`, `roles[]` (`['Student','CR','Club Leader','Admin']`), `updatedBy`, `updatedAt` |
| `/userRoles/{studentId}` | *(Legacy compatibility collection — Firestore NoSQL, non-SQL)* | `uid`, `studentId`, `fullName`, `roles[]`, `updatedAt` |
| `/users/{userId}/studyNotes/{noteId}` | Personal AI-generated study notes | `userId`, `title`, `content`, `type`, `sourceUrl`, `createdAt`, `updatedAt` |
| `/users/{userId}/academicRecords/{recordId}` | Owner-only personal academic ledgers (`recordId` in `'cgpa'`, `'attendance'`) | `semesters[]`, `failedPolicy`, `computedCgpa` OR `courses[]`, `updatedAt` |
| `/notices/{noticeId}` | Campus/University-wide notices | `title`, `content`, `type`, `authorId`, `batch`, `createdAt` |
| `/section_notices/{noticeId}` | Semester & section-scoped CR notices | `sender`, `role`, `content`, `semester`, `section`, `batch`, `authorId`, `createdAt` |
| `/dept_notices/{noticeId}` | Department notices & links | `title`, `date`, `link`, `authorId`, `createdAt` |
| `/slides/{slideId}` | Course lecture material metadata & links | `title`, `course`, `courseCode`, `semester`, `fileUrl`, `driveUrl`, `authorId`, `createdAt` |
| `/assignments/{assignmentId}` | Assignments & CTs | `title`, `course`, `deadline`, `status`, `type`, `semester`, `section`, `authorId`, `createdAt` |
| `/assignments/{assignmentId}/completions/{userId}` | Per-student completion flag | `completed` (bool), `updatedAt` |
| `/clubs/{clubId}` & `/events/{eventId}` | University clubs & RSVP events | `name`, `description`, `leaderUid`, `events/{id}` (`title`, `date`, `location`, `interestedUids[]`) |
| `/chats/{chatId}` & `/messages/{messageId}` | Personal & section/role group chats | `type`, `participants[]`, `lastMessage`; `messages`: `senderId`, `text`, `fileUrl`, `fileType`, `createdAt` |
| `/sectionConfigs/{configId}` | Batch/section ID range config | `section`, `batch`, `semester`, `minId`, `maxId` |
| `/auditLogs/{logId}` | Append-only admin action audit trail | `actorUid`, `actorName`, `action`, `targetType`, `targetId`, `details`, `createdAt` |

---

## 5. Entity-Relationship (ER) Conceptual Diagram

```mermaid
erDiagram
    USERS ||--|| STUDENT_IDS : "reserves unique"
    USERS ||--|| PUBLIC_PROFILES : "projects non-PII"
    USERS ||--o| ROLE_GRANTS : "holds authoritative"
    USERS ||--o| ADMINS : "may hold"
    USERS ||--o{ STUDY_NOTES : "owns"
    USERS ||--o{ ACADEMIC_RECORDS : "owns cgpa/attendance"
    USERS }o--o{ CHATS : "participates in"
    CHATS ||--o{ MESSAGES : "contains"
    USERS ||--o{ AUDIT_LOGS : "admin actors write"
    CLUBS ||--o{ CLUB_EVENTS : "organizes"
    ASSIGNMENTS ||--o{ COMPLETIONS : "tracks per user"
```

---

## 6. Security & RBAC Architecture

- **Authoritative Trust Anchors:** `isAdmin()` verifies `request.auth.token.admin == true`, `/admins/{uid}`, or `'Admin' in roleGrants/{uid}.roles`. `isCR()` and `isClubLeader()` verify `/roleGrants/{uid}` rather than self-editable profile fields.
- **Anti-Privilege Escalation:** `/users/{uid}` owner updates cannot modify `roles`, `points`, `streakDays`, `email`, or overwrite an already-assigned `studentId`.
- **Last Admin Protection & Atomic Grants:** `assignUserRolesAtomically()` writes `/roleGrants`, `/userRoles`, `/admins`, `/users`, and `/publicProfiles` in one Firestore `writeBatch`, preventing self-demotion or demoting the final Admin (`AdminDashboard` & `ManageRoles`).
- **SSR & Proxy Defense:** `/api/ai` validates Firebase ID tokens using `firebase-applet-config.json`, rejects oversized prompts (`>25k chars`) and disallowed MIME types, and enforces sliding-window IP/user rate limits. `/api/routine` restricts upstream requests via a hardcoded approved Google Sheet ID allowlist.
- **XSS / Safe Rendering:** Markdown rendering (`SafeMarkdown.tsx`) filters unsafe `javascript:`/`data:` hrefs via `isSafeHttpUrl`.

---

## 7. Server API & Integration Reference

| Endpoint | Method | Auth Requirement | Purpose & Constraints |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns service health and configuration readiness booleans (no secrets exposed). |
| `/api/routine` | `GET` | Public | Proxies allowlisted VU Google Sheet routine data (`1st`–`9th`) from Google Sheets Gviz API (`no-store`). |
| `/api/ai` | `POST` | Firebase ID Token + Rate-limited | Proxies text & validated inline media (`image/*`) to Gemini (`GEMINI_API_KEY`). |
| `/api/auth/student-login` | `POST` | Disabled (`501`) | Disabled while focusing on Firebase Email/Google client authentication without custom server secrets. |

---

## 8. Verification & Test Suite

Automated verification scripts configured in `package.json`:
- `npm run lint` (`tsc --noEmit`): Static TypeScript checking across client, server, and shared modules.
- `npm run build`: Production Vite client bundle + esbuild server bundle (`dist/server.cjs`).
- `npm test`: Runs pure Vitest suites:
  - `tests/securityAndServer.test.ts` (rate limiter, payload validator, SSRF query check, URL sanitization, normalization, Asia/Dhaka date utils)
  - `tests/academicMath.test.ts` (4.00 grading scale, credit-weighted CGPA, retake policies, Target CGPA simulator, integer 75% attendance calculator)
  - `tests/routineParser.test.ts` (Gviz JSONP parsing, semesters `1st`–`9th`, sections `A`–`F`, labs, missing teachers, countdown time parsing)
- `npx eslint DRAFT_firestore.rules firestore.rules`: Security Rules syntax & static linting via `@firebase/eslint-plugin-security-rules`.
- **Emulator Rules Suite (`tests/firestore.rules.test.ts`):** Requires Java JDK 11+ (`npx firebase emulators:exec --only firestore ...`); cannot execute in Java-less sandboxes.

---

## 9. Deployment Prerequisites & Remaining Limitations

1. **Manual Firebase Console Prerequisites (Before Deploying Rules):**
   - Seed `/admins/{ADMIN_UID}` and `/roleGrants/{ADMIN_UID}` in database `ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316` before deploying `firestore.rules`.
   - Deploy rules explicitly using Firebase CLI (`firebase deploy --only firestore:rules`); never deploy blindly without seeding existing Admins/CRs/Club Leaders.
2. **Environment Variables:** Configure `GEMINI_API_KEY` and `APP_URL` as needed (all custom Firebase service account / model override secrets removed).
3. **PDF Non-Latin Font Support:** Built-in `jsPDF` standard `Helvetica` supports Latin-1 / English characters cleanly; Bengali/Unicode glyphs require embedding a custom TTF font if official Bangla transcripts are needed later.
4. **Chat Real-Time Audio/Video Calls:** Disabled/unavailable until a WebRTC signaling server and TURN relay are added.
5. **Provisional Grading Rules:** GPA calculations follow standard Bangladesh UGC 4.00 credit-weighting with an explicit toggle for retake attempts; official degree audit rules remain governed by Varendra University's Controller of Examinations.
