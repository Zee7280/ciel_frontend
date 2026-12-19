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

const TEAMS = "src/components/ciel/ListingTeamsJoin.tsx";

test("the dialog shows the listing's teams (shared block) in a drop-down only when there are some", () => {
    const dlg = read(DLG);
    assert.match(dlg, /<ListingTeamsJoin opportunityId=\{opportunityId\} active=\{open\} noSeatsLeft=\{noSeatsLeft\} \/>/);
    const teams = read(TEAMS);
    assert.match(teams, /void fetchListingTeams\(opportunityId\)\.then\(\(teams\) =>/);
    assert.match(teams, /if \(!listingTeams \|\| listingTeams\.teams\.length === 0\) return null;/);
    assert.match(teams, /data-testid="apply-existing-team-select"/);
    assert.match(teams, /Choose a team to join…/);
});

test("picking a team asks its lead (no apply); blocked, full and sent states are explained", () => {
    const teams = read(TEAMS);
    assert.match(teams, /const result = await requestToJoinTeam\(opportunityId, key\);/);
    assert.match(teams, /data-testid="apply-existing-team-ask"/);
    assert.match(teams, /data-testid="apply-existing-team-blocked"/);
    assert.match(teams, /data-testid="apply-existing-team-full"/);
    assert.match(teams, /data-testid="apply-existing-team-sent"/);
});

test("the requester is told the lead enters the code: give it within 10 minutes; earlier requests are remembered", () => {
    const teams = read(TEAMS);
    assert.match(teams, /We then\s+email you a 6-digit code: give it to \{selectedTeam\.lead_name\} within 10 minutes\./);
    assert.doesNotMatch(teams, /you confirm with/);
    assert.match(teams, /for \(const team of teams\.teams\) if \(team\.requested\) asked\[team\.team_key\] = "sent";/);
    // A long lead name wraps instead of running off a phone screen.
    assert.match(teams, /whitespace-normal break-words bg-emerald-700/);
});

test("a private team (no applications) offers 'ask the lead to add me' on the listing page", () => {
    const page = read("src/app/dashboard/student/browse/[id]/page.tsx");
    assert.match(page, /String\(oppRecord\.apply_blocked_reason \|\| ""\) === "private_team"/);
    assert.match(page, /data-testid="private-team-ask-lead"/);
    assert.match(page, /<ListingTeamsJoin\s+opportunityId=\{id\}/);
});

test("an older listing with no seat count is not 'all seats taken'", () => {
    const util = read("src/utils/opportunityListing.ts");
    assert.match(util, /if \(rs <= 0 && raw\.is_full !== true && !\(Number\.isFinite\(needed\) && needed > 0\)\) return null;/);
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
    assert.match(read(TEAMS), /if \(!current\) return;\s*setListingTeams\(teams\);/);
    assert.match(dlg, /if \(current\) setParticipationGuide\(guide\);/);
});
