// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupTeamTrackingRows } from "../src/utils/facultyTeamTracking.ts";

const seat = (over) => ({
    id: `track:${over.name}`,
    project_id: "opp-1",
    team_id: null,
    is_team_lead: false,
    student_name: over.name,
    student_email: `${over.name.toLowerCase()}@bnu.edu.pk`,
    report_id: null,
    status: "assigned",
    hours: 0,
    required_hours: 16,
    hours_progress_pct: 0,
    member_hours: [{ name: over.name, hours: over.hours ?? 0, required: 16 }],
    ...over,
});

test("a team's seats on one project fold into one card, lead first, with every member's hours", () => {
    const rows = [
        seat({ name: "Sara", team_id: "TM-1", hours: 4, hours_progress_pct: 25, last_activity_at: "2026-10-20T10:00:00Z" }),
        seat({ name: "Shaher", team_id: "TM-1", is_team_lead: true, hours: 16, hours_progress_pct: 100, last_activity_at: "2026-10-28T10:00:00Z" }),
        seat({ name: "Eman", team_id: "TM-1", hours: 8, hours_progress_pct: 50 }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 1);
    const card = out[0];
    assert.equal(card.participation_type, "team");
    assert.equal(card.student_name, "Shaher");
    assert.deepEqual(card.member_hours.map((m) => m.name), ["Shaher", "Sara", "Eman"]);
    assert.deepEqual(card.team_members.map((m) => [m.name, m.lead]), [["Shaher", true], ["Sara", false], ["Eman", false]]);
    // Complete only when every member met the minimum; latest activity of anyone.
    assert.equal(card.hours_progress_pct, 25);
    assert.equal(card.last_activity_at, "2026-10-28T10:00:00Z");
});

test("the card's report comes from the seat that holds the team report", () => {
    const out = groupTeamTrackingRows([
        seat({ name: "Lead", team_id: "TM-2", is_team_lead: true }),
        seat({ name: "Writer", team_id: "TM-2", id: "rep-9", report_id: "rep-9", status: "submitted" }),
    ]);
    assert.equal(out.length, 1);
    assert.equal(out[0].report_id, "rep-9");
    assert.equal(out[0].status, "submitted");
});

test("a member who holds a report of their own keeps a separate card", () => {
    const rows = [
        seat({ name: "Lead", team_id: "TM-3", is_team_lead: true, id: "rep-lead", report_id: "rep-lead", status: "draft" }),
        seat({ name: "Member", team_id: "TM-3" }),
        seat({ name: "OwnReport", team_id: "TM-3", id: "rep-own", report_id: "rep-own", status: "submitted" }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.deepEqual(out.map((r) => r.student_name), ["Lead", "OwnReport"]);
    assert.equal(out[0].report_id, "rep-lead");
    assert.deepEqual(out[0].team_members.map((m) => m.name), ["Lead", "Member"]);
    assert.equal(out[1], rows[2]);
    // Only the lead and that member: nothing left to fold.
    const pair = groupTeamTrackingRows([rows[0], rows[2]]);
    assert.deepEqual(pair, [rows[0], rows[2]]);
});

test("individual students on one project fold into one card (not a team)", () => {
    // The faculty Projects view used to show the same project once per student.
    const rows = [
        seat({ name: "Shaher", participation_type: "individual", last_activity_at: "2026-10-28T10:00:00Z" }),
        seat({ name: "Syeda", participation_type: "individual", hours: 6, hours_progress_pct: 38 }),
        seat({ name: "Eman", participation_type: "individual" }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 1);
    assert.equal(out[0].participation_type, "individual");
    assert.deepEqual(out[0].team_members.map((m) => m.name), ["Shaher", "Syeda", "Eman"]);
    assert.deepEqual(out[0].member_hours.map((m) => [m.name, m.hours]), [["Shaher", 0], ["Syeda", 6], ["Eman", 0]]);
    assert.equal(out[0].hours_progress_pct, 0);
});

test("teams and individuals on the same project share the card; other projects stay separate, in order", () => {
    const rows = [
        seat({ name: "Solo" }),
        seat({ name: "A1", team_id: "TM-A" }),
        seat({ name: "B1", team_id: "TM-B" }),
        seat({ name: "A2", team_id: "TM-A" }),
        seat({ name: "OtherProject", team_id: "TM-A", project_id: "opp-2" }),
        seat({ name: "NoProject", project_id: undefined }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.deepEqual(out.map((r) => r.student_name), ["Solo", "OtherProject", "NoProject"]);
    // Each team stays together on the project card.
    assert.deepEqual(out[0].team_members.map((m) => m.name), ["Solo", "A1", "A2", "B1"]);
    // Mixed students are never labelled one team.
    assert.equal(out[0].participation_type, "individual");
    assert.equal(out[1], rows[4]);
    assert.equal(out[2], rows[5]);
});

test("a student's draft report does not split the project card", () => {
    const rows = [
        seat({ name: "Drafting", id: "rep-d", report_id: "rep-d", status: "draft", draft_locked: true, sections_complete: 4 }),
        seat({ name: "Logging" }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0].team_members.map((m) => m.name), ["Drafting", "Logging"]);
    // The card shows hours, not one student's draft as if it were the project's report.
    assert.equal(out[0].report_id, null);
    assert.equal(out[0].sections_complete, undefined);
});

test("each submitted report keeps its own card; students still logging share the project card", () => {
    const rows = [
        seat({ name: "Logging" }),
        seat({ name: "SubA", id: "rep-a", report_id: "rep-a", status: "submitted" }),
        seat({ name: "SubB", id: "rep-b", report_id: "rep-b", status: "submitted" }),
        seat({ name: "Logging2" }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 3);
    assert.deepEqual(out[0].team_members.map((m) => m.name), ["Logging", "Logging2"]);
    assert.equal(out[0].report_id, null);
    assert.equal(out[1], rows[1]);
    assert.equal(out[2], rows[2]);
});

test("one student's verified report never pulls students who are still logging off the Active card", () => {
    const rows = [
        seat({ name: "Done", id: "rep-v", report_id: "rep-v", status: "verified" }),
        seat({ name: "B" }),
        seat({ name: "C" }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 2);
    assert.equal(out[0], rows[0]);
    assert.equal(out[1].status, "assigned");
    assert.deepEqual(out[1].team_members.map((m) => m.name), ["B", "C"]);
});

test("a team whose report is submitted keeps its team card next to individuals still logging", () => {
    const rows = [
        seat({ name: "Lead", team_id: "TM-X", is_team_lead: true, id: "rep-t", report_id: "rep-t", status: "submitted" }),
        seat({ name: "Mate", team_id: "TM-X" }),
        seat({ name: "Solo1" }),
        seat({ name: "Solo2" }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 2);
    assert.equal(out[0].participation_type, "team");
    assert.equal(out[0].report_id, "rep-t");
    assert.deepEqual(out[0].team_members.map((m) => m.name), ["Lead", "Mate"]);
    assert.deepEqual(out[1].team_members.map((m) => m.name), ["Solo1", "Solo2"]);
    assert.equal(out[1].participation_type, "individual");
});

test("folded cards keep every student's programme / department, the stage to chase and pending attendance", () => {
    const rows = [
        seat({ name: "Lead", team_id: "TM-Y", is_team_lead: true, student_programme: "BBA", student_faculty: "Management Sciences", report_stage: "not_started", pending_sessions: 1 }),
        seat({ name: "Mate", team_id: "TM-Y", student_programme: "BS CS", student_faculty: "Computer Science", report_stage: "not_started", pending_sessions: 2 }),
        seat({ name: "Solo", student_programme: "BS Education", student_faculty: "Education", report_stage: "in_progress", report_id: "d1", status: "draft", pending_sessions: 0 }),
    ];
    const out = groupTeamTrackingRows(rows);
    assert.equal(out.length, 1);
    const card = out[0];
    assert.deepEqual(
        card.member_academics.map((m) => [m.name, m.programme, m.faculty]),
        [
            ["Lead", "BBA", "Management Sciences"],
            ["Mate", "BS CS", "Computer Science"],
            ["Solo", "BS Education", "Education"],
        ],
    );
    // A draft anywhere on the card makes it "In progress"; the card is not one student's report.
    assert.equal(card.report_stage, "in_progress");
    assert.equal(card.report_code, null);
    assert.equal(card.pending_sessions, 3);
});

test("a team card with its team report keeps that report's stage", () => {
    const rows = [
        seat({ name: "Lead", team_id: "TM-Z", is_team_lead: true, report_id: "r-z", status: "draft", report_stage: "in_progress" }),
        seat({ name: "Mate", team_id: "TM-Z", report_stage: "not_started" }),
    ];
    const [card] = groupTeamTrackingRows(rows);
    assert.equal(card.report_stage, "in_progress");
    assert.equal(card.pending_sessions, 0);
});

test("folded cards keep every unit's co-faculty and partner types, no repeats", () => {
    const team = groupTeamTrackingRows([
        seat({ name: "Sara", team_id: "TM-1", co_faculty: ["Dr. Sana"], partner_types: ["School"] }),
        seat({ name: "Shaher", team_id: "TM-1", is_team_lead: true, co_faculty: ["Dr. Sana", "Mr. Omar"] }),
    ]);
    assert.equal(team.length, 1);
    assert.deepEqual(team[0].co_faculty, ["Dr. Sana", "Mr. Omar"]);
    assert.deepEqual(team[0].partner_types, ["School"]);

    const project = groupTeamTrackingRows([
        seat({ name: "Ali", co_faculty: ["Dr. Sana"], partner_types: ["NGO / Nonprofit"] }),
        seat({ name: "Bilal", partner_types: ["NGO / Nonprofit", "Individual"] }),
    ]);
    assert.equal(project.length, 1);
    assert.deepEqual(project[0].co_faculty, ["Dr. Sana"]);
    assert.deepEqual(project[0].partner_types, ["NGO / Nonprofit", "Individual"]);
});
