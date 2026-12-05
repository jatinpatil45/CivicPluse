# CivicPulse — Setup & Deployment Guide

This guide covers complete local development setup, Firebase configuration, admin provisioning, automated testing, and **Vercel production deployment**.

---

## 1. Prerequisites

- **Node.js** `v18+` (verified on `v22.20.0`) and **npm** `v9+`
- **Git**
- **Firebase CLI** (optional for local UI work; required to deploy rules/indexes):
  ```bash
  npm install -g firebase-tools
  firebase login
  ```

---

## 2. Local Installation

```bash
git clone https://github.com/jatinpatil45/CivicPluse.git
cd CivicPluse
npm install
```

Create your local environment file from the template:
```bash
cp .env.example .env
```

Fill in your Firebase Web App values in `.env`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_web_app_id

# Optional: Set to false if staying on the free Spark plan without Firebase Storage
# VITE_FIREBASE_STORAGE_ENABLED=false

# Optional: Free-tier Cloudinary unsigned upload fallback when Storage is disabled
# VITE_CLOUDINARY_CLOUD_NAME=
# VITE_CLOUDINARY_UPLOAD_PRESET=
```

> **Security Reminder:** Never commit `.env` to Git and never put Firebase Admin SDK / service account private keys in `.env` or `src/`.

---

## 3. Firebase Backend Configuration

If connecting to a new Firebase project (see [`FIREBASE_SETUP.md`](./FIREBASE_SETUP.md) for deep details):

1. **Create Firebase Project & Web App** in [Firebase Console](https://console.firebase.google.com/).
2. **Enable Authentication:** Go to **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save**.
3. **Create Firestore Database:** Go to **Build → Firestore Database → Create database → Production mode**.
4. **Update `.firebaserc`** with your project ID if different from `civicpulse-hub-2026`.
5. **Deploy Security Rules & Composite Indexes:**
   ```bash
   npm run firebase:deploy:all
   ```
   Wait 1–2 minutes for the 5 composite indexes in `firestore.indexes.json` to finish building.
6. **Firebase Storage (Optional):**
   - **Blaze plan:** Enable **Build → Storage** in Production mode, add `"storage": { "rules": "storage.rules" }` to `firebase.json`, and run `firebase deploy --only storage`.
   - **Spark plan (free):** Set `VITE_FIREBASE_STORAGE_ENABLED=false` in `.env` (or configure Cloudinary fallback). Report submission remains fully functional with optional image attachments.

---

## 4. Granting Admin Privileges (Trusted Process)

Public registration always creates `citizen` accounts. To promote a trusted administrator:

1. Register the admin's account normally through `/register` so their `/users/{uid}` profile exists.
2. **Spark-plan / Hackathon workflow (Firebase Console):**
   - Open **Firestore Database → `users` → `{uid}`**.
   - Change `role` from `"citizen"` to `"admin"` and save.
   - Sign in (or click **Refresh Session Permissions** on `/profile`) and navigate to `/admin`.
3. **Production workflow (Firebase Auth Custom Claims via trusted server Admin SDK):**
   ```js
   await admin.auth().setCustomUserClaims(uid, { role: "admin", admin: true });
   ```

---

## 5. Running & Validating Locally

```bash
# Start local development server (http://localhost:5173/)
npm run dev

# Validate .env, live Firestore connectivity, composite indexes, and unauth rules
npm run firebase:validate

# Run full 2-citizen live E2E Auth, CRUD, Voting & Security Rules test suite
node scripts/validate-firebase-backend.mjs --live-e2e

# Build production bundle & test production preview locally
npm run build
npm run preview
```

---

## 6. Vercel Deployment Guide

CivicPulse is pre-configured for **Vercel** with [`vercel.json`](./vercel.json), which includes:
- Vite framework & `dist` output configuration.
- **SPA route rewrite** (`/(.*) → /index.html`) so React Router deep links (`/explore`, `/map`, `/dashboard`, `/admin`, `/reports/:reportId`, `/login`, `/register`) never 404 on refresh.
- Standard security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

### Step-by-Step Deployment

1. **Import Repository in Vercel:**
   - Go to [vercel.com/new](https://vercel.com/new) and import `https://github.com/jatinpatil45/CivicPluse`.
   - Confirm settings:
     - **Framework Preset:** `Vite`
     - **Build Command:** `npm run build`
     - **Output Directory:** `dist`
2. **Add Environment Variables in Vercel Project Settings → Environment Variables:**
   Add all six required variables for **Production** (and **Preview** if desired):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - *(Optional, recommended if staying on Spark plan)* `VITE_FIREBASE_STORAGE_ENABLED` = `false`
   - *(Optional Cloudinary fallback)* `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`
3. **Deploy:** Click **Deploy** and note your live production URL (e.g., `https://civic-pluse.vercel.app`).
4. **CRITICAL — Add Your Vercel Domain to Firebase Authorized Domains:**
   1. Open **Firebase Console → Build → Authentication → Settings → Authorized domains**:  
      `https://console.firebase.google.com/project/<your-project-id>/authentication/settings`
   2. Click **Add domain**.
   3. Enter your deployed Vercel hostname (e.g., `civic-pluse.vercel.app` — without `https://`) and click **Add**.
   4. If you attach a custom domain later, add that domain here as well.
   *(Without this step, Firebase Auth operations such as password reset redirects and browser session verification can fail on the deployed domain.)*
5. **Post-Deploy Smoke Check:**
   - Visit `/`, `/explore`, `/map`, `/login`, and directly refresh a deep URL such as `/explore` or `/reports/<id>` to verify `vercel.json` SPA rewrites work cleanly.
   - Sign in, submit a test issue, verify OpenStreetMap tiles load, and inspect browser DevTools console for zero errors.

---

## 7. Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| `Firebase Authentication is not initialized yet` (`auth/configuration-not-found`) | Enable Email/Password under **Firebase Console → Build → Authentication → Sign-in method**. |
| `Missing required environment variable(s)` on startup | Ensure `.env` locally (or Vercel Environment Variables in production) defines all six `VITE_FIREBASE_*` keys and rebuild. |
| `The query requires an index` | Run `npm run firebase:deploy:indexes` and wait ~2 minutes for Firestore to finish building composite indexes. |
| Image upload fails or times out after ~12s | Cloud Storage is not provisioned on the Spark plan. Use **Submit Report Without Image**, set `VITE_FIREBASE_STORAGE_ENABLED=false`, configure Cloudinary fallback, or enable Storage on Blaze. |
| Refreshing `/explore` or `/reports/:id` returns 404 on Vercel | Confirm [`vercel.json`](./vercel.json) is committed at the repository root and redeploy. |
