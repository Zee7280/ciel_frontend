// Faculty Community Service → Community Service Projects filters: Basic, Academic & supervision,
// SDGs & partnerships, Progress & advanced; tabs, sort, chips and CSV.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const f = await import(path.join(root, "src/utils/facultyProjectFilters.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const TODAY = "2026-12-12";
const EMPTY = f.EMPTY_FACULTY_PROJECT_FILTERS;

const rows = [
    {
        id: "a",
        project_title: "Flood Relief Ration Packing",
        project_code: "CS-2026-C79D",
        report_code: "CIEL-BNU-2026-0007",
        student_name: "Ali Raza",
        student_programme: "BBA",
        student_faculty: "Management Sciences",
        organization_name: "Alkhidmat Foundation",
        supervisor_name: "Dr. Ayesha Khan",
        sdgs: ["1", "SDG 2"],
        city: "Lahore",
        academic_year: 2026,
        project_start_date: "2026-10-01",
        project_end_date: "2026-10-20",
        reporting_close_date: "2026-12-19",
        last_activity_at: "2026-12-11T09:00:00Z",
        report_stage: "in_progress",
        hours: 10,
        required_hours: 16,
        pending_sessions: 0,
    },
    {
        id: "b",
        project_title: "Clean Water Awareness",
        project_code: "CS-2026-2A84",
        student_name: "Sara Ahmed",
        member_academics: [
            { name: "Sara Ahmed", programme: "BS Education", faculty: "Education" },
            { name: "Hamza Tariq", programme: "BS Computer Science", faculty: "Computer Science" },
        ],
        member_hours: [
            { name: "Sara Ahmed", hours: 16, required: 16 },
            { name: "Hamza Tariq", hours: 0, required: 16 },
        ],
        supervisor_name: "Dr. Ayesha Khan",
        sdgs: ["6"],
        city: "Islamabad",
        academic_year: 2026,
        project_start_date: "2026-11-01",
        project_end_date: "2027-01-30",
        reporting_close_date: "2027-03-01",
        last_activity_at: "2026-11-20T09:00:00Z",
        report_stage: "not_started",
        pending_sessions: 2,
    },
    {
        id: "c",
        project_title: "Winter Clothes Drive",
        project_code: "CS-2025-83D0",
        report_code: "CIEL-BNU-2025-0003",
        student_name: "Fatima Noor",
        student_programme: "BFA",
        student_faculty: "Visual Arts",
        organization_name: "Edhi Foundation",
        supervisor_name: "Mr. Bilal Shah",
        sdgs: ["1"],
        city: "Lahore",
        academic_year: 2025,
        project_start_date: "2025-12-01",
        project_end_date: "2026-01-15",
        reporting_close_date: "2026-03-01",
        report_submitted_at: "2026-02-20T10:00:00Z",
        last_activity_at: "2026-02-20T10:00:00Z",
        report_stage: "verified",
        hours: 18,
        required_hours: 16,
    },
    {
        id: "d",
        project_title: "Literacy Kits",
        project_code: "CS-2026-D2FD",
        student_name: "Usman Ali",
        academic_year: 2026,
        project_start_date: "2027-01-10",
        project_end_date: "2027-02-10",
        reporting_close_date: "2027-05-10",
        report_stage: "not_started",
        hours: 0,
        required_hours: 16,
    },
];

const ids = (over, list = rows) => list.filter((r) => f.matchesFacultyProjectFilters(r, { ...EMPTY, ...over }, TODAY)).map((r) => r.id);

test("no filters keep every row", () => {
    assert.deepEqual(ids({}), ["a", "b", "c", "d"]);
});

test("search matches project title, student (any member), project code and report code", () => {
    assert.deepEqual(ids({ search: "flood" }), ["a"]);
    assert.deepEqual(ids({ search: "hamza" }), ["b"]);
    assert.deepEqual(ids({ search: "cs-2025-83d0" }), ["c"]);
    assert.deepEqual(ids({ search: "CIEL-BNU-2026-0007" }), ["a"]);
    assert.deepEqual(ids({ search: "water sara" }), ["b"]);
});

test("date type picks which date From / To read", () => {
    assert.deepEqual(ids({ from: "2026-12-01" }), ["a"]); // last activity
    assert.deepEqual(ids({ dateType: "start", from: "2026-10-01", to: "2026-11-30" }), ["a", "b"]);
    assert.deepEqual(ids({ dateType: "end", to: "2026-01-31" }), ["c"]);
    assert.deepEqual(ids({ dateType: "submission", from: "2026-01-01" }), ["c"]);
    assert.deepEqual(ids({ dateType: "deadline", from: "2026-12-12", to: "2026-12-31" }), ["a"]);
    // A row without that date is not in a dated range.
    assert.deepEqual(ids({ dateType: "submission", to: "2030-01-01" }), ["c"]);
    assert.equal(f.validateDateRange({ from: "2026-12-10", to: "2026-12-01" }), "From date must be on or before the To date.");
    assert.equal(f.validateDateRange({ from: "2026-12-01", to: "2026-12-01" }), null);
});

test("academic & supervision: year, department, programme, student, primary faculty", () => {
    assert.deepEqual(ids({ academicYear: "2025" }), ["c"]);
    assert.deepEqual(ids({ department: ["Computer Science"] }), ["b"]);
    assert.deepEqual(ids({ department: ["Not specified"] }), ["d"]);
    assert.deepEqual(ids({ programme: ["BBA", "BFA"] }), ["a", "c"]);
    assert.deepEqual(ids({ student: ["Hamza Tariq", "Usman Ali"] }), ["b", "d"]);
    assert.deepEqual(ids({ faculty: ["Mr. Bilal Shah"] }), ["c"]);
    assert.equal(f.academicYearLabel(2026), "2026-27");
});

test("SDGs & partnerships: SDG (primary or secondary), partner, with / without partner", () => {
    assert.deepEqual(ids({ sdg: ["2"] }), ["a"]);
    assert.deepEqual(ids({ sdg: ["1", "6"] }), ["a", "b", "c"]);
    assert.deepEqual(ids({ partner: ["Edhi Foundation"] }), ["c"]);
    assert.deepEqual(ids({ partnership: "with" }), ["a", "c"]);
    assert.deepEqual(ids({ partnership: "without" }), ["b", "d"]);
});

test("project status follows the project's dates", () => {
    assert.equal(f.projectStatusOf(rows[0], TODAY), "ended");
    assert.equal(f.projectStatusOf(rows[1], TODAY), "active");
    assert.equal(f.projectStatusOf(rows[3], TODAY), "upcoming");
    assert.deepEqual(ids({ projectStatus: "ended" }), ["a", "c"]);
    assert.deepEqual(ids({ projectStatus: "upcoming" }), ["d"]);
});

test("report status and individual service hours (any student on the card)", () => {
    assert.deepEqual(ids({ reportStatus: "not_started" }), ["b", "d"]);
    assert.deepEqual(ids({ reportStatus: "verified" }), ["c"]);
    assert.deepEqual(ids({ hours: "completed" }), ["b", "c"]);
    assert.deepEqual(ids({ hours: "not_started" }), ["b", "d"]);
    assert.deepEqual(ids({ hours: "below" }), ["a"]);
    // An older backend without report_stage: the raw status decides.
    assert.equal(f.reportStatusOf({ id: "x", report_id: "r", status: "draft" }), "in_progress");
    assert.equal(f.reportStatusOf({ id: "x", status: "assigned" }), "not_started");
    assert.equal(f.reportStatusOf({ id: "x", report_id: "r", status: "revision_requested" }), "action_required");
    assert.equal(f.reportStatusOf({ id: "x", report_id: "r", status: "submitted" }), "under_review");
});

test("needs attention: inactive, overdue, pending verification, approaching deadline", () => {
    // a: active today-1, deadline in 7 days → approaching.
    assert.deepEqual(f.attentionOf(rows[0], TODAY), ["approaching"]);
    // b: no activity for 22 days, attendance awaiting approval.
    assert.deepEqual(f.attentionOf(rows[1], TODAY), ["inactive", "pending_verification"]);
    // c: verified, nothing to chase; d: not started yet (upcoming), nothing to chase.
    assert.deepEqual(f.attentionOf(rows[2], TODAY), []);
    assert.deepEqual(f.attentionOf(rows[3], TODAY), []);
    const overdue = { id: "o", report_stage: "in_progress", reporting_close_date: "2026-12-01", last_activity_at: "2026-12-11T00:00:00Z" };
    assert.deepEqual(f.attentionOf(overdue, TODAY), ["overdue"]);
    assert.deepEqual(f.attentionOf({ id: "u", report_stage: "under_review" }, TODAY), ["pending_verification"]);
    assert.deepEqual(ids({ attention: ["inactive", "approaching"] }), ["a", "b"]);
    assert.deepEqual(ids({ attention: ["overdue"] }), []);
});

test("city", () => {
    assert.deepEqual(ids({ city: ["Lahore"] }), ["a", "c"]);
});

test("options come from the rows, with counts; every SDG is listed", () => {
    const o = f.facultyProjectFilterOptions(rows);
    assert.deepEqual(o.academicYear, [
        { id: "2026", label: "2026-27" },
        { id: "2025", label: "2025-26" },
    ]);
    assert.deepEqual(
        o.department.map((x) => x.label),
        ["Computer Science (1)", "Education (1)", "Management Sciences (1)", "Visual Arts (1)", "Not specified (1)"],
    );
    assert.deepEqual(o.faculty.map((x) => x.id), ["Dr. Ayesha Khan", "Mr. Bilal Shah", "Not specified"]);
    assert.equal(o.sdg.length, 17);
    assert.equal(o.sdg[0].label, "1 — No Poverty (2)");
    assert.equal(o.sdg[4].label, "5 — Gender Equality");
    assert.deepEqual(o.partner.map((x) => x.id), ["Alkhidmat Foundation", "Edhi Foundation"]);
    assert.deepEqual(o.city.map((x) => x.id), ["Islamabad", "Lahore"]);
});

test("sort: last activity (newest first), title, report deadline (soonest first, none last)", () => {
    const by = (s) => f.sortFacultyProjects(rows, s).map((r) => r.id);
    assert.deepEqual(by("activity"), ["a", "b", "c", "d"]);
    assert.deepEqual(by("title"), ["b", "a", "d", "c"]);
    assert.deepEqual(by("deadline"), ["c", "a", "b", "d"]);
});

test("chips: one per applied value; removing one clears just that value", () => {
    const applied = { ...EMPTY, search: "water", dateType: "deadline", from: "2026-12-01", sdg: ["6", "1"], attention: ["overdue"], reportStatus: "verified" };
    const chips = f.facultyProjectChips(applied);
    assert.deepEqual(
        chips.map((c) => c.label),
        ["Search: water", "Report deadline from 2026-12-01", "SDG 6 — Clean Water and Sanitation", "SDG 1 — No Poverty", "Needs attention: Overdue", "Report: Verified"],
    );
    const sdgChip = chips.find((c) => c.key === "sdg" && c.value === "6");
    assert.deepEqual(f.removeFacultyProjectChip(applied, sdgChip).sdg, ["1"]);
    assert.equal(f.removeFacultyProjectChip(applied, chips[0]).search, "");
    assert.deepEqual(f.facultyProjectChips(EMPTY), []);
});

test("CSV: header, one line per row, formulas neutralised", () => {
    const csv = f.facultyProjectsCsv([rows[1], { id: "z", project_title: "=HYPERLINK(1)" }], TODAY).split("\n");
    assert.equal(csv[0], f.FACULTY_PROJECT_CSV_HEADER.join(","));
    assert.equal(csv.length, 3);
    assert.match(csv[1], /^CS-2026-2A84,Clean Water Awareness,,Sara Ahmed; Hamza Tariq,Education; Computer Science,/);
    assert.match(csv[1], /,Inactive; Pending verification,/);
    assert.match(csv[2], /,"'=HYPERLINK\(1\)",/);
});

test("tabs: All, Active, In progress, Verified, Needs attention; Active by default", () => {
    assert.deepEqual(
        f.FACULTY_PROJECT_TABS.map((t) => t.label),
        ["All", "Active", "In progress", "Verified", "Needs attention"],
    );
    assert.equal(f.parseFacultyProjectTab("attention"), "attention");
    assert.equal(f.parseFacultyProjectTab("bogus"), "active");
    assert.equal(f.parseFacultyProjectTab(""), "active");
});

test("the faculty Projects page uses the panel, its tabs and CSV", () => {
    const page = read("src/app/dashboard/faculty/community-service/page.tsx");
    assert.match(page, /<FacultyProjectFilters\s/);
    assert.match(page, /FACULTY_PROJECT_TABS\.map/);
    assert.match(page, /attentionOf\(row, today\)\.length > 0/);
    assert.match(page, /facultyProjectsCsv\(current, today\)/);
    const panel = read("src/components/ciel/community-service/FacultyProjectFilters.tsx");
    for (const label of [
        "Academic & supervision filters",
        "SDGs & partnerships",
        "Progress & advanced filters",
        "Apply filters",
        "Clear filters",
        "Reset all",
        "Export CSV",
        "Sort by",
    ]) {
        assert.ok(panel.includes(label), label);
    }
    // The tracking and progress rows carry the listing fields the filters read.
    assert.match(read("src/utils/projectTracking.ts"), /\.\.\.pickProjectFilterFields\(item\)/);
    assert.match(read("src/app/dashboard/faculty/community-service/useFacultyCommunityServiceData.ts"), /\.\.\.pickProjectFilterFields\(item\)/);
});

test("semester, co-faculty and partnership type filters", () => {
    const list = [
        { id: "s1", project_title: "One", student_name: "A", semester: "Fall", co_faculty: ["Dr. Sana Iqbal"], partner_types: ["NGO / Nonprofit", "School"] },
        { id: "s2", project_title: "Two", student_name: "B", semester: "Spring", co_faculty: ["Dr. Sana Iqbal", "Mr. Omar Ali"], partner_types: ["Company / corporate"] },
        { id: "s3", project_title: "Three", student_name: "C" },
    ];
    const ids = (filters) => list.filter((r) => f.matchesFacultyProjectFilters(r, { ...EMPTY, ...filters }, TODAY)).map((r) => r.id);
    assert.deepEqual(ids({}), ["s1", "s2", "s3"], "nothing set: every row");
    assert.deepEqual(ids({ semester: "Fall" }), ["s1"]);
    assert.deepEqual(ids({ semester: "Summer" }), []);
    assert.deepEqual(ids({ coFaculty: ["Mr. Omar Ali"] }), ["s2"]);
    assert.deepEqual(ids({ coFaculty: ["Dr. Sana Iqbal"] }), ["s1", "s2"]);
    assert.deepEqual(ids({ partnerType: ["School", "Company / corporate"] }), ["s1", "s2"]);
    assert.deepEqual(ids({ partnerType: ["NGO / Nonprofit"], semester: "Spring" }), []);

    const opts = f.facultyProjectFilterOptions(list);
    assert.deepEqual(opts.semester.map((o) => o.label), ["Spring (1)", "Summer", "Fall (1)"]);
    assert.deepEqual(opts.coFaculty, [
        { id: "Dr. Sana Iqbal", label: "Dr. Sana Iqbal (2)" },
        { id: "Mr. Omar Ali", label: "Mr. Omar Ali (1)" },
    ]);
    assert.deepEqual(opts.partnerType.map((o) => o.id), ["Company / corporate", "NGO / Nonprofit", "School"]);

    const applied = { ...EMPTY, semester: "Fall", coFaculty: ["Dr. Sana Iqbal"], partnerType: ["School"] };
    const chips = f.facultyProjectChips(applied);
    assert.deepEqual(chips.map((c) => c.label), ["Semester: Fall", "Co-faculty: Dr. Sana Iqbal", "Partnership type: School"]);
    let next = applied;
    for (const chip of chips) next = f.removeFacultyProjectChip(next, chip);
    assert.deepEqual(next, EMPTY, "removing every chip clears the filters");

    const csv = f.facultyProjectsCsv([list[1]], TODAY).split("\n");
    const header = csv[0].split(",");
    const cells = csv[1].split(",");
    assert.equal(cells[header.indexOf("Co-faculty")], "Dr. Sana Iqbal; Mr. Omar Ali");
    assert.equal(cells[header.indexOf("Partnership types")], "Company / corporate");
    assert.equal(cells[header.indexOf("Semester")], "Spring");

    const panel = read("src/components/ciel/community-service/FacultyProjectFilters.tsx");
    for (const label of ['label="Semester"', 'label="Co-faculty"', 'label="Partnership type"']) assert.ok(panel.includes(label), label);
});
