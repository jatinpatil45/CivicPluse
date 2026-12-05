# CivicPulse — Features Specification

Every feature below is backed by real Firebase services (Authentication, Cloud Firestore, Security Rules, and optional Storage/Cloudinary) with zero hardcoded metrics or mock fallbacks.

---

## 1. Public Experience

### Landing Page (`/`)
- Full-bleed twilight waterfront cityscape hero (`Report. Prioritize. Resolve.`) with clear CTAs (`Report an Issue`, `Explore Issues`) and top navigation.
- **Live Community Impact Snapshot:** Queries real Cloud Firestore reports to display Total Reports Logged, Active In Progress, Issues Resolved (with calculated resolution rate), and Total Community Supports.
- **Problem Categories Grid:** Direct quick-filter links into `/explore?category=...` across Roads, Garbage, Streetlights, Water Leakage, Drainage, and Public Safety.
- **How CivicPulse Works & Platform Features:** Clear 3-step citizen workflow and accountability highlights.

### Explore Community Issues (`/explore`)
- Instant keyword search across titles, descriptions, and addresses.
- Category quick-filter pills (`All Categories`, `Roads`, `Garbage`, `Streetlights`, `Water Leakage`, `Drainage`, `Public Safety`, `Other`) synced with URL query parameters.
- Status filter (`Pending`, `Under Review`, `In Progress`, `Resolved`, `Rejected`), Severity filter (`1–5`), and Sort selector (`Newest First`, `Highest Priority`).
- Server-side Firestore queries using automatic and composite indexes with cursor-based `Load More` pagination.

### Interactive Issue Map (`/map`)
- Powered by **React Leaflet** and **OpenStreetMap** tiles.
- Plots only reports with validated latitude/longitude coordinates (never invents locations).
- Custom inline SVG map pins color-coded by either **Status** or **Category** (toggleable) with live legend and plotted marker count.
- Clicking any marker opens a summary popup with optional photo, status badge, Smart Priority badge, address, support count, and direct `View Details` link.
- Optional **My Location** GPS centering (permission requested only on click; never required to browse).

### Report Details (`/reports/:reportId`)
- Complete issue presentation: title, description, category, status, reporter name, submission timestamp, severity/urgency levels, optional photo with full-size viewer link, and embedded OpenStreetMap preview.
- **Smart Priority Breakdown Card:** Circular 0–100 gauge, tier badge, and 4 normalized factor progress bars with per-factor explanations.
- **Community Support Bar:** Displays live supporter count and lets authenticated non-author citizens cast or undo a verified vote atomically.
- **Permitted Citizen Editing:** Allows the report's creator to edit non-privileged fields (`title`, `description`, `category`, `address`) while status is `Pending` or `Under Review`.
- **Official Status Update History:** Public chronological timeline of immutable admin status transitions and notes from `/updates`.

---

## 2. Authentication & Profile Management

- **Email/Password Registration (`/register`):** Validates Full Name, Email, Password, and Confirm Password; atomically creates Firebase Auth user + Firestore `/users/{uid}` document with hardcoded `role: "citizen"` (with rollback cleanup if Firestore write fails).
- **Login (`/login`) & Forgot Password (`/forgot-password`):** Firebase Auth sign-in with show/hide password toggle, user-friendly error mapping, and Firebase password reset emails.
- **Session Persistence:** Explicitly configured with `browserLocalPersistence` so authenticated sessions persist across page reloads.
- **Protected & Role-Based Routes:** `ProtectedRoute` redirects guests to `/login` (preserving intended destination) and restricts `/admin` to verified administrators.
- **My Profile (`/profile`):** View account metadata, role badge, live citizen activity stats (`Reports Submitted`, `Supports Received`, `Resolution Rate`), refresh session permissions, and edit permitted fields (`name`, `photoURL`) while `email` and `role` remain locked.

---

## 3. Citizen Dashboard & Issue Reporting

### Citizen Dashboard (`/dashboard`)
- Dark-navy personalized welcome banner with 4 live Firestore KPI cards (`My Total Reports`, `Pending`, `In Progress`, `Resolved`).
- **My Recent Reports:** Direct status tracking list for the signed-in citizen's submissions.
- **Community Impact Ring (Recharts):** Visual citywide resolution rate ring derived from live Firestore counts.
- **Community Activity & Recent Official Updates:** Live public activity feed and latest admin status transitions.

### Report an Issue (`/report`)
- Full client- and server-validated form: Title, Category, Severity (`1–5`), Urgency (`1–5`), Description, Address, Map Coordinates, and Optional Image.
- **Interactive Location Picker:** Click anywhere on OpenStreetMap, drag the marker pin, search by street/landmark via Nominatim, or use browser GPS—automatically reverse-geocoding and updating the Location Address field on every pin change.
- **Live Smart Priority Preview:** Updates in real time as Category, Severity, Urgency, and Location change.
- **Pre-Submission Duplicate Suggestions:** Compares draft category, normalized keywords, and geographic proximity against live Firestore reports and displays `"Similar reports may already exist."` with external links to open existing reports (never auto-merges).
- **Optional Validated Image Upload:** Checks MIME type (`JPEG`, `PNG`, `WebP`) and size (`<= 5 MB`), shows upload progress, and gracefully handles unprovisioned Spark-plan Storage via Cloudinary fallback or 1-click **Submit Report Without Image**.
- Redirects directly to `/reports/:reportId` only after Cloud Firestore confirms the write.

---

## 4. Prioritization, Voting & Governance

### Explainable Smart Priority Engine (`src/services/priorityEngine.js`)
- Deterministic, transparent 100-point rule-based scoring (not AI):
  - Safety Risk (`40 pts`) + Urgency (`25 pts`) + Community Impact (`20 pts`) + Verified Nearby Report Frequency (`15 pts`).
- Priority tiers: **Critical** (`80–100`), **High** (`60–79`), **Medium** (`35–59`), **Low** (`0–34`).

### Atomic Community Support (`castVote` / `removeVote`)
- Deterministic vote keys (`{reportId}_{userId}`) inside Firestore `runTransaction` ensure a citizen can vote at most once per report.
- Prevents citizens from voting on their own reports and prevents direct tampering with `supportCount`.

### Admin Dashboard (`/admin`)
- Protected by `ProtectedRoute requireAdmin` and server-side `firestore.rules`.
- 6 live KPI cards (`Total`, `Pending`, `Under Review`, `In Progress`, `Resolved`, `High Priority`).
- **Recharts Analytics:** Submission/Resolution Trend Area Chart and Category Distribution Donut Chart.
- **Searchable Triage Table & Review Drawer:** Filter by search, category, status, or priority tier; inspect attached photos; synchronize calculated Smart Priority scores; update report status + publish immutable citizen-facing update messages in one atomic Firestore transaction; view full audit history.

---

## 5. UX, Accessibility & Reliability

- Dark navy sidebar + light neutral SaaS dashboard layout with responsive mobile top bar and slide-over drawer.
- Top-level React `ErrorBoundary` preventing white-screen crashes in production.
- Loading skeletons (`CardSkeleton`, `KpiSkeleton`, `TableSkeleton`), contextual empty states, retryable error banners, accessible toast notifications, and confirmation dialogs.
