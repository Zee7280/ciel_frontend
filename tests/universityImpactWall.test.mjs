// University · Community Service · My Impact Wall: SCI / QCI / Resource records, tabs, filters, sort,
// analytics, CSV and "new since last visit".
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const u = await import(path.join(root, "src/utils/universityImpactWall.ts"));

const CARD = {
    id: "7c15569b-eecf-4603-b76d-519e5d213215",
    public_id: "CIEL-CUI-2026-0004",
    student_name: "Ali Raza",
    project_title: "Flood Relief Ration Packing",
    organization_name: "Green Pakistan Foundation",
    department: "BS Computer Science",
    student_programme: "Computer Science",
    faculty_name: "Faculty",
    hours: 32,
    sdg: "—",
    sdg_goals: [1],
    semester: "3rd Year",
    month: "2026-12",
    submitted_at: "2026-12-11T17:05:44.326Z",
    teamSize: 1,
    cii: null,
    level: "Developing",
};
const card = (over = {}) => ({ ...CARD, ...over });

const REPORT_BODY = (resources = [], s1 = {}) => ({
    data: {
        admin_approved_at: "2026-12-12T10:00:00Z",
        section1: {
            team_lead: { fullName: "Ali Raza", academicProgram: "BS Computer Science", yearOfStudy: "3rd Year" },
            team_members: [{ fullName: "Hamza Tariq" }],
            ...s1,
        },
        section6: { resources },
    },
});

const QCI = {
    id: "q1",
    publicId: "CIEL-CUI-2026-0006",
    title: "Digital Literacy Workshop",
    activityType: "Other: Workshop",
    activityDate: "2026-12-11",
    venue: "G-9 Community Centre",
    summary: "Taught basics.",
    hours: 2,
    students: 1,
    peopleReached: 25,
    evidenceCount: 1,
    sdgs: [{ n: 4 }, { n: 10 }],
    host: "Green Pakistan Foundation",
    partners: ["Alkhidmat Foundation"],
    department: "Computer Science",
    kind: "team_log",
};

const CTX = { university: "COMSATS University Islamabad", accountEmail: "Uni.Admin@comsats.edu.pk", teamNames: ["Ali Raza", "Hamza Tariq"] };

const sciRec = (over = {}, detail = u.uniReportDetail(REPORT_BODY())) => u.uniSciRecord(card(over), detail);

/** Hand-built record for filter / sort / metric tests. */
const mk = (over = {}) => ({
    key: "sci:x",
    kind: "sci",
    id: "x",
    reportId: "x",
    code: "C-X",
    title: "Title",
    department: "Computer Science",
    programme: "BS Computer Science",
    faculty: "Dr A",
    students: [],
    studentCount: 0,
    partner: "",
    sdgs: [],
    date: "2026-12-11",
    semester: "Fall 2026",
    yearOfStudy: "3rd Year",
    hours: null,
    cii: null,
    category: "Verified",
    summary: "",
    ...over,
});
const F = (over = {}) => ({ ...u.EMPTY_UNI_FILTERS, ...over });

test("uniSciRecord without detail reads the award card", () => {
    const r = u.uniSciRecord(CARD);
    assert.equal(r.key, `sci:${CARD.id}`);
    assert.equal(r.kind, "sci");
    assert.equal(r.reportId, CARD.id);
    assert.equal(r.code, "CIEL-CUI-2026-0004");
    assert.equal(r.title, "Flood Relief Ration Packing");
    assert.equal(r.date, "2026-12-11");
    assert.equal(r.semester, "Fall 2026");
    assert.deepEqual(r.students, ["Ali Raza"]);
    assert.equal(r.studentCount, 1);
    assert.equal(r.department, "Computer Science");
    assert.equal(r.programme, "BS Computer Science");
    assert.equal(r.faculty, "Faculty");
    assert.equal(r.partner, "Green Pakistan Foundation");
    assert.deepEqual(r.sdgs, [1]);
    assert.equal(r.yearOfStudy, "3rd Year");
    assert.equal(r.hours, 32);
    assert.equal(r.cii, null);
    assert.equal(r.category, "Developing");
});

test("uniSciRecord with detail uses approval day and the full team", () => {
    const detail = u.uniReportDetail(REPORT_BODY());
    assert.equal(detail.approvedAt, "2026-12-12");
    const r = u.uniSciRecord(CARD, detail);
    assert.equal(r.date, "2026-12-12");
    assert.deepEqual(r.students, ["Ali Raza", "Hamza Tariq"]);
    assert.equal(r.studentCount, 2);
    assert.equal(r.programme, "BS Computer Science");
    assert.equal(r.yearOfStudy, "3rd Year");
});

test("uniSciRecord fallbacks: month, id-derived code, placeholder names, CII rounding", () => {
    const r = u.uniSciRecord({ id: "abcdef123456", month: "2026-03", student_name: "Student", organization_name: "Partner", cii: 71.26, hours: 0 });
    assert.equal(r.date, "2026-03-01");
    assert.equal(r.semester, "Spring 2026");
    assert.equal(r.code, "ABCDEF12");
    assert.deepEqual(r.students, []);
    assert.equal(r.partner, "");
    assert.equal(r.cii, 71.3);
    assert.equal(r.hours, null);
    assert.equal(r.department, u.NO_DEPARTMENT);
    assert.equal(r.title, "Community Service project");
    assert.equal(r.category, "Verified");
});

test("uniReportTeamNames drops members for individual participation", () => {
    const s1 = { participation_type: "individual", team_lead: { fullName: "Ali Raza" }, team_members: [{ fullName: "Hamza Tariq" }] };
    assert.deepEqual(u.uniReportTeamNames(s1), ["Ali Raza"]);
    assert.deepEqual(u.uniReportTeamNames({ ...s1, participation_type: "team" }), ["Ali Raza", "Hamza Tariq"]);
    assert.deepEqual(u.uniReportTeamNames({ team_lead: { fullName: "A" }, team_members: [{ fullName: "A" }, { name: "B" }] }), ["A", "B"]);
    assert.deepEqual(u.uniReportTeamNames(null), []);
    assert.equal(u.uniReportDetail(null), null);
});

test("uniQciRecord", () => {
    const r = u.uniQciRecord(QCI);
    assert.equal(r.key, "qci:q1");
    assert.equal(r.code, "CIEL-CUI-2026-0006");
    assert.deepEqual(r.sdgs, [4, 10]);
    assert.equal(r.partner, "Green Pakistan Foundation");
    assert.deepEqual(r.students, []);
    assert.equal(r.studentCount, 1);
    assert.equal(r.qci.openEvent, false);
    assert.equal(r.qci.venue, "G-9 Community Centre");
    assert.deepEqual(r.qci.partners, ["Alkhidmat Foundation"]);
    assert.equal(r.qci.peopleReached, 25);
    assert.equal(r.qci.evidenceCount, 1);
    assert.equal(r.date, "2026-12-11");
    assert.equal(r.semester, "Fall 2026");
    assert.equal(r.hours, 2);
    assert.equal(r.category, "Other: Workshop");
    assert.equal(r.department, "Computer Science");
    assert.equal(r.cii, null);
});

test("uniQciRecord: 'Venue not recorded' is blanked, open events flagged, partner falls back to first partner", () => {
    const r = u.uniQciRecord({ ...QCI, venue: "Venue not recorded", kind: "open_event", host: "" });
    assert.equal(r.qci.venue, "");
    assert.equal(r.qci.openEvent, true);
    assert.equal(r.partner, "Alkhidmat Foundation");
});

const teamCash = { sources: ["Student Team"], contributed_by: "team", type: "Cash / Funding", unit: "PKR", amount: "8000", purpose: "Ration bags" };
const teamKind = { sources: ["Self-funded"], contributed_by: "team", type: "Food", unit: "Meals / Packages", amount: "60" };

test("uniResourceRecords: team cash line", () => {
    const sci = sciRec();
    const [r] = u.uniResourceRecords(sci, [teamCash], CTX);
    assert.equal(r.kind, "resources");
    assert.equal(r.resource.source, "student");
    assert.equal(r.resource.cashPkr, 8000);
    assert.equal(r.resource.kind, "Cash");
    assert.deepEqual(r.students, CTX.teamNames);
    assert.equal(r.studentCount, 2);
    assert.equal(r.code, `${sci.code}-R1`);
    assert.equal(r.resource.linkedKey, sci.key);
    assert.equal(r.resource.linkedCode, sci.code);
    assert.equal(r.resource.contributor, "Ali Raza, Hamza Tariq");
    assert.equal(r.title, "Ration bags");
    assert.equal(r.date, sci.date);
    assert.equal(r.department, sci.department);
    assert.equal(r.key, `resources:${sci.id}:0:s`);
});

test("uniResourceRecords: team in-kind line", () => {
    const [r] = u.uniResourceRecords(sciRec(), [teamKind], CTX);
    assert.equal(r.resource.kind, "In-kind");
    assert.equal(r.category, "In-kind");
    assert.equal(r.resource.valuePkr, null);
    assert.equal(r.resource.cashPkr, null);
    assert.equal(r.resource.source, "student");
    assert.equal(r.resource.sourceType, "Self-funded");
});

test("uniResourceRecords: institution vs external by type and organisation", () => {
    const base = { sources: ["University / Institution"], type: "Cash / Funding", unit: "PKR", amount: "5000", contributor_org: "COMSATS" };
    const [own] = u.uniResourceRecords(sciRec(), [base], CTX);
    assert.equal(own.resource.source, "institution");
    assert.equal(own.resource.cashPkr, 5000);
    assert.equal(own.resource.contributor, "COMSATS");
    assert.deepEqual(own.students, []);
    const [other] = u.uniResourceRecords(sciRec(), [{ ...base, contributor_org: "LUMS" }], CTX);
    assert.equal(other.resource.source, "external");
    assert.equal(other.resource.contributor, "LUMS");
    const [noOrg] = u.uniResourceRecords(sciRec(), [{ ...base, contributor_org: "" }], CTX);
    assert.equal(noOrg.resource.source, "institution");
    assert.equal(noOrg.resource.contributor, "COMSATS University Islamabad");
});

test("uniResourceRecords: contributor_email matching the account is the institution (case-insensitive)", () => {
    const row = { sources: ["Corporate / CSR"], type: "Cash / Funding", unit: "PKR", amount: "1000", contributor_org: "Acme", contributor_email: " UNI.admin@COMSATS.edu.pk " };
    const [r] = u.uniResourceRecords(sciRec(), [row], CTX);
    assert.equal(r.resource.source, "institution");
    const [x] = u.uniResourceRecords(sciRec(), [{ ...row, contributor_email: "other@acme.com" }], CTX);
    assert.equal(x.resource.source, "external");
});

test("uniResourceRecords: outside in-kind keeps its PKR estimate", () => {
    const row = { sources: ["Corporate / CSR"], contributed_by: "outside", type: "Food", unit: "Meals / Packages", amount: "50", contributor_org: "Acme", contributor_value_pkr: "4500" };
    const [r] = u.uniResourceRecords(sciRec(), [row], CTX);
    assert.equal(r.resource.source, "external");
    assert.equal(r.resource.kind, "In-kind");
    assert.equal(r.resource.valuePkr, 4500);
    assert.equal(r.resource.cashPkr, null);
    assert.equal(r.code.endsWith("-R1"), true);
});

test("uniResourceRecords: a 'both' line splits by the stated team share", () => {
    const row = { sources: ["Student Team", "Corporate / CSR"], contributed_by: "both", type: "Cash / Funding", unit: "PKR", amount: 10000, student_team_share: 4000, contributor_org: "Acme" };
    const out = u.uniResourceRecords(sciRec(), [row], CTX);
    assert.equal(out.length, 2);
    const [s, c] = out;
    assert.equal(s.resource.source, "student");
    assert.equal(s.resource.cashPkr, 4000);
    assert.equal(s.code.endsWith("-R1S"), true);
    assert.equal(c.resource.source, "external");
    assert.equal(c.resource.cashPkr, 6000);
    assert.equal(c.code.endsWith("-R1C"), true);
    assert.equal(c.resource.contributor, "Acme");
    assert.equal(c.resource.joint, false);
});

test("uniResourceRecords: a 'both' line with no valid share stays one joint record", () => {
    const row = { sources: ["Student Team", "Corporate / CSR"], contributed_by: "both", type: "Cash / Funding", unit: "PKR", amount: "10000", contributor_org: "Acme" };
    for (const share of [undefined, "", "0", "abc", "20000"]) {
        const out = u.uniResourceRecords(sciRec(), [{ ...row, student_team_share: share }], CTX);
        assert.equal(out.length, 1, `share ${share}`);
        assert.equal(out[0].resource.joint, true);
        assert.equal(out[0].resource.contributor.endsWith("with the student team"), true);
        assert.equal(out[0].code.endsWith("-R1"), true);
    }
});

test("uniResourceRecords: a share equal to the total gives only the student part", () => {
    const row = { sources: ["Student Team", "Corporate / CSR"], contributed_by: "both", type: "Cash / Funding", unit: "PKR", amount: "10000", student_team_share: "10000" };
    const out = u.uniResourceRecords(sciRec(), [row], CTX);
    assert.equal(out.length, 1);
    assert.equal(out[0].resource.source, "student");
    assert.equal(out[0].resource.cashPkr, 10000);
});

test("uniResourceRecords skips rows with no source or with neither amount nor type; indexes stay positional", () => {
    const rows = [
        { type: "Cash / Funding", unit: "PKR", amount: "100" },
        { sources: ["Student Team"], unit: "PKR" },
        null,
        teamCash,
    ];
    const out = u.uniResourceRecords(sciRec(), rows, CTX);
    assert.equal(out.length, 1);
    assert.equal(out[0].code.endsWith("-R4"), true);
    assert.deepEqual(u.uniResourceRecords(sciRec(), "nope", CTX), []);
});

test("uniResourceRecords with no team names falls back to 'Student team'", () => {
    const [r] = u.uniResourceRecords(sciRec(), [teamCash], { ...CTX, teamNames: [] });
    assert.equal(r.resource.contributor, "Student team");
    assert.equal(r.studentCount, 0);
});

test("uniContributionRecord", () => {
    const item = {
        id: "abcd1234-0000",
        purpose: "Ration bags",
        resource_type: "Cash / Funding",
        amount: "5000",
        unit: "PKR",
        verified_at: "2026-12-10T09:00:00Z",
        project_title: "Water Drive",
        project_code: "CIEL-XYZ-0001",
        certificate_code: "CERT-1",
        certificate_url: "https://x/cert",
        report_verify_url: "https://x/verify",
        value_pkr: null,
        card: { id: "r9", student_programme: "Computer Science", department: "BS CS", faculty_name: "Dr B", organization_name: "NGO", sdg_goals: [3] },
    };
    const r = u.uniContributionRecord(item, "COMSATS University Islamabad");
    assert.equal(r.key, "resources:ack:abcd1234-0000");
    assert.equal(r.resource.source, "institution");
    assert.equal(r.reportId, "r9");
    assert.equal(r.resource.linkedKey, null);
    assert.equal(r.resource.linkedCode, "CIEL-XYZ-0001");
    assert.equal(r.resource.linkedTitle, "Water Drive");
    assert.equal(r.resource.cashPkr, 5000);
    assert.equal(r.resource.contributor, "COMSATS University Islamabad");
    assert.equal(r.resource.projectUrl, "https://x/verify");
    assert.equal(r.resource.certificateUrl, "https://x/cert");
    assert.equal(r.code, "CERT-1");
    assert.equal(r.date, "2026-12-10");
    assert.equal(r.department, "Computer Science");
    assert.equal(r.partner, "NGO");
    assert.deepEqual(r.sdgs, [3]);
    assert.equal(r.title, "Ration bags");
});

test("uniContributionRecord in-kind uses value_pkr and works without a card", () => {
    const r = u.uniContributionRecord({ id: "z", resource_type: "Food", amount: "10", unit: "Packs", value_pkr: 900, project_title: "P" }, "Uni");
    assert.equal(r.reportId, "");
    assert.equal(r.resource.valuePkr, 900);
    assert.equal(r.resource.cashPkr, null);
    assert.equal(r.title, "Food for P");
    assert.equal(r.department, u.NO_DEPARTMENT);
});

// ───────────────────────────── filters ─────────────────────────────

const sciA = mk({ key: "sci:a", id: "a", code: "CIEL-A", title: "Alpha", students: ["Ali Raza", "Hamza Tariq"], partner: "Green Pakistan", sdgs: [1, 4], cii: 80, hours: 10, date: "2026-12-11", semester: "Fall 2026" });
const sciB = mk({ key: "sci:b", id: "b", code: "CIEL-B", title: "Beta", department: "Electrical Engineering", programme: "BS EE", faculty: "Dr Z", students: ["Sara Khan"], partner: "Other NGO", sdgs: [6], cii: 50, hours: 30, date: "2025-03-05", semester: "Spring 2025", yearOfStudy: "2nd Year" });
const sciC = mk({ key: "sci:c", id: "c", code: "CIEL-C", title: "Gamma", cii: null, hours: 5, date: "2026-06-01", semester: "Summer 2026" });
const qciA = mk({ key: "qci:q", kind: "qci", id: "q", code: "CIEL-Q", title: "Workshop", partner: "Green Pakistan", sdgs: [4], date: "2026-12-05", hours: 2, studentCount: 3, qci: { venue: "", host: "Green Pakistan", partners: ["Alkhidmat"], peopleReached: 5, evidenceCount: 1, openEvent: false } });
const resDetail = (over = {}) => ({ source: "external", sourceType: "Corporate / CSR", kind: "Cash", type: "Cash / Funding", amount: "100", unit: "PKR", cashPkr: 100, valuePkr: null, contributor: "Acme", joint: false, purpose: "", verification: [], evidenceTrail: "", linkedKey: "sci:a", linkedCode: "CIEL-A", linkedTitle: "Alpha", projectUrl: "", certificateUrl: "", ...over });
const resA = mk({ key: "resources:a:0:c", kind: "resources", id: "a:0:c", code: "CIEL-A-R1", title: "Cash for Alpha", date: "2026-12-11", resource: resDetail() });
const resB = mk({ key: "resources:a:1:s", kind: "resources", id: "a:1:s", code: "CIEL-A-R2", title: "Meals", students: ["Ali Raza"], resource: resDetail({ source: "student", kind: "In-kind", type: "Food", unit: "Meals", cashPkr: null, valuePkr: 2000, contributor: "Ali Raza" }) });
const resC = mk({ key: "resources:a:2:i", kind: "resources", id: "a:2:i", code: "CIEL-A-R3", title: "Inst cash", resource: resDetail({ source: "institution", cashPkr: 500, contributor: "COMSATS" }) });
const resD = mk({ key: "resources:a:3:c", kind: "resources", id: "a:3:c", code: "CIEL-A-R4", title: "Mystery", resource: resDetail({ kind: "In-kind", cashPkr: null, valuePkr: null, contributor: "Acme" }) });
const ALL = [sciA, sciB, sciC, qciA, resA, resB, resC, resD];
const keys = (list) => list.map((r) => r.key);

test("filterUniRecords: tab, department, year", () => {
    assert.deepEqual(keys(u.filterUniRecords(ALL, "sci", F())), ["sci:a", "sci:b", "sci:c"]);
    assert.equal(u.filterUniRecords(ALL, "overview", F()).length, ALL.length);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "sci", F({ department: "Electrical Engineering" }))), ["sci:b"]);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "sci", F({ year: "2025" }))), ["sci:b"]);
});

test("filterUniRecords: search over names, contributor, linked code, title (case-insensitive)", () => {
    assert.deepEqual(keys(u.filterUniRecords(ALL, "overview", F({ q: "  hamza " }))), ["sci:a"]);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "resources", F({ q: "comsats" }))), ["resources:a:2:i"]);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "resources", F({ q: "ciel-a" }))), ["resources:a:0:c", "resources:a:1:s", "resources:a:2:i", "resources:a:3:c"]);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "overview", F({ q: "alkhidmat" }))), ["qci:q"]);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "sci", F({ q: "zzz" }))), []);
});

test("filterUniRecords: advanced filters", () => {
    const run = (tab, over) => keys(u.filterUniRecords(ALL, tab, F(over)));
    assert.deepEqual(run("sci", { programme: "BS EE" }), ["sci:b"]);
    assert.deepEqual(run("sci", { faculty: "Dr Z" }), ["sci:b"]);
    assert.deepEqual(run("sci", { student: "Sara Khan" }), ["sci:b"]);
    assert.deepEqual(run("overview", { student: "Acme" }), ["resources:a:0:c", "resources:a:3:c"]);
    assert.deepEqual(run("sci", { semester: "Summer 2026" }), ["sci:c"]);
    assert.deepEqual(run("sci", { yearOfStudy: "2nd Year" }), ["sci:b"]);
    assert.deepEqual(run("overview", { partner: "Alkhidmat" }), ["qci:q"]);
    assert.deepEqual(run("qci", { partner: "Green Pakistan" }), ["qci:q"]);
    assert.deepEqual(run("sci", { sdg: "4" }), ["sci:a"]);
    assert.deepEqual(run("resources", { source: "institution" }), ["resources:a:2:i"]);
    assert.deepEqual(run("resources", { resourceKind: "In-kind" }), ["resources:a:1:s", "resources:a:3:c"]);
    assert.deepEqual(run("sci", { from: "2026-01-01", to: "2026-12-01" }), ["sci:c"]);
    assert.deepEqual(run("sci", { from: "2026-12-11" }), ["sci:a"]);
});

test("filterUniRecords: minCii keeps only SCI with cii >= min", () => {
    assert.deepEqual(keys(u.filterUniRecords(ALL, "sci", F({ minCii: "60" }))), ["sci:a"]);
    assert.deepEqual(keys(u.filterUniRecords(ALL, "sci", F({ minCii: "50" }))), ["sci:a", "sci:b"]);
    // overview: non-SCI records drop out
    assert.deepEqual(keys(u.filterUniRecords(ALL, "overview", F({ minCii: "10" }))), ["sci:a", "sci:b"]);
});

test("filterUniRecords: source / resourceKind ignored on sci/qci, minCii ignored on qci/resources", () => {
    assert.equal(u.filterUniRecords(ALL, "sci", F({ source: "institution" })).length, 3);
    assert.equal(u.filterUniRecords(ALL, "qci", F({ resourceKind: "Cash" })).length, 1);
    assert.equal(u.filterUniRecords(ALL, "qci", F({ minCii: "90" })).length, 1);
    assert.equal(u.filterUniRecords(ALL, "resources", F({ minCii: "90" })).length, 4);
    const sciKeys = u.uniAdvancedFiltersFor("sci").map((d) => d.key);
    assert.equal(sciKeys.includes("source"), false);
    assert.equal(sciKeys.includes("minCii"), true);
    const resKeys = u.uniAdvancedFiltersFor("resources").map((d) => d.key);
    assert.equal(resKeys.includes("source"), true);
    assert.equal(resKeys.includes("minCii"), false);
    assert.equal(u.uniAdvancedFiltersFor("overview").length, u.UNI_ADVANCED_FILTERS.length);
});

test("sortUniRecords", () => {
    const ids = (sort, list = [sciA, sciB, sciC]) => keys(u.sortUniRecords(list, sort));
    assert.deepEqual(ids("recent"), ["sci:a", "sci:c", "sci:b"]);
    assert.deepEqual(ids("old"), ["sci:b", "sci:c", "sci:a"]);
    assert.deepEqual(ids("cii"), ["sci:a", "sci:b", "sci:c"]);
    assert.deepEqual(ids("hours"), ["sci:b", "sci:a", "sci:c"]);
    assert.deepEqual(ids("value", [resA, resB, resC, resD]), ["resources:a:1:s", "resources:a:2:i", "resources:a:0:c", "resources:a:3:c"]);
    const input = [sciB, sciA];
    u.sortUniRecords(input, "recent");
    assert.deepEqual(keys(input), ["sci:b", "sci:a"]);
});

// ───────────────────────────── analytics ─────────────────────────────

const metric = (list, label) => list.find((m) => m.label === label)?.value;

test("uniImpactMetrics: overview has eight tiles", () => {
    const m = u.uniImpactMetrics(ALL, "overview", { records: 1, distinctStudents: 2 });
    assert.equal(m.length, 8);
    assert.equal(metric(m, "SCI projects"), "3");
    assert.equal(metric(m, "QCI activities"), "1");
    assert.equal(metric(m, "Verified hours"), "47h");
    assert.equal(metric(m, "Student participants"), "5"); // 3 named SCI students + 2 distinct QCI
    assert.equal(metric(m, "Partner organisations"), "3"); // Green Pakistan, Other NGO, Alkhidmat
    assert.equal(metric(m, "SDGs addressed"), "3"); // 1, 4, 6
    assert.equal(metric(m, "Cash deployed"), "PKR 600");
    assert.equal(metric(m, "In-kind value (est.)"), "PKR 2,000");
});

test("uniImpactMetrics: sci tab", () => {
    const m = u.uniImpactMetrics(ALL, "sci", { records: 1, distinctStudents: null });
    assert.equal(m.length, 4);
    assert.equal(metric(m, "Verified projects"), "3");
    assert.equal(metric(m, "Verified hours"), "45h");
    assert.equal(metric(m, "Unique students"), "3");
    assert.equal(metric(m, "Average CII"), "65.0/100");
    assert.equal(u.uniImpactMetrics([sciC], "sci", { records: 0, distinctStudents: null })[3].value, "—");
});

test("uniImpactMetrics: qci tab, distinct total only when every QCI record is in view", () => {
    const q2 = mk({ key: "qci:q2", kind: "qci", id: "q2", studentCount: 4, hours: 1.5 });
    const all = u.uniImpactMetrics([qciA, q2], "qci", { records: 2, distinctStudents: 5 });
    assert.equal(all.length, 4);
    assert.equal(all[2].label, "Unique students");
    assert.equal(all[2].value, "5");
    assert.equal(metric(all, "Verified hours"), "3.5h");
    const part = u.uniImpactMetrics([qciA], "qci", { records: 2, distinctStudents: 5 });
    assert.equal(part[2].label, "Student credits");
    assert.equal(part[2].value, "3");
    const unknown = u.uniImpactMetrics([qciA, q2], "qci", { records: 2, distinctStudents: null });
    assert.equal(unknown[2].label, "Student credits");
    assert.equal(unknown[2].value, "7");
});

test("uniImpactMetrics: resources tab has eight tiles", () => {
    const m = u.uniImpactMetrics(ALL, "resources", { records: 1, distinctStudents: null });
    assert.equal(m.length, 8);
    assert.equal(metric(m, "Institution cash"), "PKR 500");
    assert.equal(metric(m, "Student cash"), "PKR 0");
    assert.equal(metric(m, "External cash"), "PKR 100");
    assert.equal(metric(m, "Verified contributions"), "4");
    assert.equal(metric(m, "Institution in-kind (est.)"), "PKR 0");
    assert.equal(metric(m, "Student in-kind (est.)"), "PKR 2,000"); // hand-built fixture carries valuePkr 2000
    assert.equal(metric(m, "External in-kind (est.)"), "PKR 0");
    assert.equal(metric(m, "Unvalued in-kind records"), "1"); // resD only; resB carries a value in the fixture
});

test("uniImpactCsv: header, escaping and formula guard", () => {
    const evil = mk({ title: "=cmd()", code: "E1", students: ["A", "B"], sdgs: [1, 4] });
    const csv = u.uniImpactCsv([evil, resA]);
    const lines = csv.split("\n");
    assert.equal(lines[0], u.UNI_CSV_HEADER.map((h) => `"${h}"`).join(","));
    assert.equal(lines[1].includes(`"'=cmd()"`), true);
    assert.equal(lines[1].includes(`"A; B"`), true);
    assert.equal(lines[1].includes(`"SDG 1 + SDG 4"`), true);
    assert.equal(lines[2].includes(`"External contributor"`), true);
    assert.equal(u.uniImpactCsv([mk({ title: 'say "hi"' })]).includes(`"say ""hi"""`), true);
    assert.equal(lines[0].split(",").length, u.UNI_CSV_HEADER.length);
});

test("unseenUniKeys", () => {
    const sci = sciRec();
    const res = u.uniResourceRecords(sci, [teamCash], CTX);
    const other = sciRec({ id: "other-id", public_id: "CIEL-OTHER" });
    const otherRes = u.uniResourceRecords(other, [teamCash], CTX);
    const all = [sci, ...res, other, ...otherRes];
    assert.deepEqual(u.unseenUniKeys(all, null), []);
    assert.deepEqual(u.unseenUniKeys(all, [sci.key]), [other.key, ...otherRes.map((r) => r.key)]);
    assert.deepEqual(u.unseenUniKeys(all, all.map((r) => r.key)), []);
});

test("uniFilterOptions and uniActiveAdvanced", () => {
    const opts = u.uniFilterOptions(ALL, "sci");
    assert.deepEqual(opts.semester.map((o) => o.value), ["Fall 2026", "Summer 2026", "Spring 2025"]);
    assert.deepEqual(opts.programme.map((o) => o.value), ["BS Computer Science", "BS EE"]);
    assert.equal(opts.sdg.length, 17);
    assert.deepEqual(opts.source, []);
    const r = u.uniFilterOptions(ALL, "resources");
    assert.deepEqual(r.source.map((o) => o.label), ["Institution", "Student team", "External contributor"]);
    assert.deepEqual(r.resourceKind.map((o) => o.value), ["Cash", "In-kind"]);
    assert.equal(r.student.some((o) => o.value === "Acme"), true);
    assert.deepEqual(u.uniFilterOptions(ALL, "qci").partner.map((o) => o.value), ["Alkhidmat", "Green Pakistan"]);

    const active = u.uniActiveAdvanced(F({ source: "institution", sdg: "4", programme: "BS EE", minCii: "70" }), "resources");
    assert.deepEqual(active.map((a) => [a.key, a.value]), [["programme", "BS EE"], ["sdg", "SDG 4"], ["source", "Institution"]]);
    assert.deepEqual(u.uniActiveAdvanced(F({ source: "institution" }), "sci"), []);
});

test("small helpers", () => {
    assert.equal(u.uniSemester("2026-05-31"), "Spring 2026");
    assert.equal(u.uniSemester("2026-07-01"), "Summer 2026");
    assert.equal(u.uniSemester("2026-08-01"), "Fall 2026");
    assert.equal(u.uniSemester(""), "");
    assert.equal(u.uniIsoDay("2026-12-11T17:05:44Z"), "2026-12-11");
    assert.equal(u.uniIsoDay("garbage"), "");
    assert.deepEqual(u.uniSdgList([7, "SDG 8", { goal_number: 9 }, 7, 99, 0], "—"), [7, 8, 9]);
    assert.equal(u.sameInstitution("COMSATS", "COMSATS University Islamabad"), true);
    assert.equal(u.sameInstitution("LUMS", "COMSATS University Islamabad"), false);
    assert.equal(u.sameInstitution("", "x"), false);
    assert.equal(u.uniFormatPkr(1234567.4), "PKR 1,234,567");
    assert.equal(u.uniResourceAmountText({ cashPkr: 5000 }), "PKR 5,000");
    assert.equal(u.uniResourceAmountText({ cashPkr: null, amount: "60", unit: "Meals / Packages", type: "Food" }), "60 Meals / Packages");
    assert.deepEqual(u.uniTabCounts(ALL), { overview: 8, sci: 3, qci: 1, resources: 4 });
});
