import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  findPotentialDuplicates,
  normalizeTextTokens,
} from "../src/services/duplicateDetection.js";

describe("Duplicate Report Suggestion Engine", () => {
  const existingReports = [
    {
      reportId: "rep-pothole-1",
      category: "Roads",
      title: "Deep pothole near Station Road junction",
      description: "Large pothole causing traffic slowdown and damage to scooters.",
      latitude: 19.076,
      longitude: 72.8777,
      status: "Pending",
      supportCount: 7,
    },
    {
      reportId: "rep-garbage-1",
      category: "Garbage",
      title: "Overflowing garbage bin outside ward park",
      description: "Uncollected trash pile attracting stray animals.",
      latitude: 19.12,
      longitude: 72.91,
      status: "Under Review",
      supportCount: 4,
    },
    {
      reportId: "rep-rejected-1",
      category: "Roads",
      title: "Deep pothole near Station Road junction",
      description: "Duplicate rejected entry.",
      latitude: 19.076,
      longitude: 72.8777,
      status: "Rejected",
      supportCount: 0,
    },
  ];

  it("normalizes text by lowercasing, removing punctuation, short tokens, and stop words", () => {
    const tokens = normalizeTextTokens("The HUGE pothole, on the Station Road!");
    assert.deepEqual(tokens, ["huge", "pothole", "station", "road"]);
  });

  it("suggests nearby same-category similar reports and explains match reasons", () => {
    const matches = findPotentialDuplicates(
      {
        category: "Roads",
        title: "Large pothole at Station Road junction",
        description: "Deep pothole blocking traffic for two-wheelers.",
        latitude: 19.07608,
        longitude: 72.87775,
      },
      existingReports
    );

    assert.equal(matches.length, 1);
    assert.equal(matches[0].report.reportId, "rep-pothole-1");
    assert.ok(matches[0].score >= 0.5);
    assert.ok(matches[0].reasons.some((r) => r.includes("Same category")));
    assert.ok(matches[0].reasons.some((r) => r.includes("away")));
  });

  it("never includes Rejected reports in duplicate suggestions", () => {
    const matches = findPotentialDuplicates(
      {
        category: "Roads",
        title: "Deep pothole near Station Road junction",
        description: "Large pothole causing traffic slowdown.",
        latitude: 19.076,
        longitude: 72.8777,
      },
      existingReports
    );

    assert.ok(matches.every((m) => m.report.status !== "Rejected"));
  });

  it("returns no matches for unrelated reports far away", () => {
    const matches = findPotentialDuplicates(
      {
        category: "Streetlights",
        title: "Flickering LED streetlamp on Maple Avenue",
        description: "Pole #44 turns off randomly at midnight.",
        latitude: 28.6139,
        longitude: 77.209,
      },
      existingReports
    );

    assert.equal(matches.length, 0);
  });

  it("handles missing coordinates gracefully using text and category matching", () => {
    const matches = findPotentialDuplicates(
      {
        category: "Garbage",
        title: "Overflowing garbage bin near ward park",
        description: "Uncollected trash pile outside the park gate.",
        latitude: null,
        longitude: null,
      },
      existingReports
    );

    assert.equal(matches.length, 1);
    assert.equal(matches[0].report.reportId, "rep-garbage-1");
    assert.equal(matches[0].distanceKm, null);
  });
});
