// Faculty My Impact Wall: Community Service, Quick Community Impact (QCI), Coursework, FYP / Thesis,
// Startup / Business and Resource Contributions as one filterable list (university wall design): tabs with
// counts, filters, sort, chips and CSV.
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
            // No reports-list row: completion / publication fall back to the submission day.
            start: null,
            end: "2026-11-20",
            published: "2026-11-20",
            period: "Fall 2026",
            coFaculty: [],
            ranked: false,
            // Flashcard people: this card names no instructor, so the card shows "—" there.
            people: { studentName: "Fatima Khalid", studentDepartment: "BBA", instructorName: "", instructorDepartment: "" },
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
        ["All Impact", "Community Service", "Quick Community Impact (QCI)", "Coursework", "FYP / Thesis", "Startup / Business", "Resource Contributions"],
    );
    assert.deepEqual(w.wallTabCounts(items, EMPTY), { all: 6, community: 2, qci: 1, coursework: 1, fyp: 1, startup: 1, resources: 0 });
    assert.deepEqual(w.wallTabCounts(items, { ...EMPTY, year: "2026" }), { all: 5, community: 1, qci: 1, coursework: 1, fyp: 1, startup: 1, resources: 0 });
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
        "Quick Community Impact,CIEL-BNU-2026-0300,Digital Literacy Workshop,Sara Ahmed; Hamza Tariq,Management Sciences,,Demo School; Alkhidmat,SDG 4; SDG 10,2026,,,3.5,Other: Workshop,Fall 2026,2026-12-09,2026-12-09,2026-12-10,,,,",
    );
    assert.match(csv[2], /^Community Service,CIEL-BNU-2026-0011,"'=cmd",/);
});

test("the faculty wall loads QCI, shows tab counts and the advanced filters", () => {
    const wall = read("src/components/ciel/community-service/FacultyImpactWall.tsx");
    assert.match(wall, /json\("\/api\/v1\/faculty\/quick-work"\)/);
    assert.match(wall, /reviewed\.filter\(\(log\) => log\?\.status === "approved"\)/);
    assert.match(wall, /<FacultyTabs tabs=\{tabs\} tab=\{tab\} counts=\{counts\}/);
    assert.match(wall, /<FacultyFiltersModal/);
    assert.match(wall, /wallCsv\(shownItems\)/);
    for (const label of ["Find verified impact packages", "Advanced filters", "Academic period", "Clear filters", "Export CSV", 'aria-label="Sort"']) {
        assert.ok(wall.includes(label), label);
    }
    const parts = read("src/components/ciel/community-service/FacultyImpactWallParts.tsx");
    for (const label of ["QCI activity category", "Academic filters", "Impact, SDGs & partnerships", "Minimum CII", "Apply filters", "Reset all"]) {
        assert.ok(parts.includes(label), label);
    }
});

// ---- Faculty Impact Wall (CIEL_Faculty_Impact_Wall spec): academic period, date basis + range,
// co-faculty, SCI ranking, per-tab metrics and impact over time.
const ranked = w.wallItemFromCommunity(
    {
        id: "r3",
        project_title: "Library development",
        student_name: "Fatima Khalid",
        submitted_at: "2026-04-20T10:00:00.000Z",
        cii: 70,
        hours: 16,
        npeStanding: { nationalRank: 2 },
    },
    {
        impact_start_date: "2026-03-01",
        impact_end_date: "2026-04-15",
        impact_semester: null,
        impact_co_faculty: ["Dr. Ayesha Malik"],
        admin_approved_at: "2026-05-01T09:00:00.000Z",
    },
);
const deck = [community, ranked, qci, coursework, fyp, startup];
const keys = (over = {}, tab = "all") => deck.filter((i) => w.matchesWallFilters(i, { ...EMPTY, ...over }, tab)).map((i) => i.key);

test("dates and academic period come from the record (reports-list row for Community Service)", () => {
    assert.deepEqual(
        [ranked.start, ranked.end, ranked.published, ranked.period, ranked.coFaculty, ranked.ranked],
        ["2026-03-01", "2026-04-15", "2026-05-01", "Spring 2026", ["Dr. Ayesha Malik"], true],
    );
    assert.deepEqual([qci.start, qci.end, qci.published, qci.period, qci.ranked], ["2026-12-09", "2026-12-09", "2026-12-10", "Fall 2026", null]);
    assert.equal(w.academicPeriod("Summer term", "2026-03-01"), "Summer 2026");
    assert.equal(w.academicPeriod(null, "2026-07-01"), "Summer 2026");
    assert.equal(w.academicPeriod(null, null), null);
    // Options: latest period first, with counts; co-faculty from the records.
    const o = w.wallFilterOptions(deck);
    assert.equal(o.period[0].id, "Fall 2026");
    assert.ok(o.period.some((p) => p.id === "Spring 2026"));
    assert.deepEqual(o.coFaculty, [{ id: "Dr. Ayesha Malik", label: "Dr. Ayesha Malik (1)" }]);
});

test("period, date basis From / To, co-faculty and ranking filters", () => {
    assert.deepEqual(keys({ period: "Spring 2026" }), ["c-r3"]);
    // Completion (default) vs start vs publication date.
    assert.deepEqual(keys({ from: "2026-04-01", to: "2026-04-30" }), ["c-r3"]);
    assert.deepEqual(keys({ dateBasis: "start", from: "2026-03-01", to: "2026-03-31" }), ["c-r3"]);
    assert.deepEqual(keys({ dateBasis: "published", from: "2026-04-01", to: "2026-04-30" }), []);
    assert.deepEqual(keys({ dateBasis: "published", from: "2026-12-10" }), ["q-q1"]);
    assert.equal(w.dateRangeError({ from: "2026-05-01", to: "2026-04-01" }), "The From date must not be after the To date.");
    assert.equal(w.dateRangeError({ from: "2026-04-01", to: "" }), null);
    assert.deepEqual(keys({ coFaculty: ["Dr. Ayesha Malik"] }), ["c-r3"]);
    // Ranking: Community Service only; never applied on the QCI tab, and dropped moving onto it.
    assert.deepEqual(keys({ ranked: "yes" }), ["c-r3"]);
    assert.deepEqual(keys({ ranked: "no" }), ["c-r1"]);
    assert.deepEqual(keys({ ranked: "yes" }, "qci"), ["q-q1"]);
    assert.equal(w.filtersForTab({ ...EMPTY, ranked: "yes" }, "qci").ranked, "");
    const chips = w.wallChips({ ...EMPTY, period: "Fall 2026", from: "2026-01-01", coFaculty: ["Dr. A"], ranked: "no" }, "all").map((c) => c.label);
    assert.deepEqual(chips, ["Period: Fall 2026", "Completion date from 2026-01-01", "Co-faculty: Dr. A", "Unranked only"]);
    assert.ok(!w.wallChips({ ...EMPTY, ranked: "no" }, "qci").length);
});

test("metrics per tab follow the records on screen", () => {
    const m = (rows, tab) => Object.fromEntries(w.wallMetrics(rows, tab).map((x) => [x.label, x.value]));
    assert.deepEqual(m(deck, "all"), {
        "Community Service projects": "2",
        "QCI activities": "1",
        "Academic & venture records": "3",
        "Resource contributions": "0",
        "Verified record hours": "53.5",
        "Unique students": String(new Set(deck.flatMap((i) => i.students.map((s) => s.toLowerCase()))).size),
        "Average CII": "67.0/100",
    });
    assert.deepEqual(m([community, ranked], "community"), {
        "Published projects": "2",
        "Verified project hours": "50",
        "Unique students": "1",
        "Average CII": "67.0/100",
        "Ranked projects": "1",
    });
    assert.deepEqual(m([qci], "qci"), { "Published QCI activities": "1", "Verified activity hours": "3.5", "Unique students": "2", "Student participations": "2" });
    assert.equal(m([], "community")["Average CII"], "—");
    assert.equal(m([coursework], "coursework")["Coursework records"], "1");
});

test("impact over time: records per month on the date basis, per pathway", () => {
    const t = w.wallTrend(deck, "end");
    assert.deepEqual(
        t.rows.map((r) => [r.month, r.total]),
        [
            ["2026-04", 1],
            ["2026-09", 1],
            ["2026-10", 1],
            ["2026-11", 1],
            ["2026-12", 2],
        ],
    );
    assert.deepEqual(t.rows.at(-1).byKind, { qci: 1, coursework: 1 });
    assert.equal(w.wallTrend(deck, "end", 2).hidden, 3);
    assert.equal(w.wallTrend(deck, "start").rows[0].month, "2026-03");
});

test("the wall shows the metrics and the impact-over-time panel; the advanced filters have the new filters", () => {
    const wall = read("src/components/ciel/community-service/FacultyImpactWall.tsx");
    assert.match(wall, /wallMetrics\(shownItems, tab\)/);
    assert.match(wall, /wallTrend\(shownItems, filters\.dateBasis\)/);
    assert.match(wall, /Impact over time/);
    assert.match(wall, /wallItemFromCommunity\(asRecord\(source\), reportMeta\.get\(source\.id\)\)/);
    const parts = read("src/components/ciel/community-service/FacultyImpactWallParts.tsx");
    for (const label of ["Date basis", "From", "To", "Co-faculty", "Recognition", "dateRangeError", "ciiRangeError"]) {
        assert.ok(parts.includes(label), label);
    }
});

// ---- Resource Contributions (the faculty member's own resources) and the university wall design.
const u = await import(path.join(root, "src/utils/universityImpactWall.ts"));
const cleanWater = w.wallItemFromCommunity(
    { id: "rep-1", public_id: "CIEL-CUI-2026-0001", project_title: "Clean Water Awareness Drive", student_name: "Ali Raza", student_faculty: "Computer & IT", student_programme: "Computer Science", sdg_goals: [6], submitted_at: "2026-12-10T08:00:00.000Z", hours: 48 },
    { impact_start_date: "2026-11-01", impact_end_date: "2026-11-30", admin_approved_at: "2026-12-10T11:00:00.000Z", impact_co_faculty: ["Dr. Sana Iqbal"] },
);
const sciRecord = u.uniSciRecord({ id: "rep-1", public_id: "CIEL-CUI-2026-0001", project_title: "Clean Water Awareness Drive", university: "COMSATS University Islamabad", month: "2026-12" });
const [cashLine, kindLine] = u.uniResourceRecords(
    sciRecord,
    [
        { sources: ["Corporate / CSR"], contributor_org: "Margalla Water Trust", type: "Cash / Funding", unit: "PKR", amount: "15000", purpose: "Water testing kits" },
        { sources: ["University / Institution"], type: "Venue / Space / Facilities", unit: "Lab session", amount: "1", contributor_value_pkr: "6000" },
    ],
    { university: "COMSATS University Islamabad", teamNames: ["Ali Raza"] },
);

test("a resource takes its project's students, academic fields and dates; amounts feed the Resources metrics", () => {
    const cash = w.wallItemFromResource(cashLine, cleanWater);
    assert.equal(cash.kind, "resources");
    assert.equal(cash.key, `res-${cashLine.key}`);
    assert.equal(cash.code, "CIEL-CUI-2026-0001-R1");
    assert.deepEqual(cash.students, ["Ali Raza"]);
    assert.deepEqual(cash.departments, ["Computer & IT"]);
    assert.deepEqual(cash.partners, ["Margalla Water Trust"]);
    assert.deepEqual(cash.coFaculty, ["Dr. Sana Iqbal"]);
    assert.equal(cash.period, cleanWater.period);
    assert.equal(cash.end, "2026-11-30");
    assert.equal(cash.cashPkr, 15000);
    assert.equal(cash.valuePkr, null);
    const kind = w.wallItemFromResource(kindLine, cleanWater);
    assert.equal(kind.cashPkr, null);
    assert.equal(kind.valuePkr, 6000);
    // An own contribution on a project outside the wall stands on its own date.
    const ack = w.wallItemFromResource(u.uniContributionRecord({ id: "a1", amount: "2000", unit: "PKR", resource_type: "Cash / Funding", verified_at: "2026-10-05T00:00:00Z", contributor_name: "Dr. Ayesha Khan" }, "Dr. Ayesha Khan"));
    assert.equal(ack.start, "2026-10-05");
    assert.equal(ack.period, "Fall 2026");
    assert.deepEqual(ack.partners, ["Dr. Ayesha Khan"]);

    const m = Object.fromEntries(w.wallMetrics([cash, kind], "resources").map((x) => [x.label, x.value]));
    assert.deepEqual(m, { "Resource contributions": "2", "Verified cash": "PKR 15,000", "In-kind (est.)": "PKR 6,000", "Projects supported": "1" });
    assert.equal(Object.fromEntries(w.wallMetrics([cleanWater, cash, kind], "all").map((x) => [x.label, x.value]))["Resource contributions"], "2");
    assert.match(w.wallCsv([cash]).split("\n")[1], /,15000,$/);
});

test("Resource Contributions: a Section 5 line is the faculty member's own only when it names their email", () => {
    const [mine, institution, outside] = u.uniResourceRecords(
        sciRecord,
        [
            { sources: ["Individual"], contributor_name: "Dr. Ayesha Khan", contributor_email: "Ayesha.Khan@Uni.Example", type: "Cash / Funding", unit: "PKR", amount: "2000", purpose: "Juice for 60 children" },
            { sources: ["University / Institution"], type: "Venue / Space / Facilities", unit: "Hall", amount: "1" },
            { sources: ["Individual"], contributor_name: "Syed Ammar Umair", type: "Cash / Funding", unit: "PKR", amount: "1000" },
        ],
        { university: "COMSATS University Islamabad", accountEmail: "ayesha.khan@uni.example", teamNames: [] },
    );
    assert.equal(mine.resource.byAccount, true);
    assert.equal(institution.resource.byAccount, false, "the university's own line is not the faculty member's");
    assert.equal(outside.resource.byAccount, false);

    const wall = read("src/components/ciel/community-service/FacultyImpactWall.tsx");
    // The wall keeps every acknowledgement and only the own Section 5 lines of projects without one.
    assert.match(wall, /const acks = contributions\.map\(\(c\) => uniContributionRecord\(/);
    assert.match(wall, /ackedReports\.has\(reportId\) \? \[\] : lines\.filter\(\(r\) => r\.resource\?\.byAccount\)/);
    assert.match(wall, /\[\.\.\.ownLines, \.\.\.acks\]\.map/);
    // Everyone else's resources stay inside the project's package.
    assert.match(wall, /const lines = projectResources\.get\(String\(card\.id\)\) \?\? \[\];/);
    assert.match(wall, /resources=\{lines\}/);
    assert.match(wall, /setProjectResource\(r\)/);
    const parts = read("src/components/ciel/community-service/FacultyImpactWallParts.tsx");
    assert.match(parts, /r\.key\.startsWith\("resources:ack:"\) \|\| r\.resource\?\.byAccount === true/);
});

test("Resources tab: no CII, ranking or category filters; counts include resources", () => {
    const cash = w.wallItemFromResource(cashLine, cleanWater);
    const strict = { ...EMPTY, minCii: "50", ranked: "yes", level: "Strong" };
    assert.equal(w.matchesWallFilters(cash, strict, "resources"), true, "CII filters do not apply on Resources");
    assert.equal(w.matchesWallFilters(cash, strict, "all"), false, "on the overview a CII filter keeps scored records only");
    assert.deepEqual(w.filtersForTab({ ...EMPTY, minCii: "50", maxCii: "90", ranked: "yes", level: "Strong", category: "Workshop", year: "2026" }, "resources"), { ...EMPTY, year: "2026" });
    assert.deepEqual(w.wallChips(strict, "resources"), []);
    assert.equal(w.wallTabCounts([cleanWater, cash], EMPTY).resources, 1);
    assert.equal(w.matchesWallFilters(cash, { ...EMPTY, search: "margalla" }, "resources"), true, "search finds the contributor");
    assert.equal(w.matchesWallFilters(cash, { ...EMPTY, coFaculty: ["Dr. Sana Iqbal"] }, "resources"), true);
});

test("the wall uses the university design and reads Section 5 from the faculty report detail", () => {
    const page = read("src/app/dashboard/faculty/impact/page.tsx");
    assert.match(page, /<FacultyImpactWall \/>/);
    const wall = read("src/components/ciel/community-service/FacultyImpactWall.tsx");
    assert.match(wall, /data-ciel-impact-wall=\{scope === "community" \? "faculty-community" : "faculty"\}/);
    assert.match(wall, /`\/api\/v1\/faculty\/reports\/\$\{encodeURIComponent\(c\.id\)\}`/);
    assert.match(wall, /uniResourceRecords\(sci, d\.resources, \{/);
    assert.match(wall, /authenticatedFetch\(MY_CONTRIBUTIONS_API/);
    assert.match(wall, /wallItemFromResource\(asRecord\(r\), projectItem\.get\(r\.reportId\) \?\? null\)/);
    assert.match(wall, /<UniSciModal[\s\S]*?flashViewer="faculty"/);
    assert.match(wall, /<ResourceCardModal/);
    assert.match(wall, /<UniMetrics metrics=\{metrics\} \/>/);
    assert.match(wall, /<ImpactPrintLayer/);
    assert.match(wall, /ciel\.facultyImpactWall\.seen\./);
    for (const text of ["Quick analytics", "View filtered analytics", "Print / Save PDF", "Your resource contributions"]) assert.ok(wall.includes(text), text);
    // Resource cards carry only "View contribution", as on the other walls.
    assert.match(wall, /item\.kind === "resources" \? "View contribution →"/);
    assert.match(wall, /secondary: null,/);
    assert.equal(wall.includes("ImpactWallRecordFilters"), false);
});
