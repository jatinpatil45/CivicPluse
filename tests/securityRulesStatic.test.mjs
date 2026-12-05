import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const firestoreRules = fs.readFileSync(path.join(rootDir, "firestore.rules"), "utf8");
const storageRules = fs.readFileSync(path.join(rootDir, "storage.rules"), "utf8");

describe("Firebase Security Rules Static Regression Audit", () => {
  it("contains zero wildcard allow read/write: if true rules", () => {
    assert.doesNotMatch(firestoreRules, /allow\s+(read,\s*write|write)\s*:\s*if\s+true/i);
    assert.doesNotMatch(storageRules, /allow\s+(read,\s*write|write)\s*:\s*if\s+true/i);
  });

  it("enforces default-deny catch-all at bottom of both rulesets", () => {
    assert.match(firestoreRules, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
    assert.match(storageRules, /match\s+\/\{allPaths=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
  });

  it("locks user creation to citizen role, makes role immutable, and blocks profile delete", () => {
    assert.match(firestoreRules, /request\.resource\.data\.role\s*==\s*'citizen'/);
    assert.match(firestoreRules, /request\.resource\.data\.role\s*==\s*resource\.data\.role/);
    assert.match(firestoreRules, /allow\s+delete:\s*if\s+false;/);
  });

  it("enforces atomic vote integrity and prevents duplicate/self/tampered votes", () => {
    assert.match(firestoreRules, /existsAfter\(/);
    assert.match(firestoreRules, /getAfter\(/);
    assert.match(firestoreRules, /voteId\s*==\s*request\.resource\.data\.reportId\s*\+\s*'_' \+\s*request\.auth\.uid|voteId == request\.resource\.data\.reportId \+ '_' \+ request\.auth\.uid/);
    assert.match(firestoreRules, /data\.userId\s*!=\s*request\.auth\.uid/);
  });

  it("enforces immutable admin-only official status updates", () => {
    assert.match(firestoreRules, /match\s+\/updates\/\{updateId\}[\s\S]*allow\s+create:\s*if\s+isAdmin\(\)/);
    assert.match(firestoreRules, /match\s+\/updates\/\{updateId\}[\s\S]*allow\s+update:\s*if\s+false;[\s\S]*allow\s+delete:\s*if\s+false;/);
  });

  it("enforces 5 MB raster-only image uploads without overwrites or bucket listing in storage.rules", () => {
    assert.match(storageRules, /5 \* 1024 \* 1024/);
    assert.match(storageRules, /'image\/jpeg'/);
    assert.match(storageRules, /'image\/png'/);
    assert.match(storageRules, /'image\/webp'/);
    assert.doesNotMatch(storageRules, /svg/);
    assert.match(storageRules, /allow\s+list:\s*if\s+false;/);
    assert.match(storageRules, /allow\s+update:\s*if\s+false;/);
  });

  it("caps inline report image data URLs to 250 KB raster formats and blocks SVGs in firestore.rules", () => {
    assert.match(firestoreRules, /value\.size\(\) <= 250000/);
    assert.match(firestoreRules, /'data:image\/jpeg;base64'/);
    assert.match(firestoreRules, /'data:image\/png;base64'/);
    assert.match(firestoreRules, /'data:image\/webp;base64'/);
    assert.doesNotMatch(firestoreRules, /data:image\/svg/i);
  });
});
