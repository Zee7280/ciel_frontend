// Apply dialog: teams already on the listing in a drop-down ("ask the lead to add me"), and the
// participation type as an "Apply as a team" checkbox (unticked = Individual).
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const DLG = "src/app/dashboard/student/browse/components/ApplicationDialog.tsx";

test("the dialog loads the listing's teams and shows them in a drop-down only when there are some", () => {
    const dlg = read(DLG);
    assert.match(dlg, /void fetchListingTeams\(opportunityId\)\.then\(\(teams\) =>/);
    assert.match(dlg, /listingTeams && listingTeams\.teams\.length > 0 \?/);
    assert.match(dlg, /data-testid="apply-existing-team-select"/);
    assert.match(dlg, /Choose a team to join…/);
});

test("picking a team asks its lead (no apply); blocked, full and sent states are explained", () => {
    const dlg = read(DLG);
    assert.match(dlg, /const result = await requestToJoinTeam\(opportunityId, key\);/);
    assert.match(dlg, /data-testid="apply-existing-team-ask"/);
    assert.match(dlg, /data-testid="apply-existing-team-blocked"/);
    assert.match(dlg, /data-testid="apply-existing-team-full"/);
    assert.match(dlg, /data-testid="apply-existing-team-sent"/);
});

test("participation type is an 'Apply as a team' checkbox; unticked sends individual like before", () => {
    const dlg = read(DLG);
    assert.match(dlg, /data-testid="apply-as-team-checkbox"/);
    assert.match(dlg, /setParticipationType\(e\.target\.checked \? "team" : "individual"\)/);
    assert.match(dlg, /const teamLeadBlocked = participationGuide !== null && !participationGuide\.can_apply_as_team_lead;/);
    assert.match(dlg, /disabled=\{teamLeadBlocked\}/);
    // Individual has its own checkbox; exactly one of the two is ticked.
    assert.match(dlg, /data-testid="apply-as-individual-checkbox"/);
    assert.match(dlg, /checked=\{participationType === "individual"\}/);
    assert.match(dlg, /setParticipationType\(e\.target\.checked \|\| teamLeadBlocked \? "individual" : "team"\)/);
    assert.match(dlg, /participation_type: participationType === "team" \? "team" : "individual"/);
    assert.doesNotMatch(dlg, /RadioGroup/);
});

test("the teams API helper falls back to an empty list and sends the join request by team key", () => {
    const util = read("src/utils/listingTeams.ts");
    assert.match(util, /\/api\/v1\/student\/opportunities\/\$\{encodeURIComponent\(opportunityId\)\}\/teams`/);
    assert.match(util, /if \(!res\?\.ok\) return EMPTY;/);
    assert.match(util, /\/teams\/\$\{encodeURIComponent\(teamKey\)\}\/join-request`/);
});

test("a team checkbox ticked before the guide said 'no team lead' is reset to Individual; late answers are dropped", () => {
    const dlg = read(DLG);
    assert.match(dlg, /if \(participationGuide && !participationGuide\.can_apply_as_team_lead\) \{\s*setParticipationType\("individual"\);/);
    assert.match(dlg, /if \(current\) setListingTeams\(teams\);/);
    assert.match(dlg, /if \(current\) setParticipationGuide\(guide\);/);
});
