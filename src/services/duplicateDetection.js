import { haversineDistanceKm } from "./priorityEngine.js";

/**
 * CivicPulse Deterministic Duplicate Suggestion Engine
 *
 * Compares candidate report inputs against existing Firestore reports using:
 *   1. Exact category match
 *   2. Normalized text token overlap (title + description)
 *   3. Geographic proximity (Haversine distance)
 *
 * Never auto-merges reports and does not claim semantic AI detection.
 */

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "by",
  "for",
  "from",
  "has",
  "have",
  "in",
  "is",
  "it",
  "near",
  "of",
  "on",
  "or",
  "that",
  "the",
  "there",
  "this",
  "to",
  "very",
  "was",
  "with",
]);

export function normalizeTextTokens(text = "") {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

function computeTokenSimilarity(tokensA, tokensB) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;

  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }

  if (intersection === 0) return 0;

  const union = setA.size + setB.size - intersection;
  const jaccard = intersection / union;
  const containment = intersection / Math.min(setA.size, setB.size);

  // Blend Jaccard and shorter-string containment so concise titles match detailed ones.
  return jaccard * 0.55 + containment * 0.45;
}

/**
 * Finds potentially similar existing reports before submission.
 *
 * @param {Object} draft - { title, description, category, latitude, longitude }
 * @param {Array} existingReports - Real Firestore reports to compare against
 * @param {Object} options - { maxResults = 3, minScore = 0.34 }
 */
export function findPotentialDuplicates(
  draft = {},
  existingReports = [],
  { maxResults = 3, minScore = 0.34 } = {}
) {
  if (!Array.isArray(existingReports) || existingReports.length === 0) {
    return [];
  }

  const draftTitleTokens = normalizeTextTokens(draft.title);
  const draftBodyTokens = normalizeTextTokens(
    `${draft.title || ""} ${draft.description || ""}`
  );

  const hasText = draftTitleTokens.length > 0 || draftBodyTokens.length > 0;
  const hasGeo =
    typeof draft.latitude === "number" &&
    typeof draft.longitude === "number" &&
    Number.isFinite(draft.latitude) &&
    Number.isFinite(draft.longitude);

  if (!hasText && !hasGeo) {
    return [];
  }

  const matches = [];

  for (const report of existingReports) {
    if (!report || report.status === "Rejected") continue;

    const sameCategory =
      Boolean(draft.category) && report.category === draft.category;

    const existingTitleTokens = normalizeTextTokens(report.title);
    const existingBodyTokens = normalizeTextTokens(
      `${report.title || ""} ${report.description || ""}`
    );

    const titleSim = computeTokenSimilarity(draftTitleTokens, existingTitleTokens);
    const bodySim = computeTokenSimilarity(draftBodyTokens, existingBodyTokens);
    const textSimilarity = Math.max(titleSim, bodySim * 0.9);

    const distanceKm = hasGeo
      ? haversineDistanceKm(
          draft.latitude,
          draft.longitude,
          report.latitude,
          report.longitude
        )
      : Number.POSITIVE_INFINITY;

    let geoScore = 0;
    if (distanceKm <= 0.15) geoScore = 1.0;
    else if (distanceKm <= 0.5) geoScore = 0.8;
    else if (distanceKm <= 1.5) geoScore = 0.5;
    else if (distanceKm <= 3.0) geoScore = 0.25;

    // Require either strong text similarity OR same-category close geographic proximity
    const compositeScore =
      (sameCategory ? 0.25 : 0) + textSimilarity * 0.45 + geoScore * 0.3;

    const qualifies =
      compositeScore >= minScore &&
      (textSimilarity >= 0.25 || (sameCategory && distanceKm <= 0.5));

    if (!qualifies) continue;

    const reasons = [];
    if (sameCategory) reasons.push(`Same category (${report.category})`);
    if (Number.isFinite(distanceKm) && distanceKm <= 3.0) {
      reasons.push(
        distanceKm < 1
          ? `${Math.round(distanceKm * 1000)} m away`
          : `${distanceKm.toFixed(1)} km away`
      );
    }
    if (textSimilarity >= 0.25) {
      reasons.push(`${Math.round(textSimilarity * 100)}% text match`);
    }

    matches.push({
      report,
      score: Number(compositeScore.toFixed(2)),
      matchPercent: Math.min(99, Math.round(compositeScore * 100)),
      distanceKm: Number.isFinite(distanceKm) ? distanceKm : null,
      reasons,
    });
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, maxResults);
}
