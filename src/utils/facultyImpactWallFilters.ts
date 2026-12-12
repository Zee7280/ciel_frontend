/**
 * Faculty "My Impact Wall": one filterable list across Community Service, Quick Community Impact
 * (QCI), Coursework, FYP / Thesis and Startup / Business. Each verified record becomes a WallItem
 * (title, students, department, programme, partners, SDGs, year, CII, hours); the filters, tabs,
 * sort, chips and CSV read only that. Pure and import-free, so node:test loads it directly.
 */

export type WallKind = "community" | "qci" | "coursework" | "fyp" | "startup";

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
};

export type WallTab = "all" | WallKind;

export const WALL_TABS: { id: WallTab; label: string }[] = [
    { id: "all", label: "All Impact" },
    { id: "community", label: "Community Service" },
    { id: "qci", label: "Quick Community Impact (QCI)" },
    { id: "coursework", label: "Coursework" },
    { id: "fyp", label: "FYP / Thesis" },
    { id: "startup", label: "Startup / Business" },
];

export const WALL_KIND_LABEL: Record<WallKind, string> = {
    community: "Community Service",
    qci: "Quick Community Impact",
    coursework: "Coursework",
    fyp: "FYP / Thesis",
    startup: "Startup / Business",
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

export type WallFilters = {
    search: string;
    year: string;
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
const names = (people: unknown): string[] =>
    Array.isArray(people) ? people.map((p) => (typeof p === "string" ? p : p && typeof p === "object" ? str((p as { name?: unknown }).name) : "")) : [];

type Rec = Record<string, unknown>;
const obj = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});

/** Community Service award card (faculty award-cards API). */
export function wallItemFromCommunity(card: Rec): WallItem {
    const sdgGoals = Array.isArray(card.sdg_goals) && card.sdg_goals.length ? card.sdg_goals : [str(card.sdg).match(/\d{1,2}/)?.[0]];
    const cii = typeof card.cii === "number" && Number.isFinite(card.cii) ? card.cii : null;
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

const anyOf = (wanted: string[], have: string[]) => wanted.length === 0 || wanted.some((w) => have.includes(w));

/** The CII filters apply outside the QCI tab, the activity category only on it. */
export function matchesWallFilters(item: WallItem, f: WallFilters, tab: WallTab): boolean {
    if (tab !== "all" && item.kind !== tab) return false;
    const q = f.search.trim().toLowerCase();
    if (q) {
        const hay = [item.title, item.code, ...item.students, ...item.partners].map((v) => String(v ?? "").toLowerCase()).join(" ");
        if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
    }
    if (f.year && item.year !== f.year) return false;
    if (tab === "qci" && f.category && item.category !== f.category) return false;
    if (!anyOf(f.department, item.departments)) return false;
    if (!anyOf(f.programme, item.programmes)) return false;
    if (!anyOf(f.student, item.students)) return false;
    if (!anyOf(f.sdg, item.sdgs.map(String))) return false;
    if (!anyOf(f.partner, item.partners)) return false;
    if (tab !== "qci") {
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
    const counts: Record<WallTab, number> = { all: 0, community: 0, qci: 0, coursework: 0, fyp: 0, startup: 0 };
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
        level: CII_LEVELS.map((l) => ({ id: l, label: l })),
    };
}

// ---------------------------------------------------------------- chips and CSV

type ListKey = "department" | "programme" | "student" | "sdg" | "partner";
type SingleKey = "search" | "year" | "category" | "level" | "minCii" | "maxCii";
export type WallChip = { key: ListKey | SingleKey; value?: string; label: string };

const LIST_CHIPS: Array<[ListKey, string]> = [
    ["department", "Department"],
    ["programme", "Programme"],
    ["student", "Student"],
    ["sdg", "SDG"],
    ["partner", "Partner"],
];

export function wallChips(f: WallFilters, tab: WallTab): WallChip[] {
    const chips: WallChip[] = [];
    if (f.search.trim()) chips.push({ key: "search", label: `Search: ${f.search.trim()}` });
    if (f.year) chips.push({ key: "year", label: `Year: ${f.year}` });
    if (tab === "qci" && f.category) chips.push({ key: "category", label: `Activity: ${f.category}` });
    for (const [key, name] of LIST_CHIPS) {
        for (const v of f[key]) {
            chips.push({ key, value: v, label: key === "sdg" ? `SDG ${v} — ${SDG_NAMES[Number(v) - 1] ?? ""}` : `${name}: ${v}` });
        }
    }
    if (tab !== "qci") {
        if (f.level) chips.push({ key: "level", label: `CII level: ${f.level}` });
        if (f.minCii.trim()) chips.push({ key: "minCii", label: `CII ≥ ${f.minCii.trim()}` });
        if (f.maxCii.trim()) chips.push({ key: "maxCii", label: `CII ≤ ${f.maxCii.trim()}` });
    }
    return chips;
}

export function removeWallChip(f: WallFilters, chip: WallChip): WallFilters {
    const key = chip.key;
    if (key === "department" || key === "programme" || key === "student" || key === "sdg" || key === "partner") {
        return { ...f, [key]: f[key].filter((v) => v !== chip.value) };
    }
    return { ...f, [key]: "" };
}

/** Moving onto / off the QCI tab drops the filters that tab does not have (as in the spec). */
export function filtersForTab(f: WallFilters, tab: WallTab): WallFilters {
    return tab === "qci" ? { ...f, level: "", minCii: "", maxCii: "" } : { ...f, category: "" };
}

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@]/.test(text) ? `"${text.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : text;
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
        ]
            .map(csvCell)
            .join(","),
    );
    return [WALL_CSV_HEADER.join(","), ...lines].join("\n");
}
