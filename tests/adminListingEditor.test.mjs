// Admin Project Journey → "Fix wrong details": visibility and listing content read from the teams
// summary, and the modal sends only what changed. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    extractListingContent,
    extractTrackerSnapshot,
    joinRuleChangeError,
    listingVisibility,
    pendingApplicationCount,
} from "../src/app/dashboard/admin/projects/projectJourney.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("visibility: scope rules map to the three admin choices (departments variants included)", () => {
    assert.deepEqual(listingVisibility({ participation_scope: { rule: "open_all_universities", university_names: ["X"] } }), {
        rule: "open_all_universities",
        universities: [],
    });
    assert.deepEqual(
        listingVisibility({ participation_scope: { rule: "own_university_departments", creator_university_name: "BNU", university_names: ["BNU"] } }),
        { rule: "own_university_only", universities: ["BNU"] },
    );
    assert.deepEqual(
        listingVisibility({ participation_scope: { rule: "departments_across_universities", university_names: ["BNU", " LUMS "] } }),
        { rule: "restricted_specific_universities", universities: ["BNU", "LUMS"] },
    );
    // Legacy listing without a scope rule: restricted_universities decides.
    assert.deepEqual(listingVisibility({ restricted_universities: ["UET"] }), { rule: "restricted_specific_universities", universities: ["UET"] });
    assert.deepEqual(listingVisibility({}), { rule: "open_all_universities", universities: [] });
});

test("listing content: description, skills and SDGs (primary never repeated as secondary); null for an old backend", () => {
    const c = extractListingContent({
        sdg: "4",
        sdg_info: { sdg_id: "4" },
        secondary_sdgs: [{ sdg_id: "10" }, { sdg_id: "4" }],
        objectives: { description: "Teach kids", summary: "Short", beneficiaries_count: 40 },
        activity_details: { student_responsibilities: "Run classes", skills_gained: ["Teamwork", " Teamwork "] },
    });
    assert.equal(c.description, "Teach kids");
    assert.equal(c.beneficiariesCount, "40");
    assert.deepEqual(c.skills, ["Teamwork"]);
    assert.equal(c.primarySdg, 4);
    assert.deepEqual(c.secondarySdgs, [10]);
    assert.equal(extractListingContent({ title: "x" }), null);

    const snap = extractTrackerSnapshot({ opportunity: { admin_hidden: true, objectives: {}, participation_scope: { rule: "own_university_only", creator_university_name: "BNU" } } });
    assert.equal(snap.directoryHidden, true);
    assert.equal(snap.visibilityRule, "own_university_only");
    assert.deepEqual(snap.visibilityUniversities, ["BNU"]);
    assert.ok(snap.content);
});

test("the modal edits visibility and content through the same details PATCH, sending only changed keys", () => {
    const modal = readFileSync(path.join(root, "src/app/dashboard/admin/projects/ProjectTrackerModal.tsx"), "utf8");
    assert.match(modal, /data-ciel-admin-visibility/);
    assert.match(modal, /data-ciel-admin-listing-content/);
    assert.match(modal, /body\.visibility_rule = vRule;/);
    assert.match(modal, /body\.directory_hidden = vHidden;/);
    assert.match(modal, /if \(!sameText\(cDescription, c\.description\)\) body\.description = cDescription;/);
    assert.match(modal, /body\.primary_sdg = sdg;/);
    assert.match(modal, /\/api\/v1\/admin\/opportunities\/\$\{encodeURIComponent\(row\.id\)\}\/details/);
});

test("join rule: the snapshot reads team_mode, and only a valid private team switch is allowed", () => {
    const snap = (team_mode) => extractTrackerSnapshot({ opportunity: { team_mode, is_student_created: true } }).teamMode;
    assert.equal(snap("private_team"), "private_team");
    assert.equal(snap("open"), "open");
    assert.equal(snap(null), null);
    assert.equal(snap("bogus"), null);
    assert.equal(extractTrackerSnapshot({ opportunity: { team_mode: null } }).teamModeKnown, true);
    // An older backend sends no team_mode at all: the modal hides the join rule instead of showing "Open".
    assert.equal(extractTrackerSnapshot({ opportunity: { is_student_created: true } }).teamModeKnown, false);

    assert.equal(pendingApplicationCount({ pending_faculty: 1, pending_partner: 2, pending_admin: 3, approved: 9 }), 6);

    // Opening a private team always works, whatever the seats.
    assert.equal(joinRuleChangeError("open", { seats: 300, occupied: 50, pending: 4 }), null);
    assert.equal(joinRuleChangeError("private_team", { seats: 4, occupied: 2, pending: 0 }), null);
    assert.match(joinRuleChangeError("private_team", { seats: 30, occupied: 0, pending: 0 }), /1–20 seats including the creator/);
    assert.match(joinRuleChangeError("private_team", { seats: 4, occupied: 6, pending: 0 }), /6 students already hold seats/);
    assert.match(joinRuleChangeError("private_team", { seats: 4, occupied: 0, pending: 1 }), /1 application is still waiting/);
    assert.match(joinRuleChangeError("private_team", { seats: 4, occupied: 0, pending: 3 }), /3 applications are still waiting/);
});

test("the modal sends team_mode through the details PATCH, for student listings only", () => {
    const modal = readFileSync(path.join(root, "src/app/dashboard/admin/projects/ProjectTrackerModal.tsx"), "utf8");
    assert.match(modal, /data-ciel-admin-join-rule/);
    assert.match(modal, /\{snapshot\?\.isStudentCreated === true && snapshot\.teamModeKnown \? \(\s*<div[^>]*data-ciel-admin-join-rule/);
    assert.match(modal, /if \(snapshot\.isStudentCreated === true && snapshot\.teamModeKnown && dTeamMode !== savedTeamMode\) \{/);
    assert.match(modal, /if \(joinError\) return \{ body, error: joinError \};\s*body\.team_mode = dTeamMode;/);
    assert.match(modal, /seats: Number\(body\.volunteers_required \?\? tl\.volunteers_required\)/);
});
