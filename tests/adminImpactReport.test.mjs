// Admin Impact summary → Download PDF: the official report's tables come from the live summary.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    activitiesForReport,
    facultiesForReport,
    inKindByCategory,
    programmesLine,
    isCountUnit,
    isPkrUnit,
    reportDate,
    reportFileName,
} from "../src/app/dashboard/admin/impact-summary/reportModel.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reportSrc = readFileSync(path.join(root, "src/app/dashboard/admin/impact-summary/report/page.tsx"), "utf8");
const pageSrc = readFileSync(path.join(root, "src/app/dashboard/admin/impact-summary/page.tsx"), "utf8");

const row = (type, quantity, unit, projects, entries, items = []) => ({ type, quantity, unit, projects, entries, items });
const INKIND = "In-kind Materials (Food / Books / Supplies / Kits)";
const HR = "Human Resources (Trainers / Experts / Volunteers)";
const OTHER = "Other (Specify)";
// The 28 non-cash lines the live admin summary showed on 7 December 2026 (51 entries).
const live = [
    row(INKIND, 131493, "PKR", 6, 10, ["Refreshments, including candies and sweets, were distributed."]),
    row(INKIND, 5189, "Units", 4, 6, ["Used to purchase 50+ sealed juice packs."]),
    row(OTHER, 564, "Hours", 2, 3, ["Student Technical Labor & Expertise"]),
    row(HR, 10080, "Hours", 2, 2),
    row(INKIND, 95, "Kits", 2, 2),
    row(INKIND, 100, "", 2, 2),
    row("Infrastructure Access (Venue / Lab / Clinic / Classroom)", 4, "Other (Specify)", 2, 2, ["Three venues were used across the project."]),
    row(OTHER, 220, "Number (#)", 2, 2),
    row(OTHER, 120, "Units", 2, 2),
    row(OTHER, 71, "Other (Specify)", 2, 2),
    row("Digital Platform / Software Access", 1, "Other (Specify)", 1, 1),
    row("Educational / Learning Materials", 150, "Items", 1, 1),
    row("Educational / Learning Materials", 1000, "PKR", 1, 1),
    row("Equipment / Tools (Medical, Digital, Technical)", 6, "Devices", 1, 1),
    row("Equipment / Tools (Medical, Digital, Technical)", 4, "", 1, 1),
    row("Equipment / Tools (Medical, Digital, Technical)", 1, "Number (#)", 1, 1),
    row("Equipment / Tools (Medical, Digital, Technical)", 3, "Other (Specify)", 1, 1),
    row("Equipment / Tools / Machinery", 5000, "PKR", 1, 1),
    row("Food / Water / Nutrition Supplies", 5000, "PKR", 1, 1),
    row(HR, 2, "Number (#)", 1, 1),
    row(HR, 14000, "PKR", 1, 1),
    row(INKIND, 80, "Hours", 1, 1),
    row("Infrastructure Access (Venue / Lab / Clinic / Classroom)", 2, "Units", 1, 1),
    row("Medical / Health Supplies", 1200, "PKR", 1, 1),
    row(OTHER, 4, "Sessions", 1, 1),
    row(OTHER, 8100, "Kg", 1, 1),
    row("Transport Support", 2299, "PKR", 1, 1),
    row("Venue / Space / Land", 12, "Sessions", 1, 1),
];

test("non-cash resources: one line per category, totals match the live summary", () => {
    const r = inKindByCategory(live);
    assert.equal(r.totalEntries, 51);
    assert.equal(r.totalValuePkr, 131493 + 1000 + 5000 + 5000 + 14000 + 1200 + 2299);
    assert.equal(r.hasCountOnly, true);
    const byName = Object.fromEntries(r.categories.map((c) => [c.category, c]));
    assert.deepEqual(byName[INKIND].parts, ["PKR 131,493 value", "5,189 units", "95 kits", "80 hours", "100 items*"]);
    assert.equal(byName[INKIND].entries, 21);
    assert.deepEqual(byName[HR].parts, ["PKR 14,000 value", "10,080 hours", "2 items*"]);
    const other = byName["Other (as specified by students)"];
    assert.deepEqual(other.parts, ["8,100 kg", "564 hours", "120 units", "4 sessions", "291 items*"]);
    assert.deepEqual(other.examples, ["Student Technical Labor & Expertise"]);
    assert.equal(r.categories.at(-1).category, "Other (as specified by students)", "Other comes last");
    assert.equal(r.categories[0].category, INKIND, "largest category first");
    // Shortest notes first, without a trailing full stop (they are joined with "; ").
    assert.deepEqual(byName[INKIND].examples, ["Used to purchase 50+ sealed juice packs", "Refreshments, including candies and sweets, were distributed"]);
    assert.deepEqual(byName["Infrastructure Access (Venue / Lab / Clinic / Classroom)"].examples, ["Three venues were used across the project"]);
});

test("units: rupees are a value, blank / Other / Number are plain counts", () => {
    for (const u of ["PKR", "pkr", "Rs", "Rupees"]) assert.equal(isPkrUnit(u), true, u);
    for (const u of ["", "—", "Other (Specify)", "Number (#)", "Nos"]) assert.equal(isCountUnit(u), true, u);
    for (const u of ["Kits", "Hours", "plants"]) assert.equal(isCountUnit(u), false, u);
    assert.deepEqual(inKindByCategory([row("Venue", 0, "", 1, 1)]).categories[0].parts, ["Not quantified"]);
});

test("activities: top ten named kinds, the rest by name, uncategorised counted apart", () => {
    const rows = [
        { activity: "Awareness / Advocacy", projects: 16, hours: 1043, peopleServed: 3814 },
        { activity: "Other", projects: 10, hours: 1041, peopleServed: 502 },
        ...Array.from({ length: 11 }, (_, i) => ({ activity: `Kind ${i + 1}`, projects: 9 - Math.min(i, 8), hours: 10, peopleServed: 5 })),
        { activity: "Not specified", projects: 2, hours: 4, peopleServed: 1 },
    ];
    const a = activitiesForReport(rows);
    assert.equal(a.kinds, 12);
    assert.equal(a.top.length, 10);
    assert.equal(a.top[0].activity, "Awareness / Advocacy");
    assert.deepEqual(a.others, ["Kind 10", "Kind 11"]);
    assert.equal(a.uncategorisedProjects, 12);
});

test("faculties: programmes in one short line, unassigned hours and named faculties counted", () => {
    const rows = [
        { faculty: "Computer & Information Technology", students: 14, projects: 9, hours: 700, peopleServed: 900,
          programmes: [{ name: "Computer Science", students: 9 }, { name: "Software Engineering", students: 3 }, { name: "Artificial Intelligence", students: 1 }, { name: "Data Science", students: 1 }, { name: "Cyber Security", students: 1 }] },
        { faculty: "Other programmes", students: 1, projects: 1, hours: 10, peopleServed: 5, programmes: [{ name: "Basket weaving", students: 1 }] },
        { faculty: "Not specified", students: 4, projects: 3, hours: 90, peopleServed: 40, programmes: [] },
    ];
    assert.equal(programmesLine(rows[0].programmes), "Computer Science (9), Software Engineering (3), Artificial Intelligence (1), Data Science (1) +1 more");
    assert.equal(programmesLine(rows[0].programmes, 1), "Computer Science (9) +4 more");
    assert.equal(programmesLine([]), "");
    const f = facultiesForReport(rows);
    assert.equal(f.named, 1);
    assert.equal(f.unassignedHours, 90);
    assert.equal(f.totalHours, 800);
    assert.deepEqual(facultiesForReport(undefined), { rows: [], named: 0, unassignedHours: 0, totalHours: 0 });
});

test("report date and file name are in Pakistan time", () => {
    assert.equal(reportDate("2026-12-06T20:30:00Z"), "7 December 2026");
    assert.equal(reportFileName("2026-12-06T20:30:00Z"), "CIEL-PK-Impact-Summary-7-Dec-2026");
    assert.equal(reportDate("nope"), "");
    assert.equal(
        reportFileName("2026-12-06T20:30:00Z", "Computer & Information Technology"),
        "CIEL-PK-Impact-Summary-Computer-Information-Technology-7-Dec-2026",
    );
    assert.equal(reportFileName("2026-12-06T20:30:00Z", ""), "CIEL-PK-Impact-Summary-7-Dec-2026");
});

test("the report page loads the live admin summary and prints as A4 without the dashboard chrome", () => {
    assert.match(reportSrc, /`\/api\/v1\/admin\/impact-summary\$\{q\.toString\(\) \? `\?\$\{q\.toString\(\)\}` : ""\}`,\s*\{ cache: "no-store" \}/);
    assert.match(reportSrc, /Only CIEL PK admins can open this report\./);
    assert.match(reportSrc, /@page \{ size: A4;/);
    assert.match(reportSrc, /counter\(page\) " of " counter\(pages\)/);
    assert.match(reportSrc, /print:hidden/, "the toolbar is not printed");
    assert.match(reportSrc, /get\("print"\) !== "1"/, "auto-opens the save dialog only from Download PDF");
    assert.match(reportSrc, /document\.title = reportFileName\(/);
    assert.match(reportSrc, /src="\/iel-pk-logo\.png"/);
    assert.match(reportSrc, /Annex C · Faculty-wise contribution/);
    assert.match(reportSrc, /data-ciel-report-faculties/);
    for (const label of [
        "No. of hours",
        "No. of partner organizations",
        "People served in community",
        "Resources in cash",
        "Other kinds of resources deployed",
        "Kind of activities conducted",
    ])
        assert.ok(reportSrc.includes(`"${label}"`), label);
});

test("the Impact summary page links to the report and counts distinct organizations", () => {
    assert.match(pageSrc, /href=\{`\/dashboard\/admin\/impact-summary\/report\$\{filterQuery\(filters\)/);
    assert.match(pageSrc, /Download PDF/);
    assert.match(pageSrc, /title="By faculty"/);
    assert.match(pageSrc, /data-ciel-impact-faculties/);
    assert.match(pageSrc, /data\?\.partner_organisations\.distinct_count \?\? data\?\.partner_organisations\.count/);
});

test("faculty filter: the summary and its PDF read ?faculty= and show that faculty only", () => {
    assert.match(pageSrc, /data-ciel-impact-faculty-filter/);
    assert.match(pageSrc, /\/api\/v1\/admin\/impact-summary\$\{filterQuery\(f\)\}/);
    assert.match(pageSrc, /if \(f\.supervisor\) q\.set\("supervisor", f\.supervisor\);/);
    assert.match(pageSrc, /report\$\{filterQuery\(filters\) \? `\$\{filterQuery\(filters\)\}&print=1` : "\?print=1"\}/, "Download PDF keeps the filters");
    assert.match(pageSrc, /data-ciel-impact-supervisor-filter/);
    assert.match(pageSrc, /title="By faculty supervisor"/);
    assert.match(pageSrc, /data-ciel-impact-supervisors/);
    assert.match(pageSrc, /data-ciel-impact-faculty-banner/);
    assert.match(pageSrc, /if \(wanted !== filtersRef\.current\) return;/, "a slow answer for an older choice is dropped");
    assert.match(pageSrc, /table-fixed/, "the By faculty table keeps every column on screen");
    assert.match(reportSrc, /for \(const k of \["faculty", "supervisor"\]\)/);
    assert.match(reportSrc, /\[data\.scope\?\.faculty, data\.scope\?\.supervisor\?\.name\]\.filter\(Boolean\)\.join\(" "\)/);
    assert.match(reportSrc, /Figures are for projects supervised by \$\{supervisorName\}/);
    assert.match(reportSrc, /Annex C · Programmes in \{scoped\}/);
    assert.match(reportSrc, /verified Community Service projects/);
});
