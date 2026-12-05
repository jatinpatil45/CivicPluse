import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PRIORITY_MAX_SCORE,
  PRIORITY_WEIGHTS,
  evaluateSmartPriority,
  getPriorityCategory,
  haversineDistanceKm,
} from "../src/services/priorityEngine.js";

describe("Smart Priority Engine (Deterministic 100-Point Model)", () => {
  it("defines factor weights summing to exactly 100 points", () => {
    const sum =
      PRIORITY_WEIGHTS.SAFETY_RISK +
      PRIORITY_WEIGHTS.URGENCY +
      PRIORITY_WEIGHTS.COMMUNITY_IMPACT +
      PRIORITY_WEIGHTS.REPORT_FREQUENCY;
    assert.equal(sum, PRIORITY_MAX_SCORE);
    assert.equal(PRIORITY_MAX_SCORE, 100);
  });

  it("maps numeric scores to exact official priority categories", () => {
    assert.equal(getPriorityCategory(100), "Critical");
    assert.equal(getPriorityCategory(80), "Critical");
    assert.equal(getPriorityCategory(79), "High");
    assert.equal(getPriorityCategory(60), "High");
    assert.equal(getPriorityCategory(59), "Medium");
    assert.equal(getPriorityCategory(35), "Medium");
    assert.equal(getPriorityCategory(34), "Low");
    assert.equal(getPriorityCategory(0), "Low");
  });

  it("computes deterministic, normalized 4-factor breakdown and never exceeds 100", () => {
    const nearbyReports = Array.from({ length: 8 }, (_, idx) => ({
      reportId: `nearby-${idx}`,
      category: "Public Safety",
      latitude: 19.076 + idx * 0.0005,
      longitude: 72.8777,
      status: "Pending",
    }));

    const evaluation = evaluateSmartPriority(
      {
        reportId: "target-1",
        category: "Public Safety",
        severity: 5,
        urgency: 5,
        supportCount: 25,
        latitude: 19.076,
        longitude: 72.8777,
      },
      nearbyReports
    );

    assert.equal(evaluation.score, 100);
    assert.equal(evaluation.category, "Critical");
    assert.equal(evaluation.factors.length, 4);

    for (const factor of evaluation.factors) {
      assert.ok(factor.points >= 0 && factor.points <= factor.maxPoints);
      assert.ok(factor.normalized >= 0 && factor.normalized <= 1);
      assert.ok(factor.explanation.length > 0);
    }

    // Re-running with identical inputs must produce identical score (deterministic)
    const repeat = evaluateSmartPriority(
      {
        reportId: "target-1",
        category: "Public Safety",
        severity: 5,
        urgency: 5,
        supportCount: 25,
        latitude: 19.076,
        longitude: 72.8777,
      },
      nearbyReports
    );
    assert.deepEqual(repeat.score, evaluation.score);
  });

  it("scores low-severity isolated Other issues in the Low tier", () => {
    const evaluation = evaluateSmartPriority(
      {
        reportId: "low-1",
        category: "Other",
        severity: 1,
        urgency: 1,
        supportCount: 0,
        latitude: 12.9716,
        longitude: 77.5946,
      },
      []
    );

    assert.ok(evaluation.score >= 0 && evaluation.score <= 34);
    assert.equal(evaluation.category, "Low");
  });

  it("excludes self and Rejected reports when counting verified nearby frequency", () => {
    const context = [
      {
        reportId: "self-id",
        category: "Roads",
        latitude: 19.076,
        longitude: 72.8777,
        status: "Pending",
      },
      {
        reportId: "rejected-1",
        category: "Roads",
        latitude: 19.0761,
        longitude: 72.8777,
        status: "Rejected",
      },
      {
        reportId: "far-away-1",
        category: "Roads",
        latitude: 28.6139,
        longitude: 77.209,
        status: "Pending",
      },
      {
        reportId: "valid-nearby-1",
        category: "Roads",
        latitude: 19.0765,
        longitude: 72.8779,
        status: "Under Review",
      },
    ];

    const result = evaluateSmartPriority(
      {
        reportId: "self-id",
        category: "Roads",
        severity: 3,
        urgency: 3,
        supportCount: 0,
        latitude: 19.076,
        longitude: 72.8777,
      },
      context
    );

    assert.equal(result.nearbyMatches, 1);
    const freqFactor = result.factors.find((f) => f.key === "reportFrequency");
    assert.equal(freqFactor.points, 3); // (1 / 5) * 15 = 3
  });

  it("computes accurate Haversine distances and handles invalid coordinates safely", () => {
    const zeroDist = haversineDistanceKm(19.076, 72.8777, 19.076, 72.8777);
    assert.equal(zeroDist, 0);

    // ~1.11 km per 0.01 deg latitude
    const approxOneKm = haversineDistanceKm(19.07, 72.87, 19.08, 72.87);
    assert.ok(approxOneKm > 1.0 && approxOneKm < 1.25);

    const invalidDist = haversineDistanceKm(null, 72.87, 19.08, 72.87);
    assert.equal(invalidDist, Number.POSITIVE_INFINITY);
  });
});
