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

/** Status tabs of the faculty "Review Opportunities" lists (QCI and Community Service share the design). */
export const REVIEW_OPPORTUNITY_TABS = [
    { id: "all", label: "All Opportunities" },
    { id: "drafts", label: "Linked Drafts" },
    { id: "pending", label: "Pending My Approval" },
    { id: "revision", label: "Awaiting Revision" },
    { id: "external", label: "Awaiting External Approval" },
    { id: "published", label: "Published" },
    { id: "rejected", label: "Rejected" },
] as const;
export type ReviewOpportunityTab = (typeof REVIEW_OPPORTUNITY_TABS)[number]["id"];
export const QCI_TABS = REVIEW_OPPORTUNITY_TABS;
export type QciTab = ReviewOpportunityTab;

const QCI_TAB_OF_STATUS: Record<string, QciTab> = {
    draft: "drafts",
    submitted: "pending",
    changes: "revision",
    admin_review: "external",
    approved: "published",
    rejected: "rejected",
};

/** The tab a log belongs to (besides "all"); null for a status the list does not know. */
export function qciTabOf(log: object): QciTab | null {
    return QCI_TAB_OF_STATUS[s((log as Rec).status)] ?? null;
}

export function qciTabCounts(rows: ReadonlyArray<object>): Record<QciTab, number> {
    const counts = Object.fromEntries(QCI_TABS.map((t) => [t.id, 0])) as Record<QciTab, number>;
    for (const r of rows) {
        counts.all += 1;
        const tab = qciTabOf(r);
        if (tab) counts[tab] += 1;
    }
    return counts;
}

/** Where a log stands in Student → Faculty → CIEL PK (QCI has no partner approval). */
export const QCI_STAGES = ["Student", "Faculty", "CIEL PK", "Complete"] as const;
export type QciStage = (typeof QCI_STAGES)[number];

export const QCI_DECISION_OPTIONS: ListFilterOption[] = [
    { id: "not_submitted", label: "Not submitted" },
    { id: "pending", label: "Pending" },
    { id: "approved", label: "Approved" },
    { id: "changes", label: "Revision requested" },
    { id: "rejected", label: "Rejected" },
    { id: "ciel_pk", label: "Decided by CIEL PK" },
];

/** The faculty's own decision (from the API; older API: read from the status). */
export function qciFacultyDecision(log: object): string {
    const x = log as Rec;
    const given = s(x.facultyDecision);
    if (given) return given;
    const status = s(x.status);
    return status === "draft" ? "not_submitted" : status === "submitted" ? "pending" : status === "admin_review" ? "approved" : status;
}

/** Whose move it is: the student (draft, revision), the faculty, CIEL PK, or done. A rejection stops with whoever rejected it. */
export function qciStage(log: object): QciStage {
    switch (s((log as Rec).status)) {
        case "submitted":
            return "Faculty";
        case "admin_review":
            return "CIEL PK";
        case "approved":
            return "Complete";
        case "rejected":
            return qciFacultyDecision(log) === "rejected" ? "Faculty" : "CIEL PK";
        default:
            return "Student";
    }
}

/** Activity category as shown on the card ("Other: Workshop" for the free-text type). */
export function qciActivity(log: Rec): string {
    const type = s(log.activityType);
    const other = s(log.activityTypeOther);
    return type === "Other service activity" && other ? `Other: ${other}` : type;
}

const qciLead = (log: Rec) => s(obj(arr(log.participants).find((p) => obj(p).isLead === true)).name);
const qciStudents = (log: Rec) => [...new Set(arr(log.participants).map((p) => s(obj(p).name)).filter(Boolean))];

const TERM_RANK: Record<string, number> = { Spring: 1, Summer: 2, Fall: 3 };

/**
 * Semester of the activity ("Fall 2026"), by the same rule as the Impact Wall's academic period
 * (Jan–May Spring, Jun–Jul Summer, Aug–Dec Fall). A draft with no date yet: when it was started.
 */
export function qciSemester(log: object): string | null {
    const x = log as Rec;
    const day = [x.activityDate, x.createdAt].map((v) => s(v).slice(0, 10)).find((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
    if (!day) return null;
    const month = Number(day.slice(5, 7));
    return `${month <= 5 ? "Spring" : month <= 7 ? "Summer" : "Fall"} ${day.slice(0, 4)}`;
}

/** Newest semester first. */
export function compareSemesters(a: string, b: string): number {
    const [ta, ya] = a.split(" ");
    const [tb, yb] = b.split(" ");
    return Number(yb) - Number(ya) || (TERM_RANK[tb] ?? 0) - (TERM_RANK[ta] ?? 0) || a.localeCompare(b);
}

export const QCI_NO_PARTNER = "No partner";

/** Host and partner organisations, or "No partner". */
export function qciPartners(log: object): string[] {
    const x = log as Rec;
    const names = [...new Set([s(x.host), ...arr(x.partners).map((p) => (typeof p === "string" ? s(p) : s(obj(p).name)))].filter(Boolean))];
    return names.length ? names : [QCI_NO_PARTNER];
}

/** Last time anything happened on the log (edit, submit or decision). */
export function qciLastActivity(log: object): string {
    const x = log as Rec;
    return [x.updatedAt, x.reviewedAt, x.submittedAt, x.createdAt].map(s).filter(Boolean).sort().pop() ?? "";
}

export function qciFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search opportunities",
            placeholder: "Title, CIEL-… ID or student name",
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
        { kind: "select", id: "semester", label: "Semester / year", allLabel: "All semesters", sortOptions: compareSemesters, get: (row) => qciSemester(row) },
        // The student's school / faculty, worked out from the programme they typed (CIEL PK's own mapping).
        { kind: "select", id: "department", label: "Department", allLabel: "All departments", get: (row) => s(r(row).academicFaculty) || s(r(row).department) },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => qciPartners(row) },
        { kind: "select", id: "student", label: "Student / team lead", allLabel: "All students", advanced: true, get: (row) => qciStudents(r(row)) },
        { kind: "select", id: "programme", label: "Degree programme", allLabel: "All programmes", advanced: true, get: (row) => s(r(row).programme) || s(r(row).department) },
        { kind: "select", id: "activity", label: "Activity type", allLabel: "All activities", advanced: true, get: (row) => qciActivity(r(row)) },
        { kind: "select", id: "sdg", label: "SDG", allLabel: "All SDGs", multi: true, advanced: true, get: (row) => sdgList(r(row).sdg, arr(r(row).secondarySdgs)) },
        {
            kind: "select",
            id: "stage",
            label: "Approval stage",
            allLabel: "All stages",
            advanced: true,
            options: QCI_STAGES.map((x) => ({ id: x, label: x })),
            get: (row) => qciStage(row),
        },
        { kind: "select", id: "decision", label: "Faculty decision", allLabel: "All decisions", advanced: true, options: QCI_DECISION_OPTIONS, get: (row) => qciFacultyDecision(row) },
        {
            kind: "dateRange",
            id: "date",
            label: "Date type",
            advanced: true,
            get: (row) => r(row).activityDate,
            bases: [
                { id: "activity", label: "Activity date", get: (row) => r(row).activityDate },
                { id: "created", label: "Created", get: (row) => r(row).createdAt },
                { id: "submitted", label: "Submitted", get: (row) => r(row).submittedAt },
                { id: "last", label: "Last activity", get: (row) => qciLastActivity(row) },
            ],
        },
    ];
}

export const QCI_SORTS: ListFilterOption[] = [
    { id: "latest", label: "Latest activity" },
    { id: "oldest", label: "Oldest activity first" },
    { id: "activity", label: "Activity date (newest first)" },
    { id: "title", label: "Title A–Z" },
];

export function sortQci<T extends object>(rows: ReadonlyArray<T>, sort: string): T[] {
    const r = (row: T) => row as unknown as Rec;
    const out = [...rows];
    if (sort === "title") return out.sort((a, b) => s(r(a).title).localeCompare(s(r(b).title)));
    if (sort === "activity") return out.sort((a, b) => s(r(b).activityDate).localeCompare(s(r(a).activityDate)));
    const dir = sort === "oldest" ? 1 : -1;
    return out.sort((a, b) => dir * qciLastActivity(a).localeCompare(qciLastActivity(b)));
}

/** A spreadsheet cell that cannot run as a formula (same rule as the other CSV exports). */
const csvCell = (v: unknown) => {
    let x = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(x)) x = `'${x}`;
    return `"${x.replace(/"/g, '""')}"`;
};

export function qciCsv(rows: ReadonlyArray<object>): string {
    const tabLabel = (log: object) => QCI_TABS.find((t) => t.id === qciTabOf(log))?.label ?? s((log as Rec).status);
    const decisionLabel = (log: object) => QCI_DECISION_OPTIONS.find((o) => o.id === qciFacultyDecision(log))?.label ?? qciFacultyDecision(log);
    const header = [
        "Record ID",
        "Title",
        "Status",
        "Approval stage",
        "Faculty decision",
        "Team lead",
        "Students",
        "Department",
        "Degree programme",
        "Semester",
        "Activity type",
        "Activity date",
        "SDGs",
        "Partner organisations",
        "Team hours",
        "Submitted",
        "Last activity",
    ];
    const lines = rows.map((row) => {
        const log = row as Rec;
        const minutes = arr(log.participants).reduce<number>((n, p) => n + (Number(obj(p).minutes) || 0), 0);
        return [
            s(log.publicId),
            s(log.title),
            tabLabel(row),
            qciStage(row),
            decisionLabel(row),
            qciLead(log),
            qciStudents(log).join("; "),
            s(log.academicFaculty) || s(log.department),
            s(log.programme) || s(log.department),
            qciSemester(row) ?? "",
            qciActivity(log),
            s(log.activityDate),
            sdgList(log.sdg, arr(log.secondarySdgs)).join("; "),
            qciPartners(row).join("; "),
            Math.round((minutes / 60) * 10) / 10,
            s(log.submittedAt).slice(0, 10),
            qciLastActivity(row).slice(0, 10),
        ];
    });
    return [header, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n");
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

// ------------------------------------------------------------------ Community Service: Review Opportunities (SCI)

/** A faculty approvals row with the tab it is listed under (see sciReviewRows). */
export type SciReviewRow<T> = T & { reviewTab: ReviewOpportunityTab };

const low = (v: unknown) => s(v).toLowerCase();
const isLive = (x: Rec) => ["live", "active", "published", "closed", "completed"].includes(low(x.workflowStage)) || ["active", "published", "closed", "completed"].includes(low(x.opportunityStatus));
const isRejected = (x: Rec) => low(x.workflowStage) === "rejected" || low(x.opportunityStatus) === "rejected";

/**
 * Every opportunity on the Review Opportunities screen, once, with its tab: the API's own lists
 * decide drafts, my approval and revision; a decided record is with a partner / CIEL PK, published
 * or rejected. A record in two lists keeps the first: my approval, revision, drafts, decided.
 */
export function sciReviewRows<T extends object>(lists: { pending: ReadonlyArray<T>; revision: ReadonlyArray<T>; linked: ReadonlyArray<T>; history: ReadonlyArray<T> }): SciReviewRow<T>[] {
    const seen = new Set<string>();
    const out: SciReviewRow<T>[] = [];
    const add = (rows: ReadonlyArray<T>, tabOf: (row: T) => ReviewOpportunityTab) => {
        for (const row of rows) {
            const id = s((row as Rec).id);
            if (!id || seen.has(id)) continue;
            seen.add(id);
            out.push({ ...row, reviewTab: tabOf(row) });
        }
    };
    add(lists.pending, () => "pending");
    add(lists.revision, () => "revision");
    add(lists.linked, () => "drafts");
    add(lists.history, (row) => (isRejected(row as Rec) ? "rejected" : isLive(row as Rec) ? "published" : "external"));
    return out;
}

export function sciTabCounts(rows: ReadonlyArray<{ reviewTab: ReviewOpportunityTab }>): Record<ReviewOpportunityTab, number> {
    const counts = Object.fromEntries(REVIEW_OPPORTUNITY_TABS.map((t) => [t.id, 0])) as Record<ReviewOpportunityTab, number>;
    for (const r of rows) {
        counts.all += 1;
        counts[r.reviewTab] += 1;
    }
    return counts;
}

export const SCI_STAGES = ["Student", "Faculty", "Partner", "CIEL PK", "Complete"] as const;
export type SciStage = (typeof SCI_STAGES)[number];

const lineIs = (v: unknown, ...states: string[]) => states.includes(low(v));

/** Whose move it is: Student → Faculty → Partner (when named) → CIEL PK → Complete. A rejection stops with whoever rejected it. */
export function sciStage(row: object): SciStage {
    const x = row as Rec;
    const status = low(x.opportunityStatus);
    const stage = low(x.workflowStage);
    if (status === "draft" || x.linkedDraft === true) return "Student";
    if (stage === "revision" || status === "revision" || [x.facultyApprovalStatus, x.partnerApprovalStatus, x.adminApprovalStatus].some((v) => lineIs(v, "revision_requested"))) return "Student";
    if (isRejected(x)) {
        if (lineIs(x.facultyApprovalStatus, "rejected")) return "Faculty";
        if (lineIs(x.partnerApprovalStatus, "rejected")) return "Partner";
        return "CIEL PK";
    }
    if (isLive(x)) return "Complete";
    if (stage === "pending_faculty" || status === "pending_faculty") return "Faculty";
    if (stage === "pending_partner" || status === "pending_partner") return "Partner";
    if (stage === "pending_admin" || status === "pending_approval") return "CIEL PK";
    if (lineIs(x.facultyApprovalStatus, "pending")) return "Faculty";
    if (x.requiresPartnerApproval === true && lineIs(x.partnerApprovalStatus, "pending")) return "Partner";
    return "CIEL PK";
}

export const SCI_DECISION_OPTIONS: ListFilterOption[] = [
    { id: "not_submitted", label: "Not submitted" },
    { id: "pending", label: "Pending" },
    { id: "approved", label: "Approved" },
    { id: "revision_requested", label: "Revision requested" },
    { id: "rejected", label: "Rejected" },
    { id: "not_required", label: "Not required" },
];

/** The faculty line of the approval chain ("Not required" when CIEL PK or a faculty member created the listing). */
export function sciFacultyDecision(row: object): string {
    const x = row as Rec;
    if (low(x.opportunityStatus) === "draft" || x.linkedDraft === true) return "not_submitted";
    const line = low(x.facultyApprovalStatus);
    if (["approved", "rejected", "revision_requested", "pending"].includes(line)) return line;
    if (["not_applicable", "not_required", "skipped"].includes(line)) return "not_required";
    return "pending";
}

export const SCI_PARTNER_STATUS_OPTIONS: ListFilterOption[] = [
    { id: "not_required", label: "Not required" },
    { id: "not_started", label: "Not started" },
    { id: "pending", label: "Pending" },
    { id: "approved", label: "Approved" },
    { id: "revision_requested", label: "Revision requested" },
    { id: "rejected", label: "Rejected" },
];

/** The partner line: not required (no partner), not started (still before the partner), pending, or decided. */
export function sciPartnerStatus(row: object): string {
    const x = row as Rec;
    const line = low(x.partnerApprovalStatus);
    if (x.requiresPartnerApproval === false || ["not_applicable", "not_required", "skipped"].includes(line)) return "not_required";
    if (["approved", "rejected", "revision_requested"].includes(line)) return line;
    const stage = sciStage(row);
    return stage === "Student" || stage === "Faculty" ? "not_started" : "pending";
}

export const SCI_NO_PARTNER = "No partner";

/** The partner organisation named on the listing, or "No partner". */
export function sciPartner(row: object): string {
    const x = row as Rec;
    const org = obj(x.partnerOrganization);
    return s(org.organization_name) || s(org.name) || s(obj(x.supervision).partner_org_name) || (x.requiresPartnerApproval === true ? s(x.partnerName) : "") || SCI_NO_PARTNER;
}

/** "Fall 2026": the listing's semester with the year the project starts (else when it was created). */
export function sciSemester(row: object): string | null {
    const x = row as Rec;
    const day = [x.projectStartDate, x.createdAt].map((v) => s(v).slice(0, 10)).find((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
    if (!day) return null;
    const stated = s(x.semester);
    const term = /spring|summer|fall/i.test(stated) ? stated.charAt(0).toUpperCase() + stated.slice(1).toLowerCase() : qciSemester({ activityDate: day })?.split(" ")[0];
    return `${term} ${day.slice(0, 4)}`;
}

const sciLastActivity = (row: object) => {
    const x = row as Rec;
    return [x.updatedAt, x.waitingSince, x.createdAt].map(s).filter(Boolean).sort().pop() ?? "";
};

export function sciReviewFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search opportunities",
            placeholder: "Title, ID or student name",
            get: (row) => {
                const x = r(row);
                return [x.projectTitle, x.publicCode, x.studentName, x.studentId, x.studentEmail, sciPartner(row), s(obj(x.location).city)];
            },
        },
        { kind: "select", id: "semester", label: "Semester / year", allLabel: "All semesters", sortOptions: compareSemesters, get: (row) => sciSemester(row) },
        { kind: "select", id: "department", label: "Department", allLabel: "All departments", get: (row) => s(r(row).studentFaculty) },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => sciPartner(row) },
        { kind: "select", id: "student", label: "Student / team lead", allLabel: "All students", advanced: true, get: (row) => (s(r(row).studentName) === "—" ? "" : s(r(row).studentName)) },
        { kind: "select", id: "programme", label: "Degree programme", allLabel: "All programmes", advanced: true, get: (row) => s(r(row).studentProgramme) },
        { kind: "select", id: "sdg", label: "SDG", allLabel: "All SDGs", multi: true, advanced: true, get: (row) => sdgList(arr(r(row).sdgIds), r(row).sdg) },
        { kind: "select", id: "city", label: "City", allLabel: "All cities", advanced: true, get: (row) => s(obj(r(row).location).city) },
        { kind: "select", id: "stage", label: "Approval stage", allLabel: "All stages", advanced: true, options: SCI_STAGES.map((x) => ({ id: x, label: x })), get: (row) => sciStage(row) },
        { kind: "select", id: "decision", label: "Faculty decision", allLabel: "All decisions", advanced: true, options: SCI_DECISION_OPTIONS, get: (row) => sciFacultyDecision(row) },
        { kind: "select", id: "partnerStatus", label: "Partner status", allLabel: "All", advanced: true, options: SCI_PARTNER_STATUS_OPTIONS, get: (row) => sciPartnerStatus(row) },
        {
            kind: "dateRange",
            id: "date",
            label: "Date type",
            advanced: true,
            get: (row) => r(row).createdAt,
            bases: [
                { id: "created", label: "Created", get: (row) => r(row).createdAt },
                { id: "start", label: "Project start", get: (row) => r(row).projectStartDate },
                { id: "end", label: "Project end", get: (row) => r(row).projectEndDate },
                { id: "last", label: "Last activity", get: (row) => sciLastActivity(row) },
            ],
        },
    ];
}

export const SCI_SORTS: ListFilterOption[] = [
    { id: "latest", label: "Latest activity" },
    { id: "oldest", label: "Oldest activity first" },
    { id: "start", label: "Upcoming project start" },
    { id: "title", label: "Title A–Z" },
];

export function sortSci<T extends object>(rows: ReadonlyArray<T>, sort: string): T[] {
    const r = (row: T) => row as unknown as Rec;
    const out = [...rows];
    if (sort === "title") return out.sort((a, b) => s(r(a).projectTitle).localeCompare(s(r(b).projectTitle)));
    // Soonest start first; a record without a start date goes last.
    if (sort === "start") return out.sort((a, b) => (s(r(a).projectStartDate) || "9999").localeCompare(s(r(b).projectStartDate) || "9999"));
    const dir = sort === "oldest" ? 1 : -1;
    return out.sort((a, b) => dir * sciLastActivity(a).localeCompare(sciLastActivity(b)));
}

export function sciCsv(rows: ReadonlyArray<{ reviewTab: ReviewOpportunityTab }>): string {
    const label = (options: ListFilterOption[], id: string) => options.find((o) => o.id === id)?.label ?? id;
    const header = [
        "Opportunity ID",
        "Title",
        "Status",
        "Approval stage",
        "Faculty decision",
        "Partner status",
        "Student / team lead",
        "Department",
        "Degree programme",
        "Semester",
        "Partner organisation",
        "SDGs",
        "City",
        "Project start",
        "Project end",
        "Created",
        "Last activity",
    ];
    const lines = rows.map((row) => {
        const x = row as unknown as Rec;
        return [
            s(x.publicCode),
            s(x.projectTitle),
            REVIEW_OPPORTUNITY_TABS.find((t) => t.id === row.reviewTab)?.label ?? row.reviewTab,
            sciStage(row),
            label(SCI_DECISION_OPTIONS, sciFacultyDecision(row)),
            label(SCI_PARTNER_STATUS_OPTIONS, sciPartnerStatus(row)),
            s(x.studentName),
            s(x.studentFaculty),
            s(x.studentProgramme),
            sciSemester(row) ?? "",
            sciPartner(row),
            sdgList(arr(x.sdgIds), x.sdg).join("; "),
            s(obj(x.location).city),
            s(x.projectStartDate),
            s(x.projectEndDate),
            s(x.createdAt).slice(0, 10),
            sciLastActivity(row).slice(0, 10),
        ];
    });
    return [header, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n");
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
