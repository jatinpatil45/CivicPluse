import roadResolvedImg from "../assets/demo/road-resolved.jpg";
import streetlightResolvedImg from "../assets/demo/streetlight-resolved.jpg";
import waterProgressImg from "../assets/demo/water-progress.jpg";
import drainageProgressImg from "../assets/demo/drainage-progress.jpg";

/**
 * Clearly labeled demonstration showcase records (separate from real Firestore submissions).
 * - Never written to Cloud Firestore or mixed with citizen-owned records.
 * - Every record carries `isDemo: true` so UI cards, map popups, and detail views
 *   explicitly badge it as sample demonstration data.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const now = Date.now();

function daysAgo(days, extraHours = 0) {
  return new Date(now - days * DAY_MS - extraHours * HOUR_MS);
}

export const DEMO_REPORTS = Object.freeze([
  Object.freeze({
    id: "demo-water-inprogress",
    reportId: "demo-water-inprogress",
    isDemo: true,
    userId: "demo-citizen-ananya",
    userName: "Ananya Desai (Demo)",
    title: "Main water supply pipeline leak under repair",
    description:
      "Underground water main ruptured along the shoulder of Dahej Bypass Link Road, causing steady potable water loss and slippery pavement for morning commuters. Municipal water engineering crew has cordoned off the lane and is actively clamping and replacing the damaged pipe joint.",
    category: "Water Leakage",
    latitude: 21.7095,
    longitude: 72.9892,
    address: "Dahej Bypass Link Road, Ward 6, Bharuch, Gujarat",
    imageUrl: waterProgressImg,
    severity: 5,
    urgency: 5,
    priorityScore: 92,
    status: "In Progress",
    duplicateOf: null,
    supportCount: 24,
    createdAt: daysAgo(2, 4),
    updatedAt: daysAgo(0, 5),
  }),
  Object.freeze({
    id: "demo-road-resolved",
    reportId: "demo-road-resolved",
    isDemo: true,
    userId: "demo-citizen-vikram",
    userName: "Vikram Patel (Demo)",
    title: "Deep pothole repaired on Station Road",
    description:
      "A wide, deep pothole near Bharuch Junction slowed peak-hour traffic and posed a serious hazard to two-wheelers after rain. Public Works inspected the site, excavated the damaged base layer, and completed full hot-mix asphalt resurfacing.",
    category: "Roads",
    latitude: 21.7012,
    longitude: 72.9964,
    address: "Station Road, Near Bharuch Junction, Gujarat",
    imageUrl: roadResolvedImg,
    severity: 4,
    urgency: 4,
    priorityScore: 76,
    status: "Resolved",
    duplicateOf: null,
    supportCount: 19,
    createdAt: daysAgo(6, 2),
    updatedAt: daysAgo(1, 3),
  }),
  Object.freeze({
    id: "demo-drainage-inprogress",
    reportId: "demo-drainage-inprogress",
    isDemo: true,
    userId: "demo-citizen-meera",
    userName: "Meera Joshi (Demo)",
    title: "Stormwater curb drain desilting in progress",
    description:
      "Clogged roadside stormwater inlet near Narmada Chowk caused persistent waterlogging during showers. Sanitation and drainage teams are currently clearing accumulated silt, repairing the concrete curb surround, and reseating the drainage grate.",
    category: "Drainage",
    latitude: 21.6968,
    longitude: 73.0058,
    address: "College Road, Near Narmada Chowk, Bharuch, Gujarat",
    imageUrl: drainageProgressImg,
    severity: 4,
    urgency: 4,
    priorityScore: 73,
    status: "In Progress",
    duplicateOf: null,
    supportCount: 11,
    createdAt: daysAgo(3, 6),
    updatedAt: daysAgo(0, 9),
  }),
  Object.freeze({
    id: "demo-streetlight-resolved",
    reportId: "demo-streetlight-resolved",
    isDemo: true,
    userId: "demo-citizen-kabir",
    userName: "Kabir Mehta (Demo)",
    title: "LED streetlights restored along Zadeshwar Road",
    description:
      "Four consecutive streetlamp poles along the pedestrian stretch near Zadeshwar Sector 3 were non-functional for over a week, leaving evening commuters in darkness. The electrical maintenance unit replaced the faulty feeder relay and installed high-efficiency LED fixtures.",
    category: "Streetlights",
    latitude: 21.7118,
    longitude: 73.0185,
    address: "Zadeshwar Road, Sector 3, Bharuch, Gujarat",
    imageUrl: streetlightResolvedImg,
    severity: 3,
    urgency: 4,
    priorityScore: 65,
    status: "Resolved",
    duplicateOf: null,
    supportCount: 14,
    createdAt: daysAgo(8, 1),
    updatedAt: daysAgo(2, 1),
  }),
]);

export const DEMO_UPDATES = Object.freeze([
  Object.freeze({
    id: "demo-upd-water-2",
    updateId: "demo-upd-water-2",
    reportId: "demo-water-inprogress",
    isDemo: true,
    oldStatus: "Under Review",
    newStatus: "In Progress",
    message:
      "Water Supply Wing crew on-site with safety barricades. Main valve isolated and pipe sleeve replacement is underway; normal pressure expected by evening.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(0, 5),
  }),
  Object.freeze({
    id: "demo-upd-water-1",
    updateId: "demo-upd-water-1",
    reportId: "demo-water-inprogress",
    isDemo: true,
    oldStatus: "Pending",
    newStatus: "Under Review",
    message:
      "Escalated to Ward 6 Water Engineering team based on Critical safety & urgency priority score.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(1, 20),
  }),
  Object.freeze({
    id: "demo-upd-drain-1",
    updateId: "demo-upd-drain-1",
    reportId: "demo-drainage-inprogress",
    isDemo: true,
    oldStatus: "Pending",
    newStatus: "In Progress",
    message:
      "Drainage crew deployed to Narmada Chowk. Silt extraction and concrete curb grate repair are currently active.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(0, 9),
  }),
  Object.freeze({
    id: "demo-upd-road-3",
    updateId: "demo-upd-road-3",
    reportId: "demo-road-resolved",
    isDemo: true,
    oldStatus: "In Progress",
    newStatus: "Resolved",
    message:
      "Hot-mix asphalt resurfacing completed and compacted. Lane reopened to full traffic following quality inspection.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(1, 3),
  }),
  Object.freeze({
    id: "demo-upd-road-2",
    updateId: "demo-upd-road-2",
    reportId: "demo-road-resolved",
    isDemo: true,
    oldStatus: "Under Review",
    newStatus: "In Progress",
    message:
      "Public Works patching team scheduled and dispatched with asphalt roller and road safety cones.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(3, 4),
  }),
  Object.freeze({
    id: "demo-upd-road-1",
    updateId: "demo-upd-road-1",
    reportId: "demo-road-resolved",
    isDemo: true,
    oldStatus: "Pending",
    newStatus: "Under Review",
    message:
      "Site verified by Ward Roads Inspector; queued for priority resurfacing.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(5, 1),
  }),
  Object.freeze({
    id: "demo-upd-light-2",
    updateId: "demo-upd-light-2",
    reportId: "demo-streetlight-resolved",
    isDemo: true,
    oldStatus: "In Progress",
    newStatus: "Resolved",
    message:
      "Feeder switch replaced and all 4 LED streetlamps verified operational during dusk inspection.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(2, 1),
  }),
  Object.freeze({
    id: "demo-upd-light-1",
    updateId: "demo-upd-light-1",
    reportId: "demo-streetlight-resolved",
    isDemo: true,
    oldStatus: "Pending",
    newStatus: "In Progress",
    message:
      "Electrical Maintenance crew assigned to replace faulty feeder relay along Zadeshwar Road.",
    updatedBy: "demo-admin",
    createdAt: daysAgo(5, 6),
  }),
]);

export function isDemoReportId(reportId) {
  return typeof reportId === "string" && reportId.startsWith("demo-");
}

export function getDemoReportById(reportId) {
  return DEMO_REPORTS.find((r) => r.reportId === reportId) || null;
}

export function getDemoUpdatesByReportId(reportId) {
  return DEMO_UPDATES.filter((u) => u.reportId === reportId);
}

/**
 * Merges real Firestore reports first with clearly labeled demo showcase reports
 * (kept strictly separate from Firestore storage).
 */
export function mergeWithDemoReports(realReports = [], includeDemo = true) {
  if (!includeDemo) return realReports;
  const existingIds = new Set(realReports.map((r) => r.reportId || r.id));
  const extras = DEMO_REPORTS.filter((d) => !existingIds.has(d.reportId));
  return [...realReports, ...extras];
}

export function mergeWithDemoUpdates(realUpdates = [], includeDemo = true) {
  if (!includeDemo) return realUpdates;
  return [...realUpdates, ...DEMO_UPDATES];
}
