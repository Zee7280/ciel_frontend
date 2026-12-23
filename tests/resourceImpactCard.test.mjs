// My Impact Wall (student, university, NGO): "View contribution" opens the resource's Resource Impact Card
// (CIEL_PK_Resource_Card design) on its own, with "Show linked package". No project flashcard beside it,
// no "View My Resources", Evidence or Acknowledgement button.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const u = await import(path.join(root, "src/utils/universityImpactWall.ts"));
const s = await import(path.join(root, "src/utils/studentImpactWall.ts"));
const c = await import(path.join(root, "src/utils/resourceImpactCard.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const CARD = {
    id: "e256c644",
    public_id: "CIEL-CUI-2026-0001",
    student_name: "Ali Raza",
    project_title: "Clean Water Awareness Drive",
    organization_name: "Green Pakistan Foundation",
    university: "COMSATS University Islamabad",
    student_programme: "Computer Science",
    department: "BS Computer Science",
    month: "2026-12",
};
const body = (section2, opportunity = { city: "Islamabad" }) => ({
    data: { admin_approved_at: "2026-12-10T08:00:00Z", section1: { team_lead: { fullName: "Ali Raza" } }, section2, opportunity, section6: { resources: [] } },
});

test("community supported: Section 2's affected group, else beneficiary + city (both walls use the same rule)", () => {
    const cases = [
        [body({ affected_group: "Low-income households in G-9/2, Islamabad", primary_beneficiary: "Low-Income Households" }), "Low-income households in G-9/2, Islamabad"],
        [body({ primary_beneficiary: "Low-Income Households" }), "Low-Income Households, Islamabad"],
        [body({}, {}), ""],
        [body(undefined, null), ""],
    ];
    for (const [b, want] of cases) {
        assert.equal(u.uniReportDetail(b).community, want);
        assert.equal(c.reportCommunitySupported(b.data), want);
    }
    assert.equal(c.reportCommunitySupported(null), "");
});

test("card rows: university and community only when recorded; project, date and reference always", () => {
    const day = (iso) => `day(${iso})`;
    const full = { contributor: "X", amount: "PKR 1", description: "d", typeLine: "", project: "P", university: "U", community: "C", date: "2026-12-10", reference: "R" };
    assert.deepEqual(c.resourceCardRows(full, day), [
        ["Project", "P"],
        ["University", "U"],
        ["Community supported", "C"],
        ["Contribution date", "day(2026-12-10)"],
        ["Reference ID", "R"],
    ]);
    assert.deepEqual(
        c.resourceCardRows({ ...full, project: "", university: "", community: "", reference: "" }, day).map(([k]) => k),
        ["Project", "Contribution date", "Reference ID"],
    );
});

test("university / NGO wall: card data from a resource record", () => {
    for (const viewer of ["university", "ngo"]) {
        const sci = u.uniSciRecord(CARD, null, viewer);
        const [r] = u.uniResourceRecords(
            sci,
            [{ sources: ["Corporate / CSR"], contributor_org: "Margalla Water Trust", type: "Cash / Funding", unit: "PKR", amount: "15000", purpose: "Filters" }],
            { university: "x", teamNames: [], viewer, community: "Low-income households in G-9/2" },
        );
        assert.deepEqual(u.uniResourceCardData(r, viewer), {
            contributor: "Margalla Water Trust",
            amount: "PKR 15,000",
            description: "Filters",
            typeLine: "Cash / Funding · Corporate / CSR",
            project: "Clean Water Awareness Drive",
            university: "COMSATS University Islamabad",
            community: "Low-income households in G-9/2",
            date: r.date,
            reference: "CIEL-CUI-2026-0001-R1",
        });
    }
    const [kind] = u.uniResourceRecords(
        u.uniSciRecord(CARD, null),
        [{ sources: ["University / Institution"], type: "Venue / Space / Facilities", unit: "Lab session", amount: "1", contributor_value_pkr: "6000" }],
        { university: "COMSATS University Islamabad", teamNames: [] },
    );
    const card = u.uniResourceCardData(kind);
    assert.equal(card.description, "Venue / Space / Facilities");
    assert.equal(card.typeLine, "In-kind · University / Institution · est. PKR 6,000");
    assert.equal(u.uniResourceCardData(u.uniSciRecord(CARD, null)), null, "SCI records have no resource card");
    const ack = u.uniContributionRecord({ id: "a1", amount: "1", card: { id: "c9", university: "NUST" } }, "Green Pakistan Foundation", "ngo");
    assert.equal(u.uniResourceCardData(ack, "ngo").university, "NUST");
    assert.equal(u.uniResourceCardData(ack, "ngo").community, "");
});

test("student wall: card data for a team resource and for a personal contribution", () => {
    const sci = s.sciImpactRecord({ id: "rep-7", public_id: "CIEL-CUI-2026-0004", project_title: "Flood Relief Ration Packing", admin_approved_at: "2026-12-12T00:00:00Z" }, {});
    const [team] = s.teamResourceRecords({
        sci,
        teamNames: ["Ali Raza", "Sara Khan"],
        university: "COMSATS University Islamabad",
        community: "Flood-affected families, Nowshera",
        resources: [{ type: "Cash / Funding", amount: "3000", unit: "PKR", sources: ["Student Team"], purpose: "Ration bags" }],
    });
    assert.deepEqual(s.studentResourceCardData(team), {
        contributor: "Ali Raza, Sara Khan",
        amount: "PKR 3,000",
        description: "Ration bags",
        typeLine: "Cash / Funding · Student Team",
        project: "Flood Relief Ration Packing",
        university: "COMSATS University Islamabad",
        community: "Flood-affected families, Nowshera",
        date: "2026-12-12",
        reference: "CIEL-CUI-2026-0004-R1",
    });
    const [noNames] = s.teamResourceRecords({ sci, teamNames: [], resources: [{ type: "Books / Materials", amount: "25", unit: "Books", sources: ["Student Team"] }] });
    const d = s.studentResourceCardData(noNames);
    assert.equal(d.contributor, "Student team");
    assert.equal(d.university, "");
    assert.equal(d.community, "");

    const gift = s.resourceImpactRecord({
        id: "ack-1",
        contributor_name: "Ali Raza",
        project_title: "Hope School Library",
        resource_type: "Books / Materials",
        amount: "25",
        unit: "Books",
        value_pkr: "5000",
        sources: ["Individual Donor"],
        certificate_code: "CIEL-RC-0001",
        verified_at: "2026-12-11T10:00:00Z",
        card: { university: "NUST" },
    });
    assert.deepEqual(s.studentResourceCardData(gift), {
        contributor: "Ali Raza",
        amount: "25 Books",
        description: "Books / Materials",
        typeLine: "In-kind · Individual Donor · est. PKR 5,000",
        project: "Hope School Library",
        university: "NUST",
        community: "",
        date: "2026-12-11",
        reference: "CIEL-RC-0001",
    });
    assert.equal(s.studentResourceCardData(sci), null);
});

test("the card: design text, no 'View My Resources' button and no login line", () => {
    const card = read("src/components/ciel/community-service/ResourceImpactCard.tsx");
    for (const needle of [
        "Resource Impact Card",
        "RECOGNISING YOUR CONTRIBUTION",
        "RESOURCE CONTRIBUTED",
        "resourceCardRows(data, fmtDay)",
        "✓ Verified contribution",
        "Youth Empowered Community Impact",
        "#082851",
        "#E66B16",
        "Show linked package",
    ]) {
        assert.ok(card.includes(needle), needle);
    }
    assert.doesNotMatch(card, /View My Resources/);
    assert.doesNotMatch(card, /Log in using your contributor email/);
    assert.doesNotMatch(card, /CommunityFlashCard/, "no project flashcard beside the resource card");
    assert.doesNotMatch(card, /Evidence/);
    assert.doesNotMatch(card, /Acknowledgement|certificateUrl/, "no acknowledgement button in the modal");
});

test("every wall opens the resource card alone; resource cards carry only View contribution", () => {
    const wall = read("src/components/ciel/community-service/UniversityImpactWall.tsx");
    assert.match(wall, /<ResourceCardModal\s+title=\{openRec\.title\}\s+data=\{openResourceCard\}/);
    assert.match(wall, /uniResourceCardData\(openRec, wallViewer\)/);
    assert.match(wall, /View contribution →\s+<\/button>\s+\),\s+secondary: null,/);
    assert.doesNotMatch(wall, /openRecord\(r, "evidence"\)/);
    assert.doesNotMatch(wall, /ackCardById|flashCard=/);
    const parts = read("src/components/ciel/community-service/UniversityImpactWallParts.tsx");
    assert.doesNotMatch(parts, /UniResourceModal|ResourceImpactCard/);

    const student = read("src/app/dashboard/student/paths/community-service/CommunityImpactWall.tsx");
    assert.match(student, /<ResourceCardModal\s+title=\{resourceOpen\.title\}\s+data=\{resourceOpenCard\}/);
    assert.match(student, /community: reportCommunitySupported\(data\)/);
    assert.match(student, /university: rowById\.get\(id\)\?\.university, community: p\.community/);
    assert.doesNotMatch(student, /ContributionDetailModal|TeamResourceModal/);
    // Student resource cards: only "View contribution" (no "Show project" / "Acknowledgement" button).
    assert.match(student, /setResourceOpen\(r\);\s+\}\}\s+>\s+View contribution →\s+<\/button>\s+\),\s+secondary: null,/);
    assert.doesNotMatch(student, />\s+Show project\s+</);
    assert.doesNotMatch(student, /Acknowledgement is not available yet/);
    const studentParts = read("src/components/ciel/community-service/StudentImpactWallParts.tsx");
    assert.doesNotMatch(studentParts, /export function (ContributionDetailModal|TeamResourceModal)/);
});
