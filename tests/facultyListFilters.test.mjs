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

test("toolkit: date basis, advanced fields and option order", () => {
    const fields = [
        { kind: "select", id: "term", label: "Term", sortOptions: (a, b) => b.localeCompare(a), get: (r) => r.term },
        {
            kind: "dateRange",
            id: "date",
            label: "Date type",
            advanced: true,
            get: (r) => r.made,
            bases: [
                { id: "made", label: "Created", get: (r) => r.made },
                { id: "sent", label: "Submitted", get: (r) => r.sent },
            ],
        },
    ];
    const rows = [
        { id: "a", term: "A", made: "2026-01-05", sent: "2026-03-01" },
        { id: "b", term: "B", made: "2026-02-05", sent: null },
    ];
    const empty = lf.emptyListFilterValues(fields);
    assert.equal(empty.dateBasis, "", "a basis starts on the first one");
    // First basis (Created) unless another is chosen; a row without that date drops out of a range.
    assert.deepEqual(ids(rows, fields, { dateFrom: "2026-02-01" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { dateBasis: "sent", dateFrom: "2026-02-01" }), ["a"]);
    assert.deepEqual(lf.listFilterChips(fields, { ...empty, dateBasis: "sent", dateFrom: "2026-02-01" }).map((c) => c.label), ["Submitted from 2026-02-01"]);
    // Choosing a basis alone filters nothing, so it is not an active filter.
    assert.equal(lf.activeListFilterCount({ ...empty, dateBasis: "sent" }), 0);
    assert.deepEqual(lf.listFilterOptions(rows, fields[0]).map((o) => o.id), ["B", "A"]);
});

test("Quick Community Impact: status tabs, approval stage, faculty decision and the review-opportunity filters", () => {
    const fields = ff.qciFields();
    const log = (over) => ({
        id: over.id,
        publicId: null,
        title: "Clean-up",
        status: "submitted",
        activityType: "Environmental clean-up",
        activityTypeOther: null,
        department: "BS Computer Science",
        programme: "BS Computer Science",
        academicFaculty: "Computer & Information Technology",
        activityDate: "2026-11-20",
        createdAt: "2026-11-18T10:00:00Z",
        submittedAt: "2026-11-21T10:00:00Z",
        reviewedAt: null,
        updatedAt: "2026-11-21T10:00:00Z",
        sdg: 13,
        secondarySdgs: [],
        host: null,
        partners: [],
        participants: [{ name: "Lead One", email: "lead@x.edu", isLead: true, minutes: 120 }],
        ...over,
    });
    const rows = [
        log({ id: "a", publicId: "CIEL-CUI-2026-0007" }),
        log({
            id: "b",
            status: "approved",
            facultyDecision: "approved",
            activityType: "Other service activity",
            activityTypeOther: "Workshop",
            sdg: 4,
            secondarySdgs: [10],
            programme: "BBA",
            academicFaculty: "Management Sciences",
            host: "Allied School",
            partners: ["Rotaract"],
            activityDate: "2026-03-08",
            submittedAt: "2026-03-09T10:00:00Z",
            updatedAt: "2026-03-12T10:00:00Z",
            participants: [
                { name: "Sara", isLead: true, minutes: 60 },
                { name: "Zara", isLead: false, minutes: 60 },
            ],
        }),
        log({ id: "c", status: "draft", facultyDecision: "not_submitted", title: "Book drive", activityDate: null, submittedAt: null, createdAt: "2025-10-02T10:00:00Z", updatedAt: "2025-10-03T10:00:00Z", participants: [{ name: "Ali", isLead: true, minutes: 0 }] }),
        log({ id: "d", status: "rejected", facultyDecision: "ciel_pk", updatedAt: "2026-11-25T10:00:00Z" }),
        log({ id: "e", status: "admin_review" }),
    ];

    // Tabs: one per status, counted after the filters.
    assert.deepEqual(ff.qciTabCounts(rows), { all: 5, drafts: 1, pending: 1, revision: 0, external: 1, published: 1, rejected: 1 });
    assert.deepEqual(ff.QCI_TABS.map((t) => t.label), [
        "All Opportunities",
        "Linked Drafts",
        "Pending My Approval",
        "Awaiting Revision",
        "Awaiting External Approval",
        "Published",
        "Rejected",
    ]);
    // Approval stage: a rejection stops with whoever rejected it; older API rows read the decision from the status.
    assert.deepEqual(rows.map(ff.qciStage), ["Faculty", "Complete", "Student", "CIEL PK", "CIEL PK"]);
    assert.equal(ff.qciFacultyDecision({ status: "admin_review" }), "approved");
    assert.deepEqual(ids(rows, fields, { decision: "ciel_pk" }), ["d"]);
    assert.deepEqual(ids(rows, fields, { stage: "Student" }), ["c"]);

    // Basic filters: search (title, ID, student), semester / year, department, partner.
    assert.deepEqual(ids(rows, fields, { search: "CIEL-CUI-2026-0007" }), ["a"]);
    assert.deepEqual(ids(rows, fields, { search: "zara" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { semester: "Spring 2026" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { semester: "Fall 2025" }), ["c"], "a draft with no date: when it was started");
    assert.deepEqual(ff.compareSemesters("Spring 2026", "Fall 2026") > 0, true, "newest semester first");
    assert.deepEqual(ids(rows, fields, { department: "Management Sciences" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { partner: "Rotaract" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { partner: "Allied School" }), ["b"]);
    assert.equal(ids(rows, fields, { partner: "No partner" }).length, 4);

    // Advanced: any student on the team, programme, activity (with Other), SDGs, date type.
    assert.deepEqual(ids(rows, fields, { student: "Zara" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { programme: "BBA" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { activity: "Other: Workshop" }), ["b"]);
    assert.deepEqual(ids(rows, fields, { sdg: ["SDG 10"] }), ["b"]);
    assert.deepEqual(ids(rows, fields, { dateTo: "2026-04-01" }), ["b"], "activity date is the default date type");
    assert.deepEqual(ids(rows, fields, { dateBasis: "created", dateTo: "2025-12-31" }), ["c"]);
    assert.deepEqual(ids(rows, fields, { dateBasis: "submitted", dateFrom: "2026-11-21" }), ["a", "d", "e"]);
    assert.ok(
        fields.filter((f) => f.advanced).map((f) => f.id).join() === "student,programme,activity,sdg,stage,decision,date",
        "search, semester, department and partner stay visible; the rest are advanced",
    );
    assert.equal(new Set(fields.map((f) => f.id)).size, fields.length, "field ids are unique (React keys)");

    // Sort and CSV.
    assert.deepEqual(ff.sortQci(rows, "latest").map((r) => r.id), ["d", "a", "e", "b", "c"]);
    assert.deepEqual(ff.sortQci(rows, "oldest").map((r) => r.id)[0], "c");
    assert.deepEqual(ff.sortQci(rows, "title").map((r) => r.title)[0], "Book drive");
    const csv = ff.qciCsv([rows[1]]).split("\r\n");
    assert.equal(csv.length, 2);
    assert.match(csv[0], /^"Record ID","Title","Status","Approval stage","Faculty decision"/);
    assert.match(csv[1], /"Published","Complete","Approved","Sara","Sara; Zara","Management Sciences","BBA","Spring 2026","Other: Workshop","2026-03-08","SDG 4; SDG 10","Allied School; Rotaract","2"/);
});

test("Community Service Review Opportunities: one row per opportunity, status tabs, stage, decisions and filters", () => {
    const opp = (over) => ({
        id: over.id,
        projectTitle: "Reading circle",
        publicCode: null,
        studentName: "Ali Raza",
        studentId: "FA23-1",
        opportunityStatus: "pending_faculty",
        workflowStage: "pending_faculty",
        requiresPartnerApproval: false,
        facultyApprovalStatus: "pending",
        partnerApprovalStatus: "not_applicable",
        adminApprovalStatus: "pending",
        partnerOrganization: null,
        supervision: {},
        sdg: "4",
        sdgIds: ["4"],
        location: { city: "Islamabad" },
        projectStartDate: "2026-12-10",
        projectEndDate: "2027-01-10",
        semester: "Fall",
        studentProgramme: "BS Computer Science",
        studentFaculty: "Computer & Information Technology",
        createdAt: "2026-12-01T10:00:00Z",
        updatedAt: "2026-12-02T10:00:00Z",
        ...over,
    });
    const pending = [opp({ id: "p", publicCode: "CS-2026-218" })];
    const revision = [opp({ id: "v", opportunityStatus: "revision", workflowStage: "revision", facultyApprovalStatus: "revision_requested" })];
    const linked = [opp({ id: "d", opportunityStatus: "draft", workflowStage: null, facultyApprovalStatus: null, linkedDraft: true, projectStartDate: null, semester: null, createdAt: "2026-03-02T10:00:00Z" })];
    const history = [
        // Also in "pending": listed once, under my approval.
        opp({ id: "p" }),
        opp({
            id: "x",
            opportunityStatus: "pending_partner",
            workflowStage: "pending_partner",
            requiresPartnerApproval: true,
            facultyApprovalStatus: "approved",
            partnerApprovalStatus: "pending",
            partnerOrganization: { organization_name: "Allied School" },
            studentName: "Sara Ahmed",
            studentProgramme: "BBA",
            studentFaculty: "Management Sciences",
            projectStartDate: "2026-12-20",
            updatedAt: "2026-12-12T10:00:00Z",
        }),
        opp({ id: "c", opportunityStatus: "pending_approval", workflowStage: "pending_admin", facultyApprovalStatus: "approved", adminApprovalStatus: "pending" }),
        opp({ id: "l", opportunityStatus: "active", workflowStage: "live", facultyApprovalStatus: "approved", adminApprovalStatus: "approved", sdgIds: ["13", "15"] }),
        opp({ id: "r", opportunityStatus: "rejected", workflowStage: "rejected", facultyApprovalStatus: "rejected" }),
    ];
    const rows = ff.sciReviewRows({ pending, revision, linked, history });
    assert.deepEqual(rows.map((r) => `${r.id}:${r.reviewTab}`), ["p:pending", "v:revision", "d:drafts", "x:external", "c:external", "l:published", "r:rejected"]);
    assert.deepEqual(ff.sciTabCounts(rows), { all: 7, drafts: 1, pending: 1, revision: 1, external: 2, published: 1, rejected: 1 });

    // Stage, faculty decision and partner status as in the design.
    assert.deepEqual(rows.map(ff.sciStage), ["Faculty", "Student", "Student", "Partner", "CIEL PK", "Complete", "Faculty"]);
    assert.deepEqual(rows.map(ff.sciFacultyDecision), ["pending", "revision_requested", "not_submitted", "approved", "approved", "approved", "rejected"]);
    assert.equal(ff.sciPartnerStatus(rows[3]), "pending");
    assert.equal(ff.sciPartnerStatus(rows[0]), "not_required");
    assert.equal(ff.sciPartnerStatus({ requiresPartnerApproval: true, partnerApprovalStatus: "pending", workflowStage: "pending_faculty", facultyApprovalStatus: "pending" }), "not_started");

    const fields = ff.sciReviewFields();
    assert.deepEqual(ids(rows, fields, { search: "CS-2026-218" }), ["p"]);
    assert.deepEqual(ids(rows, fields, { search: "sara" }), ["x"]);
    assert.deepEqual(ids(rows, fields, { semester: "Spring 2026" }), ["d"], "a draft without dates: the semester it was created in");
    assert.deepEqual(ids(rows, fields, { department: "Management Sciences" }), ["x"]);
    assert.deepEqual(ids(rows, fields, { partner: "Allied School" }), ["x"]);
    assert.equal(ids(rows, fields, { partner: "No partner" }).length, 6);
    assert.deepEqual(ids(rows, fields, { programme: "BBA" }), ["x"]);
    assert.deepEqual(ids(rows, fields, { sdg: ["SDG 15"] }), ["l"]);
    assert.deepEqual(ids(rows, fields, { stage: "Partner" }), ["x"]);
    assert.deepEqual(ids(rows, fields, { decision: "rejected" }), ["r"]);
    assert.deepEqual(ids(rows, fields, { partnerStatus: "pending" }), ["x"]);
    assert.deepEqual(ids(rows, fields, { dateBasis: "start", dateFrom: "2026-12-15" }), ["x"]);
    assert.deepEqual(ids(rows, fields, { dateTo: "2026-06-01" }), ["d"], "Created is the default date type");
    assert.equal(new Set(fields.map((f) => f.id)).size, fields.length);

    assert.deepEqual(ff.sortSci(rows, "latest")[0].id, "x");
    assert.deepEqual(ff.sortSci(rows, "start").map((r) => r.id).slice(-2), ["x", "d"], "soonest start first, no start last");
    const csv = ff.sciCsv([rows[3]]).split("\r\n");
    assert.match(csv[0], /^"Opportunity ID","Title","Status","Approval stage","Faculty decision","Partner status"/);
    assert.match(csv[1], /"Awaiting External Approval","Partner","Approved","Pending","Sara Ahmed","Management Sciences","BBA","Fall 2026","Allied School"/);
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
        "src/app/dashboard/faculty/community-service/page.tsx": "sciReviewFields",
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
