// Faculty My Impact Wall: filters, sort, summary and the PDF report's query round-trip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const m = await import(path.join(root, "src/utils/impactWallFilters.ts"));

const card = (over) => ({
    id: "x",
    student_name: "Fatima Khalid",
    project_title: "Project",
    organization_name: "SOS Village",
    university: "Beaconhouse National University (BNU)",
    department: "BS Psychology",
    faculty_name: "Dr A",
    hours: 10,
    sdg: "SDG 4",
    sdg_goals: [4],
    evidenceCount: 1,
    story: "",
    change: "",
    semester: "3rd Year",
    year: "2026",
    month: "2026-03",
    teamSize: 1,
    faculty_status: "approved",
    status: "verified",
    cii: 60,
    pts: [],
    total: 60,
    level: "Strong",
    ...over,
});

const deck = [
    card({ id: "a", project_title: "Bright Spaces: SOS Classroom", hours: 34, sdg_goals: [12, 4, 13], cii: 64, level: "Distinguished", month: "2026-11", teamSize: 3 }),
    card({ id: "b", project_title: "Clean Water Drive", organization_name: "Edhi", department: "BS CS", hours: 21, sdg_goals: [6], cii: 52, month: "2026-02", semester: "2nd Year" }),
    card({ id: "c", project_title: "Old Literacy", year: "2025", month: "2025-10", hours: 56, sdg_goals: [11, 4], cii: null, level: "—", department: "—" }),
];

test("no filters: whole deck, deck order", () => {
    assert.deepEqual(m.applyImpactWallFilters(deck, m.EMPTY_IMPACT_WALL_FILTERS).map((c) => c.id), ["a", "b", "c"]);
    assert.equal(m.isImpactWallFilterActive(m.EMPTY_IMPACT_WALL_FILTERS), false);
});

test("each filter narrows the deck", () => {
    const f = (patch) => m.filterImpactCards(deck, { ...m.EMPTY_IMPACT_WALL_FILTERS, ...patch }).map((c) => c.id);
    assert.deepEqual(f({ q: "water" }), ["b"]);
    assert.deepEqual(f({ q: "edhi" }), ["b"], "search covers the partner");
    assert.deepEqual(f({ programme: "BS Psychology" }), ["a"]);
    assert.deepEqual(f({ year: "2025" }), ["c"]);
    assert.deepEqual(f({ sdg: "4" }), ["a", "c"]);
    assert.deepEqual(f({ level: "Distinguished" }), ["a"]);
    assert.deepEqual(f({ level: "Verified" }), ["c"], "a card without a level counts as Verified");
    assert.deepEqual(f({ partner: "Edhi" }), ["b"]);
    assert.deepEqual(f({ studyYear: "2nd Year" }), ["b"]);
    assert.deepEqual(f({ minCii: "60" }), ["a"], "no CII never passes a CII floor");
    assert.deepEqual(f({ from: "2026-01", to: "2026-06" }), ["b"]);
    assert.deepEqual(f({ from: "2026-03" }), ["a"]);
    assert.deepEqual(f({ sdg: "4", year: "2026" }), ["a"], "filters combine");
});

test("sort options", () => {
    const s = (sort) => m.sortImpactCards(deck, sort).map((c) => c.id);
    assert.deepEqual(s("newest"), ["a", "b", "c"]);
    assert.deepEqual(s("oldest"), ["c", "b", "a"]);
    assert.deepEqual(s("cii"), ["a", "b", "c"]);
    assert.deepEqual(s("hours"), ["c", "a", "b"]);
    assert.deepEqual(s("title"), ["a", "b", "c"]);
});

test("options come from the deck, never '—'", () => {
    const o = m.impactWallOptions(deck);
    assert.deepEqual(o.programmes, ["BS CS", "BS Psychology"]);
    assert.deepEqual(o.years, ["2026", "2025"]);
    assert.deepEqual(o.sdgs, [4, 6, 11, 12, 13]);
    assert.deepEqual(o.partners, ["Edhi", "SOS Village"]);
    assert.deepEqual(o.levels, ["Distinguished", "Strong", "Verified"]);
});

test("summary figures", () => {
    const s = m.impactWallSummary(deck);
    assert.equal(s.projects, 3);
    assert.equal(s.hours, 111);
    assert.equal(s.students, 5, "team of 3 + 1 + 1");
    assert.equal(s.partners, 2);
    assert.deepEqual(s.sdgs, [4, 6, 11, 12, 13]);
    assert.equal(s.avgCii, 58, "CII-less cards are left out of the average");
    assert.equal(s.topCii, 64);
    assert.equal(s.programmes.find((p) => p.programme === "Not recorded").hours, 56);
    assert.deepEqual(s.bySdg[0], { sdg: 4, projects: 2 });
    const empty = m.impactWallSummary([]);
    assert.equal(empty.avgCii, null);
    assert.equal(empty.projects, 0);
});

test("PDF query round-trip and header labels", () => {
    const f = { ...m.EMPTY_IMPACT_WALL_FILTERS, q: "sos", sdg: "4", from: "2026-01", sort: "cii" };
    const q = m.impactWallFiltersToQuery(f);
    assert.equal(q, "q=sos&from=2026-01&sdg=4&sort=cii");
    assert.deepEqual(m.impactWallFiltersFromQuery(`?view=impact&${q}&print=1`), f);
    assert.equal(m.impactWallFiltersFromQuery("sort=bogus").sort, "default");
    assert.deepEqual(m.impactWallFilterLabels(f), ["Search: “sos”", "Period: Jan 2026 – today", "SDG 4"]);
    assert.equal(m.monthLabel("2026-11"), "Nov 2026");
});

test("wired on the faculty wall and the printable report", () => {
    const hub = readFileSync(path.join(root, "src/app/dashboard/faculty/community-service/page.tsx"), "utf8");
    // The hub's impact view is the faculty wall scoped to Community Service (SCI, QCI, Resources),
    // with the printable Community Service impact report linked from its hero.
    assert.match(hub, /<FacultyImpactWall scope="community" reportHref=\{`\$\{CS_BASE\}\/impact-report\?print=1`\} \/>/);
    assert.doesNotMatch(hub, /<ImpactWallFilterBar|<CommunityFlashCard|wallCards/);
    const wall = readFileSync(path.join(root, "src/components/ciel/community-service/FacultyImpactWall.tsx"), "utf8");
    assert.match(wall, /const COMMUNITY_KINDS: WallKind\[\] = \["community", "qci", "resources"\];/);
    assert.match(wall, /academic \? json\("\/api\/v1\/paths\/course-projects\/supervised"\) : null/);
    assert.match(wall, /get\(scope === "community" \? "wall" : "tab"\)/);
    assert.match(wall, /\{reportHref \? \(/);
    const report = readFileSync(path.join(root, "src/app/dashboard/faculty/community-service/impact-report/page.tsx"), "utf8");
    assert.match(report, /window\.print\(\)/);
    const doc = readFileSync(path.join(root, "src/components/ciel/community-service/ImpactWallReport.tsx"), "utf8");
    assert.match(doc, /Community Service Impact Report/);
    assert.match(doc, /Register of verified projects/);
    assert.match(report, /applyImpactWallFilters\(deckCards, filters\)/);
});

test("university and faculty supervisor filters (admin / university walls), and the per-university summary", () => {
    const multi = [
        card({ id: "u1", university: "BNU", faculty_name: "Dr A", hours: 10 }),
        card({ id: "u2", university: "LUMS", faculty_name: "Dr B", hours: 20 }),
        card({ id: "u3", university: "LUMS", faculty_name: "Faculty", hours: 5 }),
    ];
    const f = (patch) => m.filterImpactCards(multi, { ...m.EMPTY_IMPACT_WALL_FILTERS, ...patch }).map((c) => c.id);
    assert.deepEqual(f({ university: "LUMS" }), ["u2", "u3"]);
    assert.deepEqual(f({ faculty: "Dr B" }), ["u2"]);
    const o = m.impactWallOptions(multi);
    assert.deepEqual(o.universities, ["BNU", "LUMS"]);
    // The "Faculty" placeholder is not a supervisor.
    assert.deepEqual(o.faculties, ["Dr A", "Dr B"]);
    assert.deepEqual(m.impactWallSummary(multi).universities[0], { university: "LUMS", projects: 2, hours: 25 });
    const q = m.impactWallFiltersToQuery({ ...m.EMPTY_IMPACT_WALL_FILTERS, university: "LUMS", faculty: "Dr B" });
    assert.equal(m.impactWallFiltersFromQuery(q).university, "LUMS");
    assert.ok(m.impactWallFilterLabels(m.impactWallFiltersFromQuery(q)).includes("University: LUMS"));
});

test("partner / NGO decks without CII are detected (CII and level controls hide)", () => {
    assert.equal(m.impactWallHasCii(deck), true);
    assert.equal(m.impactWallHasCii(deck.map((c) => ({ ...c, cii: null, level: "" }))), false);
});

test("admin, partner, NGO and university walls use the filtered wall with their own flashcards", () => {
    const read = (p) => readFileSync(path.join(root, p), "utf8");
    for (const [page, audience] of [
        ["src/app/dashboard/admin/community-service/page.tsx", "admin"],
        ["src/app/dashboard/partner/community-service/PartnerCommunityServiceHub.tsx", "partner"],
    ]) {
        const src = read(page);
        assert.match(src, /import FilteredImpactWall from "@\/components\/ciel\/community-service\/FilteredImpactWall";/, page);
        assert.match(src, new RegExp(`<FilteredImpactWall\\s+cards=\\{deckCards\\}\\s+audience="${audience}"`), page);
        assert.match(src, /renderCard=\{\(c\) => \(\s+<CommunityFlashCard/, page);
    }
    // University: its own My Impact Wall (SCI packages, QCI activities and resources deployed).
    const uni = read("src/app/dashboard/partner/community-service/UniversityCommunityServiceHub.tsx");
    assert.match(uni, /import UniversityImpactWall from "@\/components\/ciel\/community-service\/UniversityImpactWall";/);
    assert.match(uni, /<UniversityImpactWall orgName=\{orgName\} cards=\{deckCards\} cardsLoading=\{loading\} \/>/);
    // NGO: the same wall over the records linked to the organization.
    const ngo = read("src/app/dashboard/partner/community-service/NgoCommunityServiceHub.tsx");
    assert.match(ngo, /import NgoImpactWall from "@\/components\/ciel\/community-service\/NgoImpactWall";/);
    assert.match(ngo, /<NgoImpactWall orgName=\{orgName\} cards=\{deckCards\} cardsLoading=\{loading\} \/>/);
    assert.doesNotMatch(ngo, /FilteredImpactWall|QuickImpactPartnerWall/);
    assert.match(read("src/components/ciel/community-service/NgoImpactWall.tsx"), /<OrgImpactWall viewer="ngo" \{\.\.\.props\} \/>/);
    const uniWall = read("src/components/ciel/community-service/UniversityImpactWall.tsx");
    for (const needle of ["UNI_QCI_ENDPOINT", "NGO_QCI_ENDPOINT = \"/api/v1/partner/quick-impact\"", "MY_CONTRIBUTIONS_API", "/api/v1/partner/reports/", "uniResourceRecords(s, d.resources", "<UniPrintLayer", "?package=1"]) {
        assert.ok(uniWall.includes(needle), needle);
    }
    const wall = read("src/components/ciel/community-service/FilteredImpactWall.tsx");
    assert.match(wall, /onPdf=\{pdf\.print\}/);
    assert.match(wall, /\{pdf\.layer\}/);
    const report = read("src/components/ciel/community-service/ImpactWallReport.tsx");
    assert.match(report, /body > \*:not\(\.ciel-print-root\) \{ display: none !important; \}/);
    assert.match(report, /createPortal\(/);
    // Faculty keeps its preview page, now on the shared document.
    assert.match(read("src/app/dashboard/faculty/community-service/impact-report/page.tsx"), /<ImpactWallReportDocument [^>]*audience="faculty"/);
});
