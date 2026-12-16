// CIEL PK admin list screens: Quick Community Impact (server-side filters), Community Service hub
// (opportunities, reports for review, approved impact) and Coursework — fields, panel and wiring.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lf = await import(path.join(root, "src/utils/listFilters.ts"));
const ff = await import(path.join(root, "src/utils/facultyListFields.ts"));
const af = await import(path.join(root, "src/utils/adminListFields.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");
const ids = (rows, fields, values) => lf.applyListFilters(rows, fields, { ...lf.emptyListFilterValues(fields), ...values }).map((r) => r.id);
const field = (fields, id) => fields.find((f) => f.id === id);

test("QCI admin: drop-downs come from the API facets (with counts) and map onto the query", () => {
    const fields = af.adminQciFields({
        universities: [{ value: "E2E University", count: 3 }],
        departments: [{ value: "Computer Science", count: 2 }],
        activityTypes: [{ value: "Pinktober event", count: 1 }],
        faculty: [{ value: "dr@uni.edu.pk", label: "Dr Reviewer", count: 4 }],
    });
    assert.deepEqual(lf.listFilterOptions([], field(fields, "universityName")), [{ id: "E2E University", label: "E2E University (3)" }]);
    assert.deepEqual(lf.listFilterOptions([], field(fields, "facultyEmail")), [{ id: "dr@uni.edu.pk", label: "Dr Reviewer · dr@uni.edu.pk (4)" }]);
    // Older API (no facets): no choices, so the panel hides those drop-downs.
    assert.deepEqual(lf.listFilterOptions([], field(af.adminQciFields(undefined), "department")), []);

    const values = { ...lf.emptyListFilterValues(fields), search: " ali ", department: "Computer Science", dateFrom: "2026-12-01", dateTo: "2026-12-10" };
    assert.deepEqual(af.adminQciQuery(values), {
        search: "ali",
        universityName: "",
        department: "Computer Science",
        activityType: "",
        facultyEmail: "",
        from: "2026-12-01",
        to: "2026-12-10",
    });
    // A From after To sends no dates (the panel shows the error instead).
    const bad = af.adminQciQuery({ ...values, dateFrom: "2026-12-20" });
    assert.equal(bad.from, "");
    assert.equal(bad.to, "");
    // Chips use the plain label (no count).
    const chips = lf.listFilterChips(fields, { ...values, facultyEmail: "dr@uni.edu.pk" });
    assert.ok(chips.some((c) => c.label === "Faculty: Dr Reviewer · dr@uni.edu.pk"));
});

test("Community Service admin: reports for review, approved impact and CIEL PK opportunities", () => {
    const reports = [
        { id: "r1", student_name: "Ali Khan", project_title: "Clean Water", organization_name: "WaterAid", university: "LUMS", faculty_name: "Dr Sana", participation_type: "team", cii_level_name: "Strong", report_submitted_at: "2026-12-02T10:00:00Z" },
        { id: "r2", student_name: "Sara Ahmed", project_title: "Literacy", organization_name: "TCF", university: "NUST", faculty_name: "Dr Omar", participation_type: "individual", report_submitted_at: "2026-11-20" },
    ];
    const rf = af.adminCsReportFields();
    assert.deepEqual(ids(reports, rf, { search: "sana water" }), ["r1"]);
    assert.deepEqual(ids(reports, rf, { university: "NUST" }), ["r2"]);
    assert.deepEqual(ids(reports, rf, { type: "Team" }), ["r1"]);
    assert.deepEqual(ids(reports, rf, { level: "Strong" }), ["r1"]);
    assert.deepEqual(ids(reports, rf, { submittedFrom: "2026-12-01" }), ["r1"]);
    // No report carries a department here, and the panel hides empty drop-downs.
    assert.deepEqual(lf.listFilterOptions(reports, field(rf, "faculty")).map((o) => o.label), ["Dr Omar (1)", "Dr Sana (1)"]);

    const cards = [
        { id: "c1", project_title: "Clean Water", student_name: "Ali", faculty_name: "Dr Sana", organization_name: "WaterAid", university: "LUMS", department: "CS", level: "Strong", sdg: "6", sdg_goals: [6, 3], semester: "Fall", year: "2026" },
        { id: "c2", project_title: "Literacy", student_name: "Sara", faculty_name: "Dr Omar", organization_name: "TCF", university: "NUST", department: "EE", level: "Distinguished", sdg: "4", semester: "Spring", year: "2025" },
    ];
    const cf = af.impactCardFields();
    assert.deepEqual(ids(cards, cf, { sdg: ["SDG 3"] }), ["c1"]);
    assert.deepEqual(ids(cards, cf, { level: "Distinguished", year: "2025" }), ["c2"]);
    assert.deepEqual(ids(cards, cf, { search: "omar" }), ["c2"]);

    const opps = [
        { id: "o1", title: "Tree drive", workflow_stage: "pending_partner", partner_name: "WWF", mode: "onsite", location: { city: "Lahore" }, created_at: "2026-12-05" },
        { id: "o2", title: "Food bank", status: "published", organization_name: "Rizq", mode: "remote", created_at: "2026-10-01" },
    ];
    const of = af.adminOpportunityFields();
    assert.deepEqual(ids(opps, of, { stage: "Pending Partner" }), ["o1"]);
    assert.deepEqual(ids(opps, of, { partner: "Rizq" }), ["o2"]);
    assert.deepEqual(ids(opps, of, { city: "Lahore" }), ["o1"]);
    assert.deepEqual(ids(opps, of, { createdTo: "2026-11-01" }), ["o2"]);
});

test("Coursework admin: the faculty coursework fields plus university and faculty", () => {
    const rows = [
        { id: "w1", projectTitle: "Solar audit", course: "ENG-101", sdgs: [7], updatedAt: "2026-12-03", student: { name: "Ali", institution: "LUMS", department: "EE" }, studentInfo: { teacherName: "Dr Sana", programme: "BSc EE", semester: "5" } },
        { id: "w2", projectTitle: "Market study", course: "MKT-201", sdgs: [8], updatedAt: "2026-10-03", student: { name: "Sara" }, studentInfo: { universityName: "NUST", teacherEmail: "omar@nust.edu.pk", programme: "BBA" } },
    ];
    const fields = af.adminCourseworkFields(ff.courseworkFields());
    assert.deepEqual(fields.map((f) => f.id), ["search", "university", "faculty", "course", "programme", "semester", "department", "sdg", "updated"]);
    assert.deepEqual(ids(rows, fields, { university: "NUST" }), ["w2"]);
    assert.deepEqual(ids(rows, fields, { faculty: "Dr Sana" }), ["w1"]);
    assert.deepEqual(ids(rows, fields, { search: "omar@nust" }), ["w2"]);
    assert.deepEqual(ids(rows, fields, { search: "solar lums" }), ["w1"]);
    assert.deepEqual(ids(rows, fields, { sdg: ["SDG 8"], updatedTo: "2026-11-01" }), ["w2"]);
});

test("panel: empty drop-downs stay hidden; a server list can give its own total", () => {
    const src = read("src/components/ciel/ListFilterPanel.tsx");
    assert.match(src, /total: totalOverride/);
    assert.match(src, /const total = totalOverride \?\? rows\.length/);
    assert.match(src, /stays hidden/);
});

test("wiring: every admin list screen renders its filter panel", () => {
    const qci = read("src/app/dashboard/admin/quick-work/page.tsx");
    assert.match(qci, /testId="admin-qci-filters"/);
    assert.match(qci, /adminQciQuery\(panel\)/);
    assert.doesNotMatch(qci, /onSubmit=\{applyText\}/);

    const cs = read("src/app/dashboard/admin/community-service/page.tsx");
    for (const id of ["admin-create-filters", "admin-approval-opp-filters", "admin-cs-report-filters", "admin-approved-impact-filters"]) {
        assert.match(cs, new RegExp(`testId="${id}"`), id);
    }
    assert.match(cs, /shownDeckCards\.map/);
    assert.match(cs, /n: pendingReportTotal/);

    const cw = read("src/app/dashboard/admin/path-submissions/page.tsx");
    for (const id of ["command", "hec", "progress", "review", "wall", "submissions"]) {
        assert.match(cw, new RegExp(`"admin-coursework-${id}-filters"`), id);
    }
    assert.match(cw, /shownCourse\.map/);
});
