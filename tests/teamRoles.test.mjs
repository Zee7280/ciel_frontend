// Team roles: one Team Lead per group (the applicant / creator), everyone else a Teammate.
// The role drop-down on the apply dialog and on report Section 1, and the own-email guard.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tr = await import(path.join(root, "src/utils/teamRoles.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("a person being added is a Teammate; Team Lead is listed but disabled (the group has its lead)", () => {
    assert.deepEqual(tr.teammateRoleOptions(" Ayesha "), [
        { value: "teammate", label: "Teammate", disabled: false },
        { value: "lead", label: "Team Lead (already: Ayesha)", disabled: true },
    ]);
    assert.equal(tr.teammateRoleOptions("")[1].label, "Team Lead (this group already has one)");
    assert.deepEqual(tr.leadRoleOptions(), [{ value: "lead", label: "Team Lead (you)", disabled: false }]);
    assert.equal(tr.teamRoleHint("Ayesha"), "Each group has one Team Lead: Ayesha. Everyone you add joins as a Teammate.");
});

test("own email on a teammate row: same wording as the backend, case and spaces ignored", () => {
    assert.ok(tr.isSameEmail(" F2025-0462@BNU.edu.pk ", "f2025-0462@bnu.edu.pk"));
    assert.ok(!tr.isSameEmail("", ""));
    assert.ok(!tr.isSameEmail("a@x.pk", "b@x.pk"));
    assert.match(tr.ownEmailAsTeammateMessage(" A@X.PK "), /^a@x\.pk is the email of the account you are signed in with/);
    const be = readFileSync(path.join(root, "../ciel_backend/src/engagement/engagement.service.ts"), "utf8");
    assert.match(be, /is the email of the account you are signed in with, so it cannot be added as a teammate\. As the team lead, add each teammate with their own email address\./);
});

test("apply dialog: role drop-down on every row; the lead's email on a teammate row is explained", () => {
    const src = read("src/app/dashboard/student/browse/components/ApplicationDialog.tsx");
    assert.match(src, /<TeamRoleSelect\s+isLead=\{member\.role === "Lead"\}/);
    assert.match(src, /testId=\{`apply-team-role-\$\{index\}`\}/);
    assert.match(src, /function teamEmailProblem\(/);
    assert.match(src, /ownEmailAsTeammateMessage\(email\)/);
    assert.match(src, /"Team Lead \(you\)" : "Teammate"/);
    // The lead row stays role "Lead"; added rows stay "Member" (what the API and old drafts carry).
    assert.match(src, /role: "Lead"/);
    assert.match(src, /role: "Member"/);
});

test("report Section 1: lead chip + badge, role drop-down on the add panel, own email refused", () => {
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /data-testid="team-lead-chip"/);
    assert.match(tv, /testId="report-team-role"/);
    assert.match(tv, /ownEmail=\{ownEmailForPanel\}/);
    assert.match(tv, /teamLeadEmail,\s*currentUserEmail,/);
    // A member opening their own row is not blocked by the guard.
    assert.match(tv, /!draftOpen && isSameEmail\(expandedMember\?\.email, currentUserEmail\) \? "" : currentUserEmail/);

    const s1 = read("src/app/dashboard/student/report/components/Section1Participation.tsx");
    assert.match(s1, /data-testid="report-lead-role-badge"/);
    assert.match(s1, /currentUserEmail=\{currentUserEmail \|\| ""\}/);
    assert.match(s1, /teamLeadName=\{String\(/);

    const iv = read("src/app/dashboard/student/engagement/components/IdentityVerification.tsx");
    assert.match(iv, /const ownEmailOnTeammateRow = !isTeamLead && isSameEmail\(formData\.email, ownEmail\)/);
    assert.match(iv, /ownEmail = "",/);
});
