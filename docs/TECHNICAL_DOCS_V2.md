# Academic X v2.0 — Engineering & Architecture Documentation

**Firebase Project ID:** `gen-lang-client-0209541095`  
**Named Firestore Database:** `ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316`  
**Android Package ID:** `com.academicx.vucse` (Capacitor 9)  
**Codebase Footprint:** `206` source files (`src/`, `server/`, `server.ts`) · `92,751` lines (`.ts`/`.tsx`/`.css`) · `39` screens · `14` domain services (+ `writing/` suite) · `7` Express API routes · `56` Firestore match rules (`2,368` lines)  
**Tech Stack:** React 19 + TypeScript `~5.8.2` + Vite 6 + Tailwind CSS 4 + Motion + Express 4 (`server.ts`) + Firebase Auth & Cloud Firestore + `@google/genai` (Gemini) & Groq Cloud + `pdfjs-dist` + `mammoth` + TipTap + `diff-match-patch` + `dompurify` + `jspdf` + `html2canvas` + `qrcode` + `idb` + `vite-plugin-pwa` (Workbox) + Capacitor 9 Android

> **Status Legend**
> - **Implemented:** Active production code present in the repository.
> - **Tested:** Verified by passing automated checks (`npm test`, `npm run lint`, `npm run build`, `npx eslint firestore.rules`).
> - **Config-Dependent:** Implemented; requires runtime env credentials (`GROQ_API_KEY`, `GEMINI_API_KEY`, `APIFY_API_TOKEN`) or native release signing secrets (`ANDROID_KEYSTORE_*`, `GOOGLE_SERVICES_JSON`).
> - **Out of Scope:** Explicitly unavailable with honest UI messaging (e.g., WebRTC live audio/video calling).

---

## 1. Product Requirements Document (PRD) — Status Matrix

| Feature Area | Functional Requirement & Scope | Key Modules | Status |
| --- | --- | --- | --- |
| Identity & Auth | Google OAuth (web popup + native Capacitor Credential Manager) and Email/Password registration/login with atomic `/studentIds/{studentId}` uniqueness reservation | `AuthContext.tsx`, `AuthScreen.tsx`, `CompleteProfileGate.tsx` | **Implemented** |
| Student ID Password Login | Zero-PII `PBKDF2-SHA256` (`210,000` iter., `v: 2`, backward-compatible with `v: 1`) + `AES-256-GCM` encrypted email envelope decrypted & verified server-side | `studentLoginCrypto.ts`, `POST /api/auth/student-login` | **Implemented & Tested** |
| Authoritative RBAC & Lifetime Admin | Multi-role access (`Student`, `CR`, `Club Leader`, `Admin`) backed by `/admins/{uid}` and `/roleGrants/{uid}`, atomic multi-collection batch updates, and protected Lifetime Admin guards (`abirmahmudpritam001@gmail.com`, `admin@academicx.tech`) | `roleService.ts`, `ManageRoles.tsx`, `firestore.rules` | **Implemented & Deployed** |
| Dashboard & Digital Pass | Live next-class countdown (`Asia/Dhaka`), dynamic banner carousel, quick tools, streak/points KPIs, QR Digital Student ID pass | `Dashboard.tsx`, `NextClassCountdown.tsx`, `DigitalStudentID.tsx`, `DashboardBannerCarousel.tsx` | **Implemented & Tested** |
| Official Routine & Offline Sync | Allowlisted Google Sheets Gviz proxy (`/api/routine`), bundled Summer 2026 CSE dataset (`38` semester-sections, `550` class entries, incl. Section G for 3rd/5th), IndexedDB offline persistence | `routineService.ts`, `summer2026Routine.ts`, `RoutineScreen.tsx`, `cacheDB.ts` | **Implemented & Tested** |
| Faculty Directory & Free-Time Finder | `71` official VU CSE faculty (`61` Regular, `10` Adjunct), `511` publications, `9` officers, `5` deterministic spelling-alias reconciliations, EEE vs. CSE homonym separation, strictly disjoint `30 slots/week` free/busy finder, thesis email templates | `facultyService.ts`, `vuCseFacultyData.json`, `CampusDirectory.tsx`, `TeacherProfileScreen.tsx` | **Implemented & Tested** |
| CGPA, Target Simulator & Attendance | Bangladesh UGC `4.00` credit-weighted CGPA, retake policy selector, Target CGPA Simulator, exact integer-algebra `75%` attendance safe-absence & recovery calculator, Grading Guide, Syllabus Explorer | `academicCalc.ts`, `CGPACalculator.tsx`, `AttendanceTracker.tsx`, `GradingGuide.tsx`, `SyllabusExplorer.tsx` | **Implemented & Tested** |
| Academic Calendar & Notices | Merged official milestones (`/academicMilestones`), CR-managed section schedules (`/section_schedules`), owner-only personal events, Uni/Dept/Batch/Section notices, assignments & CT completion tracking | `calendarService.ts`, `CalendarScheduleScreen.tsx`, `AcademicCalendar.tsx`, `NoticeBoard.tsx` | **Implemented & Tested** |
| Spending Tracker | Owner-only expense/income ledger stored strictly in integer minor units (poisha, `amountMinor`), `14` categories, `6` payment methods, monthly budgets, `75%/90%/100%` alerts, PDF ledger export | `spendingMath.ts`, `spendingService.ts`, `spendingPdfGenerator.ts`, `SpendingTrackerScreen.tsx` | **Implemented & Tested** |
| Notepad & Task Planner | Cloud-synced personal notes (categories, pinning, checklists, text export) and task planner (priority, due date/time, overdue/today/upcoming/done, subtasks) | `plannerUtils.ts`, `plannerService.ts`, `NotepadScreen.tsx`, `TaskPlannerScreen.tsx` | **Implemented & Tested** |
| Xyra AI Chat & Study Suite | Server-proxied multi-provider Groq & Gemini router, SSE streaming with split-chunk `<think>` stripping, `AbortController` stop/cleanup, persistent multi-thread history (`general`/`exam`/`code`/`bilingual`), vision uploads, PDF extraction (`pdfjs-dist`), Slide Analyzer, Code Explainer | `aiRouter.ts`, `geminiService.ts`, `aiChatService.ts`, `aiChatUtils.ts`, `SmartStudySuite.tsx`, `SlideAnalyzer.tsx`, `CodeExplainer.tsx` | **Implemented & Config-Dependent** (`GROQ_API_KEY` / `GEMINI_API_KEY`) |
| Research Hub | `9`-folder / `10`-step thesis workspace, BibTeX/RIS parsers, DOI/title duplicate detection, APA/IEEE/Harvard/BibTeX formatters (with verification notices), CSV/JSON stats, F1/Accuracy delta tracking, LaTeX/CSV tables, ICS deadlines, 10-slide defense outline | `researchUtils.ts`, `researchHubService.ts`, `ResearchHub.tsx` | **Implemented & Tested** |
| Writing Studio | TipTap rich-text academic editor, English/Bangla word counts & sentence splitting, citation/DOI detection, freeze words, paraphrase diffing (`diff-match-patch`), DOMPurify sanitization, Markdown export, optional Drive folder routing | `writingUtils.ts`, `writingFileIO.ts`, `services/writing/`, `WritingStudio.tsx` | **Implemented & Tested** |
| Question Bank & Resource Hub | `1st–8th` semester, `Spring`/`Summer` session, `Midterm`/`Final` archive with `pending`/`approved` moderation, missing-paper requests & upvotes, owner bookmarks, course slides | `questionBankService.ts`, `questionBankUtils.ts`, `ResourceHub.tsx` | **Implemented & Tested** |
| PDF & Career Generators | Multi-page printable Lab Report Covers/Indices (`LRCoverMaker`), paginated ATS-ready Resume Builder (`ResumeBuilder`), Study Notes Markdown-to-PDF (`pdfGenerator`) | `LRCoverMaker.tsx`, `ResumeBuilder.tsx`, `pdfGenerator.ts` | **Implemented** |
| Real-Time Chat | Participant-verified personal and section/role group chats (`group_all_crs`, `group_all_club_leaders`, `group_sem_*_sec_*`), compressed images, audio/document attachments, replies, delivered/read receipts (snapshot loop fixed) | `chatService.ts`, `ChatScreen.tsx`, `imageCompressor.ts` | **Implemented** |
| Voice / Video Calling | Live P2P WebRTC calling inside ChatScreen | `ChatScreen.tsx` | **Out of Scope** (honest unavailability notice; no WebRTC signaling/TURN server) |
| Club Zone & Facebook Sync | Club directory, leadership/committees, member rosters (CSV export), announcements, events with RSVP, highlight galleries, recruitment applications, optional Apify public FB Page sync (12h cooldown) + 8 MB stream-capped image proxy | `clubService.ts`, `clubUtils.ts`, `fbSync.ts`, `ClubZone.tsx`, `ClubFeedCard.tsx` | **Implemented & Tested** (FB sync requires `APIFY_API_TOKEN`) |
| Students Corner & Job Corner | Categorized campus Q&A (`Help`, `Inquiry`, `Lost & Found`, `Suggestions`, `Buy/Sell`, `Tuition/Team`), likes, best-answer marks, moderated job/internship listings, bookmarks, `/post_reports` moderation | `communityService.ts`, `StudentsCorner.tsx`, `JobCorner.tsx` | **Implemented & Tested** |
| Admin Console & Governance | `getCountFromServer` KPIs, cursor-paginated Users & Roles (`50`/page + direct indexed email/ID cloud search), dynamic banner manager, content manager, chunked legacy directory sync (`90`-doc cursor + `30`-doc `in` queries), immutable `/auditLogs` | `AdminDashboard.tsx`, `ManageRoles.tsx`, `AdminContentManager.tsx`, `AdminBannerManager.tsx`, `SystemDashboard.tsx` | **Implemented & Tested** |
| Optional Google Drive Backup | Client-side OAuth Drive access via Bearer tokens (no server-side client secrets) | `googleDriveService.ts`, `academicBackupService.ts`, `DriveBackupPanel.tsx` | **Implemented** |
| PWA & Native Android APK | Workbox offline caching, safe-area mobile layout, Capacitor 9 Android package (`com.academicx.vucse`), automated GitHub Actions build workflow (default `debug`; optional signed `release`) | `capacitor.config.ts`, `nativeApp.ts`, `.github/workflows/build-apk.yml` | **Implemented** (Release APK requires keystore secrets & `GOOGLE_SERVICES_JSON`) |

---

## 2. System Architecture & Module Inventory

```
[ Dual-Target Client: React 19 + TypeScript + Vite 6 + Tailwind 4 + Workbox PWA ]
[ Native Android Wrapper: Capacitor 9 (com.academicx.vucse, https scheme, no cleartext) ]
   ├── Auth & RBAC Context ──────────► Firebase Auth SDK (Google OAuth / Email / Student ID flow)
   ├── Real-time & Cursor Data ──────► Cloud Firestore (DB: ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316)
   ├── Offline Cache & Privacy ──────► IndexedDB (cacheDB.ts) + Workbox SW + clearPrivateCaches()
   ├── Client Media & Docs ──────────► pdfjs-dist + mammoth + TipTap + diff-match-patch + jsPDF + Canvas
   ├── Optional Drive Backup ────────► Google Drive API (client-side OAuth Bearer header only)
   └── Express Backend Proxy ────────► server.ts (Port 3000; dev vite.middlewares / prod dist/server.cjs)
                                          ├── GET  /api/health              (Readiness booleans, no secrets)
                                          ├── POST /api/auth/student-login  (PBKDF2/AES-GCM decrypt + Auth verify)
                                          ├── POST /api/ai                  (Bearer JWT, Groq/Gemini router)
                                          ├── POST /api/ai/stream           (SSE streaming + <think> filter)
                                          ├── GET  /api/routine             (Allowlisted Google Sheets Gviz)
                                          ├── POST /api/clubs/sync-fb       (Apify public FB sync, 12h cooldown)
                                          └── GET  /api/fb-image            (8 MB streaming FB CDN image proxy)
```

### Repository Module Breakdown
- **`src/screens/` (39 screens):** `AboutCSE`, `AboutDeveloper`, `AcademicCalendar`, `AdminBannerManager`, `AdminContentManager`, `AdminDashboard`, `AttendanceTracker`, `AuthScreen`, `CGPACalculator`, `CalendarScheduleScreen`, `CampusDirectory`, `ChatScreen`, `ClubZone`, `CodeExplainer`, `Dashboard`, `GradingGuide`, `HelpSupport`, `JobCorner`, `LRCoverMaker`, `ManageRoles`, `NotepadScreen`, `NoticeBoard`, `ProfileScreen`, `RecentActivities`, `ResearchHub`, `ResourceHub`, `ResumeBuilder`, `RoutineScreen`, `SlideAnalyzer`, `SmartStudySuite`, `SpendingTrackerScreen`, `SplashScreen`, `StudentsCorner`, `StudyToolsScreen`, `SyllabusExplorer`, `SystemDashboard`, `TaskPlannerScreen`, `TeacherProfileScreen`, `WritingStudio`.
- **`src/services/` (14 modules + `writing/`):** `aiChatService`, `calendarService`, `clubService`, `commonAcademicSyncService`, `communityService`, `facultyService`, `gamificationService`, `geminiService`, `notificationService`, `plannerService`, `questionBankService`, `researchHubService`, `routineService`, `spendingService`, plus `writing/`.
- **`src/lib/` (8 modules):** `academicBackupService`, `cacheDB`, `chatService`, `directoryCache` (`startAfter` cursor cache up to `1,500` entries), `firebase`, `googleDriveService`, `roleService` (atomic role writes, cursor paging, indexed Admin search, Lifetime Admin protection, chunked legacy sync), `utils`.
- **`src/utils/` (20 modules):** `academicCalc`, `academicUtils`, `aiChatUtils`, `apiBase` (auto-routes native APK calls to hosted backend origin), `authErrors`, `calendarDateUtils`, `clipboard`, `clubUtils`, `fileExtractor`, `imageCompressor`, `nativeApp`, `pdfGenerator`, `plannerUtils`, `questionBankUtils`, `researchUtils`, `spendingMath`, `spendingPdfGenerator`, `studentLoginCrypto`, `writingFileIO`, `writingUtils`.
- **`server/` (3 modules) + `server.ts`:** `aiRouter.ts` (Groq & Gemini task-based routing, key rotation, `<think>` filter), `fbSync.ts` (Facebook Page sync helpers), `security.ts` (in-memory `SlidingWindowRateLimiter`, `validateAiPayload`, `validateRoutineQuery`, `verifyFirebaseIdToken`).
- **`src/data/` (4 files):** `banners.ts`, `cseCourses.ts`, `summer2026Routine.ts` (`38` sections, `550` entries), `vuCseFacultyData.json` (`71` faculty, `511` publications, `9` officers).

---

## 3. Cloud Firestore Database Design (6 Domains, 56 Rule Match Blocks)

> **Important Note:** Academic X uses **Cloud Firestore** (document-oriented NoSQL), **not** a relational SQL database. All entity constraints and field allowlists are synchronized across `firebase-blueprint.json` and `firestore.rules` (`2,368` lines).

### Domain 1 — Identity, Profiles & Authoritative RBAC
| Collection Path | Purpose | Key Fields & Security |
| --- | --- | --- |
| `/users/{uid}` | Private account profile | `uid`, `studentId`, `fullName`, `email`, `roles[]`, `batch`, `section`, `semester`, `department`, `cgpa`, `points`, `streakDays`, `savedNotesCount`, `lastActiveDate`, `myClubs[]`, `avatarUrl`. Owner/Admin read; owner updates cannot alter `roles`/`email` or exceed gamification bounds. |
| `/publicProfiles/{uid}` | Non-PII public student directory (no email/phone) | `uid`, `studentId`, `fullName`, `avatarUrl`, `batch`, `section`, `semester`, `roles[]`. Signed-in read; owner cannot modify `roles`. |
| `/studentIds/{studentId}` | Atomic Student ID uniqueness lock | `uid`, `studentId`, `createdAt`. `get` signed-in, `list: false`, immutable once created. |
| `/studentAvatars/{studentId}` | Student-ID indexed avatar mirror | `uid`, `studentId`, `avatarUrl`, `updatedAt`. `list: false`; verified owner write. |
| `/studentIdLogins/{studentId}` | Zero-PII encrypted login envelope | `uid`, `studentId`, `v` (`1\|2`), `salt` (24), `iv` (16), `ciphertext` (PBKDF2-SHA256 + AES-256-GCM). `get` only; `list: false`. |
| `/admins/{uid}` | Authoritative root Admin membership | `uid`, `studentId`, `grantedBy`, `updatedAt`. Admin-managed; no self-delete. |
| `/roleGrants/{uid}` | Authoritative UID-keyed role grant | `uid`, `studentId`, `fullName`, `roles[]`, `updatedBy`, `updatedAt`. Admin-managed; no self-delete. |
| `/userRoles/{studentId}` | Legacy Student-ID indexed role compatibility | `uid`, `studentId`, `fullName`, `roles[]`, `updatedAt`. Admin-managed. |

### Domain 2 — Owner-Only Personal Subcollections (`/users/{uid}/...`)
- `studyNotes/{noteId}` — Saved AI/study notes (`title`, `content`, `type`, `sourceUrl`).
- `academicRecords/{recordId}` — CGPA semesters, retake policy, attendance ledger, consolidated completions.
- `calendarEvents/{eventId}` — Personal classes, exams, presentations, assignments, study reminders.
- `academicMilestones/{milestoneId}` — Personal study milestones & target dates.
- `transactions/{transactionId}` — Private spending/income entries in integer poisha (`amountMinor`), `categoryId`, `paymentMethod`, `monthKey`.
- `monthlyBudgets/{monthKey}` — Monthly budget overrides (`budgetMinor`).
- `spendingSettings/{settingId}` — Default budget, `alertAt75`/`90`/`100`, income tracking toggle.
- `questionBookmarks/{paperId}` — Saved Question Bank papers.
- `jobBookmarks/{jobId}` — Saved Job Corner listings.
- `personalNotes/{noteId}` — Notepad entries (`category`, `pinned`, `checklist[]`, `updatedEpoch`).
- `personalTasks/{taskId}` — Task Planner items (`priority`, `dueDate`, `dueTime`, `completed`, `subtasks[]`).
- `aiThreads/{threadId}` & nested `messages/{messageId}` — Xyra AI threads (`mode`, `pinned`, `lastMessagePreview`, `messageCount`) and conversation messages.
- `pushTokens/{tokenId}` — Owner device tokens (`web`/`android`/`ios`).

### Domain 3 — Academic & Departmental Resources
| Collection Path | Purpose | Write Policy |
| --- | --- | --- |
| `/official_routines/{semester}` | Official Summer 2026 routine per semester (`1st`–`8th`) | Admin only |
| `/section_schedules/{scheduleId}` | Official section-scoped schedule items | CR / Admin |
| `/assignments/{assignmentId}` & `completions/{uid}` | Assignments & CTs + per-student completion flag | CR / Admin create; owner toggles own completion |
| `/notices/{noticeId}`, `/section_notices/{noticeId}`, `/dept_notices/{noticeId}` | Uni/Batch, Section, and Dept notices | Admin (Uni/Dept), CR/Admin (Section) |
| `/academicMilestones/{milestoneId}` | Official VU CSE calendar milestones | Admin only |
| `/slides/{slideId}` | Course lecture materials & Drive links | CR / Admin |
| `/question_papers/{paperId}` | Exam paper archive (`pending`/`approved`) | Students submit `pending`; CR/Admin approve |
| `/question_requests/{requestId}` | Missing paper requests + `upvoterIds[]` | Signed-in create & upvote |
| `/faculty_directory/{facultyId}` & `/department_officers/{officerId}` | Official faculty (`71`) + publications (`511`) & officers (`9`) | Admin only |
| `/campus_faculty/{facultyId}` & `/campus_rooms/{roomId}` | Campus directory & room locator | Admin only |

### Domain 4 — Campus Clubs (`/clubs/{clubId}`)
Parent document stores metadata, `leaderUid`, `committee[]`, `recruitmentOpen`, and `memberCount` (Admin or assigned Club Leader writes), with **7 subcollections**: `members/{uid}`, `announcements/{postId}`, `gallery/{photoId}`, `applications/{uid}`, `events/{eventId}` (`interestedUids[]`), `fb_posts/{postId}`, and `fb_meta/{metaId}` (12h sync cooldown cursor).

### Domain 5 — Real-Time Messaging, Community & Jobs
- `/chats/{chatId}` & nested `messages/{messageId}` — Personal and role/section group rooms; strictly participant-verified reads/writes, `fileUrl` MIME-validated, `replyTo*`, `deliveredTo[]`, `readBy[]`.
- `/student_posts/{postId}` & nested `comments/{commentId}` — Students Corner posts (`status`: `open`/`solved`/`found`, `likedBy[]`, `bestCommentId`).
- `/job_posts/{jobId}` — Moderated hiring/internship listings (`status`: `pending`/`approved`, `isVerified`, `isPinned`).
- `/post_reports/{reportId}` — User abuse reports reviewed by CR/Admin.

### Domain 6 — System Config & Audit
- `/sectionConfigs/{configId}` — Student ID range mappings (`minId`–`maxId` → batch/semester/section).
- `/app_banners/{bannerId}` — Dynamic Home carousel and feature page banners (`placement`: `dashboard`/`page`, `slotKey`, `active`).
- `/auditLogs/{logId}` — Immutable Admin action log (`actorUid`, `action`, `targetType`, `targetId`, `details`).

```mermaid
erDiagram
    USERS ||--|| STUDENT_IDS : "reserves unique"
    USERS ||--|| PUBLIC_PROFILES : "projects non-PII"
    USERS ||--o| STUDENT_ID_LOGINS : "stores PBKDF2 envelope"
    USERS ||--o| ROLE_GRANTS : "holds authoritative"
    USERS ||--o| ADMINS : "may hold"
    USERS ||--o{ STUDY_NOTES : "owns"
    USERS ||--o{ ACADEMIC_RECORDS : "owns cgpa/attendance"
    USERS ||--o{ TRANSACTIONS : "tracks poisha ledger"
    USERS ||--o{ PERSONAL_NOTES : "owns"
    USERS ||--o{ PERSONAL_TASKS : "owns"
    USERS ||--o{ AI_THREADS : "owns"
    AI_THREADS ||--o{ AI_MESSAGES : "contains"
    USERS }o--o{ CHATS : "participates in"
    CHATS ||--o{ CHAT_MESSAGES : "contains"
    CLUBS ||--o{ CLUB_MEMBERS : "enrolls"
    CLUBS ||--o{ CLUB_EVENTS : "organizes"
    CLUBS ||--o{ CLUB_APPLICATIONS : "reviews"
    CLUBS ||--o{ CLUB_FB_POSTS : "caches"
    STUDENT_POSTS ||--o{ POST_COMMENTS : "contains"
    ASSIGNMENTS ||--o{ COMPLETIONS : "tracks per user"
```

---

## 4. Security, Hardening & Scalability Architecture

All three hardening phases are implemented and live in the repository:

1. **Step 1 — Crash Isolation, Stream Abort & Loop Safety**
   - Route-aware `ErrorBoundary` recovery preventing infinite reload loops on failing routes.
   - Safe optional chaining and eliminated `ChatScreen` snapshot write-feedback loops; form double-submit locks.
   - `AbortController` teardown wired across AI generation/SSE streams and unmount cleanups.
2. **Step 2 — Cryptographic & Rules Lockdown**
   - Upgraded `/studentIdLogins` envelope to `PBKDF2-SHA256` (`210,000` iterations, `v: 2`) with `v: 1` backward compatibility and `AES-256-GCM` authenticated encryption.
   - Hardened `ownerUserUpdateAllowed()` in `firestore.rules`: integer type checks, max `+20` points delta, daily `lastActiveDate` streak locking, and 2-second write cooldown.
   - Added streaming `8 MB` hard cap on `/api/fb-image` and per-club sync rate limiting (`fbSyncClubLimiter`).
   - Deployed updated `firestore.rules` to `ai-studio-3c949e32-6bd7-423c-8f93-eb7a82ab5316`.
3. **Step 3 — Cursor Pagination, Aggregations & Lifetime Admin Protection**
   - Replaced unbounded full-collection scans with `orderBy(documentId())` + `startAfter(cursor)` + `limit(...)` across `directoryCache.ts` (`150`/page, up to `1,500` cached), `roleService.ts` (`50`/page), `ManageRoles.tsx`, `AdminDashboard.tsx`, and `clubService.ts` (zero extra composite indexes needed).
   - `getCountFromServer` aggregations power Admin KPIs (total users, pending papers, slides).
   - `syncLegacyDirectoryRecords()` paginates `users` in `90`-doc batches and queries matching `publicProfiles` in `30`-doc `where(documentId(), 'in', chunk)` batches.
   - `PROTECTED_LIFETIME_ADMIN_EMAILS` (`abirmahmudpritam001@gmail.com`, `admin@academicx.tech`) locks Admin revocation in UI/service while keeping `email_verified == true` enforcement for email-based bootstrap checks in `firestore.rules`. Zero passwords are stored in code, `.env.example`, or Firestore.
4. **Simplified In-Memory Rate Limiting**
   - Optional Upstash Redis REST dependencies were removed so GitHub APK builds and single-instance Cloud Run deployments run cleanly with zero external cache prerequisites. Rate limiting executes via `SlidingWindowRateLimiter` (`maxKeys = 5,000`).

---

## 5. Server API & Rate-Limit Reference (`server.ts`)

| Endpoint | Method | Auth Gate | Rate Limit (`server.ts`) | Purpose & Safeguards |
| --- | --- | --- | --- | --- |
| `/api/health` | `GET` | Public | None | Returns runtime readiness booleans (`aiConfigured`, `groqConfigured`, `geminiConfigured`, `geminiKeyCount`, `apifyConfigured`). Zero secrets exposed. |
| `/api/auth/student-login` | `POST` | Public | IP: `10 / 5m` · ID: `6 / 5m` | Decrypts `/studentIdLogins/{id}` envelope, verifies credentials via Firebase Auth, returns email only on success. |
| `/api/ai` | `POST` | Firebase Bearer JWT | User: `20 / 5m` · IP: `35 / 5m` | Proxies text/image (`<= 4 MB` decoded, `png`/`jpeg`/`webp`) via `aiRouter.ts` (Groq + Gemini, multi-key rotation, prompt/history caps). |
| `/api/ai/stream` | `POST` | Firebase Bearer JWT | User: `20 / 5m` · IP: `35 / 5m` | SSE token-by-token AI stream with split-chunk `<think>...</think>` stripping and abort cleanup. |
| `/api/routine` | `GET` | Public | `60 / 5m` | Proxies allowlisted Google Sheets Gviz routine tabs (`1st`–`8th`) preventing SSRF. |
| `/api/clubs/sync-fb` | `POST` | Bearer JWT (Admin / Club Leader) | User: `10 / 15m` · Club: `2 / 15m` | Triggers Apify public Facebook Page sync honoring 12-hour cooldown (requires `APIFY_API_TOKEN`). |
| `/api/fb-image` | `GET` | Public | `120 / 1m` | Streams allowed Facebook CDN images with `MAX_REDIRECTS = 3` and `8 MB` hard byte cap. |

**Request Payload Limits (`server/security.ts`):** `express.json({ limit: '6mb' })` · `MAX_PROMPT_LENGTH = 12,000` (hard reject `>25,000`) · `MAX_HISTORY_TURNS = 20` · `MAX_HISTORY_ITEM_LENGTH = 4,000` · `MAX_DECODED_IMAGE_BYTES = 4 MB`.

---

## 6. Verification & Automated Test Suite

| Command | Tool | Current Verified Status |
| --- | --- | --- |
| `npm run lint` | TypeScript (`tsc --noEmit`) | **PASS** (0 errors) |
| `npm run build` | Vite 6 + esbuild (`dist/server.cjs`) | **PASS** (clean production bundles) |
| `npx eslint firestore.rules` | `@firebase/eslint-plugin-security-rules` | **PASS** (0 errors) |
| `npm test` | Bun Test (14 active suites) | **PASS** — **120 tests, 0 failures, 8,178 `expect()` assertions** |
| `tests/firestore.rules.test.ts` | Firebase Local Emulator Suite | Separate (requires Java JDK 11+ locally) |

**Active 14 Unit Test Suites (`package.json`):** `securityAndServer.test.ts`, `aiRouter.test.ts`, `academicMath.test.ts`, `routineParser.test.ts`, `spendingMath.test.ts`, `calendarEngine.test.ts`, `questionBank.test.ts`, `community.test.ts`, `clubSystem.test.ts`, `plannerUtils.test.ts`, `aiChatUtils.test.ts`, `researchHub.test.ts`, `writingStudio.test.ts`, `facultyService.test.ts`.

---

## 7. Environment Variables & Android APK CI/CD

### Server Environment Variables (`.env.example`)
- `GROQ_API_KEY` — Groq Cloud API key (Llama / Qwen / Scout Vision models).
- `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_X` — Google Gemini API keys (rotated evenly across requests).
- `APP_URL` — Public hosted application URL.
- `APIFY_API_TOKEN` — Optional token enabling live public Facebook Page syncing in Club Zone.

### Android APK Builds (`capacitor.config.ts` & `.github/workflows/build-apk.yml`)
- **Default API Base (`src/utils/apiBase.ts`):** Automatically resolves native APK calls to `VITE_API_BASE_URL` or falls back to `https://ais-pre-lwqb64ntqomrh2nusyrxsk-113423018580.asia-east1.run.app`.
- **GitHub Actions Workflow:** Defaults to **`debug`** APK (`Academic-X-debug-apk`) so builds succeed without keystore secrets. Manual `workflow_dispatch` supports selecting **`release`** once `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, and `GOOGLE_SERVICES_JSON` are saved in GitHub Actions Secrets.
- **Local Android Studio Builds (Windows PowerShell note):** Use `npm.cmd install --legacy-peer-deps`, `npx.cmd vite build`, `npx.cmd cap add android`, `npx.cmd cap sync android`, `npx.cmd cap open android` if script execution is disabled; create a permanent `.jks` keystore, register its SHA-1/SHA-256 in Firebase Console (`com.academicx.vucse`), place `google-services.json` in `android/app/`, enable `rgcfaIncludeGoogle = true` and `default_web_client_id`, and build the signed release APK.

---

## 8. Remaining Operational Notes & Limitations

1. **Lifetime Admin Activation (`admin@academicx.tech`):** No password is stored in code or DB. Create the user once in **Firebase Console → Authentication → Add User** (with Email/Password enabled), then grant `Admin` via `abirmahmudpritam001@gmail.com` inside **Admin Terminal → Users & Roles** (or verify email for automatic bootstrap).
2. **Backend Updates:** Because frontend and Express backend (`server.ts`) deploy together on Google Cloud Run, use AI Studio **Publish / Share** to update the hosted backend endpoint used by the Android APK.
3. **Single-Instance Rate Limiting:** `SlidingWindowRateLimiter` operates in memory; if scaling horizontally across multiple backend containers in the future, re-introduce a shared store (e.g., Redis).
4. **Bengali PDF Typography:** `jsPDF` standard `Helvetica` handles English/Latin-1 cleanly; complex Bengali conjuncts require embedding custom Unicode TTF fonts.
5. **WebRTC Calling & Official Grading Rules:** P2P voice/video calling is out of scope pending a signaling/TURN server; GPA/retake utilities remain provisional tools distinct from Varendra University's official Controller of Examinations records.
6. **Starter-Tier Server-Side IAM:** While `firebase-admin` server-side Firestore mutations require a self-owned Cloud project with IAM access, current security relies on declarative `firestore.rules` + verified Firebase ID tokens. Always review and harden rules before broad public rollout.
