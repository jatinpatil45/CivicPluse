# CivicPulse

> **Report. Prioritize. Resolve.**  
> A community-driven public issue reporting, prioritization, and civic resolution management platform built with React, Vite, Tailwind CSS, React Leaflet, OpenStreetMap, and Firebase.
>
> **Live Demo:** https://civicpluse-mu.vercel.app/

---

## 1. Project Introduction

**CivicPulse** connects residents and municipal administrators through a single transparent workflow. Citizens can report local infrastructure and safety problems—such as potholes, garbage accumulation, broken streetlights, water leakages, blocked drainage, and public safety hazards—with exact OpenStreetMap coordinates and optional photo evidence. Neighbors can discover nearby issues on an interactive map, support high-impact reports with verified one-person-one-vote backing, and follow timestamped official status updates from submission through resolution.

---

## 2. Problem Statement

Municipal issue reporting today suffers from four recurring breakdowns:

- **Fragmented channels:** Citizen complaints are scattered across phone calls, social media posts, and paper forms with no structured location or severity metadata.
- **Duplicate noise:** Dozens of residents report the same pothole or outage separately without knowing an active ticket already exists.
- **Opaque prioritization:** High-safety hazards often sit behind lower-risk complaints because triage relies on manual guesswork rather than explainable criteria.
- **Zero status visibility:** Residents rarely learn whether a complaint was reviewed, assigned, or resolved, eroding civic trust.

---

## 3. Solution

CivicPulse replaces ad-hoc complaint handling with a structured, auditable civic operations platform:

1. **Geotagged Citizen Reporting:** Interactive OpenStreetMap pin picker (click, drag, search, or browser GPS) paired with structured categories, severity/urgency scales, and optional validated photo uploads.
2. **Pre-Submission Duplicate Suggestions:** Deterministic keyword, category, and geographic proximity checks alert reporters to nearby similar issues so they can support existing reports instead of duplicating them.
3. **Explainable Smart Priority Engine:** A deterministic 100-point weighted model (Safety Risk `40` + Urgency `25` + Community Impact `20` + Verified Nearby Frequency `15`) ranks issues transparently without black-box claims.
4. **Tamper-Resistant Community Support & Governance:** Atomic Firestore transactions and production-minded `firestore.rules` enforce one vote per citizen per report, immutable official status update logs, and trusted server-verified admin privileges.

---

## 4. Key Features

- **Public Landing Page:** Live Firestore community impact metrics, issue categories, workflow explainer, and clear calls to action.
- **Secure Role-Based Authentication:** Firebase Email/Password registration (always `citizen`), login, password reset, persistent sessions, and protected routes (no public admin signup).
- **Citizen Dashboard & Profile:** Live Firestore KPIs (`Total`, `Pending`, `In Progress`, `Resolved`), community resolution progress ring, recent official updates feed, and permitted-field profile editing.
- **Issue Reporting Flow:** Interactive Leaflet location picker with draggable pin and reverse-geocoded address auto-update, live Smart Priority preview, duplicate report suggestions, and optional image upload (with Spark-plan fallback).
- **Explore Community Issues:** Search, category quick-filter pills, status/severity filters, Newest & Highest Priority sorting, and cursor pagination.
- **Interactive OpenStreetMap View:** Color-coded status/category markers plotted strictly from verified report coordinates, filter controls, optional browser geolocation, and rich detail popups.
- **Report Details & Atomic Voting:** Photo preview, Smart Priority Score gauge with 4-factor breakdown bars, mini-map, one-vote-per-user support button, permitted citizen edits, and immutable status update timeline.
- **Admin Dashboard:** 6 live KPI cards, Recharts trend and category analytics, searchable triage queue, and review drawer for image verification, priority synchronization, and atomic status/history updates.

See [`FEATURES.md`](./FEATURES.md) for the complete capability matrix and [`PROJECT_OVERVIEW.md`](./PROJECT_OVERVIEW.md) for deep architecture notes.

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, React Router DOM 6, Tailwind CSS 3, Lucide React |
| **Maps & Geolocation** | React Leaflet 4, Leaflet 1.9, OpenStreetMap tiles, Nominatim geocoding |
| **Data Visualization** | Recharts 2 (Area trend chart, Donut category chart, Impact ring) |
| **Backend & Database** | Firebase Authentication, Cloud Firestore, Firebase Storage (optional) |
| **Security & Indexing** | Cloud Firestore Security Rules (`firestore.rules`), Storage Rules (`storage.rules`), Composite Indexes (`firestore.indexes.json`) |
| **Deployment Ready** | Vercel (`vercel.json` with SPA routing rewrites & security headers) |

---

## 6. Architecture

```mermaid
flowchart LR
  U["Citizen / Admin Browser"] --> FE["React + Vite + Tailwind SPA"]
  FE --> PE["Smart Priority Engine (Deterministic 0-100)"]
  FE --> DD["Duplicate Suggestion Engine (Text + Haversine)"]
  FE --> MAP["React Leaflet + OpenStreetMap"]
  FE --> AUTH["Firebase Authentication (Email/Password)"]
  FE --> FS["Cloud Firestore (users, reports, votes, updates)"]
  FE --> ST["Firebase Storage (Optional / Cloudinary Fallback)"]
  FS --> RULES["firestore.rules (RBAC + Atomic Vote Integrity)"]
```

- **Client-side service layer** (`src/services/firebase/`): Centralizes SDK initialization (`firebase.js`), authentication & role resolution (`auth.js`), Firestore CRUD/transactions/queries (`firestore.js`), and validated media upload with Spark-plan fallback (`storage.js`).
- **Firestore collections:**
  - `users/{uid}` — Protected citizen/admin profile records (`role` immutable from client).
  - `reports/{reportId}` — Public civic issue records with locked initial state and server timestamps.
  - `votes/{reportId}_{userId}` — Deterministic single-vote records synced atomically with `reports.supportCount`.
  - `updates/{updateId}` — Immutable admin-authored official status transition audit logs.

---

## 7. Firebase Setup

Full step-by-step backend setup instructions live in [`FIREBASE_SETUP.md`](./FIREBASE_SETUP.md) and [`SETUP_GUIDE.md`](./SETUP_GUIDE.md). Summary:

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/) and register a Web App.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Provision **Cloud Firestore** in Production mode.
4. Copy `.env.example` to `.env` and populate your six `VITE_FIREBASE_*` values.
5. Deploy security rules and composite indexes:
   ```bash
   firebase deploy --only firestore
   ```
6. *(Optional)* Enable Firebase Storage (Blaze plan) and deploy `storage.rules`, or set `VITE_FIREBASE_STORAGE_ENABLED=false` (optionally with Cloudinary unsigned preset keys) to run completely on the free Spark plan.
7. Promote an administrator via a trusted process (Firestore Console `users/{uid}.role = "admin"` or Firebase Auth custom claims via Admin SDK).

---

## 8. Installation & Local Development

### Prerequisites
- Node.js `>= 18` (tested on Node `v22.20.0`)
- npm `>= 9`
- Firebase CLI (`npm install -g firebase-tools`) for deploying rules/indexes

### Quick Start
```bash
# 1. Clone the repository
git clone https://github.com/jatinpatil45/CivicPluse.git
cd CivicPluse

# 2. Install dependencies
npm install

# 3. Configure local environment variables
cp .env.example .env
# Edit .env with your Firebase Web SDK keys (never commit .env)

# 4. Validate Firebase connectivity, composite indexes, and rules
npm run firebase:validate

# 5. Start the Vite development server
npm run dev
```

Open **http://localhost:5173/** in your browser.

### Useful Scripts
- `npm run dev` — Start local Vite dev server
- `npm run build` — Build route-split production bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm test` — Run 26 offline unit & security regression tests (`node --test`)
- `npm run lint` — Run ESLint + React Hooks + `jsx-a11y` accessibility checks
- `npm run firebase:validate` — Verify `.env`, live Firestore queries, active indexes, and unauth rules
- `node scripts/validate-firebase-backend.mjs --live-e2e` — Run full 2-citizen live Auth + Firestore + Voting + Security Rules test suite
- `npm run firebase:deploy:rules` — Deploy `firestore.rules`
- `npm run firebase:deploy:indexes` — Deploy `firestore.indexes.json`

### Evaluation Criteria Alignment
| Parameter | How CivicPulse Addresses It | Verification Command |
| :--- | :--- | :--- |
| **Code Quality** | Modular React architecture (`pages/`, `components/`, `services/`, `context/`, `utils/`), zero unused imports/deps, React `ErrorBoundary`, ESLint v9 + React Hooks rules passing with 0 errors. | `npm run lint` |
| **Security** | Production `firestore.rules` (RBAC, citizen-only registration, immutable roles, atomic `existsAfter`/`getAfter` vote sync, immutable `updates`, default-deny), `storage.rules`, Vercel security headers (`HSTS`, `Permissions-Policy`, `X-Frame-Options`, `nosniff`), zero committed secrets. | `npm test` & `npm run firebase:validate` |
| **Efficiency** | Route-level `React.lazy` code splitting (Landing Page avoids loading Leaflet/Recharts up front), manual vendor chunks, `useDeferredValue` search/duplicate filtering, lazy-loaded images, bounded Firestore queries & composite indexes, `AbortController` geocoding cancellation. | `npm run build` |
| **Testing** | 26 automated offline unit & security regression tests (`node:test`) covering Priority Engine, Duplicate Detection, formatters/storage validation, and rules invariants, plus a 37-check live 2-citizen Firebase E2E validator. | `npm test` |
| **Accessibility** | WCAG 2.1 AA landmarks (`<main>`, `<nav>`, `<header>`, `<footer>`), skip-to-main-content links, keyboard `Escape` modal/drawer dismissal, `aria-invalid`/`aria-describedby` form errors, `aria-live` toasts, `focus-visible` outlines, `prefers-reduced-motion` support, and `eslint-plugin-jsx-a11y` passing with 0 errors. | `npm run lint` |
| **Problem Statement Alignment** | Complete end-to-end civic platform (*Report. Prioritize. Resolve.*) with 7 issue categories, OpenStreetMap geolocation, explainable 100-pt priority scoring, duplicate suggestions, atomic community support, citizen dashboard, and role-protected admin triage console. | Live at [civicpluse-mu.vercel.app](https://civicpluse-mu.vercel.app/) |

### Deploying to Vercel
See [`SETUP_GUIDE.md`](./SETUP_GUIDE.md#6-vercel-deployment-guide) for full Vercel instructions, environment variable setup, and adding your Vercel URL to **Firebase Authorized Domains**.

---

## 9. Screenshots

Captured directly from the live production deployment at [civicpluse-mu.vercel.app](https://civicpluse-mu.vercel.app/):

### Landing Page (`/`)
![CivicPulse Landing Page](docs/screenshots/landing.png)

### Explore Community Issues (`/explore`)
![Explore Community Issues](docs/screenshots/explore.png)

### Interactive Issue Map (`/map`)
![Interactive Issue Map](docs/screenshots/issue-map.png)

### Report Details & Smart Priority Breakdown (`/reports/:reportId`)
![Report Details and Priority Breakdown](docs/screenshots/report-details.png)

### Authentication (`/login` & `/register`)
| Sign In (`/login`) | Citizen Registration (`/register`) |
| :---: | :---: |
| ![CivicPulse Login](docs/screenshots/login.png) | ![CivicPulse Register](docs/screenshots/register.png) |

> Authenticated dashboards (`/dashboard`, `/report`, `/profile`) and the role-protected Admin Console (`/admin`) are live after signing in at [civicpluse-mu.vercel.app/login](https://civicpluse-mu.vercel.app/login).

---

## 10. Future Scope

- **Cloud Functions Priority Automation:** Automatically recompute and persist `priorityScore` server-side whenever a vote or nearby report is added.
- **Push & Email Notifications:** Notify reporters automatically when an administrator transitions their report status or publishes an official update.
- **Department Routing & SLA Tracking:** Assign reports to specialized municipal departments (Public Works, Sanitation, Electrical, Water Board) with SLA breach alerts.
- **Verified Photo Compression & Storage:** Client-side WebP compression before upload and multi-photo galleries (before/after resolution evidence).
- **Multilingual & Accessibility Support:** Regional language localization and screen-reader map table fallbacks for broader citizen inclusion.
- **Open Civic Data API / CSV Export:** Allow administrators to export anonymized ward-level analytics for public transparency portals.

---

## Additional Documentation

- [`PROJECT_OVERVIEW.md`](./PROJECT_OVERVIEW.md) — Architecture, data model, priority & duplicate engines, and hackathon demo script
- [`SETUP_GUIDE.md`](./SETUP_GUIDE.md) — End-to-end local setup, admin onboarding, testing, and Vercel deployment guide
- [`FEATURES.md`](./FEATURES.md) — Complete feature specification and security guarantees
- [`FIREBASE_SETUP.md`](./FIREBASE_SETUP.md) — Detailed Firebase backend configuration & rules reference
- [`FUNCTIONALITY_AUDIT.md`](./FUNCTIONALITY_AUDIT.md) — Live QA verification report across all 17 system capabilities
