// Team apply / teammate-add audit: the gaps found across the student, teammate and lead screens.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("a teammate's form never carries the signed-in lead's own CNIC", () => {
    const iv = read("src/app/dashboard/student/engagement/components/IdentityVerification.tsx");
    assert.match(iv, /prefillFromProfile = true,/);
    assert.match(iv, /if \(!prefillFromProfile\) return prev;/);
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /prefillFromProfile=\{false\}/);
});

test("the roster duplicate check runs for a NEW teammate only (a Pending member can re-send their code)", () => {
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /enforceUniqueOnProject=\{draftOpen\}/);
    assert.doesNotMatch(tv, /enforceUniqueOnProject\s*\n\s*ownEmail/);
});

test("removing a teammate asks first; an edited member's chip shows the new name and university", () => {
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /window\.confirm\(`Remove \$\{name\} from this team\?/);
    assert.match(tv, /name: participant\.fullName \|\| newMembers\[index\]\?\.name/);
    assert.match(tv, /university: participant\.universityName \|\| newMembers\[index\]\?\.university/);
});

test("the Browse grid opens the apply dialog with the listing's university scope and seats", () => {
    const page = read("src/app/dashboard/student/browse/page.tsx");
    assert.match(page, /allowedUniversities=\{applyingAllowedUniversities\}/);
    assert.match(page, /seatsRemaining=\{applyingSeatsRemaining\}/);
    assert.match(page, /setApplyingSeatsRemaining\(computeSeatsRemaining\(raw\)\)/);
});

test("no seat left: the dialog says so up front and will not submit", () => {
    const dlg = read("src/app/dashboard/student/browse/components/ApplicationDialog.tsx");
    assert.match(dlg, /const noSeatsLeft = typeof seatsRemaining === "number"/);
    assert.match(dlg, /data-testid="apply-no-seats"/);
    assert.match(dlg, /disabled=\{isSubmitting \|\| noSeatsLeft\}/);
});

test("backend: re-verify keeps the seat role; rejected stays rejected; removal leaves the application roster", () => {
    const be = readFileSync(path.join(root, "../ciel_backend/src/engagement/engagement.service.ts"), "utf8");
    assert.match(be, /registrationFields\.isTeamLead = participation\.isTeamLead;/);
    assert.match(be, /if \(wasRejected\) existing\.status = 'rejected';/);
    assert.match(be, /await this\.dropFromApplicationRoster\(removedApplicationId, targetEmail\);/);
});
