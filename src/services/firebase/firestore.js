import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "./firebase.js";

export const COLLECTIONS = Object.freeze({
  USERS: "users",
  REPORTS: "reports",
  VOTES: "votes",
  UPDATES: "updates",
});

export const REPORT_CATEGORIES = Object.freeze([
  "Roads",
  "Garbage",
  "Streetlights",
  "Water Leakage",
  "Drainage",
  "Public Safety",
  "Other",
]);

export const REPORT_STATUSES = Object.freeze([
  "Pending",
  "Under Review",
  "In Progress",
  "Resolved",
  "Rejected",
]);

export const CITIZEN_EDITABLE_STATUSES = Object.freeze([
  "Pending",
  "Under Review",
]);

export const SEVERITY_RANGE = Object.freeze({ MIN: 1, MAX: 5, DEFAULT: 3 });
export const URGENCY_RANGE = Object.freeze({ MIN: 1, MAX: 5, DEFAULT: 3 });

export const SEVERITY_LABELS = Object.freeze({
  1: "Low",
  2: "Moderate",
  3: "High",
  4: "Severe",
  5: "Critical",
});

export const URGENCY_LABELS = Object.freeze({
  1: "Routine",
  2: "Soon",
  3: "Prompt",
  4: "Urgent",
  5: "Immediate",
});

const CITIZEN_EDITABLE_REPORT_FIELDS = new Set([
  "title",
  "description",
  "category",
  "latitude",
  "longitude",
  "address",
  "imageUrl",
]);

const PROTECTED_REPORT_FIELDS = new Set([
  "reportId",
  "userId",
  "userName",
  "severity",
  "urgency",
  "priorityScore",
  "status",
  "duplicateOf",
  "supportCount",
  "createdAt",
]);

function createError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function requireSignedInUser() {
  const user = auth.currentUser;
  if (!user) {
    throw createError(
      "civicpulse/unauthenticated",
      "You must be signed in to perform this action."
    );
  }
  return user;
}

function validateRequiredString(value, fieldName, minLen, maxLen) {
  if (typeof value !== "string") {
    throw createError("civicpulse/validation-error", `${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw createError(
      "civicpulse/validation-error",
      `${fieldName} must be between ${minLen} and ${maxLen} characters.`
    );
  }
  return trimmed;
}

function validateCategory(category) {
  if (!REPORT_CATEGORIES.includes(category)) {
    throw createError(
      "civicpulse/validation-error",
      `Invalid category "${category}". Allowed categories: ${REPORT_CATEGORIES.join(", ")}.`
    );
  }
  return category;
}

function validateStatus(status) {
  if (!REPORT_STATUSES.includes(status)) {
    throw createError(
      "civicpulse/validation-error",
      `Invalid status "${status}". Allowed statuses: ${REPORT_STATUSES.join(", ")}.`
    );
  }
  return status;
}

function validateCoordinate(value, fieldName, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw createError(
      "civicpulse/validation-error",
      `${fieldName} must be a finite number between ${min} and ${max}.`
    );
  }
  return value;
}

function validateScoreScale(value, fieldName, range) {
  if (!Number.isInteger(value) || value < range.MIN || value > range.MAX) {
    throw createError(
      "civicpulse/validation-error",
      `${fieldName} must be an integer between ${range.MIN} and ${range.MAX}.`
    );
  }
  return value;
}

const MAX_INLINE_IMAGE_DATA_URL_LENGTH = 250000;
const ALLOWED_INLINE_IMAGE_PREFIXES = new Set([
  "data:image/jpeg;base64",
  "data:image/png;base64",
  "data:image/webp;base64",
]);

function sanitizeImageUrl(imageUrl) {
  if (imageUrl === undefined || imageUrl === null || imageUrl === "") {
    return null;
  }
  if (typeof imageUrl !== "string") {
    throw createError("civicpulse/validation-error", "imageUrl must be a string or null.");
  }
  const trimmed = imageUrl.trim();

  if (trimmed.startsWith("https://")) {
    if (trimmed.length > 2048) {
      throw createError(
        "civicpulse/validation-error",
        "imageUrl HTTPS link must be at most 2048 characters."
      );
    }
    return trimmed;
  }

  if (trimmed.startsWith("data:image/")) {
    const parts = trimmed.split(",");
    if (
      parts.length === 2 &&
      ALLOWED_INLINE_IMAGE_PREFIXES.has(parts[0]) &&
      trimmed.length > 30 &&
      trimmed.length <= MAX_INLINE_IMAGE_DATA_URL_LENGTH
    ) {
      return trimmed;
    }
    throw createError(
      "civicpulse/validation-error",
      "Inline image must be a compressed JPEG, PNG, or WebP photo under 250 KB."
    );
  }

  throw createError(
    "civicpulse/validation-error",
    "imageUrl must be a valid HTTPS URL or compressed raster image."
  );
}

/**
 * Deterministic initial priority formula enforced identically in firestore.rules
 * so clients cannot inject arbitrary priority scores on report creation.
 */
export function computeInitialPriorityScore(severity, urgency) {
  const validSeverity = validateScoreScale(severity, "severity", SEVERITY_RANGE);
  const validUrgency = validateScoreScale(urgency, "urgency", URGENCY_RANGE);
  return validSeverity * 10 + validUrgency * 10;
}

/**
 * Helper for admin triage priority calculation incorporating community support.
 */
export function computeTriagePriorityScore({ severity, urgency, supportCount = 0 }) {
  const base = computeInitialPriorityScore(severity, urgency);
  const safeSupport =
    Number.isInteger(supportCount) && supportCount >= 0 ? supportCount : 0;
  return Math.min(1000, base + safeSupport * 2);
}

/**
 * Deterministic vote document ID guaranteeing at most one vote per user per report.
 */
export function buildVoteId(reportId, userId) {
  if (!reportId || !userId) {
    throw createError(
      "civicpulse/validation-error",
      "Both reportId and userId are required to build a vote ID."
    );
  }
  return `${reportId}_${userId}`;
}

async function resolveReporterName(user, providedName) {
  if (typeof providedName === "string" && providedName.trim().length >= 2) {
    return providedName.trim().slice(0, 100);
  }
  if (user.displayName && user.displayName.trim().length >= 2) {
    return user.displayName.trim().slice(0, 100);
  }
  const userSnap = await getDoc(doc(db, COLLECTIONS.USERS, user.uid));
  if (userSnap.exists() && typeof userSnap.data().name === "string") {
    return userSnap.data().name.trim().slice(0, 100);
  }
  return user.email || "Citizen";
}

function buildPaginatedResult(snapshot, limitCount) {
  const items = snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
  const lastVisible =
    snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
  return {
    items,
    lastVisible,
    hasMore: snapshot.docs.length === limitCount,
  };
}

/* ============================================================================
 * REPORTS
 * ========================================================================== */

/**
 * Creates a new civic issue report owned by the authenticated user.
 * Enforces initial status = "Pending", supportCount = 0, duplicateOf = null,
 * and deterministic initial priorityScore (matching firestore.rules).
 */
export async function createReport({
  title,
  description,
  category,
  latitude,
  longitude,
  address,
  imageUrl = null,
  severity = SEVERITY_RANGE.DEFAULT,
  urgency = URGENCY_RANGE.DEFAULT,
  userName,
}) {
  const currentUser = requireSignedInUser();

  const validTitle = validateRequiredString(title, "title", 3, 150);
  const validDescription = validateRequiredString(description, "description", 10, 3000);
  const validCategory = validateCategory(category);
  const validLatitude = validateCoordinate(latitude, "latitude", -90, 90);
  const validLongitude = validateCoordinate(longitude, "longitude", -180, 180);
  const validAddress = validateRequiredString(address, "address", 3, 300);
  const validImageUrl = sanitizeImageUrl(imageUrl);
  const validSeverity = validateScoreScale(severity, "severity", SEVERITY_RANGE);
  const validUrgency = validateScoreScale(urgency, "urgency", URGENCY_RANGE);
  const initialPriorityScore = computeInitialPriorityScore(
    validSeverity,
    validUrgency
  );
  const resolvedUserName = await resolveReporterName(currentUser, userName);

  const reportRef = doc(collection(db, COLLECTIONS.REPORTS));

  const payload = {
    reportId: reportRef.id,
    userId: currentUser.uid,
    userName: resolvedUserName,
    title: validTitle,
    description: validDescription,
    category: validCategory,
    latitude: validLatitude,
    longitude: validLongitude,
    address: validAddress,
    imageUrl: validImageUrl,
    severity: validSeverity,
    urgency: validUrgency,
    priorityScore: initialPriorityScore,
    status: "Pending",
    duplicateOf: null,
    supportCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(reportRef, payload);

  const createdSnap = await getDoc(reportRef);
  return createdSnap.exists() ? createdSnap.data() : payload;
}

/**
 * Fetches a single report document by its reportId.
 */
export async function getReportById(reportId) {
  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }
  const snap = await getDoc(doc(db, COLLECTIONS.REPORTS, reportId));
  return snap.exists() ? snap.data() : null;
}

/**
 * Allows a citizen to edit ONLY permitted fields on their own report
 * (while status is still Pending or Under Review — also enforced by firestore.rules).
 */
export async function updateOwnReport(reportId, updates = {}) {
  requireSignedInUser();

  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }

  for (const key of Object.keys(updates)) {
    if (PROTECTED_REPORT_FIELDS.has(key)) {
      throw createError(
        "civicpulse/forbidden-field",
        `Citizens cannot directly modify protected field "${key}".`
      );
    }
    if (!CITIZEN_EDITABLE_REPORT_FIELDS.has(key)) {
      throw createError(
        "civicpulse/validation-error",
        `Field "${key}" is not editable.`
      );
    }
  }

  const sanitizedPatch = {};

  if ("title" in updates) {
    sanitizedPatch.title = validateRequiredString(updates.title, "title", 3, 150);
  }
  if ("description" in updates) {
    sanitizedPatch.description = validateRequiredString(
      updates.description,
      "description",
      10,
      3000
    );
  }
  if ("category" in updates) {
    sanitizedPatch.category = validateCategory(updates.category);
  }
  if ("latitude" in updates) {
    sanitizedPatch.latitude = validateCoordinate(updates.latitude, "latitude", -90, 90);
  }
  if ("longitude" in updates) {
    sanitizedPatch.longitude = validateCoordinate(
      updates.longitude,
      "longitude",
      -180,
      180
    );
  }
  if ("address" in updates) {
    sanitizedPatch.address = validateRequiredString(updates.address, "address", 3, 300);
  }
  if ("imageUrl" in updates) {
    sanitizedPatch.imageUrl = sanitizeImageUrl(updates.imageUrl);
  }

  if (Object.keys(sanitizedPatch).length === 0) {
    throw createError(
      "civicpulse/validation-error",
      "At least one permitted field must be provided for update."
    );
  }

  const reportRef = doc(db, COLLECTIONS.REPORTS, reportId);
  await updateDoc(reportRef, {
    ...sanitizedPatch,
    updatedAt: serverTimestamp(),
  });

  return getReportById(reportId);
}

/**
 * Query 1: Reports ordered by creation date (newest first).
 * Uses Firestore automatic single-field index on `createdAt`.
 */
export async function getReportsByCreatedAt({
  limitCount = 20,
  cursor = null,
} = {}) {
  const constraints = [orderBy("createdAt", "desc"), limit(limitCount)];
  if (cursor) {
    constraints.splice(1, 0, startAfter(cursor));
  }
  const q = query(collection(db, COLLECTIONS.REPORTS), ...constraints);
  const snapshot = await getDocs(q);
  return buildPaginatedResult(snapshot, limitCount);
}

/**
 * Query 2: Reports filtered by category and status, ordered by creation date.
 * Requires composite index: reports (category ASC, status ASC, createdAt DESC).
 */
export async function getReportsByCategoryAndStatus({
  category,
  status,
  limitCount = 20,
  cursor = null,
}) {
  const validCategory = validateCategory(category);
  const validStatus = validateStatus(status);

  const constraints = [
    where("category", "==", validCategory),
    where("status", "==", validStatus),
    orderBy("createdAt", "desc"),
    limit(limitCount),
  ];
  if (cursor) {
    constraints.splice(3, 0, startAfter(cursor));
  }

  const q = query(collection(db, COLLECTIONS.REPORTS), ...constraints);
  const snapshot = await getDocs(q);
  return buildPaginatedResult(snapshot, limitCount);
}

/**
 * Query 3: Reports ordered by priority score descending (newest first tie-breaker).
 * Requires composite index: reports (priorityScore DESC, createdAt DESC).
 */
export async function getReportsByPriority({
  limitCount = 20,
  cursor = null,
} = {}) {
  const constraints = [
    orderBy("priorityScore", "desc"),
    orderBy("createdAt", "desc"),
    limit(limitCount),
  ];
  if (cursor) {
    constraints.splice(2, 0, startAfter(cursor));
  }

  const q = query(collection(db, COLLECTIONS.REPORTS), ...constraints);
  const snapshot = await getDocs(q);
  return buildPaginatedResult(snapshot, limitCount);
}

/**
 * Query 4: Reports submitted by a specific user, ordered by creation date.
 * Requires composite index: reports (userId ASC, createdAt DESC).
 */
export async function getReportsByUser({
  userId,
  limitCount = 20,
  cursor = null,
}) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw createError("civicpulse/validation-error", "userId is required.");
  }

  const constraints = [
    where("userId", "==", userId),
    orderBy("createdAt", "desc"),
    limit(limitCount),
  ];
  if (cursor) {
    constraints.splice(2, 0, startAfter(cursor));
  }

  const q = query(collection(db, COLLECTIONS.REPORTS), ...constraints);
  const snapshot = await getDocs(q);
  return buildPaginatedResult(snapshot, limitCount);
}

/**
 * Query 5: Reports filtered by status, ordered by creation date.
 * Requires composite index: reports (status ASC, createdAt DESC).
 */
export async function getReportsByStatus({
  status,
  limitCount = 20,
  cursor = null,
}) {
  const validStatus = validateStatus(status);

  const constraints = [
    where("status", "==", validStatus),
    orderBy("createdAt", "desc"),
    limit(limitCount),
  ];
  if (cursor) {
    constraints.splice(2, 0, startAfter(cursor));
  }

  const q = query(collection(db, COLLECTIONS.REPORTS), ...constraints);
  const snapshot = await getDocs(q);
  return buildPaginatedResult(snapshot, limitCount);
}

/**
 * Query 6: Reports filtered by category only (uses automatic single-field index on `category`).
 * Sorted client-side by createdAt descending so no extra composite index is required.
 */
export async function getReportsByCategory({
  category,
  limitCount = 100,
}) {
  const validCategory = validateCategory(category);
  const q = query(
    collection(db, COLLECTIONS.REPORTS),
    where("category", "==", validCategory),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  const items = snapshot.docs
    .map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data(),
    }))
    .sort((a, b) => {
      const aSec = a.createdAt?.seconds ?? 0;
      const bSec = b.createdAt?.seconds ?? 0;
      return bSec - aSec;
    });

  return {
    items,
    lastVisible: null,
    hasMore: false,
  };
}

/* ============================================================================
 * VOTES (One vote per user per report, atomically synced with supportCount)
 * ========================================================================== */

/**
 * Checks whether a user has already voted on a given report.
 */
export async function hasUserVoted(reportId, userId = auth.currentUser?.uid) {
  if (!reportId || !userId) {
    return false;
  }
  const voteId = buildVoteId(reportId, userId);
  const voteSnap = await getDoc(doc(db, COLLECTIONS.VOTES, voteId));
  return voteSnap.exists();
}

/**
 * Returns all votes cast by the signed-in (or specified) user.
 */
export async function getUserVotes(userId = auth.currentUser?.uid) {
  const targetUserId = userId || requireSignedInUser().uid;
  const q = query(
    collection(db, COLLECTIONS.VOTES),
    where("userId", "==", targetUserId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

/**
 * Atomically casts a single vote for the authenticated user and increments supportCount by 1.
 * Duplicate votes are prevented by deterministic vote IDs + transaction + firestore.rules.
 */
export async function castVote(reportId) {
  const currentUser = requireSignedInUser();
  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }

  const voteId = buildVoteId(reportId, currentUser.uid);
  const reportRef = doc(db, COLLECTIONS.REPORTS, reportId);
  const voteRef = doc(db, COLLECTIONS.VOTES, voteId);

  return runTransaction(db, async (transaction) => {
    const [reportSnap, voteSnap] = await Promise.all([
      transaction.get(reportRef),
      transaction.get(voteRef),
    ]);

    if (!reportSnap.exists()) {
      throw createError(
        "civicpulse/report-not-found",
        `Report "${reportId}" does not exist.`
      );
    }

    if (reportSnap.data().userId === currentUser.uid) {
      throw createError(
        "civicpulse/cannot-vote-own-report",
        "You cannot vote on your own report."
      );
    }

    if (voteSnap.exists()) {
      throw createError(
        "civicpulse/already-voted",
        "You have already supported this report."
      );
    }

    const currentSupportCount = reportSnap.data().supportCount ?? 0;
    const nextSupportCount = currentSupportCount + 1;

    transaction.set(voteRef, {
      voteId,
      reportId,
      userId: currentUser.uid,
      createdAt: serverTimestamp(),
    });

    transaction.update(reportRef, {
      supportCount: nextSupportCount,
    });

    return {
      voteId,
      reportId,
      userId: currentUser.uid,
      supportCount: nextSupportCount,
    };
  });
}

/**
 * Atomically removes the authenticated user's vote and decrements supportCount by 1.
 */
export async function removeVote(reportId) {
  const currentUser = requireSignedInUser();
  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }

  const voteId = buildVoteId(reportId, currentUser.uid);
  const reportRef = doc(db, COLLECTIONS.REPORTS, reportId);
  const voteRef = doc(db, COLLECTIONS.VOTES, voteId);

  return runTransaction(db, async (transaction) => {
    const [reportSnap, voteSnap] = await Promise.all([
      transaction.get(reportRef),
      transaction.get(voteRef),
    ]);

    if (!reportSnap.exists()) {
      throw createError(
        "civicpulse/report-not-found",
        `Report "${reportId}" does not exist.`
      );
    }

    if (!voteSnap.exists()) {
      throw createError(
        "civicpulse/vote-not-found",
        "You have not voted on this report."
      );
    }

    const currentSupportCount = reportSnap.data().supportCount ?? 0;
    const nextSupportCount = Math.max(0, currentSupportCount - 1);

    transaction.delete(voteRef);
    transaction.update(reportRef, {
      supportCount: nextSupportCount,
    });

    return {
      voteId,
      reportId,
      userId: currentUser.uid,
      supportCount: nextSupportCount,
    };
  });
}

/* ============================================================================
 * OFFICIAL STATUS UPDATES & ADMIN TRIAGE
 * ========================================================================== */

/**
 * Reads official status history for a specific report (newest first).
 * Requires composite index: updates (reportId ASC, createdAt DESC).
 */
export async function getReportUpdates(reportId, { limitCount = 50 } = {}) {
  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }

  const q = query(
    collection(db, COLLECTIONS.UPDATES),
    where("reportId", "==", reportId),
    orderBy("createdAt", "desc"),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

/**
 * Admin-only atomic operation: updates a report's status (and optional triage metadata)
 * and appends an immutable official status update entry in /updates.
 *
 * SECURITY: Authoritative admin check is strictly enforced by firestore.rules.
 */
export async function adminUpdateReportStatus({
  reportId,
  newStatus,
  message,
  severity,
  urgency,
  priorityScore,
  duplicateOf,
}) {
  const adminUser = requireSignedInUser();

  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }
  const validNewStatus = validateStatus(newStatus);
  const validMessage = validateRequiredString(message, "message", 1, 2000);

  const reportPatch = {
    status: validNewStatus,
    updatedAt: serverTimestamp(),
  };

  if (severity !== undefined) {
    reportPatch.severity = validateScoreScale(severity, "severity", SEVERITY_RANGE);
  }
  if (urgency !== undefined) {
    reportPatch.urgency = validateScoreScale(urgency, "urgency", URGENCY_RANGE);
  }
  if (priorityScore !== undefined) {
    if (
      typeof priorityScore !== "number" ||
      !Number.isFinite(priorityScore) ||
      priorityScore < 0 ||
      priorityScore > 1000
    ) {
      throw createError(
        "civicpulse/validation-error",
        "priorityScore must be a number between 0 and 1000."
      );
    }
    reportPatch.priorityScore = priorityScore;
  }
  if (duplicateOf !== undefined) {
    if (duplicateOf !== null && (typeof duplicateOf !== "string" || !duplicateOf.trim())) {
      throw createError(
        "civicpulse/validation-error",
        "duplicateOf must be a valid reportId string or null."
      );
    }
    if (duplicateOf === reportId) {
      throw createError(
        "civicpulse/validation-error",
        "A report cannot be marked as a duplicate of itself."
      );
    }
    reportPatch.duplicateOf = duplicateOf;
  }

  const reportRef = doc(db, COLLECTIONS.REPORTS, reportId);
  const updateRef = doc(collection(db, COLLECTIONS.UPDATES));

  return runTransaction(db, async (transaction) => {
    const reportSnap = await transaction.get(reportRef);
    if (!reportSnap.exists()) {
      throw createError(
        "civicpulse/report-not-found",
        `Report "${reportId}" does not exist.`
      );
    }

    const oldStatus = reportSnap.data().status;

    transaction.update(reportRef, reportPatch);

    const updatePayload = {
      updateId: updateRef.id,
      reportId,
      message: validMessage,
      oldStatus,
      newStatus: validNewStatus,
      updatedBy: adminUser.uid,
      createdAt: serverTimestamp(),
    };

    transaction.set(updateRef, updatePayload);

    return {
      reportId,
      updateId: updateRef.id,
      oldStatus,
      newStatus: validNewStatus,
      updatedBy: adminUser.uid,
    };
  });
}

/**
 * Admin-only triage helper to adjust severity, urgency, priorityScore, category, or duplicateOf
 * without forcing a status change. Strictly enforced by firestore.rules.
 */
export async function adminUpdateReportTriage({
  reportId,
  severity,
  urgency,
  priorityScore,
  duplicateOf,
  category,
}) {
  requireSignedInUser();

  if (typeof reportId !== "string" || !reportId.trim()) {
    throw createError("civicpulse/validation-error", "reportId is required.");
  }

  const patch = {};
  if (severity !== undefined) {
    patch.severity = validateScoreScale(severity, "severity", SEVERITY_RANGE);
  }
  if (urgency !== undefined) {
    patch.urgency = validateScoreScale(urgency, "urgency", URGENCY_RANGE);
  }
  if (priorityScore !== undefined) {
    if (
      typeof priorityScore !== "number" ||
      !Number.isFinite(priorityScore) ||
      priorityScore < 0 ||
      priorityScore > 1000
    ) {
      throw createError(
        "civicpulse/validation-error",
        "priorityScore must be a number between 0 and 1000."
      );
    }
    patch.priorityScore = priorityScore;
  }
  if (duplicateOf !== undefined) {
    if (duplicateOf !== null && (typeof duplicateOf !== "string" || !duplicateOf.trim())) {
      throw createError(
        "civicpulse/validation-error",
        "duplicateOf must be a reportId string or null."
      );
    }
    if (duplicateOf === reportId) {
      throw createError(
        "civicpulse/validation-error",
        "A report cannot be marked as a duplicate of itself."
      );
    }
    patch.duplicateOf = duplicateOf;
  }
  if (category !== undefined) {
    patch.category = validateCategory(category);
  }

  if (Object.keys(patch).length === 0) {
    throw createError(
      "civicpulse/validation-error",
      "Provide at least one triage field to update."
    );
  }

  await updateDoc(doc(db, COLLECTIONS.REPORTS, reportId), {
    ...patch,
    updatedAt: serverTimestamp(),
  });

  return getReportById(reportId);
}

/**
 * Fetches recent official status updates across all public reports (newest first).
 * Uses Firestore automatic single-field index on `updates.createdAt`.
 */
export async function getRecentUpdates({ limitCount = 15 } = {}) {
  const q = query(
    collection(db, COLLECTIONS.UPDATES),
    orderBy("createdAt", "desc"),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
}

/**
 * Bounded query for map views, duplicate candidate checks, and analytics dashboards.
 * Prevents unbounded full-collection scans while keeping real Firestore data.
 */
export async function getReportsSnapshot({ limitCount = 200 } = {}) {
  const q = query(
    collection(db, COLLECTIONS.REPORTS),
    orderBy("createdAt", "desc"),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
}

/**
 * Computes deterministic dashboard KPI counts from real Firestore report records.
 */
export function summarizeReportMetrics(reports = []) {
  let pending = 0;
  let underReview = 0;
  let inProgress = 0;
  let resolved = 0;
  let rejected = 0;
  let totalSupport = 0;

  for (const report of reports) {
    const status = report?.status;
    if (status === "Pending") pending += 1;
    else if (status === "Under Review") underReview += 1;
    else if (status === "In Progress") inProgress += 1;
    else if (status === "Resolved") resolved += 1;
    else if (status === "Rejected") rejected += 1;

    if (typeof report?.supportCount === "number" && report.supportCount > 0) {
      totalSupport += report.supportCount;
    }
  }

  const total = reports.length;
  const actionableTotal = Math.max(0, total - rejected);
  const resolutionRate =
    actionableTotal > 0 ? Math.round((resolved / actionableTotal) * 100) : 0;

  return {
    total,
    pending,
    underReview,
    inProgress,
    resolved,
    rejected,
    totalSupport,
    resolutionRate,
  };
}
