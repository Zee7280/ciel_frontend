// Faculty list screens: shared filters (search, drop-downs, multi-selects, date ranges, chips) and
// the fields of each screen, plus the wiring on every faculty list page.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lf = await import(path.join(root, "src/utils/listFilters.ts"));
const ff = await import(path.join(root, "src/utils/facultyListFields.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");
const ids = (rows, fields, values) => lf.applyListFilters(rows, fields, { ...lf.emptyListFilterValues(fields), ...values }).map((r) => r.id);

test("toolkit: every search word must match; selects, multi-selects and date ranges combine", () => {
    const fields = [
        { kind: "search", id: "search", label: "Search", get: (r) => [r.name, r.title] },
        { kind: "select", id: "dept", label: "Department", get: (r) => r.dept },
        { kind: "select", id: "sdg", label: "SDG", multi: true, get: (r) => r.sdgs },
        { kind: "dateRange", id: "on", label: "Date", get: (r) => r.at },
    ];
    const rows = [
        { id: "a", name: "Ali Raza", title: "Canal clean-up", dept: "BBA", sdgs: ["SDG 13"], at: "2026-11-20T10:00:00Z" },
        { id: "b", name: "Sara", title: "Reading drive", dept: "CS", sdgs: ["SDG 4", "SDG 10"], at: "2026-12-05" },
        { id: "c", name: "Hamza", title: "Canal survey", dept: "BBA", sdgs: [], at: null },
    ];
    assert.deepEqual(ids(rows, fields, {}), ["a", "b", "c"]);
    assert.deepEqual(ids(rows, fields, { search: "canal" }), ["a", "c"]);
    assert.deepEqual(ids(rows, fields, { search: "ali canal" }), ["a"]);
    assert.deepEqual(ids(rows, fields, { search: "ali reading" }), []);
    assert.deepEqual(ids(rows, fields, { dept: "BBA" }), ["a", "c"]);
    assert.deepEqual(ids(rows, fields, { sdg: ["SDG 4", "SDG 13"] }), ["a", "b"]);
    assert.deepEqual(ids(rows, fields, { onFrom: "2026-12-01" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { onTo: "2026-11-30" }), ["a"]);
    assert.deepEqual(ids(rows, fields, { onFrom: "2026-11-20", onTo: "2026-11-20" }), ["a"], "the To day is included");
    // Options with counts, chips and removing a chip.
    assert.deepEqual(lf.listFilterOptions(rows, fields[1]), [
        { id: "BBA", label: "BBA (2)" },
        { id: "CS", label: "CS (1)" },
    ]);
    const values = { ...lf.emptyListFilterValues(fields), search: "canal", sdg: ["SDG 13"], onFrom: "2026-11-01" };
    const chips = lf.listFilterChips(fields, values);
    assert.deepEqual(chips.map((c) => c.label), ["Search: canal", "SDG: SDG 13", "Date from 2026-11-01"]);
    const less = lf.removeListFilterChip(values, chips[1]);
    assert.deepEqual(less.sdg, []);
    assert.equal(lf.activeListFilterCount(values), 3);
    assert.equal(lf.listDateRangeError(fields, { onFrom: "2026-12-02", onTo: "2026-12-01" }), "Date: the From date must not be after the To date.");
    assert.equal(lf.dayKey("2026-11-20T23:30:00Z"), "2026-11-20");
    assert.equal(lf.dayKey("not a date"), null);
});

test("Quick Community Impact: activity (with Other), lead, SDGs, status and activity date", () => {
    const fields = ff.qciFields();
    const log = (over) => ({
        id: over.id,
        title: "Clean-up",
        status: "submitted",
        activityType: "Environmental clean-up",
        activityTypeOther: null,
        department: "Social Work",
        activityDate: "2026-11-20",
        sdg: 13,
        secondarySdgs: [],
        partners: [],
        participants: [{ name: "Lead One", email: "lead@x.edu", isLead: true }],
        ...over,
    });
    const rows = [
        log({ id: "a" }),
        log({ id: "b", status: "approved", activityType: "Other service activity", activityTypeOther: "Workshop", sdg: 4, secondarySdgs: [10], participants: [{ name: "Sara", isLead: true }] }),
    ];
    assert.deepEqual(ids(rows, fields, { activity: "Other: Workshop" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { lead: "Sara" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { sdg: ["SDG 10"] }), ["b"]);
    assert.deepEqual(ids(rows, fields, { status: "submitted" }), ["a"]);
    assert.deepEqual(ids(rows, fields, { search: "lead@x.edu" }), ["a"]);
    assert.deepEqual(ids(rows, fields, { dateFrom: "2026-11-21" }), []);
    assert.equal(new Set(fields.map((f) => f.id)).size, fields.length, "field ids are unique (React keys)");
});

test("join applications, approvals, reports, supervision, sessions: the main filters work on real-shaped rows", () => {
    const apps = [
        { id: "1", opportunityTitle: "Reading", studentName: "Ali", studentEmail: "a@x", status: "pending_faculty", participationType: "team", teamMembers: [{ name: "Zara", email: "z@x" }], viewerSupervisorRole: "primary", createdAt: "2026-12-01" },
        { id: "2", opportunityTitle: "Canal", studentName: "Sara", studentEmail: "s@x", status: "approved", viewerSupervisorRole: "secondary", createdAt: "2026-10-01" },
    ];
    const jf = ff.joinApplicationFields();
    assert.deepEqual(ids(apps, jf, { search: "zara" }), ["1"]);
    assert.deepEqual(ids(apps, jf, { type: "team" }), ["1"]);
    assert.deepEqual(ids(apps, jf, { role: "secondary" }), ["2"]);
    assert.deepEqual(ids(apps, jf, { status: "Pending Faculty" }), ["1"]);

    const opps = [
        { id: "o1", projectTitle: "Library", studentName: "Ali", studentId: "S1", publicCode: "CIEL-1", partnerName: "Allied School", sdgIds: ["4"], location: { city: "Lahore" }, approvalAction: "faculty_review", workflowStage: "pending_faculty", submittedDate: "2026-12-14" },
        { id: "o2", projectTitle: "Canal", studentName: "Sara", studentId: "S2", sdg: "13", location: { city: "Karachi" }, approvalAction: "partner_ack", workflowStage: "pending_partner", submittedDate: "2026-11-01" },
    ];
    const of = ff.opportunityApprovalFields();
    assert.deepEqual(ids(opps, of, { partner: "Allied School" }), ["o1"]);
    assert.deepEqual(ids(opps, of, { sdg: ["SDG 13"] }), ["o2"]);
    assert.deepEqual(ids(opps, of, { city: "Lahore" }), ["o1"]);
    assert.deepEqual(ids(opps, of, { action: "partner_ack" }), ["o2"]);
    assert.deepEqual(ids(opps, of, { search: "ciel-1" }), ["o1"]);

    const reports = [
        { id: "r1", student_name: "Ali", project_title: "Library", student_faculty: "Business", impact_semester: "Fall", report_submitted_at: "2026-12-10T00:00:00Z", approved: true },
        { id: "r2", student_name: "Sara", project_title: "Canal", student_faculty: "Science", impact_semester: "Spring", submission_date: "2026-04-01", approved: false },
    ];
    const rf = ff.facultyReportFields((r) => (r.approved ? "approved" : "waiting"));
    assert.deepEqual(ids(reports, rf, { status: "waiting" }), ["r2"]);
    assert.deepEqual(ids(reports, rf, { term: "Fall" }), ["r1"]);
    assert.deepEqual(ids(reports, rf, { submittedFrom: "2026-06-01" }), ["r1"]);

    const sup = [
        { participation_id: "p1", id: "p1", student_name: "Ali", opportunity_title: "Library", participation_type: "team", team_members: [{ name: "Zara" }], requested_at: "2026-12-01" },
        { participation_id: "p2", id: "p2", student_name: "Sara", opportunity_title: "Canal", participation_type: "individual", team_members: [], requested_at: "2026-11-01" },
    ];
    const sf = ff.supervisionFields((r) => (r.id === "p1" ? "pending" : "confirmed"));
    assert.deepEqual(ids(sup, sf, { status: "confirmed" }), ["p2"]);
    assert.deepEqual(ids(sup, sf, { search: "zara" }), ["p1"]);
    assert.deepEqual(ids(sup, sf, { type: "team" }), ["p1"]);

    const logs = [
        { id: "l1", date: "2026-12-12", hours: 2, activity_type: "Teaching", approval_status: "pending", participant: { fullName: "Ali" } },
        { id: "l2", date: "2026-12-14", hours: 3, activity_type: "Field Visit", approval_status: "", participant: { fullName: "Sara" } },
    ];
    const lgf = ff.sessionLogFields();
    assert.deepEqual(ids(logs, lgf, { student: ["Sara"] }), ["l2"]);
    assert.deepEqual(ids(logs, lgf, { status: "Logged" }), ["l2"]);
    assert.deepEqual(ids(logs, lgf, { dateTo: "2026-12-13" }), ["l1"]);
});

test("coursework, FYP, ventures and my opportunities: path-specific filters", () => {
    const cw = [
        { id: "c1", course: "Finance", projectTitle: "Budget", studentInfo: { programme: "BBA", semester: "Fall 2026", groupMembers: ["Zara"] }, student: { name: "Ali", department: "Business" }, sdgs: [8], updatedAt: "2026-12-01" },
        { id: "c2", course: "Marketing", projectTitle: "Brand", studentInfo: { programme: "BBA", semester: "Spring 2026" }, student: { name: "Sara" }, sdgs: [12], updatedAt: "2026-05-01" },
    ];
    const cf = ff.courseworkFields();
    assert.deepEqual(ids(cw, cf, { course: "Finance" }), ["c1"]);
    assert.deepEqual(ids(cw, cf, { semester: "Spring 2026" }), ["c2"]);
    assert.deepEqual(ids(cw, cf, { search: "zara" }), ["c1"]);
    assert.deepEqual(ids(cw, cf, { sdg: ["SDG 12"] }), ["c2"]);

    const fyp = [
        { id: "f1", projectInfo: { title: "Packaging", graduationYear: "2026", officialProgram: "BS Design", school: "Art" }, student: { name: "Ali" }, sdgMapping: { entries: [{ goalNumber: 12 }] } },
        { id: "f2", projectInfo: { title: "Solar", graduationYear: "2027", degree: "BSEE" }, student: { name: "Sara", department: "Engineering" }, sdgMapping: { entries: [] } },
    ];
    const yf = ff.fypFields();
    assert.deepEqual(ids(fyp, yf, { year: "2027" }), ["f2"]);
    assert.deepEqual(ids(fyp, yf, { department: "Art" }), ["f1"]);
    assert.deepEqual(ids(fyp, yf, { programme: "BSEE" }), ["f2"]);

    const ventures = [
        { id: "v1", ventureName: "GreenBox", ideaInfo: { sector: "Food" }, stage: "Idea", academicSetup: { university: "BNU" }, student: { name: "Ali" } },
        { id: "v2", ventureName: "SunPay", ideaInfo: { sector: "Fintech" }, stage: "MVP", academicSetup: { university: "LUMS" }, student: { name: "Sara" } },
    ];
    const vf = ff.ventureFields((v) => [`VEN-${v.id}`]);
    assert.deepEqual(ids(ventures, vf, { sector: "Fintech" }), ["v2"]);
    assert.deepEqual(ids(ventures, vf, { search: "ven-v1" }), ["v1"], "page-computed texts are searched too");

    const mine = [
        { id: "m1", title: "Library", applicants_count: 3, mode: "team", created_at: "2026-12-01" },
        { id: "m2", title: "Canal", applicants_count: 0, created_at: "2026-10-01" },
    ];
    const mf = ff.myOpportunityFields((r) => (r.id === "m1" ? "Allied School" : "No partner organisation"));
    assert.deepEqual(ids(mine, mf, { applicants: "with" }), ["m1"]);
    assert.deepEqual(ids(mine, mf, { partner: "Allied School" }), ["m1"]);
    assert.deepEqual(ids(mine, mf, { mode: "Team" }), ["m1"]);
});

test("every faculty list screen uses the shared filter panel", () => {
    const pages = {
        "src/app/dashboard/faculty/quick-work/page.tsx": "qciFields",
        "src/app/dashboard/faculty/report-supervision/page.tsx": "supervisionFields",
        "src/components/engagement/FacultyHoursMonitorPanel.tsx": "sessionLogFields",
        "src/app/dashboard/faculty/join-applications/page.tsx": "joinApplicationFields",
        "src/app/dashboard/faculty/approvals/page.tsx": "opportunityApprovalFields",
        "src/app/dashboard/faculty/reports/page.tsx": "facultyReportFields",
        "src/app/dashboard/faculty/coursework-projects/page.tsx": "courseworkFields",
        "src/app/dashboard/faculty/fyp-thesis/page.tsx": "fypFields",
        "src/app/dashboard/faculty/startup-business/page.tsx": "ventureFields",
        "src/app/dashboard/faculty/my-opportunities/page.tsx": "myOpportunityFields",
        "src/app/dashboard/faculty/community-service/page.tsx": "opportunityApprovalFields",
    };
    for (const [file, builder] of Object.entries(pages)) {
        const src = read(file);
        assert.match(src, /<ListFilterPanel/, file);
        assert.ok(src.includes(`${builder}<`), `${file} uses ${builder}`);
        assert.match(src, /applyListFilters\(/, file);
    }
    const hub = read("src/app/dashboard/faculty/community-service/page.tsx");
    assert.match(hub, /testId="faculty-create-filters"/);
    assert.match(hub, /testId="faculty-review-app-filters"/);
    // Reports keep "Waiting for CIEL PK" as the default, and ?tab= still works.
    assert.match(read("src/app/dashboard/faculty/reports/page.tsx"), /status: "waiting" \}\)\)/);
});
