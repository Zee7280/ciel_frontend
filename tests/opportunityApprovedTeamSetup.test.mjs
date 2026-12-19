// Student-created opportunity approved: the one-time dashboard popup is the "Team setup" card and its
// button opens the report (Section 1) — when and for whom it shows is unchanged.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const MODAL = "src/components/ciel/community-service/OpportunityApprovedModal.tsx";

test("the approved popup is the team setup card with the four Section 1 steps", () => {
    const src = read(MODAL);
    assert.match(src, /CIEL PK · TEAM SETUP/);
    assert.match(src, /Congratulations!/);
    assert.match(src, /You&apos;re now the <strong>Team Leader<\/strong>, and only you can add/);
    assert.match(src, /Applying separately places them under a separate opportunity\./);
    for (const step of ["Open team setup.", "Enter personal information.", "Verify the email.", "Complete academic information."]) {
        assert.ok(src.includes(`title: "${step}"`), step);
    }
    // Step names match the real Section 1 buttons.
    assert.match(src, /<b>Add team member<\/b>/);
    assert.match(src, /<b>Send OTP<\/b>/);
    assert.match(src, /<b>Verify identity &amp; link record<\/b>/);
    assert.match(src, /Each member logs their own hours\. You submit one report for the whole team\./);
});

test("Set Up My Team opens the report; when it shows (once, live, no report yet) is unchanged", () => {
    const src = read(MODAL);
    assert.match(src, /data-testid="opportunity-approved-setup-team"[\s\S]{0,300}Set Up My Team/);
    assert.match(src, /onClick=\{startReport\}/);
    assert.match(src, /`\/dashboard\/student\/report\?projectId=\$\{encodeURIComponent\(opportunity\.id\)\}\$\{opportunity\.soloSeat \? "" : "&start=team"\}`/);
    assert.match(src, /isStudentOpportunityLiveForReporting\(row\)/);
    assert.match(src, /pickReportStatusFromCheckRow\(reports\.get\(String\(row\.id\)\)\) === "none"/);
    assert.match(src, /const SEEN_KEY_PREFIX = "ciel:opportunity-approved-popup:";/);
    assert.match(read("src/app/dashboard/student/page.tsx"), /<OpportunityApprovedModal \/>/);
});

test("Set Up My Team lands straight on Section 1 (no Start-my-report guide, no automatic Section 1 guide)", () => {
    const page = read("src/app/dashboard/student/report/page.tsx");
    assert.match(page, /searchParams\.get\('start'\) === 'team' \|\| Boolean\(\(searchParams\.get\('joinEmail'\) \|\| ''\)\.trim\(\)\)/);
    assert.match(page, /const \[showGuide, setShowGuide\] = React\.useState\(!startTeamSetup\);/);
    assert.match(page, /autoOpenKey=\{startTeamSetup \? null : projectId \|\| null\}/);
});

test("a one-seat listing gets 'Start My Report' instead of team setup", () => {
    const src = read(MODAL);
    assert.match(src, /soloSeat: seats === 1/);
    assert.match(src, /data-testid="opportunity-approved-solo"/);
    assert.match(src, /\{opportunity\.soloSeat \? "Start My Report" : "Set Up My Team"\}/);
});

test("a join request link opens Add team member with the requester's email (lead only, once)", () => {
    const s1 = read("src/app/dashboard/student/report/components/Section1Participation.tsx");
    assert.match(s1, /const joinRequestEmail = \(searchParams\.get\('joinEmail'\) \|\| ''\)\.trim\(\)\.toLowerCase\(\);/);
    assert.match(s1, /prefillEmail=\{currentUserIsTeamLead \? joinRequestEmail : ""\}/);
    const tv = read("src/app/dashboard/student/report/components/TeamVerification.tsx");
    assert.match(tv, /if \(prefillDoneRef\.current \|\| !prefill \|\| lockAddMembers \|\| atCapacity \|\| prefillAlreadyOnTeam\) return;/);
    assert.match(tv, /const panelMember = draftOpen \? \(draftEmail \? \{ email: draftEmail \} : \{\}\) : expandedMember;/);
    assert.match(tv, /data-testid="join-request-already-on-team"/);
    assert.match(tv, /const prefillOnceKey = `ciel_join_prefill:\$\{projectId\}:\$\{prefill\}`;/);
    assert.match(tv, /if \(draftOpen\) finishPrefill\(\);/);
});
