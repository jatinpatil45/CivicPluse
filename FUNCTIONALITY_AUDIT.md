# CivicPulse — Functionality & QA Audit Report

**Audit Date:** 2026-12-05  
**Environment Audited:** Local Vite dev server (`http://localhost:5173/`) connected live to Firebase project `civicpulse-hub-2026`  
**Verification Methods Used:**
- Live Firebase SDK & Firestore index/rules validator (`npm run firebase:validate` — 15 passed, 0 failed)
- Live 2-citizen end-to-end Auth, CRUD, Voting & Security Rules test suite (`node scripts/validate-firebase-backend.mjs --live-e2e` — 37 passed, 0 failed; temporary test records cleaned up)
- Deterministic unit tests for Smart Priority Engine & Duplicate Detection
- Live read-only browser QA across desktop (`1280×800`) and mobile (`390×844`) viewports against real Firestore data (`reports/mdyjuIjEk63EcLBuSlky`)
- Production Vite bundle verification (`npm run build`)

---

## Executive Summary

| Status | Count | Features |
| :--- | :---: | :--- |
| **WORKING** | **12** | #1 Firebase Config, #2 Registration, #3 Login & Logout, #4 Auth Persistence, #5 User Profiles, #6 Report Submission, #7 Report Listing, #8 Report Details, #10 Interactive Leaflet Map, #11 Search & Category Filters, #13 Duplicate Suggestions, #17 Responsive Mobile UI |
| **PARTIALLY WORKING** | **4** | #12 Priority Score Calculation *(live 4-factor engine works; initial Firestore baseline differs until admin sync or rule alignment)*, #14 Community Voting *(atomic vote & duplicate prevention work; server-side self-vote rule staged locally awaiting deploy approval)*, #15 Admin Dashboard & Authorization *(negative rules live-verified; positive admin UI awaits promoting 1 admin user)*, #16 Report Status Updates *(code/rules/index verified; positive admin write awaits promoting 1 admin user)* |
| **BLOCKED BY CONFIGURATION** | **1** | #9 Image Upload via Firebase Storage *(Spark plan has no provisioned Storage bucket; image validation & image-optional fallback work)* |
| **UI ONLY** | **0** | None — every view is wired to real Firebase services |
| **NOT IMPLEMENTED** | **0** | None |

---

## Critical Issues Fixed During This Audit (No Redesign)

1. **Firebase Storage 10-Minute Hang on Unprovisioned Spark Bucket (`CRITICAL`)**
   - **Root cause:** Default `uploadBytesResumable` retry timeout is 10 minutes, and `isStorageProvisioningError()` did not recognize `storage/unknown` or `storage/retry-limit-exceeded` returned by unprovisioned Spark buckets.
   - **Fix applied:** Bounded `storage.maxUploadRetryTime = 12000` and `storage.maxOperationRetryTime = 10000` in [`src/services/firebase/firebase.js`](src/services/firebase/firebase.js), and added `storage/unknown` & `storage/retry-limit-exceeded` handling in [`src/services/firebase/storage.js`](src/services/firebase/storage.js) so `ReportIssuePage` fails fast and presents the `"Submit Report Without Image"` fallback cleanly.
2. **Registration / `onAuthStateChanged` Profile Race Condition (`HIGH`)**
   - **Root cause:** During `registerCitizen`, Firebase Auth fired `onAuthStateChanged` before `setDoc(users/{uid})` completed, causing temporary `profile: null` state or premature `<Navigate>` redirects before the Firestore profile finished writing.
   - **Fix applied:** Added `authOperationInFlightRef` coordination in [`src/context/AuthContext.jsx`](src/context/AuthContext.jsx) and guarded early redirect while `submitting === true` in [`src/pages/RegisterPage.jsx`](src/pages/RegisterPage.jsx) and [`src/pages/LoginPage.jsx`](src/pages/LoginPage.jsx).
3. **Category-Only Filter Truncation on Explore Page (`HIGH`)**
   - **Root cause:** Filtering `/explore` by Category with `Status = All` previously fetched only the 12 newest reports across all categories and filtered client-side, hiding older matching reports in that category.
   - **Fix applied:** Added `getReportsByCategory` (using Firestore's automatic single-field index on `category`) in [`src/services/firebase/firestore.js`](src/services/firebase/firestore.js), exported it in [`src/services/firebase/index.js`](src/services/firebase/index.js), wired it into [`src/pages/ExploreIssuesPage.jsx`](src/pages/ExploreIssuesPage.jsx), and corrected the empty-state message when active filters return 0 results.
4. **Resilience & Validation Hardening (`MEDIUM`)**
   - Made secondary context fetches non-fatal in [`src/pages/ReportDetailsPage.jsx`](src/pages/ReportDetailsPage.jsx) so report details still render even if auxiliary queries fail.
   - Replaced `<a href="/dashboard">` full-page reload with React Router `<Link to="/dashboard">` in [`src/components/auth/ProtectedRoute.jsx`](src/components/auth/ProtectedRoute.jsx).
   - Validated admin priority score bounds (`0–100`) before submission in [`src/pages/AdminDashboardPage.jsx`](src/pages/AdminDashboardPage.jsx).
   - Upgraded [`scripts/validate-firebase-backend.mjs`](scripts/validate-firebase-backend.mjs) `--live-e2e` to a 2-citizen live test suite covering cross-user voting, cross-user privacy, duplicate voting, self-vote blocking, and full temporary Auth cleanup.

---

## Detailed Feature-by-Feature Audit (17 Items)

### 1. Firebase Initialization and Configuration
- **Current implementation status:** `WORKING`
- **Verification:** `npm run firebase:validate` verified `.env` parsing, all 6 `VITE_FIREBASE_*` keys for `civicpulse-hub-2026`, singleton initialization (`app`, `auth`, `db`, `storage`), and live Firestore connectivity. Browser loaded cleanly with zero console errors.
- **Problems identified:** None remaining after setting bounded Storage retry timeouts (`12s`/`10s`) in `src/services/firebase/firebase.js`.
- **Files requiring changes:** None (fixed in [`src/services/firebase/firebase.js`](src/services/firebase/firebase.js)).
- **Recommended fixes:** If staying on the free Spark plan without Storage, optionally add `VITE_FIREBASE_STORAGE_ENABLED=false` to `.env` to bypass Storage upload attempts immediately.

### 2. User Registration Using Firebase Authentication
- **Current implementation status:** `WORKING`
- **Verification:** Verified live via 2-citizen `--live-e2e` (`Citizen A` & `Citizen B` created in Firebase Auth + Firestore) and confirmed an existing live registered citizen (`rahul`) in the browser. Confirm Password validation works; no public admin role selector exists.
- **Problems identified:** Race condition between `createUserWithEmailAndPassword` triggering `onAuthStateChanged` and Firestore `setDoc(users/{uid})` completion.
- **Files requiring changes:** Fixed in [`src/context/AuthContext.jsx`](src/context/AuthContext.jsx) and [`src/pages/RegisterPage.jsx`](src/pages/RegisterPage.jsx).
- **Recommended fixes:** Complete; no further changes required.

### 3. User Login and Logout
- **Current implementation status:** `WORKING`
- **Verification:** Verified live via `--live-e2e` (`logout()` followed by `loginWithEmail()` returning verified UID and `"citizen"` role). Login page form validation, show/hide password toggle, error code mapping (`mapAuthError`), Forgot Password route (`/forgot-password`), and Logout confirmation dialog in `AppLayout` are all operational.
- **Problems identified:** Minor potential redirect flicker while `login()` was resolving role claims.
- **Files requiring changes:** Fixed in [`src/pages/LoginPage.jsx`](src/pages/LoginPage.jsx) and [`src/context/AuthContext.jsx`](src/context/AuthContext.jsx).
- **Recommended fixes:** Complete.

### 4. Authentication Persistence
- **Current implementation status:** `WORKING`
- **Verification:** `ensureAuthPersistence()` explicitly sets `browserLocalPersistence`. Verified live in browser QA: citizen session (`rahul`) remained authenticated across full route navigations and reloads.
- **Problems identified:** None.
- **Files requiring changes:** None.
- **Recommended fixes:** Complete.

### 5. Firestore User Profile Creation
- **Current implementation status:** `WORKING`
- **Verification:** Live `--live-e2e` confirmed `/users/{uid}` is written with `uid`, `name`, `email`, `role: "citizen"`, `photoURL`, `createdAt`, `updatedAt`. Security rules verified live:
  - Self-promotion (`role: "admin"`) → `permission-denied`
  - Unauthenticated profile read → `permission-denied`
  - Cross-user profile read (Citizen B reading Citizen A) → `permission-denied`
  - Owner permitted update (`name`) → succeeded.
- **Problems identified:** None.
- **Files requiring changes:** None.
- **Recommended fixes:** Complete.

### 6. Report Submission and Firestore Storage
- **Current implementation status:** `WORKING`
- **Verification:** Confirmed live both by the real citizen submission (`reports/mdyjuIjEk63EcLBuSlky` with all 18 schema fields) and `--live-e2e` creation + permitted edit + security tamper checks (`status`, `priorityScore`, `supportCount`, cross-user edit, citizen delete all returned `permission-denied`).
- **Problems identified:** None in Firestore write path (image attachment behavior covered under #9).
- **Files requiring changes:** None.
- **Recommended fixes:** Complete.

### 7. Report Listing from Firestore
- **Current implementation status:** `WORKING`
- **Verification:** Verified live via `npm run firebase:validate` (all 6 Firestore queries and all 5 composite indexes active) and browser QA on `/` (live KPI count = `1`), `/explore` (real card loaded), and `/dashboard`.
- **Problems identified:** Category-only filtering previously only filtered the newest 12 reports client-side, and empty filtered views showed "No community reports have been submitted yet" copy.
- **Files requiring changes:** Fixed in [`src/services/firebase/firestore.js`](src/services/firebase/firestore.js), [`src/services/firebase/index.js`](src/services/firebase/index.js), and [`src/pages/ExploreIssuesPage.jsx`](src/pages/ExploreIssuesPage.jsx).
- **Recommended fixes:** Complete.

### 8. Report Details Retrieval
- **Current implementation status:** `WORKING`
- **Verification:** Verified live in browser at `/reports/mdyjuIjEk63EcLBuSlky`: title, description, category, status, severity (`4/5 · Severe`), urgency (`5/5 · Immediate`), reporter (`rahul`), address, coordinates (`21.7033, 73.0003`), embedded mini-map, Smart Priority Score gauge + 4 factor bars, support bar, and status history timeline all rendered from live Firestore with zero console errors.
- **Problems identified:** Auxiliary context fetch (`getReportsSnapshot`) previously shared `Promise.all` failure fate with primary report lookup.
- **Files requiring changes:** Fixed in [`src/pages/ReportDetailsPage.jsx`](src/pages/ReportDetailsPage.jsx).
- **Recommended fixes:** Complete.

### 9. Image Upload (Firebase Storage)
- **Current implementation status:** `BLOCKED BY CONFIGURATION`
- **Verification:** Live Storage probe against `civicpulse-hub-2026.firebasestorage.app` returned `storage/unknown` because Cloud Storage has not been provisioned on this Spark-plan project (Firebase requires Blaze plan activation to provision a Storage bucket). Client-side MIME (`JPEG/PNG/WebP`) and 5 MB size validation, `storage.rules`, and optional image-free submission (`imageUrl: null`) are all verified working.
- **Problems identified:**
  1. Firebase Storage bucket is not provisioned on the current Firebase plan.
  2. Before this audit's fix, `uploadBytesResumable` could retry for up to 10 minutes on `storage/unknown` before showing the image-free fallback.
- **Files requiring changes:**
  - Timeout & error classification fixed in [`src/services/firebase/firebase.js`](src/services/firebase/firebase.js) and [`src/services/firebase/storage.js`](src/services/firebase/storage.js).
  - Configuration files requiring user action (depending on chosen plan): [`.env`](.env) and [`firebase.json`](firebase.json).
- **Recommended fixes:**
  - **Option A (Free Spark Plan — recommended for hackathon):** Set `VITE_FIREBASE_STORAGE_ENABLED=false` in `.env` for instant image-optional reports, or add free-tier `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env` (already supported by `storage.js`).
  - **Option B (Blaze Plan):** Enable Storage in Firebase Console → Build → Storage, add `"storage": { "rules": "storage.rules" }` to `firebase.json`, and run `firebase deploy --only storage`.

### 10. Interactive Leaflet Map with Real Report Coordinates
- **Current implementation status:** `WORKING`
- **Verification:** Verified live in browser on `/map` and `/reports/mdyjuIjEk63EcLBuSlky`: OpenStreetMap tiles loaded, 1 real `.civicpulse-map-pin` rendered at real coordinates (`21.7033, 73.0003`), footer reported `1 verified geolocated report plotted`, and clicking the pin opened the popup showing `Pending`, `Medium (58)`, title, address, support count, and working `View Details` navigation. Zero invented coordinates.
- **Problems identified:** None.
- **Files requiring changes:** None.
- **Recommended fixes:** Complete.

### 11. Search and Category Filters
- **Current implementation status:** `WORKING`
- **Verification:** Verified live in browser on `/explore`: `Garbage` pill kept matching card visible, `Roads` pill showed filtered empty state, `All Categories` restored the card, `"garbage"` search matched, and `"zzzznomatch"` showed empty state with `Reset Filters`.
- **Problems identified:** Category-only pagination truncation and misleading empty-state text when filters returned 0 items.
- **Files requiring changes:** Fixed in [`src/services/firebase/firestore.js`](src/services/firebase/firestore.js) and [`src/pages/ExploreIssuesPage.jsx`](src/pages/ExploreIssuesPage.jsx).
- **Recommended fixes:** Complete.

### 12. Priority Score Calculation
- **Current implementation status:** `PARTIALLY WORKING`
- **Verification:** Deterministic 4-factor Smart Priority Engine (`src/services/priorityEngine.js`) verified via unit tests (`Critical: 90`, `Low: 18`, all 4 normalized factors & exact bands) and live browser rendering on `/reports/mdyjuIjEk63EcLBuSlky` (`58 / 100 Medium`: Safety `29/40`, Urgency `25/25`, Community Impact `4/20`, Frequency `0/15`).
- **Problems identified:** On report creation, Firestore stores a baseline `priorityScore = severity * 10 + urgency * 10` (`90` for `severity: 4, urgency: 5`) to satisfy the currently deployed `firestore.rules`, whereas the UI computes and displays the live 4-factor score (`58`, with note `Firestore triage baseline: 90`). Consequently, server-side `Sort: Highest Priority` orders Firestore pages by the initial baseline until an admin syncs the Smart score (though loaded items are sorted by the 4-factor score in the UI).
- **Files requiring changes (optional alignment):** [`firestore.rules`](firestore.rules) and [`src/services/firebase/firestore.js`](src/services/firebase/firestore.js) (only if you want initial Firestore `priorityScore` on create to use a matching 4-factor base formula, or a Cloud Function trigger on Blaze plan to keep stored `priorityScore` synced on every vote).
- **Recommended fixes:** For a Spark-plan hackathon, keeping the deterministic baseline on create + Admin `"Use Smart (score)"` sync button is safe and tamper-proof; alternatively, approve a `firestore.rules` update aligning initial `priorityScore` with `(severity * 8 + urgency * 5 + categoryBaseline)`.

### 13. Duplicate Report Suggestions
- **Current implementation status:** `WORKING`
- **Verification:** Verified via unit tests (`findPotentialDuplicates` matched same-category nearby report `8 m away` with `73% text match` and returned transparent match reasons without auto-merging) and wired live in [`src/pages/ReportIssuePage.jsx`](src/pages/ReportIssuePage.jsx) against real Firestore reports fetched via `getReportsSnapshot({ limitCount: 150 })`.
- **Problems identified:** None.
- **Files requiring changes:** None.
- **Recommended fixes:** Complete.

### 14. Community Voting with Duplicate-Vote Prevention
- **Current implementation status:** `PARTIALLY WORKING`
- **Verification:** Live 2-citizen `--live-e2e` verified:
  - Citizen B atomic `castVote` incremented `supportCount` `0 → 1` and created `/votes/{reportId}_{uidB}`.
  - Second `castVote` by Citizen B blocked (`civicpulse/already-voted`).
  - Direct vote document modification rejected by Firestore rules (`permission-denied`).
  - Direct `supportCount` tampering rejected by Firestore rules (`permission-denied`).
  - Citizen B atomic `removeVote` decremented `supportCount` `1 → 0`.
  - Citizen A self-vote blocked client-side (`civicpulse/cannot-vote-own-report`), and UI accurately showed `"You submitted this report"` for owner `rahul`.
- **Problems identified:** The server-side self-vote prevention rule (`get(report).data.userId != request.auth.uid`) is added locally in [`firestore.rules`](firestore.rules) (line 354) but is **not yet deployed** to Firebase (awaiting your explicit deployment permission).
- **Files requiring changes:** [`firestore.rules`](firestore.rules) (already updated locally; needs `npm run firebase:deploy:rules` after your approval).
- **Recommended fixes:** Approve running `npm run firebase:deploy:rules` to promote this check to **100% WORKING** both client- and server-side.

### 15. Admin Dashboard and Authorization
- **Current implementation status:** `PARTIALLY WORKING`
- **Verification:**
  - **Enforced & Live-Verified:** No public admin signup page exists; `ProtectedRoute requireAdmin` blocks non-admins cleanly; live `--live-e2e` proved citizens cannot self-promote `users/{uid}.role` to `"admin"` (`permission-denied`) and cannot invoke admin report updates (`permission-denied`).
  - **Not yet live-tested (positive path):** No real user account in `civicpulse-hub-2026` currently has `role: "admin"` assigned in Firestore or Firebase Auth custom claims, so rendering `/admin` charts/table and executing an authorized admin write has not been verified live (we strictly did not bypass authentication or security rules).
- **Problems identified:**
  1. Minor: `ProtectedRoute` previously used `<a href="/dashboard">` instead of `<Link>` (fixed).
  2. Minor: Admin priority input lacked `0–100` submission guard (fixed).
  3. Pending setup: At least one trusted admin account must be promoted via Firebase Console or Admin SDK custom claims to test `/admin` live.
- **Files requiring changes:** Minor fixes applied in [`src/components/auth/ProtectedRoute.jsx`](src/components/auth/ProtectedRoute.jsx) and [`src/pages/AdminDashboardPage.jsx`](src/pages/AdminDashboardPage.jsx).
- **Recommended fixes:** Promote your administrator account by opening Firestore Console (`users/{uid}`) and changing `role` from `"citizen"` to `"admin"`, then sign in and visit `/admin`.

### 16. Report Status Updates
- **Current implementation status:** `PARTIALLY WORKING`
- **Verification:**
  - **Verified:** Atomic `adminUpdateReportStatus` transaction, immutable `/updates` security rules, active composite index (`updates`: `reportId ASC, createdAt DESC`), citizen write denial (`permission-denied` verified live), and timeline rendering on `/reports/:reportId` & `/dashboard`.
  - **Not yet live-tested (positive path):** Creating an official `/updates` document as a verified admin awaits promoting one admin account in Firebase Console (same prerequisite as #15).
- **Problems identified:** None in code; blocked from positive live test solely until an admin user exists.
- **Files requiring changes:** None.
- **Recommended fixes:** After promoting an admin account in Firestore Console, open `/admin`, select report `mdyjuIjEk63EcLBuSlky`, change status to `Under Review` with an official update message, and verify the timeline entry appears on `/reports/mdyjuIjEk63EcLBuSlky`.

### 17. Responsive Mobile Interface
- **Current implementation status:** `WORKING`
- **Verification:** Verified live in browser at `390×844` on `/explore` and `/reports/mdyjuIjEk63EcLBuSlky`: `html`/`body`/`main` widths stayed at `384px <= 390px` with zero horizontal overflow, dark navy mobile header rendered cleanly, slide-over navigation drawer opened/closed cleanly with all links and logout button, and zero console errors occurred.
- **Problems identified:** None.
- **Files requiring changes:** None.
- **Recommended fixes:** Complete.

---

## Console, Terminal & Security Rules Summary

- **Browser Console Errors:** `0` across all audited routes (`/`, `/explore`, `/map`, `/reports/:id`, `/login`, `/register`).
- **Vite Dev Server Terminal Errors:** `0`.
- **Production Build (`npm run build`):** Passed cleanly (`✓ built in 14.31s`).
- **Firestore Security Rules Audit:** All core protections live-verified (`37 passed, 0 failed`). One pending local rule enhancement in [`firestore.rules`](firestore.rules#L354) (server-side self-vote prevention) is ready for deployment once you grant permission.
