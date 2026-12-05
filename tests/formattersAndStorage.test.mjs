import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatCoordinates,
  getInitials,
  isValidCoordinates,
  toDateSafe,
} from "../src/utils/formatters.js";

// Provide safe test-only placeholder env vars if running offline without .env
// so service helper modules can be imported purely for offline unit tests (zero network calls).
const FALLBACK_TEST_ENV = {
  VITE_FIREBASE_API_KEY: "test-unit-placeholder-key",
  VITE_FIREBASE_AUTH_DOMAIN: "test-unit.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "test-unit-project",
  VITE_FIREBASE_STORAGE_BUCKET: "test-unit.firebasestorage.app",
  VITE_FIREBASE_MESSAGING_SENDER_ID: "1234567890",
  VITE_FIREBASE_APP_ID: "1:1234567890:web:testunit",
};

for (const [k, v] of Object.entries(FALLBACK_TEST_ENV)) {
  if (!process.env[k]) {
    process.env[k] = v;
  }
}

const firestoreMod = await import("../src/services/firebase/firestore.js");
const storageMod = await import("../src/services/firebase/storage.js");
const authMod = await import("../src/services/firebase/auth.js");

describe("Formatters & Coordinate Validation", () => {
  it("validates geographic coordinates strictly within [-90,90] and [-180,180]", () => {
    assert.equal(isValidCoordinates(19.076, 72.8777), true);
    assert.equal(isValidCoordinates(-90, 180), true);
    assert.equal(isValidCoordinates(91, 72), false);
    assert.equal(isValidCoordinates(19, -181), false);
    assert.equal(isValidCoordinates(NaN, 72), false);
    assert.equal(isValidCoordinates("19.076", "72.8777"), false);
  });

  it("formats coordinates and user initials safely", () => {
    assert.equal(formatCoordinates(21.703337, 73.000309), "21.7033, 73.0003");
    assert.equal(formatCoordinates(null, null), "Coordinates unavailable");
    assert.equal(getInitials("Rahul Sharma"), "RS");
    assert.equal(getInitials("rahul"), "RA");
    assert.equal(getInitials(""), "CP");
  });

  it("parses Firestore Timestamps, Dates, epoch numbers, and invalid inputs safely", () => {
    const fakeTimestamp = { toDate: () => new Date("2026-12-05T10:00:00Z") };
    assert.equal(toDateSafe(fakeTimestamp)?.getUTCFullYear(), 2026);
    assert.equal(toDateSafe({ seconds: 1700000000 }) instanceof Date, true);
    assert.equal(toDateSafe("not-a-date"), null);
    assert.equal(toDateSafe(null), null);
  });
});

describe("Firestore Pure Helpers & Metrics Aggregation", () => {
  it("computes deterministic initial priority score and vote IDs", () => {
    assert.equal(firestoreMod.computeInitialPriorityScore(4, 5), 90);
    assert.equal(firestoreMod.computeInitialPriorityScore(1, 1), 20);
    assert.equal(firestoreMod.buildVoteId("repABC", "uidXYZ"), "repABC_uidXYZ");
    assert.throws(() => firestoreMod.computeInitialPriorityScore(6, 3));
  });

  it("summarizes report metrics excluding Rejected reports from resolution denominator", () => {
    const summary = firestoreMod.summarizeReportMetrics([
      { status: "Pending", supportCount: 3 },
      { status: "Under Review", supportCount: 2 },
      { status: "In Progress", supportCount: 5 },
      { status: "Resolved", supportCount: 10 },
      { status: "Rejected", supportCount: 0 },
    ]);

    assert.equal(summary.total, 5);
    assert.equal(summary.pending, 1);
    assert.equal(summary.underReview, 1);
    assert.equal(summary.inProgress, 1);
    assert.equal(summary.resolved, 1);
    assert.equal(summary.rejected, 1);
    assert.equal(summary.totalSupport, 20);
    assert.equal(summary.resolutionRate, 25); // 1 resolved / 4 actionable = 25%
  });
});

describe("Storage File Validation & Auth Error Mapping", () => {
  it("accepts valid JPEG, PNG, and WebP files up to 5 MB", () => {
    for (const mime of ["image/jpeg", "image/png", "image/webp"]) {
      const res = storageMod.validateReportImageFile({
        type: mime,
        size: 1024 * 1024,
      });
      assert.equal(res.mimeType, mime);
    }
  });

  it("blocks SVG, executables, empty files, and files over 5 MB", () => {
    assert.throws(
      () => storageMod.validateReportImageFile({ type: "image/svg+xml", size: 512 }),
      /Unsupported image format/
    );
    assert.throws(
      () => storageMod.validateReportImageFile({ type: "application/pdf", size: 512 }),
      /Unsupported image format/
    );
    assert.throws(
      () => storageMod.validateReportImageFile({ type: "image/png", size: 0 }),
      /empty/
    );
    assert.throws(
      () =>
        storageMod.validateReportImageFile({
          type: "image/jpeg",
          size: 5 * 1024 * 1024 + 1,
        }),
      /maximum size/
    );
  });

  it("builds user-scoped collision-free storage paths", () => {
    const p = storageMod.buildReportImagePath({
      userId: "uid123",
      reportId: "rep456",
      extension: "jpg",
    });
    assert.match(p, /^reports\/uid123\/rep456\/[a-zA-Z0-9_-]+\.jpg$/);
  });

  it("maps Firebase Auth error codes to safe human-readable messages", () => {
    const mapped = authMod.mapAuthError({ code: "auth/invalid-credential" });
    assert.equal(mapped.code, "auth/invalid-credential");
    assert.equal(mapped.message, "Invalid email or password.");
  });
});
