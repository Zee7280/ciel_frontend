/**
 * CIEL PK Project & Report Centre (admin Community Service → Community Service Projects): status
 * tabs, filters, monitoring alerts and the query string for
 * `GET /api/v1/admin/community-service/report-centre`. The server builds, filters, counts, sorts
 * and pages the rows; this module only describes and encodes them, plus the card wording and CSV.
 * No imports, so `node --test` can load it directly.
 */

export type ReportCentreStatus =
    | "not_started"
    | "in_progress"
    | "ready"
    | "under_review"
    | "action_required"
    | "verified"
    | "closed";

export type ReportCentreTab = "all" | ReportCentreStatus;

/** The page's tabs: the eight report statuses plus the two CIEL PK views that predate them. */
export type ProjectsTab = ReportCentreTab | "approval" | "tracking";

export const REPORT_CENTRE_TABS: { id: ReportCentreTab; label: string; hint: string }[] = [
    {
        id: "all",
        label: "All projects",
        hint: "All published community service opportunities, including archived records. One row per project/report instance.",
    },
    { id: "not_started", label: "Not started", hint: "Published opportunity with no initiated report." },
    {
        id: "in_progress",
        label: "In progress",
        hint: "Initiated report with incomplete sections or unresolved submission checks.",
    },
    {
        id: "ready",
        label: "Ready to submit",
        hint: "All applicable sections and submission checks passed; not formally submitted.",
    },
    {
        id: "under_review",
        label: "Under review",
        hint: "Formally submitted; awaiting applicable review, assessment or verification.",
    },
    {
        id: "action_required",
        label: "Action required",
        hint: "Returned for correction; current owner must resolve recorded feedback.",
    },
    { id: "verified", label: "Verified", hint: "Final CIEL assessment and applicable verification completed." },
    {
        id: "closed",
        label: "Closed / archived",
        hint: "Formally closed or archived. A report CIEL PK closed keeps its recorded reason and earlier verification; a listing closed before anyone reported has no reason recorded.",
    },
];

const REPORT_TAB_IDS = REPORT_CENTRE_TABS.map((t) => t.id) as string[];

/** Old `?tab=` values of this view, mapped to today's tabs. */
const PROJECT_TAB_ALIASES: Record<string, ProjectsTab> = {
    progress: "in_progress",
    active: "under_review",
    review: "under_review",
    submitted: "under_review",
    revision: "action_required",
    action: "action_required",
    archived: "closed",
};

/** A `?tab=` value as a projects tab; anything unknown opens All projects. */
export function parseProjectsTab(raw: string | null | undefined): ProjectsTab {
    const value = String(raw ?? "")
        .trim()
        .toLowerCase();
    if (value === "approval" || value === "tracking") return value;
    if (REPORT_TAB_IDS.includes(value)) return value as ReportCentreTab;
    return PROJECT_TAB_ALIASES[value] ?? "all";
}

export const isReportCentreTab = (tab: ProjectsTab): tab is ReportCentreTab => REPORT_TAB_IDS.includes(tab);

export type ReportCentreSort = "recent" | "old" | "deadline" | "low";

export const REPORT_CENTRE_SORTS: { id: ReportCentreSort; label: string }[] = [
    { id: "recent", label: "Recent activity" },
    { id: "old", label: "Oldest activity" },
    { id: "deadline", label: "Nearest deadline" },
    { id: "low", label: "Lowest completion" },
];

export type ReportCentreQuick =
    | "inactive"
    | "low"
    | "full"
    | "hours"
    | "attendance"
    | "evidence"
    | "partners"
    | "resources"
    | "sustain"
    | "ending"
    | "ended"
    | "due"
    | "overdue"
    | "delayed";

/** Smart monitoring · operational alerts. */
export const REPORT_CENTRE_QUICK_FILTERS: { id: ReportCentreQuick; label: string }[] = [
    { id: "inactive", label: "Inactive ≥7 days" },
    { id: "low", label: "Below 50%" },
    { id: "full", label: "100% not submitted" },
    { id: "hours", label: "Insufficient verified hours" },
    { id: "attendance", label: "Attendance unverified" },
    { id: "evidence", label: "Missing evidence" },
    { id: "partners", label: "Missing partnerships" },
    { id: "resources", label: "Incomplete resources" },
    { id: "sustain", label: "Sustainability incomplete" },
    { id: "ending", label: "Ending within 7 days" },
    { id: "ended", label: "Fieldwork ended · reporting open" },
    { id: "due", label: "Deadline within 7 days" },
    { id: "overdue", label: "Overdue reports" },
    { id: "delayed", label: "Review delayed ≥5 days" },
];

export const REPORT_SECTION_NAMES = [
    "Participation & team",
    "Community problem",
    "SDG & contribution",
    "Activities & outputs",
    "Outcomes",
    "Resources",
    "Partnerships",
    "Evidence",
    "Reflection & skills",
    "Sustainability",
] as const;

type Option = { id: string; label: string };

export const CREATOR_OPTIONS: Option[] = [
    { id: "student", label: "Student" },
    { id: "faculty", label: "Faculty" },
    { id: "organization", label: "Partner organization" },
    { id: "ciel", label: "CIEL PK" },
];

export const OWNER_ROLE_OPTIONS: Option[] = [
    { id: "team_lead", label: "Team lead" },
    { id: "individual", label: "Individual student" },
    { id: "creator", label: "Opportunity creator (no report yet)" },
];

export const RESOURCE_OPTIONS: Option[] = [
    { id: "cash", label: "Cash / funding declared" },
    { id: "in_kind", label: "In-kind declared" },
    { id: "none", label: "No resources used" },
    { id: "not_declared", label: "Not yet declared" },
];

export const TEAM_SIZE_OPTIONS: Option[] = [
    { id: "1-2", label: "1–2" },
    { id: "3-4", label: "3–4" },
    { id: "5+", label: "5+" },
];

export const PROGRESS_OPTIONS: Option[] = [
    { id: "0-25", label: "0–25%" },
    { id: "26-50", label: "26–50%" },
    { id: "51-75", label: "51–75%" },
    { id: "76-99", label: "76–99%" },
    { id: "100", label: "100%" },
];

export const DATE_FIELD_OPTIONS: Option[] = [
    { id: "start", label: "Project start date" },
    { id: "end", label: "Project end date" },
];

export const SDG_OPTIONS: Option[] = Array.from({ length: 17 }, (_, i) => ({ id: String(i + 1), label: `SDG ${i + 1}` }));

export type ReportCentreFilters = {
    q: string;
    institution: string[];
    department: string[];
    program: string[];
    instructor: string[];
    partner: string[];
    creator: string[];
    owner_role: string[];
    work_type: string[];
    sdg: string[];
    sdg_target: string[];
    city: string[];
    mode: string[];
    visibility: string[];
    required_hours: string[];
    resource: string[];
    team_size: string;
    progress: string;
    incomplete_section: string;
    date_field: string;
    date_from: string;
    date_to: string;
    // Status-specific: sent only with their tab.
    lifecycle: string;
    attendance: string;
    idle: string;
    blocker: string;
    payment: string;
    badge: string[];
    score: string;
    certificate: string;
    follow_up: string;
};

export const EMPTY_REPORT_CENTRE_FILTERS: ReportCentreFilters = {
    q: "",
    institution: [],
    department: [],
    program: [],
    instructor: [],
    partner: [],
    creator: [],
    owner_role: [],
    work_type: [],
    sdg: [],
    sdg_target: [],
    city: [],
    mode: [],
    visibility: [],
    required_hours: [],
    resource: [],
    team_size: "",
    progress: "",
    incomplete_section: "",
    date_field: "start",
    date_from: "",
    date_to: "",
    lifecycle: "",
    attendance: "",
    idle: "",
    blocker: "",
    payment: "",
    badge: [],
    score: "",
    certificate: "",
    follow_up: "",
};

export type ListFilterKey = {
    [K in keyof ReportCentreFilters]: ReportCentreFilters[K] extends string[] ? K : never;
}[keyof ReportCentreFilters];

/** The always-visible main filters (spec: Institution … Partner organization). */
export const MAIN_FILTERS: { key: ListFilterKey; label: string; facet: string }[] = [
    { key: "institution", label: "Institution", facet: "institutions" },
    { key: "department", label: "Department", facet: "departments" },
    { key: "program", label: "Degree program", facet: "programs" },
    { key: "instructor", label: "Instructor", facet: "instructors" },
    { key: "partner", label: "Partner organization", facet: "partners" },
];

type StatusFilterKey = "lifecycle" | "attendance" | "idle" | "blocker" | "payment" | "badge" | "score" | "certificate" | "follow_up";

export type StatusFilter = { key: StatusFilterKey; label: string; options: Option[] };

const IDLE = (label: string): StatusFilter => ({
    key: "idle",
    label,
    options: [
        { id: "3", label: "3+ days" },
        { id: "7", label: "7+ days" },
        { id: "14", label: "14+ days" },
        { id: "30", label: "30+ days" },
    ],
});
const PAYMENT: StatusFilter = {
    key: "payment",
    label: "Payment status",
    options: [
        { id: "cleared", label: "Cleared" },
        { id: "pending", label: "Pending" },
        { id: "not_applicable", label: "Not applicable" },
    ],
};

/** Filters that belong to one status tab (spec "status-specific filters"). Badge options come from the server. */
export const STATUS_FILTERS: Partial<Record<ReportCentreStatus, StatusFilter[]>> = {
    not_started: [
        {
            key: "lifecycle",
            label: "Project lifecycle",
            options: [
                { id: "upcoming", label: "Upcoming" },
                { id: "ongoing", label: "Ongoing" },
                { id: "ended", label: "Ended" },
            ],
        },
        {
            key: "attendance",
            label: "Attendance recorded",
            options: [
                { id: "none", label: "None logged" },
                { id: "pending", label: "Pending verification" },
                { id: "verified", label: "All logged hours verified" },
            ],
        },
        IDLE("Days since publication"),
    ],
    in_progress: [
        IDLE("Inactivity duration"),
        {
            key: "attendance",
            label: "Attendance status",
            options: [
                { id: "none", label: "None logged" },
                { id: "pending", label: "Pending verification" },
                { id: "verified", label: "All logged hours verified" },
                { id: "insufficient", label: "Insufficient verified hours" },
            ],
        },
        {
            key: "blocker",
            label: "Submission blocker",
            options: [
                { id: "has", label: "Has blocker" },
                { id: "none", label: "No extra blocker" },
            ],
        },
    ],
    ready: [PAYMENT],
    under_review: [IDLE("Review duration"), PAYMENT],
    action_required: [IDLE("Days awaiting correction")],
    verified: [
        { key: "badge", label: "CII badge", options: [] },
        {
            key: "score",
            label: "CII score",
            options: [
                { id: "below70", label: "Below 70" },
                { id: "70-84", label: "70–84" },
                { id: "85+", label: "85+" },
            ],
        },
        {
            key: "certificate",
            label: "Certificate status",
            options: [
                { id: "issued", label: "Issued" },
                { id: "not_issued", label: "Not issued" },
            ],
        },
        {
            key: "follow_up",
            label: "Follow-up status",
            options: [
                { id: "upcoming", label: "Upcoming" },
                { id: "due", label: "Due / overdue" },
                { id: "not_scheduled", label: "Not scheduled" },
            ],
        },
    ],
};

const STATUS_FILTER_KEYS: StatusFilterKey[] = [
    "lifecycle",
    "attendance",
    "idle",
    "blocker",
    "payment",
    "badge",
    "score",
    "certificate",
    "follow_up",
];

/** The same filters with every status-specific value cleared (on a tab change). */
export function withoutStatusFilters(filters: ReportCentreFilters): ReportCentreFilters {
    const next = { ...filters };
    for (const key of STATUS_FILTER_KEYS) {
        if (key === "badge") next.badge = [];
        else next[key] = "";
    }
    return next;
}

const LIST_KEYS = Object.keys(EMPTY_REPORT_CENTRE_FILTERS).filter((k) =>
    Array.isArray(EMPTY_REPORT_CENTRE_FILTERS[k as keyof ReportCentreFilters]),
) as ListFilterKey[];

/** Names that may hold a comma (institutions, partners…) go as repeated params; ids as a comma list. */
const COMMA_LIST_KEYS: ListFilterKey[] = ["creator", "owner_role", "sdg", "sdg_target", "required_hours", "resource"];

export function buildReportCentreQuery(
    tab: ReportCentreTab,
    filters: ReportCentreFilters,
    opts: { quick?: ReportCentreQuick | ""; sort?: ReportCentreSort; page?: number; pageSize?: number; exportAll?: boolean } = {},
): string {
    const params = new URLSearchParams();
    if (tab !== "all") params.set("status", tab);
    const statusKeys = new Set(tab === "all" ? [] : (STATUS_FILTERS[tab] ?? []).map((f) => f.key));
    const q = filters.q.trim();
    if (q) params.set("q", q);
    for (const key of LIST_KEYS) {
        if (STATUS_FILTER_KEYS.includes(key as StatusFilterKey) && !statusKeys.has(key as StatusFilterKey)) continue;
        const values = filters[key].map((v) => v.trim()).filter(Boolean);
        if (!values.length) continue;
        if (COMMA_LIST_KEYS.includes(key)) params.set(key, values.join(","));
        else for (const v of values) params.append(key, v);
    }
    for (const key of ["team_size", "progress", "incomplete_section"] as const) {
        if (filters[key]) params.set(key, filters[key]);
    }
    if (filters.date_from || filters.date_to) {
        params.set("date_field", filters.date_field === "end" ? "end" : "start");
        if (filters.date_from) params.set("date_from", filters.date_from);
        if (filters.date_to) params.set("date_to", filters.date_to);
    }
    for (const key of STATUS_FILTER_KEYS) {
        if (key === "badge" || !statusKeys.has(key)) continue;
        if (filters[key]) params.set(key, filters[key]);
    }
    if (opts.quick) params.set("quick", opts.quick);
    params.set("sort", opts.sort || "recent");
    if (opts.exportAll) params.set("export", "1");
    else {
        params.set("page", String(Math.max(1, opts.page || 1)));
        params.set("page_size", String(opts.pageSize || 12));
    }
    return params.toString();
}

const optionLabel = (options: Option[], id: string) => options.find((o) => o.id === id)?.label ?? id;

/** One removable chip per active filter value (status-specific ones only with their tab). */
export function reportCentreChips(
    tab: ReportCentreTab,
    filters: ReportCentreFilters,
): { key: keyof ReportCentreFilters; value?: string; label: string }[] {
    const chips: { key: keyof ReportCentreFilters; value?: string; label: string }[] = [];
    const named: Partial<Record<ListFilterKey, [string, Option[]?]>> = {
        institution: ["Institution"],
        department: ["Department"],
        program: ["Program"],
        instructor: ["Instructor"],
        partner: ["Partner"],
        creator: ["Creator", CREATOR_OPTIONS],
        owner_role: ["Owner", OWNER_ROLE_OPTIONS],
        work_type: ["Work"],
        sdg: ["SDG"],
        sdg_target: ["Target"],
        city: ["City"],
        mode: ["Mode"],
        visibility: ["Visibility"],
        required_hours: ["Hours"],
        resource: ["Resources", RESOURCE_OPTIONS],
    };
    if (filters.q.trim()) chips.push({ key: "q", label: `Search: ${filters.q.trim()}` });
    for (const key of LIST_KEYS) {
        const meta = named[key];
        if (!meta) continue;
        for (const v of filters[key]) chips.push({ key, value: v, label: `${meta[0]}: ${meta[1] ? optionLabel(meta[1], v) : v}` });
    }
    if (filters.team_size) chips.push({ key: "team_size", label: `Team: ${optionLabel(TEAM_SIZE_OPTIONS, filters.team_size)}` });
    if (filters.progress) chips.push({ key: "progress", label: `Completion: ${optionLabel(PROGRESS_OPTIONS, filters.progress)}` });
    if (filters.incomplete_section) chips.push({ key: "incomplete_section", label: `Incomplete: ${filters.incomplete_section}` });
    const dateName = filters.date_field === "end" ? "End" : "Start";
    if (filters.date_from) chips.push({ key: "date_from", label: `${dateName} from ${filters.date_from}` });
    if (filters.date_to) chips.push({ key: "date_to", label: `${dateName} to ${filters.date_to}` });
    if (tab !== "all") {
        for (const f of STATUS_FILTERS[tab] ?? []) {
            if (f.key === "badge") {
                for (const v of filters.badge) chips.push({ key: "badge", value: v, label: `Badge: ${v}` });
            } else if (filters[f.key]) {
                chips.push({ key: f.key, label: `${f.label}: ${optionLabel(f.options, filters[f.key])}` });
            }
        }
    }
    return chips;
}

export function removeReportCentreChip(
    filters: ReportCentreFilters,
    chip: { key: keyof ReportCentreFilters; value?: string },
): ReportCentreFilters {
    const current = filters[chip.key];
    if (Array.isArray(current)) return { ...filters, [chip.key]: current.filter((v) => v !== chip.value) };
    return { ...filters, [chip.key]: chip.key === "date_field" ? "start" : "" };
}

// ---------------------------------------------------------------------------------------------
// Rows

export type ReportCentreMember = {
    name: string;
    logged_hours: number;
    approved_hours: number;
    pending_sessions: number;
    sessions: number;
};

export type ReportCentreRow = {
    key: string;
    project_id: string;
    opportunity_code: string;
    report_id: string | null;
    report_code: string | null;
    title: string;
    category: string;
    institution: string | null;
    department: string | null;
    program: string | null;
    instructor: string | null;
    partner: string | null;
    creator_type: string;
    owner_name: string;
    owner_email: string | null;
    owner_whatsapp: string | null;
    owner_role: "team_lead" | "individual" | "creator";
    work_types: string[];
    sdgs: string[];
    sdg_target: string | null;
    city: string | null;
    mode: string | null;
    visibility: string | null;
    required_hours: number;
    team_size: number;
    members: ReportCentreMember[];
    sections_complete: number;
    sections_total: number;
    progress_pct: number;
    incomplete_sections: string[];
    status: ReportCentreStatus;
    raw_status: string | null;
    admin_feedback: string | null;
    close_reason: string | null;
    published_at: string | null;
    start_date: string | null;
    end_date: string | null;
    report_deadline: string | null;
    last_activity_at: string | null;
    submitted_at: string | null;
    returned_at: string | null;
    verified_at: string | null;
    closed_at: string | null;
    payment: "cleared" | "pending" | "not_applicable";
    cii_score: number | null;
    cii_badge: string | null;
    certificate_code: string | null;
    follow_up_due: string | null;
    follow_up: "upcoming" | "due" | "completed" | "not_scheduled";
    resources: string[];
    last_reminder_at: string | null;
};

export type ReportCentreFacets = {
    institutions: string[];
    departments: string[];
    programs: string[];
    instructors: string[];
    partners: string[];
    work_types: string[];
    sdg_targets: string[];
    cities: string[];
    modes: string[];
    visibilities: string[];
    required_hours: number[];
    badges: string[];
};

export type ReportCentreResponse = {
    today: string;
    data: ReportCentreRow[];
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
    counts: Record<ReportCentreTab, number>;
    quick_counts: Record<ReportCentreQuick, number>;
    metrics: { institutions: number; published: number; in_progress: number; ready: number; verified: number };
    facets: ReportCentreFacets;
};

export const STATUS_LABEL: Record<ReportCentreStatus, string> = {
    not_started: "Not started",
    in_progress: "In progress",
    ready: "Ready to submit",
    under_review: "Under review",
    action_required: "Action required",
    verified: "Verified",
    closed: "Closed / archived",
};

export const OPEN_STATUSES: ReportCentreStatus[] = ["not_started", "in_progress", "ready", "action_required"];

const DAY_MS = 86_400_000;

/** Calendar day (YYYY-MM-DD) of a timestamp in Pakistan time; a bare date passes through. */
export function pkDay(value: string | null | undefined): string | null {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms + 5 * 3_600_000).toISOString().slice(0, 10) : null;
}

export function daysBetween(from: string | null | undefined, to: string): number | null {
    const day = pkDay(from);
    if (!day) return null;
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / DAY_MS);
}

/** "12 Dec 2026" (or "—"). */
export function formatDay(value: string | null | undefined): string {
    const day = pkDay(value);
    if (!day) return "—";
    const [y, m, d] = day.split("-").map(Number);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d} ${months[m - 1]} ${y}`;
}

/** Attendance and reporting windows, as on the spec card. */
export function windowLabels(row: ReportCentreRow, today: string): { attendance: string; report: string; tone: "late" | "grace" | "" } {
    const open = OPEN_STATUSES.includes(row.status);
    const attendance =
        row.start_date && row.start_date > today ? "Not yet open" : row.end_date && row.end_date < today ? "Clock-in closed" : "Clock-in open";
    let report = "Reporting open";
    let tone: "late" | "grace" | "" = "";
    if (row.status === "closed") report = "Archived";
    else if (row.status === "verified") report = "Verified";
    else if (row.status === "under_review") report = "Submitted · under review";
    else if (row.report_deadline && row.report_deadline < today) {
        report = "Overdue · contact CIEL";
        tone = open ? "late" : "";
    } else if (row.end_date && row.end_date < today && row.report_deadline) {
        const left = daysBetween(today, row.report_deadline) ?? 0;
        report = `${left} day${left === 1 ? "" : "s"} left to report`;
        tone = open ? "grace" : "";
    }
    return { attendance, report, tone };
}

export const hoursMetCount = (row: ReportCentreRow) => row.members.filter((m) => m.approved_hours >= row.required_hours).length;

/** Heading and text of the card's bottom box: outcome, closure, review, correction or what is left. */
export function cardOutcome(row: ReportCentreRow, today: string): { title: string; text: string } {
    switch (row.status) {
        case "verified":
            return {
                title: "Verified outcome",
                text: [row.cii_score !== null ? `CII ${row.cii_score}` : "CII not recorded", row.cii_badge].filter(Boolean).join(" · "),
            };
        case "closed":
            return {
                title: "Closure",
                text: row.close_reason || (row.report_id ? "Closed by CIEL PK" : "Listing closed before a report was started · no reason recorded"),
            };
        case "under_review": {
            const days = daysBetween(row.submitted_at, today);
            return {
                title: "Current reviewer",
                text: `CIEL PK${days !== null ? ` · submitted ${days} day${days === 1 ? "" : "s"} ago` : ""}${row.payment === "pending" ? " · fee pending" : ""}`,
            };
        }
        case "action_required":
            return { title: "Correction required", text: row.admin_feedback || "Returned by CIEL PK for correction" };
        case "ready":
            return { title: "Next action", text: "Formally submit report" };
        case "not_started":
            return { title: "Outstanding requirements", text: row.owner_role === "creator" ? "No student has joined yet" : "Initiate report" };
        default: {
            const blockers: string[] = [];
            if (row.incomplete_sections.length) blockers.push(row.incomplete_sections.slice(0, 3).join(", "));
            if (row.members.some((m) => m.approved_hours < row.required_hours)) blockers.push("Verified hours incomplete");
            else if (row.members.some((m) => m.pending_sessions > 0)) blockers.push("Attendance awaiting verification");
            return { title: "Outstanding requirements", text: blockers.join(" · ") || "Check remaining validations" };
        }
    }
}

/** Where the admin opens the row: the report review page, else the opportunity listing. */
export function reportCentreHref(row: ReportCentreRow): string {
    return row.report_id
        ? `/dashboard/admin/reports/verify/${encodeURIComponent(row.report_id)}`
        : `/opportunities/${encodeURIComponent(row.project_id)}`;
}

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@\t\r]/.test(text) ? `"${text.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"` : text;
};

export const REPORT_CENTRE_CSV_HEADER = [
    "Opportunity code",
    "Report code",
    "Title",
    "Status",
    "Institution",
    "Department",
    "Degree program",
    "Instructor",
    "Partner",
    "Report owner",
    "Owner role",
    "Owner email",
    "Team size",
    "Completion %",
    "Sections complete",
    "Incomplete sections",
    "Hours met",
    "Required hours",
    "SDGs",
    "City",
    "Start date",
    "End date",
    "Report deadline",
    "Last activity",
    "Submitted",
    "CII score",
    "CII badge",
    "Certificate",
    "Closure reason",
];

export function reportCentreCsv(rows: ReportCentreRow[]): string {
    const lines = [REPORT_CENTRE_CSV_HEADER.join(",")];
    for (const r of rows) {
        lines.push(
            [
                r.opportunity_code,
                r.report_code,
                r.title,
                STATUS_LABEL[r.status],
                r.institution,
                r.department,
                r.program,
                r.instructor,
                r.partner,
                r.owner_name,
                r.owner_role.replace("_", " "),
                r.owner_email,
                r.team_size,
                r.progress_pct,
                `${r.sections_complete}/${r.sections_total}`,
                r.incomplete_sections.join("; "),
                `${hoursMetCount(r)}/${r.members.length}`,
                r.required_hours,
                r.sdgs.map((n) => `SDG ${n}`).join("; "),
                r.city,
                r.start_date,
                r.end_date,
                r.report_deadline,
                pkDay(r.last_activity_at),
                pkDay(r.submitted_at),
                r.cii_score,
                r.cii_badge,
                r.certificate_code,
                r.close_reason,
            ]
                .map(csvCell)
                .join(","),
        );
    }
    return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Saved views (this browser only)

export const REPORT_CENTRE_VIEW_KEY = "ciel.admin.reportCentre.savedView.v1";

export type ReportCentreSavedView = {
    tab: ReportCentreTab;
    filters: ReportCentreFilters;
    quick: ReportCentreQuick | "";
    sort: ReportCentreSort;
    layout: "cards" | "table";
};

/** A stored view, with unknown keys dropped and missing ones filled; null when unreadable. */
export function parseSavedView(raw: string | null | undefined): ReportCentreSavedView | null {
    if (!raw) return null;
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!data || typeof data !== "object") return null;
    const v = data as Record<string, unknown>;
    const src = v.filters && typeof v.filters === "object" ? (v.filters as Record<string, unknown>) : {};
    const filters = { ...EMPTY_REPORT_CENTRE_FILTERS };
    for (const key of Object.keys(filters) as (keyof ReportCentreFilters)[]) {
        const value = src[key];
        if (Array.isArray(filters[key])) {
            if (Array.isArray(value)) (filters as Record<string, unknown>)[key] = value.filter((x) => typeof x === "string").slice(0, 60);
        } else if (typeof value === "string") {
            (filters as Record<string, unknown>)[key] = value.slice(0, 200);
        }
    }
    const tab = parseProjectsTab(typeof v.tab === "string" ? v.tab : "");
    const quick = REPORT_CENTRE_QUICK_FILTERS.some((q) => q.id === v.quick) ? (v.quick as ReportCentreQuick) : "";
    const sort = REPORT_CENTRE_SORTS.some((s) => s.id === v.sort) ? (v.sort as ReportCentreSort) : "recent";
    return {
        tab: isReportCentreTab(tab) ? tab : "all",
        filters,
        quick,
        sort,
        layout: v.layout === "table" ? "table" : "cards",
    };
}
