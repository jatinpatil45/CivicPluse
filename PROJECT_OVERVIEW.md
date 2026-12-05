# CivicPulse — Project Overview & Technical Architecture

## 1. Vision & Civic Mission

**CivicPulse** (*Report. Prioritize. Resolve.*) is a modern civic-technology web platform engineered to close the feedback loop between citizens and municipal operations teams. Rather than treating public infrastructure complaints as isolated support tickets, CivicPulse organizes issues geographically, scores urgency transparently, prevents duplicate fragmentation, and exposes every official status change on a public timeline.

---

## 2. Core User Personas & Workflows

### Public Visitor (Unauthenticated)
- Explores live community impact statistics on `/` pulled directly from Cloud Firestore.
- Browses, searches, and filters public reports on `/explore`.
- Inspects geolocated issues on the interactive OpenStreetMap view (`/map`).
- Reads full issue details, Smart Priority Score breakdowns, and official status histories on `/reports/:reportId`.

### Authenticated Citizen (`role: "citizen"`)
- Registers via Email/Password (`/register`) — always assigned `citizen` role both in client code and server-side `firestore.rules`.
- Tracks personal submissions and citywide resolution rates on `/dashboard`.
- Submits new issues on `/report` with click/drag/GPS OpenStreetMap pinning, reverse-geocoded addresses, live duplicate suggestions, live priority scoring preview, and optional photo upload.
- Supports other citizens' reports with atomic one-vote-per-user transactions (`castVote` / `removeVote`) while prevented from voting on own reports.
- Edits only permitted fields (`title`, `description`, `category`, `address`) on own reports while still `Pending` or `Under Review`.
- Manages non-privileged profile details (`name`, `photoURL`) on `/profile`.

### Verified Administrator (`role: "admin"`)
- Provisioned exclusively via a trusted administrative process (Firebase Console `users/{uid}.role = "admin"` or Firebase Auth custom claims via Admin SDK — never via public signup).
- Monitors 6 live operational KPIs (`Total`, `Pending`, `Under Review`, `In Progress`, `Resolved`, `High Priority`) on `/admin`.
- Analyzes submission trends and category distributions via Recharts analytics.
- Reviews submitted evidence images, synchronizes Smart Priority scores, updates report statuses (`Pending → Under Review → In Progress → Resolved / Rejected`), and publishes immutable official citizen-facing updates to `/updates`.

---

## 3. Data Architecture (Cloud Firestore)

| Collection | Document Key | Purpose & Key Fields |
| :--- | :--- | :--- |
| `users` | `{uid}` | Private user profiles: `uid`, `name`, `email`, `role` (`citizen` \| `admin`), `photoURL`, `createdAt`, `updatedAt`. |
| `reports` | Auto ID (`{reportId}`) | Public issue submissions: `reportId`, `userId`, `userName`, `title`, `description`, `category` (7 enums), `latitude`, `longitude`, `address`, `imageUrl`, `severity` (`1..5`), `urgency` (`1..5`), `priorityScore`, `status` (5 enums), `duplicateOf`, `supportCount`, `createdAt`, `updatedAt`. |
| `votes` | `{reportId}_{userId}` | Deterministic vote ledger guaranteeing at most one vote per citizen per report: `voteId`, `reportId`, `userId`, `createdAt`. |
| `updates` | Auto ID (`{updateId}`) | Immutable official resolution audit log: `updateId`, `reportId`, `message`, `oldStatus`, `newStatus`, `updatedBy`, `createdAt`. |

### Composite Indexes (`firestore.indexes.json`)
- `reports`: `(category ASC, status ASC, createdAt DESC)`
- `reports`: `(priorityScore DESC, createdAt DESC)`
- `reports`: `(userId ASC, createdAt DESC)`
- `reports`: `(status ASC, createdAt DESC)`
- `updates`: `(reportId ASC, createdAt DESC)`
- Single-field queries (`reports.createdAt DESC`, `reports.category == X`, `updates.createdAt DESC`) use Firestore's built-in automatic single-field indexes.

---

## 4. Deterministic Intelligence Engines

### Smart Priority Engine (`src/services/priorityEngine.js`)
A transparent, deterministic 0–100 rule-based engine (explicitly **not** an AI model). Each factor is normalized to `[0, 1]` before applying its weight:

| Factor | Max Points | Formula Basis |
| :--- | :---: | :--- |
| **Safety Risk** | `40` | 75% reported severity (`1..5`) + 25% intrinsic category hazard baseline (`Public Safety` highest, `Other` lowest). |
| **Urgency** | `25` | Direct normalization of reported urgency (`1..5`). |
| **Community Impact** | `20` | 70% verified `supportCount` (saturated at 20 supporters) + 30% category public-reach baseline. |
| **Verified Report Frequency** | `15` | Count of active same-category reports within `2.0 km` (Haversine distance), saturated at 5 matches. |

**Priority Tiers:** `Critical` (`80–100`) · `High` (`60–79`) · `Medium` (`35–59`) · `Low` (`0–34`).

### Duplicate Suggestion Engine (`src/services/duplicateDetection.js`)
Evaluates draft title, description, category, and coordinates against recent live Firestore reports using:
- Exact category matching (`+0.25`)
- Normalized stop-word-filtered token similarity (Jaccard + containment blend, up to `+0.45`)
- Geographic Haversine proximity (`<= 150 m` full weight through `<= 3 km` decay, up to `+0.30`)

Reports exceeding the similarity threshold are surfaced before submission with transparent match reasons and links to open the existing report. CivicPulse **never** auto-merges reports and does not claim semantic AI matching.

---

## 5. Security Architecture

- **Zero Secrets in Client Code:** Only public Firebase Web SDK identifiers are loaded via `VITE_FIREBASE_*` environment variables; `.env` and Admin SDK key patterns are blocked by `.gitignore`.
- **Server-Side Role Integrity:** `firestore.rules` locks `users/{uid}` creation to `role == 'citizen'`, prevents any client update to `role`, and denies client profile deletion.
- **Protected Report Fields:** Citizens cannot directly modify `status`, `priorityScore`, `supportCount`, `severity`, `urgency`, or `duplicateOf`.
- **Atomic Vote Counter Integrity:** `reports/{reportId}.supportCount` can only increment/decrement by `1` inside an atomic transaction paired with creating/deleting `/votes/{reportId}_{uid}` (enforced via `exists()`, `existsAfter()`, and `getAfter()` in `firestore.rules`).
- **Immutable Audit Trail:** Only trusted admins (`request.auth.token.admin == true`, `request.auth.token.role == 'admin'`, or console-managed `users/{uid}.role == 'admin'`) can change report statuses or create `/updates` documents; updates cannot be edited or deleted.

---

## 6. Recommended 3-Minute Hackathon Demo Flow

1. **Landing Page (`/`):** Highlight the twilight hero, problem statement, and live Firestore community impact counters.
2. **Citizen Registration & Report (`/register` → `/report`):** Create a citizen account, pin an issue on OpenStreetMap (demonstrating draggable pin + auto-updated address), show the live Smart Priority breakdown and Duplicate Suggestion alert, and submit to Firestore.
3. **Explore & Interactive Map (`/explore` → `/map` → `/reports/:id`):** Filter by category/search, click the live map marker popup, and inspect the full 4-factor Priority Score breakdown and status timeline.
4. **Community Support:** Sign in as a second citizen, support the report (showing atomic `supportCount` increment and duplicate-vote prevention).
5. **Admin Resolution (`/admin`):** Sign in as a Console-promoted admin, showcase Recharts analytics, open the Review drawer, change status from `Pending` → `In Progress` with an official message, and confirm the immutable status update appears live on the public report timeline.
