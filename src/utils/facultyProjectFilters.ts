/**
 * Faculty Community Service → Community Service Projects filters (Basic, Academic & supervision,
 * SDGs & partnerships, Progress & advanced), the tabs, sort, chips and CSV. Pure and import-free,
 * so the page and the tests share one rule set.
 *
 * Rows are the faculty tracking cards (one per team / project, see facultyTeamTracking) and the
 * "In progress" draft rows. Faculty only ever see listing-level facts, progress counts and hours.
 */

/** Fields a project card or draft row may carry (all optional on older backends). */
export type FacultyFilterRow = {
    id: string;
    project_id?: string | null;
    project_title?: string | null;
    project_code?: string | null;
    report_code?: string | null;
    student_name?: string | null;
    student_programme?: string | null;
    student_faculty?: string | null;
    /** Every student on a folded team / project card, with their programme and department. */
    member_academics?: Array<{ name: string; programme?: string | null; faculty?: string | null }>;
    team_members?: Array<{ name: string }>;
    organization_name?: string | null;
    supervisor_name?: string | null;
    sdgs?: string[] | null;
    city?: string | null;
    academic_year?: number | null;
    semester?: string | null;
    co_faculty?: string[] | null;
    partner_types?: string[] | null;
    project_start_date?: string | null;
    project_end_date?: string | null;
    reporting_close_date?: string | null;
    report_submitted_at?: string | null;
    submission_date?: string | null;
    last_activity_at?: string | null;
    updated_at?: string | null;
    started_at?: string | null;
    report_stage?: string | null;
    report_id?: string | null;
    status?: string | null;
    hours?: number | null;
    required_hours?: number | null;
    member_hours?: Array<{ name: string; hours: number; required: number }> | null;
    pending_sessions?: number | null;
};

export type Option = { id: string; label: string };

export type DateType = "activity" | "start" | "end" | "submission" | "deadline";
export const DATE_TYPE_OPTIONS: { id: DateType; label: string }[] = [
    { id: "activity", label: "Last activity" },
    { id: "start", label: "Project start" },
    { id: "end", label: "Project end" },
    { id: "submission", label: "Report submission" },
    { id: "deadline", label: "Report deadline" },
];

export type ProjectStatus = "upcoming" | "active" | "ended";
export const PROJECT_STATUS_OPTIONS: { id: ProjectStatus; label: string }[] = [
    { id: "upcoming", label: "Upcoming" },
    { id: "active", label: "Active" },
    { id: "ended", label: "Ended" },
];

export type ReportStatus = "not_started" | "in_progress" | "under_review" | "action_required" | "verified";
export const REPORT_STATUS_OPTIONS: { id: ReportStatus; label: string }[] = [
    { id: "not_started", label: "Not started" },
    { id: "in_progress", label: "In progress" },
    { id: "under_review", label: "Under review" },
    { id: "action_required", label: "Action required" },
    { id: "verified", label: "Verified" },
];

export type HoursStatus = "not_started" | "below" | "completed";
export const HOURS_STATUS_OPTIONS: { id: HoursStatus; label: string }[] = [
    { id: "not_started", label: "Not started" },
    { id: "below", label: "Below requirement" },
    { id: "completed", label: "Requirement completed" },
];

export type Attention = "inactive" | "overdue" | "pending_verification" | "approaching";
export const ATTENTION_OPTIONS: { id: Attention; label: string }[] = [
    { id: "inactive", label: "Inactive" },
    { id: "overdue", label: "Overdue" },
    { id: "pending_verification", label: "Pending verification" },
    { id: "approaching", label: "Approaching deadline" },
];

export type Semester = "Spring" | "Summer" | "Fall";
export const SEMESTER_OPTIONS: { id: Semester; label: string }[] = [
    { id: "Spring", label: "Spring" },
    { id: "Summer", label: "Summer" },
    { id: "Fall", label: "Fall" },
];

export type PartnershipStatus = "with" | "without";
export const PARTNERSHIP_OPTIONS: { id: PartnershipStatus; label: string }[] = [
    { id: "with", label: "With partner" },
    { id: "without", label: "Without partner" },
];

export const SDG_NAMES = [
    "No Poverty",
    "Zero Hunger",
    "Good Health and Well-being",
    "Quality Education",
    "Gender Equality",
    "Clean Water and Sanitation",
    "Affordable and Clean Energy",
    "Decent Work and Economic Growth",
    "Industry, Innovation and Infrastructure",
    "Reduced Inequalities",
    "Sustainable Cities and Communities",
    "Responsible Consumption and Production",
    "Climate Action",
    "Life Below Water",
    "Life on Land",
    "Peace, Justice and Strong Institutions",
    "Partnerships for the Goals",
] as const;

export const SDG_OPTIONS: Option[] = SDG_NAMES.map((name, i) => ({ id: String(i + 1), label: `${i + 1} — ${name}` }));

export type ProjectSort = "activity" | "title" | "deadline";
export const PROJECT_SORT_OPTIONS: { id: ProjectSort; label: string }[] = [
    { id: "activity", label: "Last activity" },
    { id: "title", label: "Project title" },
    { id: "deadline", label: "Report deadline" },
];

export type FacultyProjectTab = "all" | "active" | "progress" | "verified" | "attention";
export const FACULTY_PROJECT_TABS: { id: FacultyProjectTab; label: string }[] = [
    { id: "all", label: "All" },
    { id: "active", label: "Active" },
    { id: "progress", label: "In progress" },
    { id: "verified", label: "Verified" },
    { id: "attention", label: "Needs attention" },
];

export function parseFacultyProjectTab(raw: string | null | undefined): FacultyProjectTab {
    const tab = String(raw || "").trim().toLowerCase();
    return FACULTY_PROJECT_TABS.some((t) => t.id === tab) ? (tab as FacultyProjectTab) : "active";
}

export type FacultyProjectFilters = {
    search: string;
    dateType: DateType;
    /** YYYY-MM-DD (inclusive) or "". */
    from: string;
    to: string;
    academicYear: string;
    semester: "" | Semester;
    department: string[];
    programme: string[];
    student: string[];
    faculty: string[];
    coFaculty: string[];
    sdg: string[];
    partner: string[];
    partnerType: string[];
    partnership: "" | PartnershipStatus;
    projectStatus: "" | ProjectStatus;
    reportStatus: "" | ReportStatus;
    hours: "" | HoursStatus;
    attention: Attention[];
    city: string[];
};

export const EMPTY_FACULTY_PROJECT_FILTERS: FacultyProjectFilters = {
    search: "",
    dateType: "activity",
    from: "",
    to: "",
    academicYear: "",
    semester: "",
    department: [],
    programme: [],
    student: [],
    faculty: [],
    coFaculty: [],
    sdg: [],
    partner: [],
    partnerType: [],
    partnership: "",
    projectStatus: "",
    reportStatus: "",
    hours: "",
    attention: [],
    city: [],
};

/** Days without activity before an open project counts as inactive. */
export const INACTIVE_AFTER_DAYS = 7;
/** A report deadline this many days away (or fewer) is "approaching". */
export const APPROACHING_WITHIN_DAYS = 7;

/** Shown for a missing department / programme, as on the other Projects hubs. */
export const NOT_SPECIFIED = "Not specified";

const clean = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function pad(n: number): string {
    return String(n).padStart(2, "0");
}

/** "2026-12-07" stays as is; an ISO timestamp becomes its local calendar day; anything else null. */
export function dayKey(raw: string | null | undefined): string | null {
    const value = clean(raw);
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayKey(now: Date = new Date()): string {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD); positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
    const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
    const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
    return Math.round((b - a) / 86_400_000);
}

/** Academic year (August start) label: 2026 → "2026-27". */
export function academicYearLabel(year: number | string): string {
    const y = Number(year);
    return Number.isFinite(y) ? `${y}-${String((y + 1) % 100).padStart(2, "0")}` : String(year);
}

/** The students on a row with their programme and department (folded cards carry every member). */
export function rowMembers(row: FacultyFilterRow): Array<{ name: string; programme: string; faculty: string }> {
    const list =
        row.member_academics && row.member_academics.length
            ? row.member_academics
            : [{ name: clean(row.student_name), programme: row.student_programme, faculty: row.student_faculty }];
    return list
        .map((m) => ({
            name: clean(m.name),
            programme: clean(m.programme) || NOT_SPECIFIED,
            faculty: clean(m.faculty) || NOT_SPECIFIED,
        }))
        .filter((m) => m.name);
}

export function rowStudents(row: FacultyFilterRow): string[] {
    const names = rowMembers(row).map((m) => m.name);
    for (const m of row.team_members ?? []) if (clean(m.name)) names.push(clean(m.name));
    return [...new Set(names)];
}

const uniq = (values: string[]) => [...new Set(values)];

export function rowDepartments(row: FacultyFilterRow): string[] {
    return uniq(rowMembers(row).map((m) => m.faculty));
}

export function rowProgrammes(row: FacultyFilterRow): string[] {
    return uniq(rowMembers(row).map((m) => m.programme));
}

export function rowSdgs(row: FacultyFilterRow): string[] {
    return uniq((row.sdgs ?? []).map((s) => clean(String(s)).replace(/^sdg\s*/i, "")).filter((s) => /^(?:[1-9]|1[0-7])$/.test(s)));
}

export function rowPartner(row: FacultyFilterRow): string {
    return clean(row.organization_name);
}

const cleanList = (values: ReadonlyArray<unknown> | null | undefined) => uniq((values ?? []).map((v) => clean(v)).filter(Boolean));

export function rowCoFaculty(row: FacultyFilterRow): string[] {
    return cleanList(row.co_faculty);
}

export function rowPartnerTypes(row: FacultyFilterRow): string[] {
    return cleanList(row.partner_types);
}

export function rowSemester(row: FacultyFilterRow): string {
    return clean(row.semester);
}

/** The date the Date type filter reads. */
export function rowDate(row: FacultyFilterRow, type: DateType): string | null {
    switch (type) {
        case "start":
            return dayKey(row.project_start_date);
        case "end":
            return dayKey(row.project_end_date);
        case "submission":
            return dayKey(row.report_submitted_at || row.submission_date);
        case "deadline":
            return dayKey(row.reporting_close_date);
        default:
            return dayKey(row.last_activity_at || row.updated_at || row.started_at);
    }
}

/** Upcoming before the project's start date, Ended after its end date, otherwise Active. */
export function projectStatusOf(row: FacultyFilterRow, today: string): ProjectStatus {
    const start = dayKey(row.project_start_date);
    const end = dayKey(row.project_end_date);
    if (start && start > today) return "upcoming";
    if (end && end < today) return "ended";
    return "active";
}

/** The report's stage; rows from an older backend (no report_stage) fall back to the raw status. */
export function reportStatusOf(row: FacultyFilterRow): string {
    const stage = clean(row.report_stage).toLowerCase();
    if (stage) return stage;
    const status = clean(row.status).toLowerCase();
    if (!clean(row.report_id) || !status || status === "assigned") return "not_started";
    if (status === "draft" || status === "continue") return "in_progress";
    if (status.includes("revision") || status === "returned" || status === "changes_requested") return "action_required";
    if (status === "verified" || status === "approved") return "verified";
    if (status === "closed" || status === "rejected") return "closed";
    return "under_review";
}

const OPEN_STAGES = new Set(["not_started", "in_progress", "action_required"]);

/** Each student's hours on the row: a team / project card lists every member. */
function memberHourRows(row: FacultyFilterRow): Array<{ hours: number; required: number }> {
    if (row.member_hours && row.member_hours.length) {
        return row.member_hours.map((m) => ({ hours: Number(m.hours) || 0, required: Number(m.required) || 16 }));
    }
    return [{ hours: Number(row.hours) || 0, required: Number(row.required_hours) || 16 }];
}

/** The individual service-hour statuses present on the row (one per student). */
export function hoursStatusesOf(row: FacultyFilterRow): HoursStatus[] {
    return uniq(
        memberHourRows(row).map(({ hours, required }) =>
            hours <= 0 ? "not_started" : hours >= required ? "completed" : "below",
        ),
    ) as HoursStatus[];
}

/** Why a project needs the supervisor's attention (empty = nothing to chase). */
export function attentionOf(row: FacultyFilterRow, today: string): Attention[] {
    const out: Attention[] = [];
    const stage = reportStatusOf(row);
    const open = OPEN_STAGES.has(stage);
    const status = projectStatusOf(row, today);
    if (open && status !== "upcoming") {
        const last = rowDate(row, "activity");
        if (!last || daysBetween(last, today) >= INACTIVE_AFTER_DAYS) out.push("inactive");
    }
    const deadline = dayKey(row.reporting_close_date);
    if (open && deadline) {
        const left = daysBetween(today, deadline);
        if (left < 0) out.push("overdue");
        else if (left <= APPROACHING_WITHIN_DAYS) out.push("approaching");
    }
    if ((Number(row.pending_sessions) || 0) > 0 || stage === "under_review") out.push("pending_verification");
    return ATTENTION_OPTIONS.map((o) => o.id).filter((id) => out.includes(id));
}

const anyOf = (wanted: string[], have: string[]) => wanted.length === 0 || wanted.some((w) => have.includes(w));

export function matchesFacultyProjectFilters(row: FacultyFilterRow, f: FacultyProjectFilters, today: string): boolean {
    const q = f.search.trim().toLowerCase();
    if (q) {
        const hay = [row.project_title, row.project_code, row.report_code, row.project_id, row.id, ...rowStudents(row)]
            .map((v) => clean(v ?? "").toLowerCase())
            .join(" ");
        if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
    }
    if (f.from || f.to) {
        const d = rowDate(row, f.dateType);
        if (!d) return false;
        if (f.from && d < f.from) return false;
        if (f.to && d > f.to) return false;
    }
    if (f.academicYear && String(row.academic_year ?? "") !== f.academicYear) return false;
    if (f.semester && rowSemester(row) !== f.semester) return false;
    if (!anyOf(f.department, rowDepartments(row))) return false;
    if (!anyOf(f.programme, rowProgrammes(row))) return false;
    if (!anyOf(f.student, rowStudents(row))) return false;
    if (!anyOf(f.faculty, [clean(row.supervisor_name) || NOT_SPECIFIED])) return false;
    if (!anyOf(f.coFaculty, rowCoFaculty(row))) return false;
    if (!anyOf(f.sdg, rowSdgs(row))) return false;
    if (!anyOf(f.partner, [rowPartner(row)].filter(Boolean))) return false;
    if (!anyOf(f.partnerType, rowPartnerTypes(row))) return false;
    if (f.partnership === "with" && !rowPartner(row)) return false;
    if (f.partnership === "without" && rowPartner(row)) return false;
    if (f.projectStatus && projectStatusOf(row, today) !== f.projectStatus) return false;
    if (f.reportStatus && reportStatusOf(row) !== f.reportStatus) return false;
    if (f.hours && !hoursStatusesOf(row).includes(f.hours)) return false;
    if (!anyOf(f.attention, attentionOf(row, today))) return false;
    if (!anyOf(f.city, [clean(row.city)].filter(Boolean))) return false;
    return true;
}

/** "From" must not be after "To"; returns the message to show, or null. */
export function validateDateRange(f: Pick<FacultyProjectFilters, "from" | "to">): string | null {
    return f.from && f.to && f.from > f.to ? "From date must be on or before the To date." : null;
}

function countOptions(values: string[], label: (v: string) => string = (v) => v): Option[] {
    const counts = new Map<string, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...counts.entries()]
        .sort(
            (a, b) =>
                Number(a[0] === NOT_SPECIFIED) - Number(b[0] === NOT_SPECIFIED) || a[0].localeCompare(b[0], undefined, { numeric: true }),
        )
        .map(([id, n]) => ({ id, label: `${label(id)} (${n})` }));
}

/** Dropdown options built from the rows on the page, each with how many rows carry it. */
export function facultyProjectFilterOptions(rows: ReadonlyArray<FacultyFilterRow>) {
    const years = uniq(rows.map((r) => (r.academic_year ? String(r.academic_year) : "")).filter(Boolean)).sort().reverse();
    const sdgCounts = new Map<string, number>();
    for (const r of rows) for (const s of rowSdgs(r)) sdgCounts.set(s, (sdgCounts.get(s) ?? 0) + 1);
    const semesterCounts = new Map<string, number>();
    for (const r of rows) if (rowSemester(r)) semesterCounts.set(rowSemester(r), (semesterCounts.get(rowSemester(r)) ?? 0) + 1);
    return {
        academicYear: years.map((y) => ({ id: y, label: academicYearLabel(y) })),
        // All three are listed; the ones on these projects show their count.
        semester: SEMESTER_OPTIONS.map((o) => ({ id: o.id, label: semesterCounts.has(o.id) ? `${o.label} (${semesterCounts.get(o.id)})` : o.label })),
        department: countOptions(rows.flatMap(rowDepartments)),
        programme: countOptions(rows.flatMap(rowProgrammes)),
        student: countOptions(rows.flatMap(rowStudents)),
        faculty: countOptions(rows.map((r) => clean(r.supervisor_name) || NOT_SPECIFIED)),
        coFaculty: countOptions(rows.flatMap(rowCoFaculty)),
        // Every SDG is listed; the ones on these projects show their count.
        sdg: SDG_OPTIONS.map((o) => ({ id: o.id, label: sdgCounts.has(o.id) ? `${o.label} (${sdgCounts.get(o.id)})` : o.label })),
        partner: countOptions(rows.map(rowPartner).filter(Boolean)),
        partnerType: countOptions(rows.flatMap(rowPartnerTypes)),
        city: countOptions(rows.map((r) => clean(r.city)).filter(Boolean)),
    };
}

export function sortFacultyProjects<T extends FacultyFilterRow>(rows: ReadonlyArray<T>, sort: ProjectSort): T[] {
    const list = [...rows];
    if (sort === "title") {
        return list.sort((a, b) => clean(a.project_title).localeCompare(clean(b.project_title)));
    }
    if (sort === "deadline") {
        // Soonest deadline first; projects without one last.
        return list.sort((a, b) => (dayKey(a.reporting_close_date) || "9999-99-99").localeCompare(dayKey(b.reporting_close_date) || "9999-99-99"));
    }
    const ms = (r: FacultyFilterRow) => {
        const t = new Date(clean(r.last_activity_at || r.updated_at || r.started_at)).getTime();
        return Number.isNaN(t) ? -Infinity : t;
    };
    return list.sort((a, b) => ms(b) - ms(a));
}

type ListKey = "department" | "programme" | "student" | "faculty" | "coFaculty" | "sdg" | "partner" | "partnerType" | "attention" | "city";
type SingleKey = "search" | "academicYear" | "semester" | "partnership" | "projectStatus" | "reportStatus" | "hours" | "from" | "to";
export type FacultyProjectChip = { key: ListKey | SingleKey; value?: string; label: string };

const labelOf = (options: ReadonlyArray<{ id: string; label: string }>, id: string) => options.find((o) => o.id === id)?.label ?? id;

const LIST_CHIPS: Array<[ListKey, string, ReadonlyArray<Option> | null]> = [
    ["department", "Department", null],
    ["programme", "Programme", null],
    ["student", "Student", null],
    ["faculty", "Primary faculty", null],
    ["coFaculty", "Co-faculty", null],
    ["sdg", "SDG", SDG_OPTIONS.map((o) => ({ id: o.id, label: `SDG ${o.label}` }))],
    ["partner", "Partner", null],
    ["partnerType", "Partnership type", null],
    ["attention", "Needs attention", ATTENTION_OPTIONS],
    ["city", "City", null],
];

/** One removable chip per applied filter value. */
export function facultyProjectChips(f: FacultyProjectFilters): FacultyProjectChip[] {
    const chips: FacultyProjectChip[] = [];
    if (f.search.trim()) chips.push({ key: "search", label: `Search: ${f.search.trim()}` });
    const dateName = labelOf(DATE_TYPE_OPTIONS, f.dateType);
    if (f.from) chips.push({ key: "from", label: `${dateName} from ${f.from}` });
    if (f.to) chips.push({ key: "to", label: `${dateName} to ${f.to}` });
    if (f.academicYear) chips.push({ key: "academicYear", label: `Academic year: ${academicYearLabel(f.academicYear)}` });
    if (f.semester) chips.push({ key: "semester", label: `Semester: ${f.semester}` });
    for (const [key, name, options] of LIST_CHIPS) {
        for (const v of f[key]) {
            const text = options ? labelOf(options, v) : v;
            chips.push({ key, value: v, label: key === "sdg" ? text : `${name}: ${text}` });
        }
    }
    if (f.partnership) chips.push({ key: "partnership", label: `Partnership: ${labelOf(PARTNERSHIP_OPTIONS, f.partnership)}` });
    if (f.projectStatus) chips.push({ key: "projectStatus", label: `Project: ${labelOf(PROJECT_STATUS_OPTIONS, f.projectStatus)}` });
    if (f.reportStatus) chips.push({ key: "reportStatus", label: `Report: ${labelOf(REPORT_STATUS_OPTIONS, f.reportStatus)}` });
    if (f.hours) chips.push({ key: "hours", label: `Service hours: ${labelOf(HOURS_STATUS_OPTIONS, f.hours)}` });
    return chips;
}

export function removeFacultyProjectChip(f: FacultyProjectFilters, chip: FacultyProjectChip): FacultyProjectFilters {
    const key = chip.key;
    if (
        key === "department" ||
        key === "programme" ||
        key === "student" ||
        key === "faculty" ||
        key === "coFaculty" ||
        key === "sdg" ||
        key === "partner" ||
        key === "partnerType" ||
        key === "city"
    ) {
        return { ...f, [key]: f[key].filter((v) => v !== chip.value) };
    }
    if (key === "attention") return { ...f, attention: f.attention.filter((v) => v !== chip.value) };
    return { ...f, [key]: "" };
}

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@\t\r]/.test(text) ? `"${text.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"` : text;
};

export const FACULTY_PROJECT_CSV_HEADER = [
    "Project code",
    "Project",
    "Report code",
    "Students",
    "Departments",
    "Programmes",
    "Primary faculty",
    "Co-faculty",
    "Partner organisation",
    "Partnership types",
    "City",
    "SDGs",
    "Academic year",
    "Semester",
    "Project status",
    "Report status",
    "Service hours",
    "Needs attention",
    "Last activity",
    "Project start",
    "Project end",
    "Report deadline",
] as const;

export function facultyProjectsCsv(rows: ReadonlyArray<FacultyFilterRow>, today: string): string {
    const lines = rows.map((r) =>
        [
            r.project_code,
            r.project_title,
            r.report_code,
            rowStudents(r).join("; "),
            rowDepartments(r).join("; "),
            rowProgrammes(r).join("; "),
            r.supervisor_name,
            rowCoFaculty(r).join("; "),
            rowPartner(r),
            rowPartnerTypes(r).join("; "),
            r.city,
            rowSdgs(r).map((s) => `SDG ${s}`).join("; "),
            r.academic_year ? academicYearLabel(r.academic_year) : "",
            rowSemester(r),
            labelOf(PROJECT_STATUS_OPTIONS, projectStatusOf(r, today)),
            labelOf([...REPORT_STATUS_OPTIONS, { id: "closed", label: "Closed" }], reportStatusOf(r)),
            hoursStatusesOf(r)
                .map((h) => labelOf(HOURS_STATUS_OPTIONS, h))
                .join("; "),
            attentionOf(r, today)
                .map((a) => labelOf(ATTENTION_OPTIONS, a))
                .join("; "),
            rowDate(r, "activity"),
            rowDate(r, "start"),
            rowDate(r, "end"),
            rowDate(r, "deadline"),
        ]
            .map(csvCell)
            .join(","),
    );
    return [FACULTY_PROJECT_CSV_HEADER.join(","), ...lines].join("\n");
}
