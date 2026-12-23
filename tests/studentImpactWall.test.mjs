// Student · Community Service · My Impact Wall: SCI / QCI / Resource records from the real API
// shapes, tabs, filters, sort, analytics, CSV and "new since last visit".
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const w = await import(path.join(root, "src/utils/studentImpactWall.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const ME = "user-1";
const sciRow = (over = {}) => ({
    id: "rep-1",
    public_id: "CIEL-CS-0007",
    project_id: "proj-1",
    student_id: ME,
    project_title: "Clean Water Awareness Drive",
    organization_name: "Green Pakistan Foundation",
    university: "COMSATS University Islamabad",
    admin_approved_at: "2026-12-10T11:38:45.373Z",
    created_at: "2026-12-01T10:00:00.000Z",
    hours: 48,
    sdgs: [],
    sdg_goals: [6, 3],
    awardBadges: [
        { kind: "uni", rank: 4, of: 20 },
        { kind: "ciel", rank: 35, of: 400 },
    ],
    ...over,
});
const qciLog = (over = {}) => ({
    id: "log-1",
    publicId: "CIEL-CUI-2026-0019",
    title: "Tree Plantation at F-9 Park",
    mode: "team",
    isLead: false,
    host: "Green Pakistan Foundation",
    partners: ["Margalla Youth Forum"],
    university: "COMSATS University Islamabad",
    activityType: "Tree plantation drive",
    activityTypeOther: null,
    sdg: 13,
    secondarySdgs: [15],
    activityDate: "2026-11-22",
    reviewedAt: "2026-11-27T10:00:00.000Z",
    updatedAt: "2026-11-27T10:00:00.000Z",
    viewerParticipantId: "p-2",
    participants: [
        { id: "p-1", minutes: 300, present: true },
        { id: "p-2", minutes: 225, present: true },
    ],
    ...over,
});
const contribution = (over = {}) => ({
    id: "ack-1",
    project_title: "Literacy Kits for Katchi Abadi Schools",
    resource_type: "Cash / Funding",
    amount: "5000",
    unit: "PKR",
    purpose: "Classroom improvement fund",
    sdg: 4,
    partner_name: "Hope School",
    verified_at: "2026-12-08T09:00:00.000Z",
    acknowledged_at: "2026-12-08T09:05:00.000Z",
    certificate_code: "CIEL-CONTRIB-AB12-CD34-EF56",
    certificate_url: "https://cielpk.com/verify/contribution/tok",
    ...over,
});

test("SCI record: lead vs teammate, verified date, SDGs from the report + opportunity, university rank", () => {
    const r = w.sciImpactRecord(sciRow(), { viewerId: ME, cii: 72.5, recognition: "Developing Impact Contributor" });
    assert.equal(r.key, "sci:rep-1");
    assert.equal(r.code, "CIEL-CS-0007");
    assert.equal(r.role, "Team lead");
    assert.equal(r.date, "2026-12-10");
    assert.deepEqual(r.sdgs, [6, 3]);
    assert.equal(r.hours, 48);
    assert.equal(r.cii, 72.5);
    assert.equal(r.rank, 4);
    assert.equal(r.nationalRank, 35);
    assert.equal(r.category, "Ranked");
    const mate = w.sciImpactRecord(sciRow({ student_id: "lead-9", awardBadges: [], organization_name: "N/A", admin_approved_at: null }), { viewerId: ME });
    assert.equal(mate.role, "Team member");
    assert.equal(mate.rank, null);
    assert.equal(mate.category, "Unranked");
    assert.equal(mate.org, "COMSATS University Islamabad", "N/A partner falls back to the university");
    assert.equal(mate.date, "2026-12-01", "no approval date: the report's date");
    // Older API: no sdg_goals, SDGs only in section3.
    const old = w.sciImpactRecord(sciRow({ sdg_goals: undefined, section3: { sdgs: [{ goalNumber: 4 }, "SDG 5"] } }), { viewerId: ME });
    assert.deepEqual(old.sdgs, [4, 5]);
});

test("QCI record: the viewer's own minutes, CIEL PK approval date, activity type; never ranked", () => {
    const r = w.qciImpactRecord(qciLog());
    assert.equal(r.key, "qci:log-1");
    assert.equal(r.hours, 3.8, "225 minutes, the viewer's row, not the lead's 300");
    assert.equal(r.role, "Team member");
    assert.equal(r.date, "2026-11-27");
    assert.deepEqual(r.sdgs, [13, 15]);
    assert.equal(r.category, "Tree plantation drive");
    assert.equal(r.rank, null);
    assert.equal(w.qciImpactRecord(qciLog({ mode: "solo", isLead: true })).role, "Individual");
    assert.equal(w.qciImpactRecord(qciLog({ isLead: true })).role, "Team lead");
    const other = w.qciImpactRecord(qciLog({ activityType: "Other service activity", activityTypeOther: "Blood donation camp", host: null, partners: [] }));
    assert.equal(other.category, "Blood donation camp");
    assert.equal(other.org, "COMSATS University Islamabad");
});

test("Resource record: cash in PKR counts its amount; in-kind only a known estimate", () => {
    const cash = w.resourceImpactRecord(contribution());
    assert.equal(cash.key, "resources:ack-1");
    assert.equal(cash.category, "Cash");
    assert.equal(cash.resource.valuePkr, 5000);
    assert.equal(cash.title, "Classroom improvement fund");
    assert.equal(cash.org, "Hope School");
    assert.equal(cash.date, "2026-12-08");
    assert.equal(w.resourceAmountText(cash.resource), "PKR 5,000");
    const books = w.resourceImpactRecord(contribution({ id: "ack-2", resource_type: "Educational / Learning Materials", amount: "25", unit: "Books / Materials", value_pkr: 7500 }));
    assert.equal(books.category, "In-kind");
    assert.equal(books.resource.valuePkr, 7500);
    assert.equal(w.resourceAmountText(books.resource), "25 Books / Materials");
    const unvalued = w.resourceImpactRecord(contribution({ id: "ack-3", resource_type: "Clothing", amount: "12", unit: "Items" }));
    assert.equal(unvalued.resource.valuePkr, null, "older rows carry no value_pkr: not assessed, never guessed");
    const usd = w.resourceImpactRecord(contribution({ id: "ack-4", unit: "USD", amount: "50" }));
    assert.equal(usd.category, "Cash");
    assert.equal(usd.resource.valuePkr, null, "other currencies are not added to PKR totals");
});

const records = () => [
    w.sciImpactRecord(sciRow(), { viewerId: ME, cii: 80 }),
    w.sciImpactRecord(sciRow({ id: "rep-2", public_id: "CIEL-CS-0009", project_title: "Senior Citizens Help Desk", admin_approved_at: "2025-05-02T00:00:00Z", awardBadges: [], sdg_goals: [4], hours: 32 }), { viewerId: ME, cii: 60 }),
    w.qciImpactRecord(qciLog()),
    w.qciImpactRecord(qciLog({ id: "log-2", publicId: "CIEL-CUI-2026-0023", title: "Road Safety Awareness", activityType: "Awareness campaign", sdg: 3, secondarySdgs: [], reviewedAt: "2026-05-19T10:00:00Z", mode: "solo", isLead: true, viewerParticipantId: "p-1" })),
    w.resourceImpactRecord(contribution()),
    w.resourceImpactRecord(contribution({ id: "ack-2", resource_type: "Books", amount: "25", unit: "Books / Materials", value_pkr: 7500, purpose: "Learning resources", partner_name: "Read Pakistan" })),
];

test("tabs, counts and filters: search words, year, category per tab, date range, organisation, SDG, role", () => {
    const all = records();
    assert.deepEqual(w.impactTabCounts(all), { overview: 6, sci: 2, qci: 2, resources: 2 });
    const ids = (tab, f) => w.filterImpactRecords(all, tab, { ...w.EMPTY_IMPACT_FILTERS, ...f }).map((r) => r.key);
    assert.deepEqual(ids("sci", {}), ["sci:rep-1", "sci:rep-2"]);
    assert.deepEqual(ids("overview", { q: "cs-0009" }), ["sci:rep-2"], "search covers the record ID");
    assert.deepEqual(ids("overview", { q: "green tree" }), ["qci:log-1"], "every word must match");
    assert.deepEqual(ids("overview", { year: "2025" }), ["sci:rep-2"]);
    assert.deepEqual(ids("overview", { category: "QCI" }), ["qci:log-1", "qci:log-2"]);
    assert.deepEqual(ids("sci", { category: "Ranked" }), ["sci:rep-1"]);
    assert.deepEqual(ids("qci", { category: "Awareness campaign" }), ["qci:log-2"]);
    assert.deepEqual(ids("resources", { category: "In-kind" }), ["resources:ack-2"]);
    assert.deepEqual(ids("overview", { from: "2026-11-01", to: "2026-11-30" }), ["qci:log-1"]);
    assert.deepEqual(ids("overview", { org: "Hope School" }), ["resources:ack-1"]);
    assert.deepEqual(ids("overview", { sdg: "3" }), ["sci:rep-1", "qci:log-2"]);
    assert.deepEqual(ids("overview", { role: "Individual" }), ["qci:log-2"]);
    assert.deepEqual(w.impactCategoryOptions(all, "qci"), ["Awareness campaign", "Tree plantation drive"]);
    assert.deepEqual(w.impactYears(all), ["2026", "2025"]);
    const opts = w.impactAdvancedOptions(all, "resources");
    assert.deepEqual(opts.orgs, ["Hope School", "Read Pakistan"]);
    assert.deepEqual(opts.roles, ["Resource contributor"]);
    assert.equal(w.activeAdvancedCount({ ...w.EMPTY_IMPACT_FILTERS, q: "x", from: "2026-01-01", sdg: "4" }), 2, "search is not an advanced filter");
});

test("sort: recent, oldest, title, and university rank with unranked last", () => {
    const all = records();
    const keys = (list) => list.map((r) => r.key);
    assert.equal(keys(w.sortImpactRecords(all, "recent"))[0], "sci:rep-1");
    assert.equal(keys(w.sortImpactRecords(all, "old"))[0], "sci:rep-2");
    assert.equal(w.sortImpactRecords(all, "title")[0].title, "Classroom improvement fund");
    const sci = all.filter((r) => r.kind === "sci");
    assert.deepEqual(keys(w.sortImpactRecords(sci.slice().reverse(), "rank")), ["sci:rep-1", "sci:rep-2"]);
});

test("analytics per tab follow the filtered records", () => {
    const all = records();
    const value = (tab, label, list = all.filter((r) => w.inImpactTab(r, tab))) => w.impactWallMetrics(list, tab).find((m) => m.label === label)?.value;
    assert.equal(value("overview", "SCI projects"), "2");
    assert.equal(value("overview", "Verified hours"), "88.8h", "48 + 32 SCI + 3.8 + 5 QCI");
    assert.match(w.impactWallMetrics(all, "overview")[3].note, /Cash PKR 5,000 · In-kind PKR 7,500/);
    assert.equal(value("sci", "Average CII"), "70.0");
    assert.equal(value("sci", "Ranked packages"), "1");
    assert.equal(value("qci", "SDGs addressed"), "3");
    assert.equal(value("resources", "Cash contributed"), "PKR 5,000");
    assert.equal(value("resources", "In-kind value"), "PKR 7,500");
    assert.equal(value("sci", "Published projects", all.filter((r) => r.kind === "sci" && r.date.startsWith("2025"))), "1");
});

test("CSV: header, one row per visible record, quotes and formula-safe cells", () => {
    const csv = w.impactWallCsv([...records(), w.resourceImpactRecord(contribution({ id: "ack-9", purpose: '=HYPERLINK("x")' }))]);
    const lines = csv.split("\n");
    assert.equal(lines.length, 8);
    assert.match(lines[0], /^"Record ID","Type","Title"/);
    assert.match(lines[1], /^"CIEL-CS-0007","SCI","Clean Water Awareness Drive"/);
    assert.match(lines[7], /"'=HYPERLINK\(""x""\)"/);
});

test("team resources: the report's own Section 5 entries, credited to the whole team and linked to the SCI project", () => {
    const sci = w.sciImpactRecord(sciRow({ id: "rep-7", public_id: "CIEL-CS-0042", project_title: "Bright Spaces: SOS Classroom Transformation Drive", organization_name: "SOS Village", sdg_goals: [4] }), { viewerId: "member-2" });
    const names = w.reportTeamNames({
        participation_type: "team",
        team_lead: { fullName: "FATIMA KHALID" },
        team_members: [{ fullName: "zubair ali" }, { name: "" }],
    });
    assert.deepEqual(names, ["FATIMA KHALID", "zubair ali"]);
    assert.deepEqual(w.reportTeamNames({ participation_type: "individual", team_lead: { name: "Solo" }, team_members: [{ name: "x" }] }), ["Solo"]);
    const records = w.teamResourceRecords({
        sci,
        teamNames: names,
        resources: [
            { type: "Cash / Funding", amount: "10000", unit: "PKR", sources: ["Student Team"], contributed_by: "team", purpose: "funds for stationanry" },
            { type: "Materials / Consumables", amount: "20", unit: "Items", sources: ["Self-funded"], purpose: "Paint and brushes" },
            { type: "Cash / Funding", amount: "3000", unit: "PKR", sources: ["Corporate / CSR"], contributor_email: "csr@co.pk" },
            { type: "Educational / Learning Materials", amount: "50", unit: "Books / Materials", sources: ["Student Team", "Individual Donor"], student_team_share: "20" },
            { type: "Venue / Space / Land", amount: "1", unit: "Rooms / Classrooms", sources: ["Student Team", "NGO"], contributed_by: "both" },
        ],
    });
    assert.deepEqual(records.map((r) => r.key), ["resources:team:rep-7:0", "resources:team:rep-7:1", "resources:team:rep-7:3", "resources:team:rep-7:4"], "outside-only entry 2 is left out");
    const [cash, paint, mixed, joint] = records;
    assert.equal(cash.role, "Student team");
    assert.equal(cash.title, "funds for stationanry");
    assert.equal(cash.code, "CIEL-CS-0042-R1");
    assert.equal(cash.date, sci.date);
    assert.deepEqual(cash.sdgs, [4]);
    assert.equal(cash.resource.by, "team");
    assert.equal(cash.resource.valuePkr, 10000);
    assert.deepEqual(cash.resource.creditedTo, ["FATIMA KHALID", "zubair ali"]);
    assert.equal(cash.resource.linkedKey, "sci:rep-7");
    assert.equal(cash.resource.project, "Bright Spaces: SOS Classroom Transformation Drive");
    assert.equal(paint.category, "In-kind");
    assert.equal(paint.title, "Paint and brushes");
    assert.equal(mixed.resource.amount, "20", "a joint entry credits the team's share only");
    assert.equal(mixed.resource.joint, false);
    assert.equal(joint.resource.joint, true, "no team share recorded: shown as a joint gift");
    assert.equal(joint.title, "Venue / Space / Land for Bright Spaces: SOS Classroom Transformation Drive");
    assert.equal(w.resourceContributedBy({ sources: ["Student Team"], contributed_by: "outside" }), "team", "a stale answer follows the sources");
    assert.deepEqual(w.teamResourceRecords({ sci, teamNames: [], resources: null }), []);
});

test("an outside contribution links to its SCI card when that project is on this wall, else to the verified report", () => {
    const onWall = w.resourceImpactRecord(contribution({ opportunity_id: "opp-9", report_verify_url: "https://cielpk.com/impact/verify/x" }), new Map([["opp-9", "sci:rep-9"]]));
    assert.equal(onWall.resource.linkedKey, "sci:rep-9");
    const elsewhere = w.resourceImpactRecord(contribution({ opportunity_id: "opp-1", report_verify_url: "https://cielpk.com/impact/verify/x" }), new Map());
    assert.equal(elsewhere.resource.linkedKey, null);
    assert.equal(elsewhere.resource.projectUrl, "https://cielpk.com/impact/verify/x");
    assert.equal(elsewhere.resource.by, "outside");
});

test("NEW markers: nothing on the first visit; afterwards only records not seen before", () => {
    const all = records();
    assert.deepEqual(w.unseenImpactKeys(all, null), []);
    assert.deepEqual(w.unseenImpactKeys(all, all.slice(1).map((r) => r.key)), ["sci:rep-1"]);
    // Team resources are new only with their project.
    const sci = all[0];
    const team = w.teamResourceRecords({ sci, teamNames: [], resources: [{ type: "Cash / Funding", amount: "100", unit: "PKR", sources: ["Student Team"] }] });
    assert.deepEqual(w.unseenImpactKeys([sci, ...team], [sci.key]), [], "project already seen");
    assert.deepEqual(w.unseenImpactKeys([sci, ...team], ["other"]), [sci.key, team[0].key], "project new: so is its resource");
});

test("wall page wiring: four tabs, filters dialog, notifications, pending contributions, QCI certificate view", () => {
    const wall = read("src/app/dashboard/student/paths/community-service/CommunityImpactWall.tsx");
    assert.match(wall, /<ImpactTabs tab=\{tab\}/);
    assert.match(wall, /<ImpactFiltersModal/);
    assert.match(wall, /<ImpactNotificationsModal/);
    assert.match(wall, /<PendingContributionsModal pending=\{pending\}/);
    assert.match(wall, /<QuickImpactViewer log=\{qciOpen\.log\} initialView=\{qciOpen\.view\}/);
    assert.match(wall, /authenticatedFetch\(MY_CONTRIBUTIONS_API/);
    assert.match(wall, /teamResourceRecords\(\{ sci: project, resources: p\.resources, teamNames: p\.teamNames, university: rowById\.get\(id\)\?\.university, community: p\.community \}\)/);
    assert.match(wall, /<ResourceCardModal/);
    assert.doesNotMatch(wall, /QuickImpactWallSection/, "QCI now lives in its own tab");
});
