// Admin Project Journey → "Fix wrong details": visibility and listing content read from the teams
// summary, and the modal sends only what changed. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractListingContent, extractTrackerSnapshot, listingVisibility } from "../src/app/dashboard/admin/projects/projectJourney.ts";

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
