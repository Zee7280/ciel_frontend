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

test("WhatsApp reminder says where the report stands and what to do", () => {
    const text = studentReminderText(
        { student_name: "Ayesha Khan", project_title: "Clean Water Drive", progress_pct: 70, sections_complete: 7, sections_total: 10, hours: 10, required_hours: 16 },
        "CIEL PK",
    );
    assert.match(text, /^Assalam-o-Alaikum Ayesha,/);
    assert.match(text, /A reminder from CIEL PK about your Community Service project “Clean Water Drive”\./);
    assert.match(text, /70% complete \(7 of 10 sections done\)\. Hours logged: 10 of 16\./);
    assert.match(text, /log in to cielpk\.com and complete and submit your report/);
    const fresh = studentReminderText({ student_name: "", project_title: "", progress_pct: 0 }, "your faculty supervisor");
    assert.match(fresh, /^Assalam-o-Alaikum,/);
    assert.match(fresh, /your Community Service project”\. You have not started the report yet\./);
    assert.doesNotMatch(fresh, /Hours logged/);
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
    for (const [name, page] of [["admin", admin], ["faculty", faculty], ["university", uni]]) {
        assert.match(page, /<ProjectFiltersBar/, `${name}: filters`);
        assert.match(page, /matchesProjectFilters\(/, `${name}: rows filtered`);
        assert.match(page, /<StudentWhatsAppRemind row=\{\w+\} from=/, `${name}: WhatsApp on in-progress cards`);
    }
    assert.match(admin, /from="CIEL PK"/);
    assert.match(faculty, /from="your faculty supervisor"/);
    assert.match(uni, /from=\{orgName \|\| "your university"\}/);
    // Live progress tabs filter too.
    assert.match(admin, /filter=\{filterProject\}/);
    assert.match(uni, /filter=\{filterTracking\}/);
    // The university's supervisor dropdown is no longer labelled like the academic Faculty filter.
    assert.match(uni, /All supervisors/);
});
