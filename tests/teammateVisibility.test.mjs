// A teammate the lead adds in Section 1 needs no CIEL account: the OTP proves the email, the seat
// is saved by email and joins their dashboard when they sign up with that same email. The
// report-stage add marks its code as a teammate code (legacy flag `requireRegisteredAccount`), and
// the lead is told when the teammate has no account yet.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("the Section 1 add-member OTP marks a teammate code and tells the lead when they have no account yet", () => {
    const src = read("src/app/dashboard/student/engagement/components/IdentityVerification.tsx");
    const send = src.slice(src.indexOf("const sendOtp = async"), src.indexOf("const sendOtp = async") + 1600);
    assert.match(send, /verify-team-member\/send/);
    assert.match(send, /requireRegisteredAccount: participationMode === 'team' && !isTeamLead/);
    assert.match(send, /setTeammateNoAccount\(participationMode === 'team' && !isTeamLead && body\.has_account === false\)/);
    assert.match(src, /data-testid="teammate-no-account-note"/);
    assert.match(src, /You can still add them: the code email has a sign-up link/);
});

test("the apply dialog does not send the flag (apply-stage teammates may still sign up later)", () => {
    const src = read("src/app/dashboard/student/browse/components/ApplicationDialog.tsx");
    assert.doesNotMatch(src, /requireRegisteredAccount/);
});

test("TeamVerification registers members as team members (the backend links the seat to their account)", () => {
    const src = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(src, /participationMode="team"/);
    assert.match(src, /isTeamLead=\{false\}/);
    assert.match(src, /data-testid="teammate-visibility-hint"/);
});

test("a verified seat with no account yet is flagged on the chip, in a hint and right after saving, with how it links", () => {
    const src = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(src, /participantSeatIsUnlinked\(member\)/);
    assert.match(src, /data-testid="teammate-unlinked"/);
    assert.match(src, /data-testid="teammate-unlinked-hint"/);
    assert.match(src, /warnIfUnlinked\(participant\)/);
    assert.match(src, /No account yet/);
    assert.match(src, /once they sign up with/);
    assert.doesNotMatch(src, /Only registered CIEL users can be added|Remove and re-add/);
    // The pure check itself: null / empty ids are unlinked; an id is linked.
    const identity = read("src/app/dashboard/student/engagement/components/IdentityVerification.tsx");
    assert.match(identity, /export function participantSeatIsUnlinked/);
    assert.match(identity, /const sid = p\.studentId \?\? p\.student_id;/);
    assert.match(identity, /return !\(typeof sid === "string" && sid\.trim\(\)\.length > 0\);/);
});
