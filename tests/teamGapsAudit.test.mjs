// The team apply / teammate-add gaps left after the first audit: listing seats taken by other
// teams, silent disabled buttons, a failed team formation showing a verified chip, unregistered
// teammates on open listings, what faculty see about teammates, and Quick Impact teammates.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const be = (p) => readFileSync(path.join(root, "../ciel_backend", p), "utf8");

test("Section 1: teammates are capped by the listing's free seats too, with its own message", () => {
    const s1 = read("src/app/dashboard/student/report/components/Section1Participation.tsx");
    // Free seats and the roster size are one snapshot, re-read when the roster size changes: removing
    // a teammate on a full listing must not show "no free seats" before the server confirms the seat.
    assert.match(s1, /const listingMax = seatSnapshot\s*\? seatSnapshot\.members \+ seatSnapshot\.free/);
    assert.match(s1, /setSeatSnapshot\(\{ free, members: rosterSize \}\)/);
    assert.match(s1, /\}, \[watchListingSeats, seatProjectId, rosterSize\]\);/);
    assert.match(s1, /fullListingMessage=\{fullListingMessage\}/);
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /data-testid="team-capacity-message"/);
    // The API sends the free places for builder listings (the server checks the same total).
    assert.match(be("src/students/students.service.ts"), /remaining_seats: remainingSeats,/);
});

test("identity form says what is still missing instead of a silent disabled button", () => {
    const iv = read("src/app/dashboard/student/engagement/components/IdentityVerification.tsx");
    assert.match(iv, /data-testid="identity-personal-missing"/);
    assert.match(iv, /data-testid="identity-academic-missing"/);
    assert.match(iv, /!formData\.universityId \? "Student ID" : ""/);
    assert.match(iv, /a university from the list \(this opportunity is open to/);
});

test("a failed team formation marks the new teammates 'Not on team' with the reason", () => {
    const s1 = read("src/app/dashboard/student/report/components/Section1Participation.tsx");
    assert.match(s1, /return \{ \.\.\.m, team_join_error: teamJoinError \};/);
    assert.match(s1, /function apiMessageText\(message: unknown, fallback: string\)/);
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /data-testid="teammate-not-on-team"/);
    assert.match(tv, /data-testid="teammate-not-on-team-hint"/);
    // Re-verifying a "Not on team" teammate clears the mark and Section 1 retries the join; rows
    // still marked are not retried on an unrelated add/remove; success is written back to state.
    assert.match(tv, /const \{ team_join_error: _oldJoinError, \.\.\.previous \} = newMembers\[index\] \?\? \{\};/);
    assert.match(s1, /\.filter\(\(m: any\) => m\.verified && \(m\.id \|\| m\.participantId\) && !hasJoinError\(m\)\)/);
    assert.doesNotMatch(s1, /if \(teamJoinError\) \{\s*updateSection\('section1'/);
});

test("apply dialog: the no-account note is only kept for the email the code went to", () => {
    const dlg = read("src/app/dashboard/student/browse/components/ApplicationDialog.tsx");
    assert.match(dlg, /noAccount: sent\.has_account === false && isSameEmail\(updated\[index\]\?\.email, member\.email\)/);
});

test("apply dialog: an unregistered teammate email is explained (they see the project after signing up)", () => {
    const dlg = read("src/app/dashboard/student/browse/components/ApplicationDialog.tsx");
    assert.match(dlg, /noAccount: sent\.has_account === false/);
    assert.match(dlg, /data-testid=\{`apply-member-no-account-\$\{index\}`\}/);
    assert.match(be("src/students/students.service.ts"), /\{ has_account: teammateHasAccount \}/);
});

test("faculty and admin join queues show each teammate's CIEL university / department and scope problem", () => {
    const parser = read("src/utils/opportunityApplicationsAdmin.ts");
    assert.match(parser, /if \(typeof o\.has_account === "boolean"\) row\.hasAccount = o\.has_account;/);
    assert.match(parser, /const scopeProblem = str\(o\.scope_problem\);/);
    for (const page of ["src/app/dashboard/faculty/join-applications/page.tsx", "src/app/dashboard/admin/join-applications/page.tsx"]) {
        assert.match(read(page), /<ApplicationTeammateProfile member=\{m\} \/>/, page);
    }
    assert.match(be("src/opportunities/opportunity-applications.service.ts"), /scope_problem,/);
});

test("Quick Impact: a teammate from another university is flagged on save; the help text matches what happens", () => {
    const form = read("src/app/dashboard/student/paths/community-service/quick-work/QuickWorkLogForm.tsx");
    assert.match(form, /teammate_warnings/);
    assert.match(form, /toast\.warning\(w, \{ duration: 12000 \}\)/);
    assert.doesNotMatch(form, /Teammates need a CIEL student account\./);
    assert.match(be("src/quick-work/quick-work.service.ts"), /teammate_warnings: warnings/);
});

test("backend: team ids, approval moves, team formation, roles and merge size are enforced", () => {
    const eng = be("src/engagement/engagement.service.ts");
    assert.match(eng, /private async assertCallerOwnsTeamId\(/);
    assert.match(eng, /private keepExistingTeam\(/);
    assert.match(eng, /static teammateNotStudentMessage\(/);
    const tf = be("src/engagement/team-formation.service.ts");
    assert.match(tf, /await this\.assertNoOwnApplicants\(projectId, members\);/);
    assert.match(tf, /teamSizeCapError\(alreadyOnTeam \+ joining, opportunity\)/);
    assert.match(be("src/opportunities/admin-team-safety.service.ts"), /mergedTeamSizeError\(/);
    assert.match(be("src/quick-work/open-event/qci-open-event.util.ts"), /return universityNamesMatch\(a, b\);/);
});
