# CivicPulse — Firebase Backend Setup & Architecture Guide

This document describes the complete Firebase backend configuration, database schema, security architecture, deployment commands, and verification workflow for **CivicPulse** (a community-driven public issue reporting and management platform).

> **Project Created:**
> - **Display Name:** `CivicPulse`
> - **Project ID:** `civicpulse-hub-2026`
> - **Web App:** `CivicPulse Web` (`1:447340227042:web:d394b70b3a402734ac31bb`)
> - **Firebase Console:** https://console.firebase.google.com/project/civicpulse-hub-2026/overview

---

## 1. Firebase Project Creation

If setting up a fresh environment from scratch (or reproducing this project):

1. Go to the Firebase Console: https://console.firebase.google.com/
2. Click **Create a Firebase project** (or **Add project**).
3. Enter display name **`CivicPulse`** and choose a unique **Project ID** (e.g., `civicpulse-hub-2026`).
4. Disable or enable Google Analytics as preferred, then click **Create project**.

*(Alternatively, with an authenticated Firebase CLI: `firebase projects:create <unique-project-id> --display-name "CivicPulse"`.)*

---

## 2. Web Application Registration

1. Open **Project Settings → General → Your apps → Add app → Web (`</>`)**.
2. Enter app nickname **`CivicPulse Web`** and click **Register app**.
3. Copy the six client-side Web SDK configuration values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
4. **Never** generate, commit, or embed Firebase Admin SDK service account private keys in this repository or in frontend code.

---

## 3. Authentication Activation & Role Management

### 3.1 Enable Email/Password Sign-In (Required Console Action)
1. Open **Build → Authentication**:  
   https://console.firebase.google.com/project/civicpulse-hub-2026/authentication/providers
2. Click **Get started** (if Authentication is not initialized yet).
3. Under **Sign-in method → Native providers**, select **Email/Password**.
4. Enable **Email/Password** (leave passwordless email link off unless required) and click **Save**.

### 3.2 Authentication Features Implemented (`src/services/firebase/auth.js`)
- `registerCitizen({ name, email, password, photoURL })` — Always creates `/users/{uid}` with `role: "citizen"`. Performs rollback cleanup if profile creation fails.
- `loginWithEmail({ email, password })` — Authenticates and resolves the user's effective role.
- `logout()` — Ends the active session.
- `sendPasswordReset(email)` — Triggers Firebase password reset email.
- `ensureAuthPersistence()` — Enforces `browserLocalPersistence` in browsers so login persists across reloads.
- `subscribeToAuthState(callback)` — Streams `{ user, profile, role, isAdmin }` for frontend integration.
- `updateUserProfile(uid, { name, photoURL })` — Updates only non-privileged self-editable profile fields.

### 3.3 Trusted Admin Role Assignment (No Self-Promotion)
Normal registrations **always** create `citizen` accounts, and `firestore.rules` strictly forbids any client from creating a user with `role: "admin"` or modifying the `role` field.

Grant admin privileges **only** via a trusted administrative process:

- **Option A — Firebase Console (Spark-plan friendly, zero backend code):**
  1. Have the administrator sign up normally via `registerCitizen` so their `/users/{uid}` document exists.
  2. Open **Firestore Database → `users` → `{uid}`** in the Firebase Console:  
     https://console.firebase.google.com/project/civicpulse-hub-2026/firestore/data
  3. Change the `role` field from `"citizen"` to `"admin"` and save.
- **Option B — Firebase Auth Custom Claims (Recommended for production scale):**
  From a trusted server environment (never the frontend or client repo), use Firebase Admin SDK:
  ```js
  await admin.auth().setCustomUserClaims(uid, { role: "admin", admin: true });
  ```
  Then have the admin call `refreshAuthSession()` (or sign out and back in). `firestore.rules` accepts both custom claims (`request.auth.token.admin == true` / `request.auth.token.role == 'admin'`) and the protected `/users/{uid}.role == 'admin'` field.

---

## 4. Cloud Firestore Architecture

### Collections & Schema (`src/services/firebase/firestore.js`)

| Collection | Document ID | Fields |
| :--- | :--- | :--- |
| `users` | `{uid}` | `uid`, `name`, `email`, `role` (`"citizen"` \| `"admin"`), `photoURL`, `createdAt`, `updatedAt` |
| `reports` | Auto ID (`{reportId}`) | `reportId`, `userId`, `userName`, `title`, `description`, `category`, `latitude`, `longitude`, `address`, `imageUrl`, `severity` (`1..5`), `urgency` (`1..5`), `priorityScore`, `status`, `duplicateOf`, `supportCount`, `createdAt`, `updatedAt` |
| `votes` | `{reportId}_{userId}` | `voteId`, `reportId`, `userId`, `createdAt` |
| `updates` | Auto ID (`{updateId}`) | `updateId`, `reportId`, `message`, `oldStatus`, `newStatus`, `updatedBy`, `createdAt` |

### Allowed Enum Values
- **Categories:** `Roads`, `Garbage`, `Streetlights`, `Water Leakage`, `Drainage`, `Public Safety`, `Other`
- **Statuses:** `Pending`, `Under Review`, `In Progress`, `Resolved`, `Rejected`

### Atomic Voting & Duplicate Prevention
- Vote document IDs are deterministic: `${reportId}_${userId}`.
- `castVote(reportId)` and `removeVote(reportId)` execute inside a Firestore `runTransaction`.
- `firestore.rules` uses `exists()` / `existsAfter()` / `getAfter()` so:
  - A user can cast **at most one vote** per report.
  - Citizens **cannot** modify `supportCount` directly outside an atomic vote/unvote transaction.
  - Votes are immutable (`allow update: if false`).

---

## 5. Firebase Storage Setup (Optional & Spark-Plan Safe)

Production-ready rules are prepared in [`storage.rules`](./storage.rules):
- Authenticated users can upload **only** under `reports/{userId}/{reportId}/{uniqueToken}.{ext}`.
- Allowed formats: `image/jpeg`, `image/png`, `image/webp` (SVGs and scripts are rejected).
- Maximum file size: **5 MB**.
- Overwrites are disabled (`allow update: if false` and `resource == null`).
- Public single-file `get` is enabled for report photos while directory listing (`list`) and all other paths are denied.

### If Firebase Storage Is Available (Blaze Plan)
1. Enable Storage in Firebase Console → **Build → Storage → Get started** (Production mode).
2. Add `"storage": { "rules": "storage.rules" }` to `firebase.json`.
3. Deploy rules:
   ```powershell
   firebase deploy --only storage
   ```

### If Staying on the Free Spark Plan (Storage Unavailable)
Firebase projects on the free Spark plan may prompt for a Blaze upgrade to provision a Cloud Storage bucket. **This does not block CivicPulse:**
- `src/services/firebase/storage.js` automatically detects unprovisioned buckets and supports two non-blocking alternatives:
  1. **Cloudinary Free Tier Fallback:** Add `VITE_FIREBASE_STORAGE_ENABLED=false`, `VITE_CLOUDINARY_CLOUD_NAME`, and `VITE_CLOUDINARY_UPLOAD_PRESET` (unsigned preset restricted to images <= 5 MB) in `.env`. `uploadReportImage()` will route uploads automatically to Cloudinary and return a standard `https://` `imageUrl`.
  2. **Image-Optional Reports:** Set `VITE_FIREBASE_STORAGE_ENABLED=false` and submit reports with `imageUrl: null` (fully valid under `firestore.rules`).

---

## 6. Environment Variable Configuration

1. Copy `.env.example` to `.env` (already configured locally for `civicpulse-hub-2026`):
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
2. `.env` is ignored by `.gitignore` and must never be committed to Git.
3. Never place Firebase Admin SDK credentials in `.env` or anywhere under `src/`.

---

## 7. Security Rules Deployment

[`firestore.rules`](./firestore.rules) enforces:
- Public read access for `reports` and `updates`; private self/admin read access for `users` and `votes`.
- Authenticated-only report creation with locked initial state (`status: "Pending"`, `supportCount: 0`, `duplicateOf: null`, deterministic `priorityScore = severity * 10 + urgency * 10`).
- Citizen edits restricted to their own reports (while `Pending` or `Under Review`) and **only** permitted fields (`title`, `description`, `category`, `latitude`, `longitude`, `address`, `imageUrl`).
- Citizens blocked from directly altering `priorityScore`, `supportCount`, `status`, `duplicateOf`, `severity`, `urgency`, or `role`.
- Trusted admin verification required for status changes, triage fields, report deletion, and creating immutable audit records in `updates`.
- Default deny fallback (`match /{document=**} { allow read, write: if false; }`).

### Deploy / Re-Deploy Security Rules
```powershell
npm run firebase:deploy:rules
# or:
firebase deploy --only firestore:rules
```

*(You can also inspect or publish rules manually in Firebase Console → **Firestore Database → Rules**.)*

---

## 8. Database Indexes Deployment

[`firestore.indexes.json`](./firestore.indexes.json) defines only the **composite indexes** required by CivicPulse queries:

| Query Purpose | Collection | Fields | Index Type |
| :--- | :--- | :--- | :--- |
| Reports by creation date | `reports` | `createdAt DESC` | Automatic single-field (built-in) |
| Reports by category & status | `reports` | `category ASC`, `status ASC`, `createdAt DESC` | Composite (`firestore.indexes.json`) |
| Reports by priority score | `reports` | `priorityScore DESC`, `createdAt DESC` | Composite (`firestore.indexes.json`) |
| Reports by user ID & creation date | `reports` | `userId ASC`, `createdAt DESC` | Composite (`firestore.indexes.json`) |
| Reports by status & creation date | `reports` | `status ASC`, `createdAt DESC` | Composite (`firestore.indexes.json`) |
| Official updates per report | `updates` | `reportId ASC`, `createdAt DESC` | Composite (`firestore.indexes.json`) |

### Deploy Indexes
```powershell
npm run firebase:deploy:indexes
# or deploy both rules & indexes together:
npm run firebase:deploy:all
```

---

## 9. Testing & Validation Instructions

### 9.1 Baseline Backend Validation (Config + Live Firestore + Indexes + Unauth Security Rules)
```powershell
npm run firebase:validate
```

### 9.2 Full Live End-to-End Security Rules & Auth Test Suite
Once **Email/Password Authentication** is enabled in Firebase Console (Section 3.1), run:
```powershell
node scripts/validate-firebase-backend.mjs --live-e2e
```
This live test verifies:
1. Citizen registration creates `/users/{uid}` with `role: "citizen"`.
2. Citizen self-escalation to `role: "admin"` is **denied** (`permission-denied`).
3. Citizen profile update succeeds for permitted fields (`name`).
4. Citizen report creation succeeds with locked initial defaults.
5. Citizen report edit succeeds for permitted fields (`address`).
6. Citizen direct tampering with `status`, `priorityScore`, and `supportCount` is **denied** (`permission-denied`).
7. Atomic `castVote` increments `supportCount` to `1`; duplicate vote is **blocked**; `removeVote` decrements back to `0`.
8. Non-admin call to `adminUpdateReportStatus` / `updates` creation is **denied** (`permission-denied`).
9. Citizen report deletion is **denied** (`permission-denied`).
10. Logout + re-login succeeds, and the temporary test Auth user is cleaned up automatically.

### 9.3 Admin Workflow Test (After Promoting One Account via Console)
1. Register an admin user normally via `registerCitizen`, then change `users/{uid}.role` to `"admin"` in Firebase Console.
2. Sign in as that user and call `adminUpdateReportStatus({ reportId, newStatus: "Under Review", message: "Assigned to ward engineer." })`.
3. Confirm in Firestore Console that:
   - `reports/{reportId}.status` changed to `"Under Review"`.
   - A new immutable document was created in `updates/` with `oldStatus: "Pending"`, `newStatus: "Under Review"`, and `updatedBy: adminUid`.
