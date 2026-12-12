// Faculty My Impact Wall: Community Service, Quick Community Impact (QCI), Coursework, FYP / Thesis and
// Startup / Business as one filterable list — tabs with counts, filters, sort, chips and CSV.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const w = await import(path.join(root, "src/utils/facultyImpactWallFilters.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");
const EMPTY = w.EMPTY_WALL_FILTERS;

const community = w.wallItemFromCommunity({
    id: "r1",
    public_id: "CIEL-BNU-2026-0011",
    project_title: "Bright Spaces: SOS Classroom Transformation Drive",
    student_name: "Fatima Khalid",
    department: "BBA",
    student_programme: "BBA",
    student_faculty: "Business / Management",
    organization_name: "SOS Children's Villages",
    sdg: "SDG 12",
    sdg_goals: [12, 4, 13],
    year: "2026",
    month: "2026-11",
    submitted_at: "2026-11-20T10:00:00.000Z",
    cii: 64,
    level: "Distinguished",
    hours: 34,
});
const community2 = w.wallItemFromCommunity({
    id: "r2",
    project_title: "Test1. Dont Apply (SOS CLASS UPGRADE)",
    student_name: "Ali Raza",
    department: "—",
    student_programme: null,
    student_faculty: "Not specified",
    organization_name: "Partner",
    sdg: "SDG 11",
    sdg_goals: [],
    year: "2025",
    month: "2025-12",
    cii: 81,
    level: "Transformative",
    hours: 56,
});
const qci = w.wallItemFromQci({
    id: "q1",
    publicId: "CIEL-BNU-2026-0300",
    status: "approved",
    title: "Digital Literacy Workshop",
    department: "Management Sciences",
    activityType: "Other service activity",
    activityTypeOther: "Workshop",
    activityDate: "2026-12-09",
    reviewedAt: "2026-12-10T09:00:00.000Z",
    host: "Demo School",
    partners: ["Alkhidmat"],
    sdg: 4,
    secondarySdgs: [10],
    participants: [
        { name: "Sara Ahmed", present: true, minutes: 120 },
        { name: "Hamza Tariq", present: true, minutes: 90 },
        { name: "No Show", present: false, minutes: 0 },
    ],
});
const coursework = w.wallItemFromCoursework({
    id: "cw1",
    publicId: "CIEL-BNU-2026-0100",
    projectTitle: "Financial Management and Its Role in Business",
    course: "Finance",
    sdgs: [8, 9],
    student: { name: "Spaher Ara", department: "Business / Management" },
    studentInfo: { programme: "BBA", groupMembers: ["Fatima", { name: "Usman" }] },
    facultyApprovalAt: "2026-12-05T08:00:00.000Z",
});
const fyp = w.wallItemFromFyp({
    id: "f1",
    projectTitle: "Impact of Sustainable Packaging on Consumer Purchase Intention",
    projectInfo: { school: "School of Art and Design", degree: "BS Textile Design", graduationYear: "2026", teamMembers: [{ name: "Fatima" }] },
    sdgMapping: { entries: [{ goalNumber: 12 }, { goalNumber: 13 }] },
    student: { name: "Spaher" },
    supervisorApprovalAt: "2026-10-01T08:00:00.000Z",
});
const startup = w.wallItemFromStartup({
    id: "s1",
    ventureName: "GreenBox",
    student: { name: "Bilal" },
    academicSetup: { department: "Computer Science", program: "BSCS", industrySponsor: "TechHub" },
    team: [{ name: "Ayesha" }],
    sdgMapping: { entries: [{ goalNumber: 9 }] },
    updatedAt: "2026-09-01T08:00:00.000Z",
});
const items = [community, community2, qci, coursework, fyp, startup];
const ids = (over = {}, tab = "all") => items.filter((i) => w.matchesWallFilters(i, { ...EMPTY, ...over }, tab)).map((i) => i.key);

test("each record type becomes one wall item", () => {
    assert.deepEqual(
        { ...community },
        {
            key: "c-r1",
            kind: "community",
            title: "Bright Spaces: SOS Classroom Transformation Drive",
            code: "CIEL-BNU-2026-0011",
            students: ["Fatima Khalid"],
            departments: ["Business / Management"],
            programmes: ["BBA"],
            partners: ["SOS Children's Villages"],
            sdgs: [12, 4, 13],
            year: "2026",
            date: "2026-11-20T10:00:00.000Z",
            cii: 64,
            level: "Distinguished",
            hours: 34,
            category: null,
        },
    );
    // "—", "Not specified" and the "Partner" placeholder are not values; the primary SDG still counts.
    assert.deepEqual([community2.departments, community2.programmes, community2.partners, community2.sdgs], [[], [], [], [11]]);
    // QCI: credited students only, person-hours, host + partners, every SDG, the "Other" category spelled out.
    assert.deepEqual(qci.students, ["Sara Ahmed", "Hamza Tariq"]);
    assert.equal(qci.hours, 3.5);
    assert.deepEqual(qci.partners, ["Demo School", "Alkhidmat"]);
    assert.deepEqual(qci.sdgs, [4, 10]);
    assert.equal(qci.category, "Other: Workshop");
    assert.equal(qci.year, "2026");
    assert.deepEqual(coursework.students, ["Spaher Ara", "Fatima", "Usman"]);
    assert.equal(coursework.year, "2026");
    assert.deepEqual([fyp.departments, fyp.programmes, fyp.sdgs, fyp.year], [["School of Art and Design"], ["BS Textile Design"], [12, 13], "2026"]);
    assert.deepEqual([startup.students, startup.partners, startup.programmes], [["Bilal", "Ayesha"], ["TechHub"], ["BSCS"]]);
});

test("tabs: QCI is its own tab; counts follow the filters", () => {
    assert.deepEqual(
        w.WALL_TABS.map((t) => t.label),
        ["All Impact", "Community Service", "Quick Community Impact (QCI)", "Coursework", "FYP / Thesis", "Startup / Business"],
    );
    assert.deepEqual(w.wallTabCounts(items, EMPTY), { all: 6, community: 2, qci: 1, coursework: 1, fyp: 1, startup: 1 });
    assert.deepEqual(w.wallTabCounts(items, { ...EMPTY, year: "2026" }), { all: 5, community: 1, qci: 1, coursework: 1, fyp: 1, startup: 1 });
    assert.equal(w.parseWallTab("qci"), "qci");
    assert.equal(w.parseWallTab("nope"), "all");
    assert.deepEqual(ids({}, "qci"), ["q-q1"]);
});

test("search: title, student, record ID and partner", () => {
    assert.deepEqual(ids({ search: "sos" }), ["c-r1", "c-r2"]);
    assert.deepEqual(ids({ search: "hamza" }), ["q-q1"]);
    assert.deepEqual(ids({ search: "CIEL-BNU-2026-0100" }), ["cw-cw1"]);
    assert.deepEqual(ids({ search: "techhub" }), ["st-s1"]);
    assert.deepEqual(ids({ search: "fatima packaging" }), ["fyp-f1"]);
});

test("academic, SDG and partner filters (any selected value)", () => {
    assert.deepEqual(ids({ department: ["Business / Management"] }), ["c-r1", "cw-cw1"]);
    assert.deepEqual(ids({ programme: ["BBA", "BSCS"] }), ["c-r1", "cw-cw1", "st-s1"]);
    assert.deepEqual(ids({ student: ["Fatima"] }), ["cw-cw1", "fyp-f1"]);
    assert.deepEqual(ids({ sdg: ["4"] }), ["c-r1", "q-q1"]);
    assert.deepEqual(ids({ sdg: ["9", "11"] }), ["c-r2", "cw-cw1", "st-s1"]);
    assert.deepEqual(ids({ partner: ["Demo School"] }), ["q-q1"]);
});

test("CII filters keep scored Community Service only, and never apply on the QCI tab", () => {
    assert.deepEqual(ids({ level: "Distinguished" }), ["c-r1"]);
    assert.deepEqual(ids({ minCii: "70" }), ["c-r2"]);
    assert.deepEqual(ids({ minCii: "60", maxCii: "70" }), ["c-r1"]);
    assert.deepEqual(ids({ minCii: "60" }, "qci"), ["q-q1"]);
    assert.equal(w.ciiRangeError({ minCii: "80", maxCii: "70" }), "Minimum CII must not be more than the maximum.");
    assert.equal(w.ciiRangeError({ minCii: "120", maxCii: "" }), "CII must be between 0 and 100.");
    assert.equal(w.ciiRangeError({ minCii: "", maxCii: "" }), null);
});

test("QCI activity category applies on the QCI tab only; switching tabs drops the other tab's filters", () => {
    assert.deepEqual(ids({ category: "Other: Workshop" }, "qci"), ["q-q1"]);
    assert.deepEqual(ids({ category: "Tree plantation drive" }, "qci"), []);
    assert.equal(ids({ category: "Tree plantation drive" }).length, 6);
    const f = { ...EMPTY, category: "Workshop", level: "Strong", minCii: "50", maxCii: "90", year: "2026" };
    assert.deepEqual(w.filtersForTab(f, "qci"), { ...f, level: "", minCii: "", maxCii: "" });
    assert.deepEqual(w.filtersForTab(f, "community"), { ...f, category: "" });
});

test("sort: latest published, highest CII, most verified hours", () => {
    const by = (s) => w.sortWallItems(items, s).map((i) => i.key);
    assert.deepEqual(by("latest"), ["q-q1", "cw-cw1", "c-r1", "fyp-f1", "st-s1", "c-r2"]);
    assert.deepEqual(by("cii").slice(0, 2), ["c-r2", "c-r1"]);
    assert.deepEqual(by("hours").slice(0, 3), ["c-r2", "c-r1", "q-q1"]);
});

test("options come from the records; every SDG is listed with its count", () => {
    const o = w.wallFilterOptions(items);
    assert.deepEqual(o.year.map((y) => y.id), ["2026", "2025"]);
    assert.deepEqual(o.category, [{ id: "Other: Workshop", label: "Other: Workshop (1)" }]);
    assert.equal(o.sdg.length, 17);
    assert.equal(o.sdg[3].label, "4 — Quality Education (2)");
    assert.deepEqual(o.level.map((l) => l.id), ["Transformative", "Distinguished", "Strong", "Developing"]);
    assert.ok(o.student.some((s) => s.label === "Fatima (2)"));
});

test("chips: CII chips only outside QCI, category only on QCI; removing one clears that value", () => {
    const f = { ...EMPTY, search: "sos", sdg: ["4", "12"], level: "Distinguished", category: "Workshop" };
    assert.deepEqual(
        w.wallChips(f, "all").map((c) => c.label),
        ["Search: sos", "SDG 4 — Quality Education", "SDG 12 — Responsible Consumption and Production", "CII level: Distinguished"],
    );
    assert.deepEqual(w.wallChips(f, "qci").map((c) => c.label), ["Search: sos", "Activity: Workshop", "SDG 4 — Quality Education", "SDG 12 — Responsible Consumption and Production"]);
    const chip = w.wallChips(f, "all").find((c) => c.value === "4");
    assert.deepEqual(w.removeWallChip(f, chip).sdg, ["12"]);
});

test("CSV: one line per record, formulas neutralised", () => {
    const csv = w.wallCsv([qci, { ...community, title: "=cmd" }]).split("\n");
    assert.equal(csv[0], w.WALL_CSV_HEADER.join(","));
    assert.equal(
        csv[1],
        "Quick Community Impact,CIEL-BNU-2026-0300,Digital Literacy Workshop,Sara Ahmed; Hamza Tariq,Management Sciences,,Demo School; Alkhidmat,SDG 4; SDG 10,2026,,,3.5,Other: Workshop",
    );
    assert.match(csv[2], /^Community Service,CIEL-BNU-2026-0011,"'=cmd",/);
});

test("the faculty wall page loads QCI, shows tab counts and the filter panel", () => {
    const page = read("src/app/dashboard/faculty/impact/page.tsx");
    assert.match(page, /json\("\/api\/v1\/faculty\/quick-work"\)/);
    assert.match(page, /reviewed\.filter\(\(log\) => log\?\.status === "approved"\)/);
    assert.match(page, /<QuickImpactFlashcard log=\{log\} compact \/>/);
    assert.match(page, /counts=\{tabCounts\}/);
    assert.match(page, /<ImpactWallRecordFilters\s/);
    assert.match(page, /wallCsv\(shownItems\)/);
    const panel = read("src/components/ciel/ImpactWallRecordFilters.tsx");
    for (const label of ["Search project, student, ID or partner", "QCI activity category", "Academic filters", "Impact, SDGs & partnerships", "Minimum CII", "Apply filters", "Reset all", "Export CSV", "Sort by"]) {
        assert.ok(panel.includes(label), label);
    }
});
