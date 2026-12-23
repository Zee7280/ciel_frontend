// NGO / partner · Community Service · My Impact Wall: the university wall's records with the NGO viewer —
// grouped by the students' university, the NGO's own Section 5 lines, NGO wording, QCI from the partner feed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const u = await import(path.join(root, "src/utils/universityImpactWall.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const NGO = "Green Pakistan Foundation";
const CARD = {
    id: "e256c644-5c76-4af3-8a89-b0b882f2c6ce",
    public_id: "CIEL-CUI-2026-0007",
    student_name: "Ali Raza",
    project_title: "Clean Water Awareness Drive",
    organization_name: NGO,
    university: "COMSATS University Islamabad",
    department: "BS Computer Science",
    student_programme: "Computer Science",
    faculty_name: "Faculty",
    hours: 12,
    sdg_goals: [6],
    month: "2026-12",
    submitted_at: "2026-12-10T08:00:00Z",
    teamSize: 2,
    cii: 71.26,
    level: "Proficient",
};
const CTX = { university: NGO, accountEmail: "partner@ngo.example", teamNames: ["Ali Raza", "Hamza Tariq"], viewer: "ngo" };
const sci = (over = {}) => u.uniSciRecord({ ...CARD, ...over }, null, "ngo");

/** The partner QCI feed (GET /partner/quick-impact): no department, no university, no kind. */
const PARTNER_QCI = {
    id: "q9",
    publicId: "CIEL-QCI-2026-0002",
    title: "Tree Plantation at F-9 Park",
    activityType: "Tree plantation",
    date: "22 Nov 2026",
    activityDate: "2026-11-22",
    venue: "F-9 Park",
    summary: "Planted 40 saplings.",
    hours: 4,
    students: 2,
    peopleReached: 60,
    evidenceCount: 3,
    sdg: 13,
    sdgs: [{ n: 13, name: "Climate Action", color: "#3F7E44", main: true }, { n: 15, name: "Life on Land", color: "#56C02B", main: false }],
    host: NGO,
    partners: ["Margalla Youth Forum"],
};

test("uniWallCopy: NGO wording, university keeps its own", () => {
    const ngo = u.uniWallCopy("ngo");
    assert.equal(ngo.tabs[0].label, "Organization overview");
    assert.deepEqual(ngo.tabs.slice(1), u.UNI_IMPACT_TABS.slice(1));
    assert.equal(ngo.sourceLabel.institution, "Your organization");
    assert.equal(ngo.group, "University");
    assert.equal(ngo.noGroup, u.NO_UNIVERSITY);
    const uni = u.uniWallCopy();
    assert.equal(uni.viewer, "university");
    assert.equal(uni.tabs, u.UNI_IMPACT_TABS);
    assert.equal(uni.sourceLabel, u.UNI_SOURCE_LABEL);
    assert.equal(uni.group, "Department");
});

test("uniSciRecord for an NGO groups by the student's university", () => {
    const r = sci();
    assert.equal(r.department, "COMSATS University Islamabad");
    assert.equal(r.programme, "BS Computer Science");
    assert.equal(r.partner, NGO);
    assert.equal(r.cii, 71.3);
    assert.equal(sci({ university: "" }).department, u.NO_UNIVERSITY);
    assert.equal(sci({ university: "—" }).department, u.NO_UNIVERSITY);
    // The university viewer is unchanged.
    assert.equal(u.uniSciRecord(CARD, null).department, "Computer Science");
});

test("uniQciRecord reads the partner feed (no department, no kind)", () => {
    const r = u.uniQciRecord(PARTNER_QCI, "ngo");
    assert.equal(r.key, "qci:q9");
    assert.equal(r.code, "CIEL-QCI-2026-0002");
    assert.equal(r.date, "2026-11-22");
    assert.equal(r.semester, "Fall 2026");
    assert.equal(r.department, u.NO_UNIVERSITY);
    assert.deepEqual(r.sdgs, [13, 15]);
    assert.equal(r.studentCount, 2);
    assert.equal(r.hours, 4);
    assert.equal(r.partner, NGO);
    assert.equal(r.qci.openEvent, false);
    assert.equal(r.qci.peopleReached, 60);
});

test("sameOrganization: full names and close variants match, a short shared word does not", () => {
    assert.equal(u.sameOrganization(NGO, "green pakistan foundation"), true);
    assert.equal(u.sameOrganization(NGO, "Green Pakistan Foundation (GPF)"), true);
    assert.equal(u.sameOrganization(NGO, "Foundation"), false);
    assert.equal(u.sameOrganization(NGO, "Pakistan"), false);
    assert.equal(u.sameOrganization(NGO, "Margalla Water Trust"), false);
    assert.equal(u.sameOrganization("", NGO), false);
});

test("uniResourceRecords for an NGO: its own lines by name or account email, whatever the type", () => {
    const rows = [
        { sources: ["NGO / Nonprofit / Civil Society"], contributor_org: NGO, type: "Cash / Funding", unit: "PKR", amount: "10000", purpose: "Transport" },
        { sources: ["Partner Organization"], contributor_org: "GPF Islamabad", contributor_email: "PARTNER@ngo.example", type: "Venue / Space / Facilities", unit: "Items", amount: "1" },
        { sources: ["NGO / Nonprofit / Civil Society"], contributor_org: "Clean Water Network Islamabad", type: "Food / Water / Nutrition Supplies", unit: "Items", amount: "200" },
        // An institution line is not the NGO's, even though the university viewer would count it.
        { sources: ["University / Institution"], contributor_org: "", type: "Cash / Funding", unit: "PKR", amount: "15000" },
        { sources: ["Student Team"], type: "Cash / Funding", unit: "PKR", amount: "3000" },
        { sources: ["Foundation / Philanthropy"], contributor_org: "Foundation", type: "Cash / Funding", unit: "PKR", amount: "500" },
    ];
    const out = u.uniResourceRecords(sci(), rows, CTX);
    assert.deepEqual(
        out.map((r) => [r.resource.source, r.resource.contributor]),
        [
            ["institution", NGO],
            ["institution", "GPF Islamabad"],
            ["external", "Clean Water Network Islamabad"],
            ["external", "University / Institution"],
            ["student", "Ali Raza, Hamza Tariq"],
            ["external", "Foundation"],
        ],
    );
    for (const r of out) assert.equal(r.department, "COMSATS University Islamabad");
    // Without the viewer the same unnamed institution line is the university's own.
    const uni = u.uniResourceRecords(u.uniSciRecord(CARD, null), [rows[3]], { ...CTX, university: "COMSATS University Islamabad", viewer: undefined });
    assert.equal(uni[0].resource.source, "institution");
});

test("uniResourceRecords for an NGO: a joint line with its name splits into team and NGO parts", () => {
    const out = u.uniResourceRecords(
        sci(),
        [{ sources: ["Student Team", "NGO / Nonprofit / Civil Society"], contributor_org: NGO, type: "Cash / Funding", unit: "PKR", amount: "20000", student_team_share: "5000" }],
        CTX,
    );
    assert.deepEqual(
        out.map((r) => [r.resource.source, r.resource.cashPkr, r.code]),
        [
            ["student", 5000, "CIEL-CUI-2026-0007-R1S"],
            ["institution", 15000, "CIEL-CUI-2026-0007-R1C"],
        ],
    );
});

test("uniContributionRecord for an NGO: university grouping, no institution type", () => {
    const r = u.uniContributionRecord(
        { id: "a1", amount: "5000", unit: "PKR", resource_type: "Cash / Funding", project_title: "Library Drive", verified_at: "2026-12-01T00:00:00Z", card: { id: "c1", university: "NUST" } },
        NGO,
        "ngo",
    );
    assert.equal(r.department, "NUST");
    assert.equal(r.resource.source, "institution");
    assert.equal(r.resource.sourceType, "");
    assert.equal(r.resource.contributor, NGO);
    assert.equal(u.uniContributionRecord({ id: "a2" }, "", "ngo").resource.contributor, "Your organization");
    assert.equal(u.uniContributionRecord({ id: "a3", card: {} }, NGO, "ngo").department, u.NO_UNIVERSITY);
});

test("uniImpactMetrics for an NGO: organization tiles and a universities count", () => {
    const records = [
        sci(),
        sci({ id: "s2", university: "NUST" }),
        sci({ id: "s3", university: "" }),
        u.uniQciRecord(PARTNER_QCI, "ngo"),
        ...u.uniResourceRecords(sci(), [{ sources: ["NGO / Nonprofit / Civil Society"], contributor_org: NGO, type: "Cash / Funding", unit: "PKR", amount: "10000" }], CTX),
    ];
    const totals = { records: 1, distinctStudents: null };
    const overview = u.uniImpactMetrics(records, "overview", totals, "ngo");
    assert.equal(overview.length, 8);
    const universities = overview.find((m) => m.label === "Universities");
    assert.equal(universities.value, "2");
    assert.equal(overview.some((m) => m.label === "Partner organisations"), false);
    const res = u.uniImpactMetrics(records.filter((r) => r.kind === "resources"), "resources", totals, "ngo");
    assert.deepEqual(res.slice(0, 1), [{ label: "Organization cash", value: "PKR 10,000", note: "Verified PKR" }]);
    assert.ok(res.some((m) => m.label === "Organization in-kind (est.)"));
    // QCI from the partner feed has no distinct count: student credits.
    assert.equal(u.uniImpactMetrics([u.uniQciRecord(PARTNER_QCI, "ngo")], "qci", totals, "ngo")[2].label, "Student credits");
    // University labels are unchanged.
    assert.equal(u.uniImpactMetrics(records, "resources", totals)[0].label, "Institution cash");
});

test("filter options, chips and CSV use the NGO wording", () => {
    const records = u.uniResourceRecords(sci(), [{ sources: ["NGO / Nonprofit / Civil Society"], contributor_org: NGO, type: "Cash / Funding", unit: "PKR", amount: "10000" }], CTX);
    const opts = u.uniFilterOptions(records, "resources", "ngo");
    assert.deepEqual(opts.source, [{ value: "institution", label: "Your organization" }]);
    const chips = u.uniActiveAdvanced({ ...u.EMPTY_UNI_FILTERS, source: "institution" }, "resources", "ngo");
    assert.deepEqual(chips, [{ key: "source", label: "Funding source", value: "Your organization" }]);
    const csv = u.uniImpactCsv(records, "ngo").split("\n");
    assert.ok(csv[0].startsWith('"Record ID","Type","Title","University","Programme"'));
    assert.ok(csv[1].includes('"Your organization","Green Pakistan Foundation"'));
    assert.ok(u.uniImpactCsv(records).split("\n")[0].includes('"Department"'));
    // The filter keeps grouping by the university value.
    assert.equal(u.filterUniRecords(records, "resources", { ...u.EMPTY_UNI_FILTERS, department: "COMSATS University Islamabad" }).length, 1);
    assert.deepEqual(u.uniDepartments([sci(), sci({ id: "s2", university: "NUST" })], "sci"), ["COMSATS University Islamabad", "NUST"]);
});

test("NGO hub renders the NGO wall; the wall reads the partner QCI feed and keeps the university's", () => {
    const hub = read("src/app/dashboard/partner/community-service/NgoCommunityServiceHub.tsx");
    assert.match(hub, /<NgoImpactWall orgName=\{orgName\} cards=\{deckCards\} cardsLoading=\{loading\} \/>/);
    assert.doesNotMatch(hub, /MyResourceContributions|FilteredImpactWall|QuickImpactPartnerWall|CommunityFlashCard/);
    const wall = read("src/components/ciel/community-service/UniversityImpactWall.tsx");
    assert.match(wall, /export const NGO_QCI_ENDPOINT = "\/api\/v1\/partner\/quick-impact";/);
    assert.match(wall, /wallViewer === "ngo" \? NGO_QCI_ENDPOINT : UNI_QCI_ENDPOINT/);
    assert.match(wall, /export default function UniversityImpactWall\(props: WallProps\) \{\s+return <OrgImpactWall viewer="university" \{\.\.\.props\} \/>;/);
    assert.match(wall, /ngo: "ciel\.ngoImpactWall\.seen\."/);
    assert.match(wall, /university: "ciel\.universityImpactWall\.seen\."/);
    // An NGO has no QCI dashboard: no link to it.
    assert.match(wall, /dashboardHref=\{wallViewer === "university" \? `\$\{CS_BASE\}\?view=qci` : undefined\}/);
});
