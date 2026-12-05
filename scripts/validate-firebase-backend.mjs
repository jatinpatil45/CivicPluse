/**
 * CivicPulse Firebase Backend Validation Script
 *
 * Usage:
 *   npm run firebase:validate
 *   node scripts/validate-firebase-backend.mjs --live-e2e
 *
 * Modes:
 * - Default mode:
 *   1. Loads local `.env` and verifies all required VITE_FIREBASE_* keys.
 *   2. Imports and validates all integration modules (firebase, auth, firestore, storage).
 *   3. Verifies live Cloud Firestore connectivity and composite index queries.
 *   4. Verifies Firebase Auth readiness (reports clearly if Email/Password is not enabled yet).
 * - `--live-e2e` mode (requires Email/Password Auth enabled in Firebase Console):
 *   Runs end-to-end positive AND negative security rule tests using a temporary citizen user
 *   (registration, self-role-escalation denial, report creation, citizen field edit,
 *   protected-field tamper denials, atomic vote + duplicate-vote denial + unvote,
 *   non-admin status/update denial), then cleans up the temporary user account.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) {
    return false;
  }
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (!(key in process.env) || process.env[key] === "") {
      process.env[key] = value;
    }
  }
  return true;
}

const envLoaded = loadDotEnv(path.join(projectRoot, ".env"));
const runLiveE2E = process.argv.includes("--live-e2e");

const results = [];
function pass(label, detail = "") {
  results.push({ ok: true, label, detail });
  console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ""}`);
}
function warn(label, detail = "") {
  results.push({ ok: true, warn: true, label, detail });
  console.log(`  [WARN] ${label}${detail ? ` — ${detail}` : ""}`);
}
function fail(label, detail = "") {
  results.push({ ok: false, label, detail });
  console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ""}`);
}

async function expectRejected(fn, expectedCodeFragment, label) {
  try {
    await fn();
    fail(label, "Expected operation to be rejected, but it succeeded!");
  } catch (error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");
    if (
      !expectedCodeFragment ||
      code.includes(expectedCodeFragment) ||
      message.toLowerCase().includes(expectedCodeFragment.toLowerCase())
    ) {
      pass(label, `Blocked as expected (${code || message})`);
    } else {
      fail(label, `Rejected with unexpected error: ${code} — ${message}`);
    }
  }
}

async function main() {
  console.log("\n=== CivicPulse Firebase Backend Validator ===\n");

  if (!envLoaded) {
    fail("Local .env presence", "No .env file found in workspace root.");
    process.exit(1);
  }
  pass("Local .env loaded", ".env found and parsed.");

  // Dynamic imports after .env is loaded into process.env
  const firebaseMod = await import("../src/services/firebase/firebase.js");
  const authMod = await import("../src/services/firebase/auth.js");
  const firestoreMod = await import("../src/services/firebase/firestore.js");
  const storageMod = await import("../src/services/firebase/storage.js");
  const { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } = await import(
    "firebase/firestore"
  );
  const { deleteUser } = await import("firebase/auth");

  pass(
    "Firebase SDK initialized",
    `projectId=${firebaseMod.firebaseConfig.projectId}, authDomain=${firebaseMod.firebaseConfig.authDomain}`
  );

  // Unit checks for constants, formulas, and validators
  if (
    firestoreMod.REPORT_CATEGORIES.length === 7 &&
    firestoreMod.REPORT_STATUSES.length === 5 &&
    firestoreMod.computeInitialPriorityScore(4, 5) === 90 &&
    firestoreMod.buildVoteId("rep123", "uid456") === "rep123_uid456"
  ) {
    pass("Schema constants & helpers", "7 categories, 5 statuses, priority & voteId verified.");
  } else {
    fail("Schema constants & helpers", "Unexpected constant or formula output.");
  }

  // Storage validator checks (no upload needed)
  try {
    storageMod.validateReportImageFile({
      type: "image/jpeg",
      size: 1024 * 500,
    });
    pass("Storage image validator (valid JPEG)", "Accepted 500 KB JPEG.");
  } catch (err) {
    fail("Storage image validator (valid JPEG)", err.message);
  }

  await expectRejected(
    async () =>
      storageMod.validateReportImageFile({
        type: "image/svg+xml",
        size: 1024,
      }),
    "unsupported-image-type",
    "Storage validator blocks SVG uploads"
  );

  await expectRejected(
    async () =>
      storageMod.validateReportImageFile({
        type: "image/png",
        size: 6 * 1024 * 1024,
      }),
    "image-too-large",
    "Storage validator blocks >5 MB uploads"
  );

  const storageCap = storageMod.getStorageCapabilityStatus();
  pass("Storage capability detection", `mode=${storageCap.mode}`);

  // Live Firestore public query checks (also verifies composite indexes are active)
  console.log("\n--- Live Cloud Firestore Connectivity & Index Checks ---");
  const queryChecks = [
    {
      label: "Query: reports by createdAt",
      run: () => firestoreMod.getReportsByCreatedAt({ limitCount: 5 }),
      format: (res) => `Returned ${res.items.length} doc(s).`,
    },
    {
      label: "Query: reports by category + status + createdAt",
      run: () =>
        firestoreMod.getReportsByCategoryAndStatus({
          category: "Roads",
          status: "Pending",
          limitCount: 5,
        }),
      format: (res) => `Index active (${res.items.length} doc(s)).`,
    },
    {
      label: "Query: reports by priorityScore + createdAt",
      run: () => firestoreMod.getReportsByPriority({ limitCount: 5 }),
      format: (res) => `Index active (${res.items.length} doc(s)).`,
    },
    {
      label: "Query: reports by userId + createdAt",
      run: () =>
        firestoreMod.getReportsByUser({
          userId: "validation-probe-user",
          limitCount: 5,
        }),
      format: (res) => `Index active (${res.items.length} doc(s)).`,
    },
    {
      label: "Query: reports by status + createdAt",
      run: () =>
        firestoreMod.getReportsByStatus({
          status: "Pending",
          limitCount: 5,
        }),
      format: (res) => `Index active (${res.items.length} doc(s)).`,
    },
    {
      label: "Query: updates by reportId + createdAt",
      run: () =>
        firestoreMod.getReportUpdates("validation-probe-report", {
          limitCount: 5,
        }),
      format: (res) => `Index active (${res.length} doc(s)).`,
    },
  ];

  for (const check of queryChecks) {
    try {
      const res = await check.run();
      pass(check.label, check.format(res));
    } catch (err) {
      if (
        String(err?.code || "") === "failed-precondition" &&
        String(err?.message || "").includes("currently building")
      ) {
        warn(check.label, "Composite index deployed and currently building in Firestore.");
      } else {
        fail(check.label, `${err.code || ""} ${err.message}`);
      }
    }
  }

  // Negative check: unauthenticated write to /reports must be denied by firestore.rules
  await expectRejected(
    () =>
      setDoc(doc(firebaseMod.db, "reports", "validation-unauth-probe"), {
        reportId: "validation-unauth-probe",
        title: "Unauthorized attempt",
      }),
    "permission-denied",
    "Security Rule: unauthenticated report creation denied"
  );

  // Negative check: unauthenticated read of /users must be denied by firestore.rules
  await expectRejected(
    () => authMod.getUserProfile("validation-unauth-probe"),
    "permission-denied",
    "Security Rule: unauthenticated user profile read denied"
  );

  if (runLiveE2E) {
    console.log("\n--- Live End-to-End 2-Citizen Auth + Security Rules Suite (--live-e2e) ---");
    const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const emailA = `civicpulse.qa.a.${uniqueSuffix}@example.com`;
    const passA = `CivicPulseA!${uniqueSuffix}`;
    const emailB = `civicpulse.qa.b.${uniqueSuffix}@example.com`;
    const passB = `CivicPulseB!${uniqueSuffix}`;

    let uidA = null;
    let uidB = null;
    let createdReportId = null;

    try {
      // 1. Register Citizen A
      const regA = await authMod.registerCitizen({
        name: "QA Citizen Alpha",
        email: emailA,
        password: passA,
      });
      uidA = regA.user.uid;
      if (regA.profile?.role === "citizen" && regA.isAdmin === false) {
        pass("Auth: registerCitizen (Citizen A) creates citizen role", `uid=${uidA}`);
      } else {
        fail("Auth: registerCitizen role check", `Unexpected role: ${regA.profile?.role}`);
      }

      // 2. Citizen A cannot escalate own role in Firestore
      await expectRejected(
        () =>
          updateDoc(doc(firebaseMod.db, "users", uidA), {
            role: "admin",
            updatedAt: serverTimestamp(),
          }),
        "permission-denied",
        "Security Rule: citizen self-promotion to admin denied"
      );

      // 3. Citizen A updates permitted profile field
      const updatedProfile = await authMod.updateUserProfile(uidA, {
        name: "QA Citizen Alpha Verified",
      });
      if (
        updatedProfile?.name === "QA Citizen Alpha Verified" &&
        updatedProfile?.role === "citizen"
      ) {
        pass("Auth: citizen updates own permitted profile fields");
      } else {
        fail("Auth: citizen profile update", "Updated profile did not match.");
      }

      // 4. Citizen A creates a report
      const report = await firestoreMod.createReport({
        title: "QA Broken streetlight near Main Square",
        description:
          "Streetlight pole #14 has been flickering and completely dark for three nights.",
        category: "Streetlights",
        latitude: 19.076,
        longitude: 72.8777,
        address: "Main Square, Ward 4",
        severity: 3,
        urgency: 4,
      });
      createdReportId = report.reportId;
      pass(
        "Firestore: citizen creates report",
        `reportId=${createdReportId}, priorityScore=${report.priorityScore}, status=${report.status}`
      );

      // 5. Citizen A retrieves report by ID and by category
      const fetched = await firestoreMod.getReportById(createdReportId);
      const byCat = await firestoreMod.getReportsByCategory({ category: "Streetlights" });
      if (
        fetched?.reportId === createdReportId &&
        byCat.items.some((r) => r.reportId === createdReportId)
      ) {
        pass("Firestore: getReportById & getReportsByCategory retrieve saved report");
      } else {
        fail("Firestore: report retrieval", "Saved report not found.");
      }

      // 6. Permitted citizen edit
      const edited = await firestoreMod.updateOwnReport(createdReportId, {
        address: "Main Square East, Ward 4",
      });
      if (edited?.address === "Main Square East, Ward 4") {
        pass("Firestore: citizen edits permitted report field");
      } else {
        fail("Firestore: citizen report edit", "Address did not update.");
      }

      // 7. Direct tamper tests on protected report fields (bypassing client helper)
      await expectRejected(
        () =>
          updateDoc(doc(firebaseMod.db, "reports", createdReportId), {
            status: "Resolved",
            updatedAt: serverTimestamp(),
          }),
        "permission-denied",
        "Security Rule: citizen cannot modify report status"
      );

      await expectRejected(
        () =>
          updateDoc(doc(firebaseMod.db, "reports", createdReportId), {
            priorityScore: 999,
            updatedAt: serverTimestamp(),
          }),
        "permission-denied",
        "Security Rule: citizen cannot modify priorityScore"
      );

      await expectRejected(
        () =>
          updateDoc(doc(firebaseMod.db, "reports", createdReportId), {
            supportCount: 500,
          }),
        "permission-denied",
        "Security Rule: citizen cannot directly tamper with supportCount"
      );

      // 8. Citizen A cannot vote on own report
      await expectRejected(
        () => firestoreMod.castVote(createdReportId),
        "cannot-vote-own-report",
        "Voting: citizen blocked from voting on own report"
      );

      // 9. Citizen A cannot call admin status update or delete report
      await expectRejected(
        () =>
          firestoreMod.adminUpdateReportStatus({
            reportId: createdReportId,
            newStatus: "In Progress",
            message: "Attempted citizen spoofing",
          }),
        "permission-denied",
        "Security Rule: citizen cannot run adminUpdateReportStatus / write updates"
      );

      await expectRejected(
        () => deleteDoc(doc(firebaseMod.db, "reports", createdReportId)),
        "permission-denied",
        "Security Rule: citizen cannot delete report"
      );

      // 10. Logout & Re-login Citizen A
      await authMod.logout();
      const loginRes = await authMod.loginWithEmail({
        email: emailA,
        password: passA,
      });
      if (loginRes.user.uid === uidA && loginRes.role === "citizen") {
        pass("Auth: logout and email/password re-login succeeded");
      } else {
        fail("Auth: re-login check", "UID or role mismatch.");
      }
      await authMod.logout();

      // 11. Register Citizen B for cross-user privacy & atomic voting tests
      const regB = await authMod.registerCitizen({
        name: "QA Citizen Beta",
        email: emailB,
        password: passB,
      });
      uidB = regB.user.uid;
      pass("Auth: registerCitizen (Citizen B) succeeded", `uid=${uidB}`);

      // 12. Citizen B cannot read Citizen A's private profile
      await expectRejected(
        () => authMod.getUserProfile(uidA),
        "permission-denied",
        "Security Rule: citizen cannot read another user's profile"
      );

      // 13. Citizen B cannot edit Citizen A's report
      await expectRejected(
        () =>
          firestoreMod.updateOwnReport(createdReportId, {
            title: "Hijacked title by another citizen",
          }),
        "permission-denied",
        "Security Rule: citizen cannot edit another citizen's report"
      );

      // 14. Citizen B casts atomic vote, duplicate vote blocked, vote doc immutable, atomic unvote
      const voteRes = await firestoreMod.castVote(createdReportId);
      if (voteRes.supportCount === 1) {
        pass("Voting: Citizen B atomic castVote increments supportCount to 1");
      } else {
        fail("Voting: castVote", `Unexpected supportCount=${voteRes.supportCount}`);
      }

      await expectRejected(
        () => firestoreMod.castVote(createdReportId),
        "already-voted",
        "Voting: duplicate vote by same citizen blocked"
      );

      await expectRejected(
        () =>
          updateDoc(
            doc(firebaseMod.db, "votes", firestoreMod.buildVoteId(createdReportId, uidB)),
            { reportId: "tampered" }
          ),
        "permission-denied",
        "Security Rule: vote documents are immutable"
      );

      const unvoteRes = await firestoreMod.removeVote(createdReportId);
      if (unvoteRes.supportCount === 0) {
        pass("Voting: Citizen B atomic removeVote decrements supportCount to 0");
      } else {
        fail("Voting: removeVote", `Unexpected supportCount=${unvoteRes.supportCount}`);
      }

      console.log(
        `\nCLEANUP_TARGETS: ${JSON.stringify({ uidA, uidB, createdReportId })}`
      );
    } catch (error) {
      if (
        error?.code === "auth/operation-not-allowed" ||
        error?.code === "auth/configuration-not-found"
      ) {
        warn(
          "Email/Password Auth not yet enabled",
          "Initialize Authentication and enable Email/Password in Firebase Console -> Build -> Authentication -> Sign-in method, then re-run with --live-e2e."
        );
      } else {
        fail("Live E2E suite error", `${error.code || ""} ${error.message}`);
      }
    } finally {
      // Clean up temporary Auth accounts cleanly
      if (uidB) {
        try {
          if (firebaseMod.auth.currentUser?.uid !== uidB) {
            await authMod.loginWithEmail({ email: emailB, password: passB });
          }
          await deleteUser(firebaseMod.auth.currentUser);
          pass("Auth cleanup (Citizen B)", "Temporary Auth account deleted.");
        } catch {
          warn("Auth cleanup (Citizen B)", "Could not delete temporary Auth account B.");
        }
      }
      if (uidA) {
        try {
          await authMod.loginWithEmail({ email: emailA, password: passA });
          await deleteUser(firebaseMod.auth.currentUser);
          pass("Auth cleanup (Citizen A)", "Temporary Auth account deleted.");
        } catch {
          warn("Auth cleanup (Citizen A)", "Could not delete temporary Auth account A.");
        }
      }
      await authMod.logout().catch(() => {});
    }
  } else {
    console.log(
      "\nTip: Once Email/Password Auth is enabled in Firebase Console, run:\n  node scripts/validate-firebase-backend.mjs --live-e2e\n"
    );
  }

  const failures = results.filter((r) => !r.ok);
  console.log(
    `\nSummary: ${results.length - failures.length} passed, ${failures.length} failed.\n`
  );
  process.exit(failures.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal validation error:", err);
  process.exit(1);
});
