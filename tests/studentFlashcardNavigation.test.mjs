// Run: npm test
// Reported: on the final step a ready-to-submit report was held on the flash card with no way back to a
// section, and the package toolbar showed "Open package viewer" plus two disabled export buttons.
// Now: a ready report still opens on the flash card once, then the student can go back to any section;
// only an approved / verified report stays locked. The student toolbar shows exports only once they work.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = read("src/app/dashboard/student/report/page.tsx");
const pkg = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");

test("only an approved / verified report is locked to the flash card", () => {
    assert.match(page, /const stepperLockedToSummaryOnly = ciiVerifiedSummaryLock;/);
    assert.match(page, /const lockedSummary = stepperLockedToSummaryOnly && step !== FLASH_CARD_STEP;/);
});

test("a ready-to-submit report lands on the flash card once, then may leave it", () => {
    assert.match(page, /const landedOnFlashForSubmitRef = React\.useRef\(false\);/);
    assert.match(
        page,
        /if \(ciiVerifiedSummaryLock\) \{\s*if \(activeStep !== FLASH_CARD_STEP\) setStep\(FLASH_CARD_STEP\);\s*return;\s*\}\s*if \(!summaryOnlyWorkspace \|\| landedOnFlashForSubmitRef\.current\) return;\s*landedOnFlashForSubmitRef\.current = true;/,
    );
});

test("the flash card has a Back to report sections button; footer Previous / Save return in sections", () => {
    assert.match(page, /onClick=\{\(\) => goJourney\(1\)\} data-testid="lead-back-to-sections">\s*← Back to report sections/);
    assert.match(page, /\{\(!isReadOnly \|\| isTeamMemberAttendanceOnly\) && \(\s*<button\s*type="button"\s*className="cer-prev"/);
    assert.match(page, /\{!isReadOnly &&\s*activeStep < FLASH_CARD_STEP &&\s*!isTeamMemberAttendanceOnly && \(/);
    // The submit button and its gate are unchanged.
    assert.match(page, /needsRevision \? "Resubmit report" : "Submit report"/);
});

test("student package toolbar: no package viewer; PNG / PDF only after approval; other audiences unchanged", () => {
    assert.match(pkg, /const showPackageViewerButton = audience !== "student";/);
    assert.match(pkg, /const showExportButtons = !studentExportsLocked;/);
    assert.match(pkg, /const studentExportsLocked = audience === "student" && !model\.adminApproved;/);
    assert.match(pkg, /\{showPackageViewerButton \? \(\s*<OpenPackageViewerButton/);
    assert.match(pkg, /\{showExportButtons \? \(\s*<>\s*<button type="button" onClick=\{\(\) => void downloadExhibitionFlashcard\(model\.title\)\}>/);
});
