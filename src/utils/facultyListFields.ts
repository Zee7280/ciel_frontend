/**
 * Filter fields of the faculty list screens (one place, so node:test can check them).
 * Each builder returns ListFilterField[] for ListFilterPanel / applyListFilters.
 * Pure and import-free apart from type imports.
 */
import type { ListFilterField, ListFilterOption } from "./listFilters";

type Rec = Record<string, unknown>;
const s = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const sdgList = (...values: unknown[]): string[] =>
    [...new Set(values.flat().map((v) => Number(String(v ?? "").replace(/^sdg\s*/i, ""))).filter((n) => Number.isInteger(n) && n >= 1 && n <= 17))].map(
        (n) => `SDG ${n}`,
    );

// ------------------------------------------------------------------ Quick Community Impact

export const QCI_STATUS_OPTIONS: ListFilterOption[] = [
    { id: "submitted", label: "Awaiting your review" },
    { id: "admin_review", label: "With CIEL PK" },
    { id: "changes", label: "Revision requested" },
    { id: "approved", label: "Approved" },
    { id: "rejected", label: "Rejected" },
];

/** Activity category as shown on the card ("Other: Workshop" for the free-text type). */
export function qciActivity(log: Rec): string {
    const type = s(log.activityType);
    const other = s(log.activityTypeOther);
    return type === "Other service activity" && other ? `Other: ${other}` : type;
}

const qciLead = (log: Rec) => s(obj(arr(log.participants).find((p) => obj(p).isLead === true)).name);

export function qciFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search activity, record ID, place, partner or student",
            placeholder: "Title, CIEL-…, venue, host, student…",
            get: (row) => {
                const log = r(row);
                return [
                    log.title,
                    log.publicId,
                    log.location,
                    log.host,
                    log.department,
                    ...arr(log.partners),
                    ...arr(log.participants).flatMap((p) => [obj(p).name, obj(p).email]),
                ];
            },
        },
        { kind: "select", id: "status", label: "Status", allLabel: "All statuses", options: QCI_STATUS_OPTIONS, get: (row) => s(r(row).status) },
        { kind: "select", id: "activity", label: "Activity type", allLabel: "All activities", get: (row) => qciActivity(r(row)) },
        { kind: "select", id: "department", label: "Department", allLabel: "All departments", get: (row) => s(r(row).department) },
        { kind: "select", id: "lead", label: "Team lead", allLabel: "All leads", get: (row) => qciLead(r(row)) },
        { kind: "select", id: "sdg", label: "SDG", allLabel: "All SDGs", multi: true, get: (row) => sdgList(r(row).sdg, arr(r(row).secondarySdgs)) },
        { kind: "dateRange", id: "date", label: "Activity date", get: (row) => r(row).activityDate },
    ];
}

// ------------------------------------------------------------------ Report supervision

export const SUPERVISION_STATUS_OPTIONS: ListFilterOption[] = [
    { id: "pending", label: "Waiting for you" },
    { id: "confirmed", label: "Confirmed" },
];

/** Rows of GET faculty/report-supervision; `statusOf` says which list a row came from. */
export function supervisionFields<T extends object>(statusOf: (row: T) => "pending" | "confirmed"): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, email, opportunity or teammate",
            placeholder: "Name, email, project…",
            get: (row) => {
                const x = r(row);
                return [x.student_name, x.student_email, x.opportunity_title, x.university, x.department, ...arr(x.team_members).map((m) => obj(m).name)];
            },
        },
        { kind: "select", id: "status", label: "Status", allLabel: "All", options: SUPERVISION_STATUS_OPTIONS, get: (row) => statusOf(row) },
        { kind: "select", id: "opportunity", label: "Opportunity", allLabel: "All opportunities", get: (row) => s(r(row).opportunity_title) },
        { kind: "select", id: "department", label: "Department", allLabel: "All departments", get: (row) => s(r(row).department) },
        { kind: "select", id: "university", label: "University", allLabel: "All universities", get: (row) => s(r(row).university) },
        {
            kind: "select",
            id: "type",
            label: "Individual / team",
            allLabel: "All",
            options: [
                { id: "individual", label: "Individual" },
                { id: "team", label: "Team" },
            ],
            get: (row) => (s(r(row).participation_type) === "team" ? "team" : "individual"),
        },
        { kind: "dateRange", id: "requested", label: "Requested", get: (row) => r(row).requested_at },
    ];
}

// ------------------------------------------------------------------ Member hours (session log)

const logStudent = (log: Rec) => {
    const p = obj(log.participant);
    return s(p.fullName) || s(p.full_name) || s(p.name) || "Student";
};

/** Session log rows (normalised attendance logs: date, hours, activity_type, approval_status, participant). */
export function sessionLogFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, activity, place or description",
            placeholder: "Student, activity, place…",
            get: (row) => [logStudent(r(row)), r(row).activity_type, r(row).description, r(row).location],
        },
        { kind: "select", id: "student", label: "Student", allLabel: "All students", multi: true, get: (row) => logStudent(r(row)) },
        { kind: "select", id: "activity", label: "Activity", allLabel: "All activities", get: (row) => s(r(row).activity_type) },
        {
            kind: "select",
            id: "status",
            label: "Status",
            allLabel: "All statuses",
            get: (row) => {
                const v = s(r(row).approval_status).toLowerCase() || "logged";
                return v.charAt(0).toUpperCase() + v.slice(1);
            },
        },
        { kind: "dateRange", id: "date", label: "Session date", get: (row) => r(row).date },
    ];
}

// ------------------------------------------------------------------ Join applications

const titleCase = (v: string) => v.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function joinApplicationFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, opportunity or application ID",
            placeholder: "Student, email, opportunity, ID…",
            get: (row) => {
                const x = r(row);
                return [x.opportunityTitle, x.studentName, x.studentEmail, x.status, x.id, ...arr(x.teamMembers).flatMap((m) => [obj(m).name, obj(m).email])];
            },
        },
        { kind: "select", id: "opportunity", label: "Opportunity", allLabel: "All opportunities", get: (row) => s(r(row).opportunityTitle) },
        { kind: "select", id: "status", label: "Status", allLabel: "All statuses", get: (row) => (s(r(row).status) ? titleCase(s(r(row).status)) : "") },
        {
            kind: "select",
            id: "type",
            label: "Individual / team",
            allLabel: "All",
            options: [
                { id: "individual", label: "Individual" },
                { id: "team", label: "Team" },
            ],
            get: (row) => (s(r(row).participationType).toLowerCase() === "team" || arr(r(row).teamMembers).length ? "team" : "individual"),
        },
        {
            kind: "select",
            id: "role",
            label: "My role",
            allLabel: "Any role",
            options: [
                { id: "primary", label: "Primary supervisor" },
                { id: "secondary", label: "Secondary (view only)" },
                { id: "delegate", label: "University delegate" },
            ],
            get: (row) => s(r(row).viewerSupervisorRole),
        },
        { kind: "dateRange", id: "applied", label: "Applied", get: (row) => r(row).createdAt },
    ];
}

// ------------------------------------------------------------------ Opportunity approvals (student-created)

export function opportunityApprovalFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    const city = (x: Rec) => s(obj(x.location).city);
    return [
        {
            kind: "search",
            id: "search",
            label: "Search opportunity, student, ID, email or partner",
            placeholder: "Title, student, CIEL-…, partner…",
            get: (row) => {
                const x = r(row);
                return [x.projectTitle, x.studentName, x.studentId, x.studentEmail, x.publicCode, x.currentlyWith, x.opportunityStatus, x.partnerName, city(x)];
            },
        },
        {
            kind: "select",
            id: "stage",
            label: "Stage",
            allLabel: "All stages",
            get: (row) => {
                const v = s(r(row).workflowStage) || s(r(row).opportunityStatus);
                return v ? titleCase(v) : "";
            },
        },
        { kind: "select", id: "with", label: "Currently with", allLabel: "Anyone", get: (row) => (s(r(row).currentlyWithRole) ? titleCase(s(r(row).currentlyWithRole)) : "") },
        { kind: "select", id: "partner", label: "Partner", allLabel: "All partners", get: (row) => s(r(row).partnerName) },
        { kind: "select", id: "sdg", label: "SDG", allLabel: "All SDGs", multi: true, get: (row) => sdgList(arr(r(row).sdgIds), r(row).sdg) },
        { kind: "select", id: "city", label: "City", allLabel: "All cities", get: (row) => city(r(row)) },
        {
            kind: "select",
            id: "action",
            label: "My step",
            allLabel: "Any",
            options: [
                { id: "faculty_review", label: "Faculty review" },
                { id: "partner_ack", label: "Partner acknowledgement" },
            ],
            get: (row) => s(r(row).approvalAction),
        },
        { kind: "dateRange", id: "submitted", label: "Submitted", get: (row) => r(row).submittedDate },
    ];
}

// ------------------------------------------------------------------ Student impact reports (faculty list)

export const REPORT_REVIEW_STATUS_OPTIONS: ListFilterOption[] = [
    { id: "waiting", label: "Waiting for CIEL PK" },
    { id: "approved", label: "Approved" },
];

/** `statusOf`: the page's own waiting / approved rule (isFacultyCommunityWaiting / live card). */
export function facultyReportFields<T extends object>(statusOf: (row: T) => "waiting" | "approved" | ""): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, email, project, partner or record ID",
            placeholder: "Student, email, project, CIEL-…",
            get: (row) => [r(row).student_name, r(row).student_email, r(row).project_title, r(row).organization_name, r(row).public_id],
        },
        { kind: "select", id: "status", label: "Review status", allLabel: "All reports", options: REPORT_REVIEW_STATUS_OPTIONS, get: (row) => statusOf(row) },
        { kind: "select", id: "project", label: "Project", allLabel: "All projects", get: (row) => s(r(row).project_title) },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => s(r(row).organization_name) },
        { kind: "select", id: "department", label: "Student department", allLabel: "All departments", get: (row) => s(r(row).student_faculty) },
        { kind: "select", id: "programme", label: "Programme", allLabel: "All programmes", get: (row) => s(r(row).student_programme) },
        { kind: "select", id: "term", label: "Semester", allLabel: "All semesters", get: (row) => s(r(row).impact_semester) },
        { kind: "dateRange", id: "submitted", label: "Submitted", get: (row) => r(row).report_submitted_at || r(row).submission_date },
    ];
}

// ------------------------------------------------------------------ Coursework (supervised course projects)

const memberNames = (v: unknown) => arr(v).map((m) => (typeof m === "string" ? m : s(obj(m).name)));

export function courseworkFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    const info = (row: T) => obj(r(row).studentInfo);
    const student = (row: T) => obj(r(row).student);
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, title, course or record ID",
            placeholder: "Student, title, course, CIEL-…",
            get: (row) => [
                student(row).name,
                student(row).email,
                info(row).studentName,
                r(row).projectTitle,
                r(row).course,
                info(row).courseCode,
                r(row).publicId,
                ...memberNames(info(row).groupMembers),
            ],
        },
        { kind: "select", id: "course", label: "Course", allLabel: "All courses", get: (row) => s(r(row).course) },
        { kind: "select", id: "programme", label: "Programme", allLabel: "All programmes", get: (row) => s(info(row).programme) },
        { kind: "select", id: "semester", label: "Semester", allLabel: "All semesters", get: (row) => s(info(row).semester) },
        {
            kind: "select",
            id: "department",
            label: "Department",
            allLabel: "All departments",
            get: (row) => s(student(row).department) || s(info(row).department),
        },
        { kind: "select", id: "sdg", label: "SDG", allLabel: "All SDGs", multi: true, get: (row) => sdgList(arr(r(row).sdgs)) },
        {
            kind: "dateRange",
            id: "updated",
            label: "Last updated",
            get: (row) => r(row).facultyApprovalAt || r(row).updatedAt || r(row).createdAt,
        },
    ];
}

// ------------------------------------------------------------------ FYP / Thesis (supervised)

export function fypFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    const info = (row: T) => obj(r(row).projectInfo);
    const student = (row: T) => obj(r(row).student);
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, title, record ID or teammate",
            placeholder: "Student, title, CIEL-…",
            get: (row) => [student(row).name, student(row).email, info(row).title, r(row).projectTitle, r(row).publicId, info(row).studentName, ...memberNames(info(row).teamMembers)],
        },
        { kind: "select", id: "department", label: "Department / school", allLabel: "All departments", get: (row) => s(student(row).department) || s(info(row).school) },
        { kind: "select", id: "programme", label: "Programme", allLabel: "All programmes", get: (row) => s(info(row).officialProgram) || s(info(row).degree) },
        { kind: "select", id: "year", label: "Graduation year", allLabel: "All years", get: (row) => s(info(row).graduationYear) },
        {
            kind: "select",
            id: "sdg",
            label: "SDG",
            allLabel: "All SDGs",
            multi: true,
            get: (row) => sdgList(arr(obj(r(row).sdgMapping).entries).map((e) => obj(e).goalNumber)),
        },
        { kind: "dateRange", id: "updated", label: "Last updated", get: (row) => r(row).supervisorApprovalAt || r(row).updatedAt || r(row).createdAt },
    ];
}

// ------------------------------------------------------------------ Startup / Business (supervised ventures)

/** `extraSearch`: page-computed texts (display name, venture ID) also searched. */
export function ventureFields<T extends object>(extraSearch: (row: T) => unknown[] = () => []): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    const setup = (row: T) => obj(r(row).academicSetup);
    const student = (row: T) => obj(r(row).student);
    return [
        {
            kind: "search",
            id: "search",
            label: "Search venture, student, sector or venture ID",
            placeholder: "Venture, student, sector…",
            get: (row) => [r(row).ventureName, student(row).name, student(row).email, obj(r(row).ideaInfo).sector, r(row).publicId, ...memberNames(r(row).team), ...extraSearch(row)],
        },
        { kind: "select", id: "sector", label: "Sector", allLabel: "All sectors", get: (row) => s(obj(r(row).ideaInfo).sector) },
        { kind: "select", id: "stage", label: "Stage", allLabel: "All stages", get: (row) => s(r(row).stage) },
        { kind: "select", id: "university", label: "University", allLabel: "All universities", get: (row) => s(setup(row).university) },
        { kind: "select", id: "department", label: "Department", allLabel: "All departments", get: (row) => s(setup(row).department) || s(student(row).department) },
        { kind: "select", id: "programme", label: "Programme", allLabel: "All programmes", get: (row) => s(setup(row).program) },
        {
            kind: "select",
            id: "sdg",
            label: "SDG",
            allLabel: "All SDGs",
            multi: true,
            get: (row) => sdgList(arr(obj(r(row).sdgMapping).entries).map((e) => obj(e).goalNumber)),
        },
        { kind: "dateRange", id: "updated", label: "Last updated", get: (row) => r(row).updatedAt || r(row).createdAt },
    ];
}

// ------------------------------------------------------------------ My opportunities (faculty-created)

export function myOpportunityFields<T extends object>(partnerOf: (row: T) => string): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search title, partner or ID",
            placeholder: "Title, partner, ID…",
            get: (row) => [r(row).title, partnerOf(row), r(row).mode, r(row).id],
        },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => partnerOf(row) },
        { kind: "select", id: "mode", label: "Mode", allLabel: "All modes", get: (row) => (s(r(row).mode) ? titleCase(s(r(row).mode)) : "") },
        {
            kind: "select",
            id: "applicants",
            label: "Applicants",
            allLabel: "Any",
            options: [
                { id: "with", label: "Has applicants" },
                { id: "none", label: "No applicants yet" },
            ],
            get: (row) => (Number(r(row).applicants_count) > 0 ? "with" : "none"),
        },
        { kind: "dateRange", id: "created", label: "Created", get: (row) => r(row).created_at },
    ];
}
