/**
 * CivicPulse Smart Priority Engine
 *
 * Deterministic, transparent, rule-based prioritization model (NOT an AI model).
 * Maximum score: 100 points across 4 normalized factors:
 *   1. Safety Risk:               40 points
 *   2. Urgency:                   25 points
 *   3. Community Impact:          20 points
 *   4. Verified Report Frequency: 15 points
 *
 * Categories:
 *   - Critical: 80–100
 *   - High:     60–79
 *   - Medium:   35–59
 *   - Low:      0–34
 */

export const PRIORITY_MAX_SCORE = 100;

export const PRIORITY_WEIGHTS = Object.freeze({
  SAFETY_RISK: 40,
  URGENCY: 25,
  COMMUNITY_IMPACT: 20,
  REPORT_FREQUENCY: 15,
});

const CATEGORY_SAFETY_BASELINE = Object.freeze({
  "Public Safety": 1.0,
  Drainage: 0.78,
  "Water Leakage": 0.72,
  Roads: 0.68,
  Streetlights: 0.62,
  Garbage: 0.45,
  Other: 0.4,
});

const CATEGORY_COMMUNITY_REACH = Object.freeze({
  "Public Safety": 1.0,
  "Water Leakage": 0.92,
  Roads: 0.88,
  Drainage: 0.82,
  Garbage: 0.72,
  Streetlights: 0.68,
  Other: 0.5,
});

const SUPPORT_SATURATION_COUNT = 20;
const NEARBY_FREQUENCY_SATURATION = 5;
const NEARBY_RADIUS_KM = 2.0;

function clamp(value, min = 0, max = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Haversine great-circle distance in kilometers between two lat/lng coordinates.
 */
export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const valid =
    typeof lat1 === "number" &&
    typeof lng1 === "number" &&
    typeof lat2 === "number" &&
    typeof lng2 === "number" &&
    Number.isFinite(lat1) &&
    Number.isFinite(lng1) &&
    Number.isFinite(lat2) &&
    Number.isFinite(lng2);

  if (!valid) return Number.POSITIVE_INFINITY;

  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Maps a numeric 0–100 priority score to its official CivicPulse priority tier.
 */
export function getPriorityCategory(score) {
  const safeScore = clamp(Number(score) || 0, 0, PRIORITY_MAX_SCORE);
  if (safeScore >= 80) return "Critical";
  if (safeScore >= 60) return "High";
  if (safeScore >= 35) return "Medium";
  return "Low";
}

/**
 * Counts active reports in the same category within 2 km of the target report.
 */
function countRelatedNearbyReports(report, contextReports = []) {
  if (!Array.isArray(contextReports) || contextReports.length === 0) {
    return 0;
  }

  const selfId = report?.reportId || report?.id || null;
  let matches = 0;

  for (const candidate of contextReports) {
    if (!candidate) continue;
    const candidateId = candidate.reportId || candidate.id || null;
    if (selfId && candidateId && selfId === candidateId) continue;
    if (candidate.status === "Rejected") continue;
    if (candidate.category !== report.category) continue;

    const distance = haversineDistanceKm(
      report.latitude,
      report.longitude,
      candidate.latitude,
      candidate.longitude
    );

    if (distance <= NEARBY_RADIUS_KM) {
      matches += 1;
    }
  }

  return matches;
}

/**
 * Calculates a deterministic, explainable 0–100 priority score for a civic report.
 *
 * @param {Object} report - Report payload or Firestore report document
 * @param {Array} contextReports - Optional array of existing reports for spatial frequency calculation
 */
export function evaluateSmartPriority(report = {}, contextReports = []) {
  const severity = clamp(Number(report.severity) || 3, 1, 5);
  const urgency = clamp(Number(report.urgency) || 3, 1, 5);
  const supportCount = Math.max(0, Math.floor(Number(report.supportCount) || 0));
  const category = report.category || "Other";

  // 1. Safety Risk (Max 40 pts): 75% reported severity + 25% category hazard baseline
  const severityNormalized = severity / 5;
  const categorySafety = CATEGORY_SAFETY_BASELINE[category] ?? 0.4;
  const safetyNormalized = clamp(severityNormalized * 0.75 + categorySafety * 0.25, 0, 1);
  const safetyPoints = Math.round(safetyNormalized * PRIORITY_WEIGHTS.SAFETY_RISK);

  // 2. Urgency (Max 25 pts): directly normalized from 1–5 urgency scale
  const urgencyNormalized = clamp(urgency / 5, 0, 1);
  const urgencyPoints = Math.round(urgencyNormalized * PRIORITY_WEIGHTS.URGENCY);

  // 3. Community Impact (Max 20 pts): 70% citizen support votes + 30% public reach baseline
  const supportNormalized = clamp(supportCount / SUPPORT_SATURATION_COUNT, 0, 1);
  const categoryReach = CATEGORY_COMMUNITY_REACH[category] ?? 0.5;
  const impactNormalized = clamp(supportNormalized * 0.7 + categoryReach * 0.3, 0, 1);
  const impactPoints = Math.round(impactNormalized * PRIORITY_WEIGHTS.COMMUNITY_IMPACT);

  // 4. Verified Report Frequency (Max 15 pts): nearby active reports in same category (<= 2 km)
  const nearbyCount = countRelatedNearbyReports(report, contextReports);
  const frequencyNormalized = clamp(nearbyCount / NEARBY_FREQUENCY_SATURATION, 0, 1);
  const frequencyPoints = Math.round(
    frequencyNormalized * PRIORITY_WEIGHTS.REPORT_FREQUENCY
  );

  const score = Math.min(
    PRIORITY_MAX_SCORE,
    safetyPoints + urgencyPoints + impactPoints + frequencyPoints
  );
  const priorityCategory = getPriorityCategory(score);

  const factors = [
    {
      key: "safetyRisk",
      label: "Safety Risk",
      points: safetyPoints,
      maxPoints: PRIORITY_WEIGHTS.SAFETY_RISK,
      normalized: Number(safetyNormalized.toFixed(2)),
      explanation: `Severity ${severity}/5 combined with ${category} safety baseline.`,
    },
    {
      key: "urgency",
      label: "Urgency",
      points: urgencyPoints,
      maxPoints: PRIORITY_WEIGHTS.URGENCY,
      normalized: Number(urgencyNormalized.toFixed(2)),
      explanation: `Reported urgency level ${urgency}/5.`,
    },
    {
      key: "communityImpact",
      label: "Community Impact",
      points: impactPoints,
      maxPoints: PRIORITY_WEIGHTS.COMMUNITY_IMPACT,
      normalized: Number(impactNormalized.toFixed(2)),
      explanation:
        supportCount > 0
          ? `${supportCount} verified citizen support vote${supportCount === 1 ? "" : "s"} plus ${category} public reach.`
          : `Baseline ${category} community reach (increases with citizen support votes).`,
    },
    {
      key: "reportFrequency",
      label: "Verified Report Frequency",
      points: frequencyPoints,
      maxPoints: PRIORITY_WEIGHTS.REPORT_FREQUENCY,
      normalized: Number(frequencyNormalized.toFixed(2)),
      explanation:
        nearbyCount > 0
          ? `${nearbyCount} active ${category} report${nearbyCount === 1 ? "" : "s"} within ${NEARBY_RADIUS_KM} km.`
          : `No additional active ${category} reports detected within ${NEARBY_RADIUS_KM} km.`,
    },
  ];

  // Identify top driving factor for concise badge explanation
  const primaryDriver = [...factors].sort(
    (a, b) => b.points / b.maxPoints - a.points / a.maxPoints
  )[0];

  return {
    score,
    category: priorityCategory,
    factors,
    nearbyMatches: nearbyCount,
    summary: `Primary driver: ${primaryDriver.label} (${primaryDriver.points}/${primaryDriver.maxPoints} pts).`,
    methodology:
      "Deterministic weighted formula (40 Safety + 25 Urgency + 20 Community Impact + 15 Nearby Frequency).",
  };
}
