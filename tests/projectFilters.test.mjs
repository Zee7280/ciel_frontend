// Community Service Projects (admin, faculty, university): Faculty / Date filters and the WhatsApp reminder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    EMPTY_PROJECT_FILTERS,
    facultyOptions,
    isProjectFilterActive,
    matchesProjectFilters,
    rowFaculty,
    reminderSenderFromLabel,
    studentReminderText,
} from "../src/utils/projectFilters.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => readFileSync(path.join(root, p), "utf8");

// Local-time ISO strings, so the day bounds hold in any timezone the tests run in.
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
const rows = [
    { id: "a", student_faculty: "Computer & Information Technology", started_at: at(2026, 10, 1), last_activity_at: at(2026, 12, 5) },
    { id: "b", student_faculty: "Management Sciences", started_at: at(2026, 11, 20), updated_at: at(2026, 11, 25) },
    { id: "c", student_faculty: "Computer & Information Technology", started_at: at(2026, 12, 1), last_activity_at: at(2026, 12, 6, 23) },
    { id: "d" }, // older backend: no faculty, no dates
];
const ids = (f) => rows.filter((r) => matchesProjectFilters(r, { ...EMPTY_PROJECT_FILTERS, ...f })).map((r) => r.id);

test("no filter keeps every row, including rows from an older backend", () => {
    assert.deepEqual(ids({}), ["a", "b", "c", "d"]);
    assert.equal(isProjectFilterActive(EMPTY_PROJECT_FILTERS), false);
});

test("faculty filter; rows without a faculty are 'Not specified'", () => {
    assert.deepEqual(ids({ faculty: "Computer & Information Technology" }), ["a", "c"]);
    assert.deepEqual(ids({ faculty: "Not specified" }), ["d"]);
    assert.equal(rowFaculty({ student_faculty: "  " }), "Not specified");
});

test("date range is inclusive by day, on last activity (falls back to updated_at) or start date", () => {
    assert.deepEqual(ids({ from: "2026-12-05", to: "2026-12-06" }), ["a", "c"], "23:00 on the 'to' day still counts");
    assert.deepEqual(ids({ to: "2026-11-30" }), ["b"], "updated_at when there is no last_activity_at; undated rows drop out");
    assert.deepEqual(ids({ dateBasis: "started", from: "2026-11-01" }), ["b", "c"]);
    assert.deepEqual(ids({ dateBasis: "started", from: "2026-11-01", faculty: "Management Sciences" }), ["b"]);
    assert.equal(isProjectFilterActive({ ...EMPTY_PROJECT_FILTERS, to: "2026-11-30" }), true);
});

test("faculty options: largest first, 'Not specified' last, with counts", () => {
    assert.deepEqual(facultyOptions(rows), [
        { faculty: "Computer & Information Technology", count: 2 },
        { faculty: "Management Sciences", count: 1 },
        { faculty: "Not specified", count: 1 },
    ]);
});

test("WhatsApp reminder: CIEL PK's message, addressed to the student, with their report status", () => {
    const text = studentReminderText(
        { student_name: "Ayesha Khan", project_title: "Clean Water Drive", progress_pct: 70, sections_complete: 7, sections_total: 10, hours: 10, required_hours: 16 },
        "CIEL PK",
    );
    const lines = text.split("\n");
    assert.equal(lines[0], "Message on behalf of CIEL PK");
    assert.equal(lines[2], "Dear Ayesha,");
    assert.equal(lines[4], "Your project “Clean Water Drive”: report 70% complete (7 of 10 sections), 10 of 16 service hours recorded.");
    assert.match(text, /You are just a few steps away from completing your community engagement journey!/);
    assert.match(text, /✅ Add all group members in Section 1 and complete their personal and academic information\./);
    assert.match(text, /✅ Complete your fieldwork and record your service hours\./);
    assert.match(text, /✅ Add all schools, organizations or institutions where you conduct fieldwork under Partnerships\./);
    assert.match(text, /Even a contribution of PKR 100 or a shopkeeper’s discount counts! Give contributors due credit so CIEL PK can acknowledge them through appreciation certificates\./);
    assert.match(text, /✅ Complete all report sections, upload evidence and submit on time\./);
    assert.match(text, /Don’t delay! No contribution is too small\. Every effort counts towards creating a national impact\. 🇵🇰/);
    assert.equal(lines.at(-1), "Team CIEL PK", "CIEL PK sends it itself: no 'shared by' line");

    const fresh = studentReminderText({ student_name: "", project_title: "", progress_pct: 0, hours: 20, required_hours: 16 }, "CIEL PK");
    assert.match(fresh, /^Message on behalf of CIEL PK\n\nDear Student,/);
    assert.match(fresh, /\nYour project: report not started yet\.\n/, "hours already met are not mentioned");
    assert.doesNotMatch(fresh, /Shared by/);
});

const bilal = { student_name: "Bilal Ahmed", project_title: "Neighbourhood clean-up", progress_pct: 40, sections_complete: 4, sections_total: 10, hours: 6, required_hours: 16 };

test("faculty supervisor's message: title filled in, signed by the supervisor", () => {
    const text = studentReminderText(bilal, "your faculty supervisor");
    assert.equal(
        text,
        [
            "Message on Behalf of University",
            "",
            "Dear Bilal,",
            "",
            "Congratulations on initiating your community engagement opportunity, Neighbourhood clean-up!",
            "",
            "Where you stand: report 40% complete (4 of 10 sections), 6 of 16 service hours recorded.",
            "",
            "You are now just a few steps away from completing your journey. Please prioritize completing your fieldwork and submitting your report on CIEL PK with all supporting evidence at the earliest.",
            "",
            "Do not wait until the deadline. Let your report reflect the dedication, effort and meaningful change you have created.",
            "",
            "Finish strong and make your efforts count!",
            "",
            "Best wishes,",
            "Your Faculty Supervisor",
        ].join("\n"),
    );
});

test("university's message: its name on top, title filled in, signed by University Administration", () => {
    const text = studentReminderText(bilal, { kind: "university", name: "Sample University" });
    assert.equal(
        text,
        [
            "On behalf of Sample University",
            "",
            "Dear Bilal,",
            "",
            "Your community engagement initiative, Neighbourhood clean-up, is an important part of our University’s collective contribution to society.",
            "",
            "Where you stand: report 40% complete (4 of 10 sections), 6 of 16 service hours recorded.",
            "",
            "We encourage you to complete your fieldwork and submit your community engagement report on CIEL PK at the earliest.",
            "",
            "Every completed report enables us to measure, recognize and celebrate the impact our students are creating.",
            "",
            "Don’t delay. Your contribution matters, and your achievement is our collective pride!",
            "",
            "University Administration",
        ].join("\n"),
    );
    assert.match(studentReminderText(bilal, "your university"), /^On behalf of the University\n/, "Live progress cards: no name → 'the University'");
});

test("each dashboard label picks its sender; partner / NGO share CIEL PK's message", () => {
    assert.deepEqual(reminderSenderFromLabel("CIEL PK"), { kind: "ciel" });
    assert.deepEqual(reminderSenderFromLabel("your faculty supervisor"), { kind: "faculty" });
    assert.deepEqual(reminderSenderFromLabel("your university"), { kind: "university" });
    assert.deepEqual(reminderSenderFromLabel("your linked organization"), { kind: "ciel", name: "your linked organization" });
    assert.match(studentReminderText(bilal, "your linked organization"), /Team CIEL PK\n\(Shared by your linked organization\)$/);
});

test("the button opens the student's chat only when the row carries a number", () => {
    const btn = src("src/components/ciel/community-service/StudentWhatsAppRemind.tsx");
    assert.match(btn, /openWhatsApp\(studentReminderText\(row, from\), direct \? digits : ""\)/);
    assert.match(btn, /digits\.length >= 10/);
});

test("admin, faculty and university Projects views have the filters and the WhatsApp reminder", () => {
    const admin = src("src/app/dashboard/admin/community-service/page.tsx");
    const faculty = src("src/app/dashboard/faculty/community-service/page.tsx");
    const uni = src("src/app/dashboard/partner/community-service/UniversityCommunityServiceHub.tsx");
    for (const [name, page] of [["admin", admin], ["university", uni]]) {
        assert.match(page, /<ProjectFiltersBar/, `${name}: filters`);
        assert.match(page, /matchesProjectFilters\(/, `${name}: rows filtered`);
    }
    // Faculty has the full Projects filter panel (see facultyProjectFilters.test.mjs).
    assert.match(faculty, /<FacultyProjectFilters/, "faculty: filters");
    assert.match(faculty, /matchesFacultyProjectFilters\(/, "faculty: rows filtered");
    for (const [name, page] of [["faculty", faculty], ["university", uni]]) {
        assert.match(page, /<StudentWhatsAppRemind row=\{\w+\} from=/, `${name}: WhatsApp on in-progress cards`);
    }
    // CIEL PK's open report cards (Project & Report Centre) send the same student reminder text.
    const centre = src("src/components/ciel/community-service/ReportCentre.tsx");
    assert.match(centre, /studentReminderText\(/);
    assert.match(centre, /"CIEL PK",\s*\),\s*row\.owner_whatsapp/);
    assert.match(faculty, /from="your faculty supervisor"/);
    assert.match(uni, /from=\{\{ kind: "university", name: orgName \|\| undefined \}\}/);
    // Live progress tabs filter too.
    assert.match(admin, /filter=\{filterProject\}/);
    assert.match(uni, /filter=\{filterTracking\}/);
    // The university's supervisor dropdown is no longer labelled like the academic Faculty filter.
    assert.match(uni, /All supervisors/);
});
