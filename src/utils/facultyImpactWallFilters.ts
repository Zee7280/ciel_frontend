/**
 * Faculty "My Impact Wall": one filterable list across Community Service, Quick Community Impact
 * (QCI), Coursework, FYP / Thesis, Startup / Business and the resources the supervised Community
 * Service projects deployed (report Section 5). Each verified record becomes a WallItem
 * (title, students, department, programme, partners, SDGs, year, CII, hours); the filters, tabs,
 * sort, chips and CSV read only that. Pure and import-free, so node:test loads it directly.
 */

export type WallKind = "community" | "qci" | "coursework" | "fyp" | "startup" | "resources";

export type WallItem = {
    key: string;
    kind: WallKind;
    title: string;
    code: string | null;
    students: string[];
    departments: string[];
    programmes: string[];
    partners: string[];
    sdgs: number[];
    /** The year the card shows (or its record date's year). */
    year: string | null;
    /** Publication / approval date for "Latest published". */
    date: string | null;
    cii: number | null;
    level: string | null;
    hours: number | null;
    /** QCI only: the activity category. */
    category: string | null;
    /** Activity start / completion / publication days (YYYY-MM-DD): the "Date basis" filter and trend. */
    start: string | null;
    end: string | null;
    published: string | null;
    /** Academic period, e.g. "Fall 2026" (term of the activity start). */
    period: string | null;
    coFaculty: string[];
    /** Community Service only: in a published ranking (Ranking Studio / NPE); null elsewhere. */
    ranked: boolean | null;
    /** Resources only: verified PKR cash and the contributor's PKR estimate of an in-kind item. */
    cashPkr?: number | null;
    valuePkr?: number | null;
    /** Resources only: the project the contribution went to (its code, title or report id). */
    projectRef?: string | null;
    /** Report flashcards: the student and the instructor, each with a department. */
    people?: {
        studentName: string;
        studentDepartment: string;
        instructorName: string;
        instructorDepartment: string;
    };
};

export type WallTab = "all" | WallKind;

export const WALL_TABS: { id: WallTab; label: string }[] = [
    { id: "all", label: "All Impact" },
    { id: "community", label: "Community Service" },
    { id: "qci", label: "Quick Community Impact (QCI)" },
    { id: "coursework", label: "Coursework" },
    { id: "fyp", label: "FYP / Thesis" },
    { id: "startup", label: "Startup / Business" },
    { id: "resources", label: "Resource Contributions" },
];

export const WALL_KIND_LABEL: Record<WallKind, string> = {
    community: "Community Service",
    qci: "Quick Community Impact",
    coursework: "Coursework",
    fyp: "FYP / Thesis",
    startup: "Startup / Business",
    resources: "Resource contributions",
};

export function parseWallTab(raw: string | null | undefined): WallTab {
    const tab = String(raw || "").trim().toLowerCase();
    return WALL_TABS.some((t) => t.id === tab) ? (tab as WallTab) : "all";
}

export type WallSort = "latest" | "cii" | "hours";
export const WALL_SORTS: { id: WallSort; label: string }[] = [
    { id: "latest", label: "Latest published" },
    { id: "cii", label: "Highest CII" },
    { id: "hours", label: "Most verified hours" },
];

/** Community Service levels, as the CII card names them. */
export const CII_LEVELS = ["Transformative", "Distinguished", "Strong", "Developing"] as const;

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

export type DateBasis = "end" | "start" | "published";
export const DATE_BASES: { id: DateBasis; label: string }[] = [
    { id: "end", label: "Completion date" },
    { id: "start", label: "Start / activity date" },
    { id: "published", label: "Publication date" },
];

export type WallFilters = {
    search: string;
    year: string;
    /** Academic period ("Fall 2026"). */
    period: string;
    dateBasis: DateBasis;
    /** YYYY-MM-DD, inclusive, on the date basis. */
    from: string;
    to: string;
    coFaculty: string[];
    /** Community Service ranking (not on the QCI tab). */
    ranked: "" | "yes" | "no";
    /** QCI tab only. */
    category: string;
    department: string[];
    programme: string[];
    student: string[];
    sdg: string[];
    partner: string[];
    /** Community Service CII (not on the QCI tab). */
    level: string;
    minCii: string;
    maxCii: string;
};

export const EMPTY_WALL_FILTERS: WallFilters = {
    search: "",
    year: "",
    period: "",
    dateBasis: "end",
    from: "",
    to: "",
    coFaculty: [],
    ranked: "",
    category: "",
    department: [],
    programme: [],
    student: [],
    sdg: [],
    partner: [],
    level: "",
    minCii: "",
    maxCii: "",
};

// ---------------------------------------------------------------- record → WallItem

const str = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "");
/** A value that means "not recorded" ("—", "N/A", "Unspecified") is dropped. */
const known = (v: unknown): string => {
    const s = str(v);
    return !s || s === "—" || s === "-" || /^(n\/?a|unspecified|not specified|unknown)$/i.test(s) ? "" : s;
};
const list = (...values: unknown[]): string[] => [...new Set(values.map(known).filter(Boolean))];
const goals = (values: unknown[]): number[] =>
    [...new Set(values.map((v) => Number(String(v ?? "").replace(/^sdg\s*/i, ""))).filter((n) => Number.isInteger(n) && n >= 1 && n <= 17))];
const yearOf = (date: unknown): string | null => {
    const s = str(date);
    const m = /^(\d{4})/.exec(s);
    if (m) return m[1];
    const t = s ? new Date(s).getTime() : NaN;
    return Number.isFinite(t) ? String(new Date(t).getFullYear()) : null;
};
/** "2026-11-20T10:00:00Z" / "2026-11-20" → "2026-11-20"; anything else → null. */
const dayOf = (date: unknown): string | null => {
    const s = str(date);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const t = s ? new Date(s).getTime() : NaN;
    return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
};
const TERM_ORDER: Record<string, number> = { Spring: 1, Summer: 2, Fall: 3 };
/**
 * Academic period of an activity: the stated term (Spring / Summer / Fall) when there is one,
 * else the term of the date (Jan–May Spring, Jun–Jul Summer, Aug–Dec Fall, as on the Projects filters),
 * with the calendar year of the date: "Fall 2026".
 */
export function academicPeriod(stated: unknown, date: string | null): string | null {
    if (!date) return null;
    const raw = str(stated).toLowerCase();
    const month = Number(date.slice(5, 7));
    const term = /spring/.test(raw) ? "Spring" : /summer/.test(raw) ? "Summer" : /fall|autumn/.test(raw) ? "Fall" : month <= 5 ? "Spring" : month <= 7 ? "Summer" : "Fall";
    return `${term} ${date.slice(0, 4)}`;
}
const names = (people: unknown): string[] =>
    Array.isArray(people) ? people.map((p) => (typeof p === "string" ? p : p && typeof p === "object" ? str((p as { name?: unknown }).name) : "")) : [];

type Rec = Record<string, unknown>;
const obj = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});

/** Community Service award card (faculty award-cards API); `meta` is the same report's row from the
 * faculty reports list (impact_* dates, term and co-faculty, admin approval date). */
export function wallItemFromCommunity(card: Rec, meta: Rec = {}): WallItem {
    const sdgGoals = Array.isArray(card.sdg_goals) && card.sdg_goals.length ? card.sdg_goals : [str(card.sdg).match(/\d{1,2}/)?.[0]];
    const cii = typeof card.cii === "number" && Number.isFinite(card.cii) ? card.cii : null;
    const start = dayOf(meta.impact_start_date);
    return {
        key: `c-${str(card.id)}`,
        kind: "community",
        title: str(card.project_title) || "Community service",
        code: known(card.public_id) || null,
        students: list(card.student_name),
        departments: list(card.student_faculty),
        // The card's `department` is the student's degree (programme) on the report.
        programmes: list(card.student_programme || card.department),
        partners: list(card.organization_name).filter((p) => p !== "Partner"),
        sdgs: goals(sdgGoals),
        year: known(card.year) || yearOf(card.submitted_at),
        date: known(card.submitted_at) || known(card.month) || null,
        cii,
        level: known(card.level) || null,
        hours: Number(card.hours) || 0,
        category: null,
        start,
        end: dayOf(meta.impact_end_date) || dayOf(meta.report_submitted_at) || dayOf(card.submitted_at),
        published: dayOf(meta.admin_approved_at) || dayOf(card.submitted_at),
        period: academicPeriod(meta.impact_semester, start || dayOf(card.submitted_at)),
        coFaculty: list(...(Array.isArray(meta.impact_co_faculty) ? meta.impact_co_faculty : [])),
        ranked: Boolean(card.npeStanding) || (Array.isArray(card.studioRankings) && card.studioRankings.length > 0),
        people: {
            studentName: str(card.student_name),
            studentDepartment: str(card.student_department) || str(card.student_programme) || str(card.department),
            instructorName: str(card.faculty_name),
            instructorDepartment: str(card.faculty_department),
        },
    };
}

/** Quick Community Impact log (faculty quick-work API, CIEL PK approved). */
export function wallItemFromQci(log: Rec): WallItem {
    const participants = Array.isArray(log.participants) ? (log.participants as Rec[]) : [];
    const credited = participants.filter((p) => p.present === true && Number(p.minutes) > 0);
    const people = credited.length ? credited : participants;
    const minutes = credited.reduce((n, p) => n + (Number(p.minutes) || 0), 0);
    const other = str(log.activityTypeOther);
    const type = str(log.activityType);
    const activity = dayOf(log.activityDate);
    return {
        key: `q-${str(log.id)}`,
        kind: "qci",
        title: str(log.title) || "Community activity",
        code: known(log.publicId) || null,
        students: list(...people.map((p) => p.name || p.email)),
        departments: list(log.department),
        programmes: [],
        partners: list(log.host, ...(Array.isArray(log.partners) ? log.partners : [])),
        sdgs: goals([log.sdg, ...(Array.isArray(log.secondarySdgs) ? log.secondarySdgs : [])]),
        year: yearOf(log.activityDate) || yearOf(log.reviewedAt),
        date: known(log.reviewedAt) || known(log.activityDate) || null,
        cii: null,
        level: null,
        hours: Math.round((minutes / 60) * 10) / 10,
        category: type === "Other service activity" && other ? `Other: ${other}` : type || null,
        start: activity,
        end: activity,
        published: dayOf(log.reviewedAt),
        period: academicPeriod(null, activity || dayOf(log.reviewedAt)),
        coFaculty: [],
        ranked: null,
    };
}

/** Coursework / FYP / Startup: started when the student opened the record, completed and published at sign-off. */
function pathwayDates(entry: Rec, approvedAt: string | null, statedTerm: unknown) {
    const start = dayOf(entry.createdAt) || dayOf(approvedAt);
    return {
        start,
        end: dayOf(approvedAt),
        published: dayOf(approvedAt),
        period: academicPeriod(statedTerm, start),
        coFaculty: [] as string[],
        ranked: null,
    };
}

/** Coursework record (supervised course-projects API). */
export function wallItemFromCoursework(entry: Rec): WallItem {
    const info = obj(entry.studentInfo);
    const student = obj(entry.student);
    const date = known(entry.facultyApprovalAt) || known(entry.updatedAt) || known(entry.createdAt) || null;
    return {
        key: `cw-${str(entry.id)}`,
        kind: "coursework",
        title: str(entry.projectTitle) || str(entry.course) || "Coursework",
        code: known(entry.publicId) || null,
        students: list(student.name, info.studentName, ...names(info.groupMembers)),
        departments: list(student.department || info.department),
        programmes: list(info.programme),
        partners: [],
        sdgs: goals(Array.isArray(entry.sdgs) ? entry.sdgs : []),
        year: yearOf(date),
        date,
        cii: null,
        level: null,
        hours: null,
        category: null,
        ...pathwayDates(entry, date, info.semester),
    };
}

/** FYP / Thesis record (supervised fyp-thesis API). */
export function wallItemFromFyp(entry: Rec): WallItem {
    const info = obj(entry.projectInfo);
    const student = obj(entry.student);
    const entries = Array.isArray(obj(entry.sdgMapping).entries) ? (obj(entry.sdgMapping).entries as Rec[]) : [];
    const date = known(entry.supervisorApprovalAt) || known(entry.updatedAt) || known(entry.createdAt) || null;
    return {
        key: `fyp-${str(entry.id)}`,
        kind: "fyp",
        title: str(entry.projectTitle) || str(info.title) || "FYP / Thesis",
        code: known(entry.publicId) || null,
        students: list(student.name, info.studentName, ...names(info.teamMembers)),
        departments: list(student.department || info.school),
        programmes: list(info.officialProgram || info.degree),
        partners: [],
        sdgs: goals(entries.map((e) => e.goalNumber)),
        year: known(info.graduationYear) || yearOf(date),
        date,
        cii: null,
        level: null,
        hours: null,
        category: null,
        ...pathwayDates(entry, date, null),
    };
}

/** Startup / Business venture (supervised startup-business API). */
export function wallItemFromStartup(entry: Rec): WallItem {
    const setup = obj(entry.academicSetup);
    const student = obj(entry.student);
    const entries = Array.isArray(obj(entry.sdgMapping).entries) ? (obj(entry.sdgMapping).entries as Rec[]) : [];
    const date = known(entry.updatedAt) || known(entry.createdAt) || null;
    return {
        key: `st-${str(entry.id) || str(entry.ventureName)}`,
        kind: "startup",
        title: str(entry.ventureName) || "Untitled venture",
        code: known(entry.publicId) || null,
        students: list(student.name, setup.founderName, ...names(entry.team)),
        departments: list(student.department || setup.department || setup.faculty),
        programmes: list(setup.program),
        partners: list(setup.industrySponsor),
        sdgs: goals(entries.map((e) => e.goalNumber)),
        year: yearOf(date),
        date,
        cii: null,
        level: null,
        hours: null,
        category: null,
        ...pathwayDates(entry, date, null),
    };
}

/**
 * A resource the faculty member contributed (a university wall resource record: a report Section 5
 * line naming their email, or a contribution acknowledged to their account). It takes the project's
 * students, academic fields and dates from `project` (that project's wall item) when the project is
 * on this wall.
 */
export function wallItemFromResource(record: Rec, project: WallItem | null = null): WallItem {
    const res = obj(record.resource);
    const day = dayOf(record.date);
    const pkr = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
    return {
        key: `res-${str(record.key)}`,
        kind: "resources",
        title: str(record.title) || "Resource contribution",
        code: known(record.code) || null,
        students: project?.students ?? list(...(Array.isArray(record.students) ? record.students : [])),
        departments: project?.departments ?? list(record.department),
        programmes: project?.programmes ?? list(record.programme),
        partners: list(res.contributor),
        sdgs: project?.sdgs ?? goals(Array.isArray(record.sdgs) ? record.sdgs : []),
        year: yearOf(record.date),
        date: known(record.date) || null,
        cii: null,
        level: null,
        hours: null,
        category: null,
        start: project?.start ?? day,
        end: project?.end ?? day,
        published: project?.published ?? day,
        period: project?.period ?? academicPeriod(null, day),
        coFaculty: project?.coFaculty ?? [],
        ranked: null,
        cashPkr: pkr(res.cashPkr),
        valuePkr: pkr(res.valuePkr),
        projectRef: str(res.linkedCode) || str(res.linkedTitle) || str(record.reportId) || null,
    };
}

// ---------------------------------------------------------------- filter, sort, options

export function ciiRangeError(f: Pick<WallFilters, "minCii" | "maxCii">): string | null {
    const min = f.minCii.trim() === "" ? null : Number(f.minCii);
    const max = f.maxCii.trim() === "" ? null : Number(f.maxCii);
    if ((min !== null && (!Number.isFinite(min) || min < 0 || min > 100)) || (max !== null && (!Number.isFinite(max) || max < 0 || max > 100))) {
        return "CII must be between 0 and 100.";
    }
    return min !== null && max !== null && min > max ? "Minimum CII must not be more than the maximum." : null;
}

export function dateRangeError(f: Pick<WallFilters, "from" | "to">): string | null {
    return f.from && f.to && f.from > f.to ? "The From date must not be after the To date." : null;
}

/** The day the selected date basis reads. */
export const wallDateOf = (item: WallItem, basis: DateBasis): string | null => (basis === "start" ? item.start : basis === "published" ? item.published : item.end);

const anyOf = (wanted: string[], have: string[]) => wanted.length === 0 || wanted.some((w) => have.includes(w));

/** CII and ranking filters do not apply on the QCI and Resources tabs; the activity category only on QCI. */
export function matchesWallFilters(item: WallItem, f: WallFilters, tab: WallTab): boolean {
    if (tab !== "all" && item.kind !== tab) return false;
    const q = f.search.trim().toLowerCase();
    if (q) {
        const hay = [item.title, item.code, ...item.students, ...item.partners].map((v) => String(v ?? "").toLowerCase()).join(" ");
        if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
    }
    if (f.year && item.year !== f.year) return false;
    if (f.period && item.period !== f.period) return false;
    if (f.from || f.to) {
        const day = wallDateOf(item, f.dateBasis);
        if (!day || (f.from && day < f.from) || (f.to && day > f.to)) return false;
    }
    if (tab === "qci" && f.category && item.category !== f.category) return false;
    if (!anyOf(f.department, item.departments)) return false;
    if (!anyOf(f.programme, item.programmes)) return false;
    if (!anyOf(f.student, item.students)) return false;
    if (!anyOf(f.sdg, item.sdgs.map(String))) return false;
    if (!anyOf(f.partner, item.partners)) return false;
    if (!anyOf(f.coFaculty, item.coFaculty)) return false;
    if (tab !== "qci" && tab !== "resources") {
        // Ranking applies to Community Service only: a ranking filter shows only those records.
        if (f.ranked && (item.ranked === null || item.ranked !== (f.ranked === "yes"))) return false;
        if (f.level && item.level !== f.level) return false;
        const min = f.minCii.trim() === "" ? null : Number(f.minCii);
        const max = f.maxCii.trim() === "" ? null : Number(f.maxCii);
        if (min !== null && (item.cii === null || item.cii < min)) return false;
        if (max !== null && (item.cii === null || item.cii > max)) return false;
    }
    return true;
}

const dateMs = (item: WallItem) => {
    const t = item.date ? new Date(/^\d{4}-\d{2}$/.test(item.date) ? `${item.date}-01` : item.date).getTime() : NaN;
    return Number.isFinite(t) ? t : -Infinity;
};

export function sortWallItems<T extends WallItem>(items: ReadonlyArray<T>, sort: WallSort): T[] {
    const out = [...items];
    if (sort === "cii") return out.sort((a, b) => (b.cii ?? -1) - (a.cii ?? -1) || dateMs(b) - dateMs(a));
    if (sort === "hours") return out.sort((a, b) => (b.hours ?? -1) - (a.hours ?? -1) || dateMs(b) - dateMs(a));
    return out.sort((a, b) => dateMs(b) - dateMs(a));
}

/** Records each tab would show with these filters (the tab row's counts). */
export function wallTabCounts(items: ReadonlyArray<WallItem>, f: WallFilters): Record<WallTab, number> {
    const counts: Record<WallTab, number> = { all: 0, community: 0, qci: 0, coursework: 0, fyp: 0, startup: 0, resources: 0 };
    for (const item of items) {
        if (matchesWallFilters(item, f, item.kind)) counts[item.kind] += 1;
        if (matchesWallFilters(item, f, "all")) counts.all += 1;
    }
    return counts;
}

export type Option = { id: string; label: string };

function countOptions(values: string[]): Option[] {
    const counts = new Map<string, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([id, n]) => ({ id, label: `${id} (${n})` }));
}

const periodKey = (p: string) => {
    const [term, year] = p.split(" ");
    return Number(year) * 10 + (TERM_ORDER[term] ?? 0);
};
/** Academic periods on the records, latest first, each with its count. */
function periodOptions(items: ReadonlyArray<WallItem>): Option[] {
    const counts = new Map<string, number>();
    for (const i of items) if (i.period) counts.set(i.period, (counts.get(i.period) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => periodKey(b[0]) - periodKey(a[0])).map(([id, n]) => ({ id, label: `${id} (${n})` }));
}

export const RANKED_OPTIONS: Option[] = [
    { id: "yes", label: "Ranked only" },
    { id: "no", label: "Unranked only" },
];

/** Dropdown options from the records (each value with how many records carry it). */
export function wallFilterOptions(items: ReadonlyArray<WallItem>) {
    const sdgCounts = new Map<number, number>();
    for (const item of items) for (const g of item.sdgs) sdgCounts.set(g, (sdgCounts.get(g) ?? 0) + 1);
    return {
        year: [...new Set(items.map((i) => i.year).filter((y): y is string => Boolean(y)))].sort().reverse().map((y) => ({ id: y, label: y })),
        category: countOptions(items.filter((i) => i.kind === "qci" && i.category).map((i) => i.category as string)),
        department: countOptions(items.flatMap((i) => i.departments)),
        programme: countOptions(items.flatMap((i) => i.programmes)),
        student: countOptions(items.flatMap((i) => i.students)),
        sdg: SDG_NAMES.map((name, i) => {
            const n = sdgCounts.get(i + 1);
            return { id: String(i + 1), label: `${i + 1} — ${name}${n ? ` (${n})` : ""}` };
        }),
        partner: countOptions(items.flatMap((i) => i.partners)),
        coFaculty: countOptions(items.flatMap((i) => i.coFaculty)),
        level: CII_LEVELS.map((l) => ({ id: l, label: l })),
        period: periodOptions(items),
    };
}

// ---------------------------------------------------------------- chips and CSV

type ListKey = "department" | "programme" | "student" | "sdg" | "partner" | "coFaculty";
type SingleKey = "search" | "year" | "period" | "from" | "to" | "ranked" | "category" | "level" | "minCii" | "maxCii";
export type WallChip = { key: ListKey | SingleKey; value?: string; label: string };

const LIST_CHIPS: Array<[ListKey, string]> = [
    ["department", "Department"],
    ["programme", "Programme"],
    ["student", "Student"],
    ["sdg", "SDG"],
    ["partner", "Partner"],
    ["coFaculty", "Co-faculty"],
];

export function wallChips(f: WallFilters, tab: WallTab): WallChip[] {
    const chips: WallChip[] = [];
    if (f.search.trim()) chips.push({ key: "search", label: `Search: ${f.search.trim()}` });
    if (f.year) chips.push({ key: "year", label: `Year: ${f.year}` });
    if (f.period) chips.push({ key: "period", label: `Period: ${f.period}` });
    const basis = DATE_BASES.find((b) => b.id === f.dateBasis)?.label ?? "Date";
    if (f.from) chips.push({ key: "from", label: `${basis} from ${f.from}` });
    if (f.to) chips.push({ key: "to", label: `${basis} to ${f.to}` });
    if (tab === "qci" && f.category) chips.push({ key: "category", label: `Activity: ${f.category}` });
    for (const [key, name] of LIST_CHIPS) {
        for (const v of f[key]) {
            chips.push({ key, value: v, label: key === "sdg" ? `SDG ${v} — ${SDG_NAMES[Number(v) - 1] ?? ""}` : `${name}: ${v}` });
        }
    }
    if (tab !== "qci" && tab !== "resources") {
        if (f.ranked) chips.push({ key: "ranked", label: f.ranked === "yes" ? "Ranked only" : "Unranked only" });
        if (f.level) chips.push({ key: "level", label: `CII level: ${f.level}` });
        if (f.minCii.trim()) chips.push({ key: "minCii", label: `CII ≥ ${f.minCii.trim()}` });
        if (f.maxCii.trim()) chips.push({ key: "maxCii", label: `CII ≤ ${f.maxCii.trim()}` });
    }
    return chips;
}

export function removeWallChip(f: WallFilters, chip: WallChip): WallFilters {
    const key = chip.key;
    if (key === "department" || key === "programme" || key === "student" || key === "sdg" || key === "partner" || key === "coFaculty") {
        return { ...f, [key]: f[key].filter((v) => v !== chip.value) };
    }
    return { ...f, [key]: "" };
}

/** Moving onto / off the QCI tab drops the filters that tab does not have (as in the spec); Resources has no CII or category. */
export function filtersForTab(f: WallFilters, tab: WallTab): WallFilters {
    if (tab === "qci") return { ...f, level: "", minCii: "", maxCii: "", ranked: "" };
    if (tab === "resources") return { ...f, level: "", minCii: "", maxCii: "", ranked: "", category: "" };
    return { ...f, category: "" };
}

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@\t\r]/.test(text) ? `"${text.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"` : text;
};

export const WALL_CSV_HEADER = [
    "Pathway",
    "Record ID",
    "Title",
    "Students",
    "Department",
    "Programme",
    "Partners",
    "SDGs",
    "Year",
    "CII",
    "CII level",
    "Verified hours",
    "QCI activity",
    "Academic period",
    "Start date",
    "Completion date",
    "Publication date",
    "Co-faculty",
    "Ranked",
    "Resource cash (PKR)",
    "Resource in-kind est. (PKR)",
] as const;

export function wallCsv(items: ReadonlyArray<WallItem>): string {
    const lines = items.map((i) =>
        [
            WALL_KIND_LABEL[i.kind],
            i.code,
            i.title,
            i.students.join("; "),
            i.departments.join("; "),
            i.programmes.join("; "),
            i.partners.join("; "),
            i.sdgs.map((g) => `SDG ${g}`).join("; "),
            i.year,
            i.cii,
            i.level,
            i.hours,
            i.category,
            i.period,
            i.start,
            i.end,
            i.published,
            i.coFaculty.join("; "),
            i.ranked === null ? "" : i.ranked ? "Yes" : "No",
            i.cashPkr ?? "",
            i.valuePkr ?? "",
        ]
            .map(csvCell)
            .join(","),
    );
    return [WALL_CSV_HEADER.join(","), ...lines].join("\n");
}

// ---------------------------------------------------------------- metrics and impact over time

export type WallMetric = { label: string; value: string };

const roundHours = (n: number) => Math.round(n * 10) / 10;

export function formatPkr(n: number): string {
    return `PKR ${Math.round(n).toLocaleString("en-US")}`;
}

/** Headline numbers for the records on screen (after the filters), per tab. */
export function wallMetrics(items: ReadonlyArray<WallItem>, tab: WallTab): WallMetric[] {
    const of = (kind: WallKind) => items.filter((i) => i.kind === kind);
    const hours = (rows: ReadonlyArray<WallItem>) => String(roundHours(rows.reduce((n, i) => n + (i.hours ?? 0), 0)));
    const students = (rows: ReadonlyArray<WallItem>) => String(new Set(rows.flatMap((i) => i.students.map((s) => s.toLowerCase()))).size);
    const avgCii = (rows: ReadonlyArray<WallItem>) => {
        const scored = rows.filter((i) => i.cii !== null);
        return scored.length ? `${(scored.reduce((n, i) => n + (i.cii as number), 0) / scored.length).toFixed(1)}/100` : "—";
    };
    const community = of("community");
    const qci = of("qci");
    if (tab === "community") {
        return [
            { label: "Published projects", value: String(community.length) },
            { label: "Verified project hours", value: hours(community) },
            { label: "Unique students", value: students(community) },
            { label: "Average CII", value: avgCii(community) },
            { label: "Ranked projects", value: String(community.filter((i) => i.ranked).length) },
        ];
    }
    if (tab === "qci") {
        return [
            { label: "Published QCI activities", value: String(qci.length) },
            { label: "Verified activity hours", value: hours(qci) },
            { label: "Unique students", value: students(qci) },
            { label: "Student participations", value: String(qci.reduce((n, i) => n + i.students.length, 0)) },
        ];
    }
    if (tab === "resources") {
        const rows = of("resources");
        return [
            { label: "Resource contributions", value: String(rows.length) },
            { label: "Verified cash", value: formatPkr(rows.reduce((n, i) => n + (i.cashPkr ?? 0), 0)) },
            { label: "In-kind (est.)", value: formatPkr(rows.reduce((n, i) => n + (i.valuePkr ?? 0), 0)) },
            { label: "Projects supported", value: String(new Set(rows.map((i) => i.projectRef).filter(Boolean)).size) },
        ];
    }
    if (tab !== "all") {
        const rows = of(tab);
        return [
            { label: `${WALL_KIND_LABEL[tab]} records`, value: String(rows.length) },
            { label: "Unique students", value: students(rows) },
            { label: "Departments", value: String(new Set(rows.flatMap((i) => i.departments)).size) },
            { label: "SDGs covered", value: String(new Set(rows.flatMap((i) => i.sdgs)).size) },
        ];
    }
    return [
        { label: "Community Service projects", value: String(community.length) },
        { label: "QCI activities", value: String(qci.length) },
        { label: "Academic & venture records", value: String(of("coursework").length + of("fyp").length + of("startup").length) },
        { label: "Resource contributions", value: String(of("resources").length) },
        { label: "Verified record hours", value: hours(items) },
        { label: "Unique students", value: students(items) },
        { label: "Average CII", value: avgCii(community) },
    ];
}

export type WallTrendRow = { month: string; total: number; byKind: Partial<Record<WallKind, number>> };

/** Records per month on the date basis, oldest first; only the latest `limit` months with records. */
export function wallTrend(items: ReadonlyArray<WallItem>, basis: DateBasis, limit = 18): { rows: WallTrendRow[]; undated: number; hidden: number } {
    const months = new Map<string, WallTrendRow>();
    let undated = 0;
    for (const item of items) {
        const day = wallDateOf(item, basis);
        if (!day) {
            undated += 1;
            continue;
        }
        const month = day.slice(0, 7);
        const row = months.get(month) ?? { month, total: 0, byKind: {} };
        row.total += 1;
        row.byKind[item.kind] = (row.byKind[item.kind] ?? 0) + 1;
        months.set(month, row);
    }
    const all = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
    return { rows: all.slice(-limit), undated, hidden: Math.max(0, all.length - limit) };
}
